/* Drives an older copy of the game and this one through the same steps and compares everything: what the room says, the screens, addresses, messages and what the phone remembers.
   Codes, their QR codes and links, and solo play must come out the same.
   node scripts/run.mjs scripts/compare.ts <folder of the older copy>
   A second folder is used in place of this one. Giving the older copy twice shows what differs by chance alone. */
import { build } from "esbuild";
import qrcode from "qrcode-generator";
import { chromium, type Page } from "playwright-core";
import { resolve } from "node:path";
import { serve, wait } from "./server";
const OLD = resolve(process.argv[2] ?? "../tanks-old"), faults: string[] = [], check = (ok: boolean, t: string) => { console.log(`${ok ? "PASS" : "FAIL"} ${t}`); if (!ok) faults.push(t); };
const noise = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/* 1. The room itself. Thousands of random messages, comings and goings, and every word it says back. */
type Core = { receive(l: object, raw: unknown): void; lost(l: object): void; advance(): void; done: boolean };
async function roomOf(folder: string, tag: string) { const outfile = resolve(`node_modules/.cache/tt/compare-${tag}.mjs`); await build({ entryPoints: [`${folder}/src/net/room.ts`], bundle: true, platform: "node", format: "esm", outfile, logLevel: "error" }); return (await import(outfile)).RoomCore as new (h: object) => Core; }
function story(Room: new (h: object) => Core, seed: number, solo: boolean): string[] {
  const r = noise(seed), int = (k: number) => Math.floor(r() * k), log: string[] = [], tokens: string[] = []; let now = 1000, n = 0;
  const make = () => new Room({ code: solo ? "" : "BCDF", ...(solo ? { solo } : {}), now: () => now, seed: () => seed, token: () => (tokens.push(`t${++n}`), `t${n}`), empty: () => log.push("empty"), pace: (p: boolean) => log.push(`pace ${p}`) });
  let room = make(), lines: { id: number }[] = [], ids = 0;
  const line = () => { const l = { id: ids++, send: (t: string) => log.push(`${l.id}<${t}`), close: (w: string) => { log.push(`${l.id} closed ${w}`); lines = lines.filter((q) => q !== l); } }; lines.push(l); return l; };
  for (let i = 0; i < 260; i++) {
    const k = int(20), l = lines[int(lines.length)], say = (m: object) => l && room.receive(l, JSON.stringify(m));
    if (!lines.length || (k < 3 && !solo)) room.receive(line(), JSON.stringify({ k: "hi", name: `P${int(9)}`, color: int(7), ...(r() < 0.3 && n ? { token: tokens[int(tokens.length)] } : {}), ...(r() < 0.4 ? { m: int(3) } : {}) }));
    else if (k === 3 && !solo) { lines = lines.filter((q) => q !== l); room.lost(l); }
    else if (k === 4) say({ k: "bye" }); else if (k < 8) say({ k: "opt", o: [{ mode: ["ffa", "duo", "coop"][int(3)] }, { rule: ["bases", "last", "kills"][int(3)] }, { big: r() < 0.5 }, { fill: r() < 0.5 }, { stage: int(9) }][int(5)] });
    else if (k === 8) say({ k: "color", c: int(6) }); else if (k === 9) say({ k: "ready", on: r() < 0.5 }); else if (k === 10) say({ k: "team" }); else if (k === 11) say({ k: "lobby" }); else if (k === 12) say({ k: "name", name: `N${int(9)}` }); else if (k < 15) say({ k: "start" });
    else for (let s = int(r() < 0.1 ? 2200 : 240); s > 0; s--) { now += 1000 / 60; if (s % 9 === 0 && l) room.receive(l, JSON.stringify({ k: "i", n: i * 1000 - s + 1000, c: s, d: int(5) - 1, f: int(2) })); room.advance(); }
    if (room.done) { log.push("new room"); lines = []; room = make(); }
  }
  return log;
}

/* 2. The phone, in real Chrome windows against the real server of each version. */
async function walk(url: string, w: number, h: number): Promise<{ log: string[]; shots: Map<string, Buffer> }> {
  const log: string[] = [], shots = new Map<string, Buffer>(), browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome", args: ["--no-sandbox", "--no-proxy-server"] });
  let code = "";
  const plain = (s: string) => { let t = s.replaceAll(url, "SITE").replaceAll(url.replace("http", "ws"), "SOCKET").replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, "TOKEN"); if (code) t = t.replaceAll(code, "CODE"); return t; };
  const note = (what: string, v: unknown) => log.push(`${what}: ${typeof v === "string" ? v : JSON.stringify(v)}`);
  /** The code's own QR code, drawn here from the link it should hold. */
  const qrOf = (link: string) => { const q = qrcode(0, "M"); q.addData(link); q.make(); let d = ""; for (let y = 0; y < q.getModuleCount(); y++) for (let x = 0; x < q.getModuleCount(); x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`; return d; };
  const phone = async (who: string) => {
    const c = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: "reduce", permissions: ["clipboard-read", "clipboard-write"] }), p = await c.newPage();
    p.on("pageerror", (e) => note(`${who} script error`, e.message)); p.on("request", (r) => note(`${who} asks for`, `${r.method()} ${r.url()}`));
    p.on("websocket", (s) => { note(`${who} opens`, s.url()); const hear = (way: string) => (f: { payload: string | Buffer }) => { const t = String(f.payload); if (!/^\{"(k":"(i|s|go|end|ping|pong)"|a":)/.test(t)) note(`${who} ${way}`, t); }; s.on("framesent", hear("says")); s.on("framereceived", hear("hears")); });
    return p;
  };
  const look = async (p: Page, what: string) => {
    await wait(350);
    const s = await p.evaluate(() => ({ at: location.href, title: document.title, html: ["profile", "home", "room", "card"].map((id) => { const e = document.getElementById(id)!; return e.closest("[hidden]") ? "" : e.innerHTML; }).join("\n"), shown: [...document.querySelectorAll<HTMLElement>("#app>*:not([hidden])")].map((e) => e.id).join(), toast: document.getElementById("toast")!.hidden ? "" : document.getElementById("toast")!.textContent, kept: { ...localStorage }, tab: { ...sessionStorage }, focus: document.activeElement?.id, depth: history.length }));
    const { html, ...rest } = s; note(what, rest); note(`${what}, the page`, code ? html.replaceAll(qrOf(`${url}/#${code}`), "THE RIGHT QR CODE") : html);
    if (code && html.includes('class="qr"')) note(`${what}, its QR code`, html.includes(qrOf(`${url}/#${code}`)) ? "holds the right link" : "is WRONG");
    // No two battles are alike, so those screens are compared by their messages only.
    if (!s.shown.includes("game")) shots.set(what, await p.screenshot({ mask: [p.locator("canvas#demo"), p.locator(".qr"), p.locator("#codeNow"), p.locator("canvas#arena"), p.locator("canvas#mini"), p.locator("#code")] }));
  };
  const pick = (p: Page, name: string, value: string) => p.evaluate(([n, v]) => document.querySelector<HTMLInputElement>(`input[name=${n}][value="${v}"]`)!.click(), [name, value]);
  const a = await phone("A"), b = await phone("B"), c = await phone("C");
  await a.goto(url); await look(a, "first visit"); await a.click("#saveMe"); await look(a, "no name yet"); await a.fill("#name", "Jason Ho 12345"); await pick(a, "color", "2"); await a.click("#saveMe"); await look(a, "home");
  await a.click("#edit"); await look(a, "settings"); await pick(a, "sound", "0"); await a.click("#who"); await look(a, "change name"); await a.click("#saveMe"); await a.reload(); await look(a, "home again");
  await a.click("#soloIt"); await look(a, "alone"); await pick(a, "mode", "coop"); await look(a, "alone, co-op"); await pick(a, "mode", "ffa"); await pick(a, "rule", "last"); await pick(a, "big", "1"); await pick(a, "color", "4"); await look(a, "alone, choices");
  await a.click("#start"); await wait(4300); note("alone, playing", await a.evaluate("[teatime.match.g.setup.mode, teatime.match.g.setup.rule, teatime.match.g.setup.big, teatime.match.g.tanks.length, document.getElementById('goal').innerText, teatime.match.me]")); await a.click("#pause"); await look(a, "alone, paused"); await a.click("#closeSheet"); await wait(300); await a.click("#pause"); await a.click("#quit"); await look(a, "after playing alone");
  await a.click("#hostIt"); await a.waitForSelector("#codeNow"); code = await a.innerText("#codeNow"); note("a code is four letters", /^[BCDFGHJKLMNPQRSTVWXZ]{4}$/.test(code)); await look(a, "hosting"); await a.click("#copy"); await look(a, "copied"); note("the copied link", await a.evaluate("navigator.clipboard.readText()"));
  await b.goto(`${url}/#${code}`); await look(b, "by link, first visit"); await b.fill("#name", "Mei"); await pick(b, "color", "4"); await b.click("#saveMe"); await look(b, "by link, in"); await look(a, "hosting, somebody came");
  await c.goto(url); await c.fill("#name", "Kit"); await c.click("#saveMe"); await c.waitForSelector("#code"); await c.fill("#code", code.toLowerCase()); await c.click("#joinForm button"); await look(c, "by typing the code");
  await b.click("#ready"); await pick(a, "mode", "duo"); await wait(150); await look(b, "ready, 2 v 2"); await b.click("#swap"); await look(b, "swapped"); await pick(a, "mode", "ffa"); await wait(100); await pick(a, "rule", "kills"); await wait(100); await pick(a, "big", "0"); await wait(100);
  await a.click("#start"); await wait(4500); const seat = await b.evaluate("teatime.match.me"); note("playing", await b.evaluate("[teatime.room.phase, teatime.match.g.tanks.length, document.getElementById('goal').innerText.split(':')[0]]"));
  await b.evaluate("teatime.drop()"); await wait(1500); note("dropped and back", (await b.evaluate("teatime.match.me")) === seat); await b.reload(); await b.waitForFunction("teatime.match"); note("reloaded and back", (await b.evaluate("teatime.match.me")) === seat); await wait(300); note("after the reload", await b.evaluate("({at: location.href, tab: {...sessionStorage}})"));
  await c.click("#pause"); await c.click("#quit"); await look(c, "left a match"); await wait(300); await c.evaluate(`location.hash = "#${code}"`); await wait(700); await look(c, "came back too late to play"); await c.reload(); await wait(700); await look(c, "too late, reloaded");
  await c.evaluate(`sessionStorage.setItem("seat", JSON.stringify({ code: "${code}", token: "expired" }))`); await c.reload(); await wait(600); await look(c, "an expired seat");
  await c.evaluate("location.hash = '#zzzz'"); await wait(500); await look(c, "a wrong code by link"); await c.fill("#code", "ZZ"); await c.click("#joinForm button"); await look(c, "half a code"); await c.evaluate(`location.hash = "#${code}"`); await wait(500); await look(c, "a link opened in the same tab");
  await a.click("#pause"); await a.click("#quit"); await wait(400); await look(b, "the host left, still playing"); await look(a, "the old host");
  await browser.close();
  // Files load in any order, so what each phone asks for is sorted.
  const asked = log.filter((t) => /^[ABC] asks/.test(t)).sort(), rest = log.filter((t) => !/^[ABC] asks/.test(t));
  return { log: [...rest, ...asked].map(plain), shots };
}
const [Before, After] = [await roomOf(OLD, "old"), await roomOf(".", "new")];
for (const solo of [false, true]) { let same = 0, words = 0; const total = solo ? 100 : 400; for (let s = 1; s <= total; s++) { const x = story(Before, s, solo), y = story(After, s, solo); words += x.length; if (x.length === y.length && x.every((t, i) => t === y[i])) same++; else if (same === s - 1) console.log("  first difference:", x.find((t, i) => t !== y[i])?.slice(0, 200), "|", y.find((t, i) => t !== x[i])?.slice(0, 200)); } check(same === total, `${solo ? "solo play" : "rooms with a code"}: ${same} of ${total} random sessions identical, ${words.toLocaleString("en")} replies compared`); }
const one = await serve(8821, OLD), two = await serve(8822, process.argv[3] ? resolve(process.argv[3]) : undefined);
try {
  for (const [w, h] of [[393, 736], [375, 553]]) {
    const [x, y] = await Promise.all([walk(one.url, w, h), walk(two.url, w, h)]);
    // Phones talk at the same time, so each one's messages are compared in order, not the order between phones.
    const by = (l: string[]) => { const m = new Map<string, string[]>(); for (const t of l) { const who = /^[ABC] (says|hears|opens|asks|script)/.test(t) ? t.slice(0, 7) : "screens"; m.set(who, [...(m.get(who) ?? []), t]); } return m; };
    const [p, q] = [by(x.log), by(y.log)]; let n = 0;
    for (const who of new Set([...p.keys(), ...q.keys()])) { const f = p.get(who) ?? [], g = q.get(who) ?? []; for (let i = 0; i < Math.max(f.length, g.length); i++) { n++; if (f[i] !== g[i]) { const at = [...(f[i] ?? "")].findIndex((ch, j) => ch !== g[i]?.[j]); check(false, `${w}: ${who} differs\n   old: ${(f[i] ?? "nothing").slice(Math.max(0, at - 60), at + 200)}\n   new: ${(g[i] ?? "nothing").slice(Math.max(0, at - 60), at + 200)}`); break; } } }
    const wrong = [...x.shots].filter(([k, v]) => !y.shots.get(k)?.equals(v)).map(([k]) => k);
    check(!x.log.concat(y.log).some((t) => /WRONG|script error/.test(t)), `${w} x ${h}: every QR code holds the four-letter link, with no script errors`); check(true, `${w} x ${h}: ${n} screens, addresses and messages compared`); check(!wrong.length, `${w} x ${h}: ${x.shots.size} pictures, ${wrong.length ? `different: ${wrong.join(", ")}` : "identical to the pixel"}`);
  }
} finally { one.stop(); two.stop(); }
console.log(faults.length ? `${faults.length} FAILED` : "Old and new are the same"); process.exit(faults.length ? 1 : 0);
