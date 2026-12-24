/* Two phones, in real Chrome windows, go from the link to a finished match. Saves a picture of every screen at both sizes.
   node scripts/run.mjs scripts/screens.ts */
import { mkdirSync } from "node:fs";
import { chromium, type BrowserContext, type Page } from "playwright-core";
import { serve, wait } from "./server";
const OUT = "proofs", SIZES = [[375, 553], [393, 736]], faults: string[] = [], only = process.argv[2];
mkdirSync(OUT, { recursive: true });
const check = (ok: boolean, what: string) => { console.log(`${ok ? "PASS" : "FAIL"} ${what}`); if (!ok) faults.push(what); };
const server = await serve(8791), browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome", args: ["--no-sandbox", "--no-proxy-server", "--autoplay-policy=no-user-gesture-required"] });
async function phone(w: number, h: number): Promise<[BrowserContext, Page]> {
  const c = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }), p = await c.newPage();
  p.on("pageerror", (e) => check(false, `script error: ${e.message}`));
  return [c, p];
}
/** Text cut off sideways, or anything wider than the screen. */
const cut = (p: Page) => p.evaluate(() => { const out: string[] = []; if (document.documentElement.scrollWidth > innerWidth) out.push("page is wider than the screen"); for (const e of document.querySelectorAll<HTMLElement>("button,h1,h2,legend,p,label span,#goal,#goal b,#chips div,td,th,li,strong")) { const r = e.getBoundingClientRect(); if (!r.width || !e.offsetParent) continue; if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== "inline") out.push(`${e.tagName} "${(e.textContent ?? "").trim().slice(0, 24)}" is cut off`); if (r.right > innerWidth + 1 || r.left < -1) out.push(`${e.tagName} "${(e.textContent ?? "").trim().slice(0, 24)}" leaves the screen`); } const parts = ["hintSteer", "hintFire", "cross", "ring", "mini", "fire"].map((i) => document.getElementById(i)!).filter((e) => e.offsetParent && e.getBoundingClientRect().width).map((e) => ({ id: e.id, r: e.getBoundingClientRect() })); for (const a of parts) for (const b of parts) if (a.id < b.id && a.r.left < b.r.right - 1 && b.r.left < a.r.right - 1 && a.r.top < b.r.bottom - 1 && b.r.top < a.r.bottom - 1) out.push(`${a.id} and ${b.id} overlap`); return [...new Set(out)]; });
const get = (p: Page, js: string) => p.evaluate(js) as Promise<any>;
async function snap(p: Page, name: string, w: number, h: number) { await wait(250); const bad = await cut(p); check(!bad.length, `${name} at ${w} x ${h}${bad.length ? ": " + bad.join("; ") : ""}`); await p.screenshot({ path: `${OUT}/${w}-${name}.png` }); }
const pick = (p: Page, name: string, value: string) => p.evaluate(([n, v]) => { document.querySelector<HTMLInputElement>(`input[name=${n}][value="${v}"]`)!.click(); }, [name, value]);
try {
  for (const [w, h] of SIZES) {
    if (only && String(w) !== only) continue;
    const [c1, a] = await phone(w, h), [c2, b] = await phone(w, h);
    await a.goto(server.url); await a.waitForSelector("#name"); await snap(a, "01-name", w, h);
    await a.fill("#name", "Jason"); await a.click("#saveMe"); await wait(2500); await snap(a, "02-home", w, h);
    await a.click("#edit"); await snap(a, "03-settings", w, h); await a.click("#closeSheet");
    // Alone, in each view.
    await a.click("#soloIt"); await a.waitForSelector("#start"); await snap(a, "04-solo", w, h);
    await pick(a, "mode", "coop"); await wait(150); await snap(a, "05-solo-coop", w, h);
    await a.click("#start"); await a.waitForSelector("#arena"); await wait(700); await snap(a, "06-countdown", w, h);
    await wait(5500); await snap(a, "07-coop-whole", w, h);
    await a.click("#pause"); await snap(a, "08-paused", w, h); await a.click("#quit"); await a.waitForSelector("#soloIt");
    await a.click("#soloIt"); await a.waitForSelector("#start"); await pick(a, "mode", "ffa"); await wait(80); await pick(a, "big", "1"); await wait(80); await a.click("#start"); await wait(8000); await snap(a, "09-follow-camera", w, h);
    await a.click("#pause"); await pick(a, "steering", "stick"); await a.click("#closeSheet"); await wait(400); await snap(a, "10-thumbstick", w, h);
    await a.click("#pause"); await pick(a, "steering", "dpad"); await a.click("#quit"); await a.waitForSelector("#hostIt");
    // Two phones join by code.
    await a.click("#hostIt"); await a.waitForSelector("#codeNow"); const code = await a.innerText("#codeNow");
    await b.goto(`${server.url}/#${code}`); await b.waitForSelector("#name"); await b.fill("#name", "Mei"); await b.click("#saveMe"); await b.waitForSelector("#ready");
    await wait(500); await snap(b, "11-guest-room", w, h); check((await b.innerText("#toast")).includes("Red is taken"), `taken colour is explained: "${await b.innerText("#toast")}"`);
    await b.click("#ready"); await pick(a, "mode", "duo"); await wait(300); await snap(a, "12-host-room", w, h);
    await pick(a, "mode", "ffa"); await wait(100); await pick(a, "rule", "last"); await wait(100); await pick(a, "big", "0"); await wait(200);
    await a.click("#start"); await wait(9000); await snap(a, "13-online-host", w, h); await snap(b, "14-online-guest", w, h);
    const sides = await Promise.all([a, b].map((p) => get(p, "[teatime.match.side, teatime.match.show(0).tanks[teatime.match.me].y, teatime.match.g.N]")));
    check(sides[0][0] !== sides[1][0], `phones sit on different sides (${sides[0][0]} and ${sides[1][0]})`);
    // A dropped connection comes back to the same seat.
    const seat = await get(b, "teatime.match.me"); await b.evaluate("teatime.drop()"); await wait(60); await b.screenshot({ path: `${OUT}/${w}-15-reconnecting.png` }); await wait(1800);
    check((await get(b, "teatime.match.me")) === seat && (await b.isHidden("#again")), "a dropped phone returns to the same tank");
    for (let i = 0; i < 240 && !(await a.isVisible("#rematch")); i++) await wait(1000);
    await snap(a, "16-results-host", w, h); await snap(b, "17-results-guest", w, h);
    check((await a.innerText("#card table")).replace(/\s*you/g, "") === (await b.innerText("#card table")).replace(/\s*you/g, ""), "both phones show the same result");
    await a.click("#rematch"); await b.waitForFunction("teatime.match && teatime.match.g.wait > 0", undefined, { timeout: 5000 }); check(true, "rematch starts for both phones in one tap");
    await a.evaluate("document.getElementById('pause').click()"); await a.click("#quit"); await wait(500); check(await get(b, "teatime.room.host === teatime.room.members[0].id && teatime.room.members.length === 1"), "when the host leaves, the other player becomes host");
    await a.fill("#code", "ZZZZ"); await a.click("#joinForm button"); await wait(700); check((await a.innerText("#toast")).includes("No room has that code"), `wrong code is explained: "${await a.innerText("#toast")}"`); await snap(a, "18-wrong-code", w, h);
    // When the server is overloaded, out of free play, or this address has opened too many rooms.
    for (const [status, body, words] of [[503, '{"error":"busy"}', "busy"], [429, "<html>Error 1027</html>", "busy"], [429, '{"error":"limit"}', "Too many rooms"]] as const) { await a.route("**/api/rooms", (r) => r.fulfill({ status, body })); await a.click("#hostIt"); await wait(400); const t = await a.innerText("#toast"); check(t.includes(words), `answer ${status} is explained: "${t}"`); if (words === "busy" && status === 503) await snap(a, "19-server-busy", w, h); await a.unroute("**/api/rooms"); }
    // A campaign stage lost by standing still, then tried again.
    await a.click("#soloIt"); await a.waitForSelector("#start"); await pick(a, "mode", "coop"); await wait(100); await a.click("#start"); for (let i = 0; i < 200 && !(await a.isVisible("#rematch")); i++) await wait(1000);
    await snap(a, "20-stage-lost", w, h); check((await a.innerText("#rematch")) === "Try again", "a lost stage offers another try"); await a.click("#rematch"); await wait(500); check(await get(a, "teatime.match.g.wait > 0 && teatime.match.g.setup.stage === 0"), "trying again restarts the same stage at once");
    // Winning it unlocks the next stage, and the phone remembers after a reload.
    await wait(3800); await a.evaluate("(() => { const g = teatime.link.core.game; g.pool[2] = 0; for (const t of g.tanks) if (t.side === 2) { t.up = false; t.out = true; } })()"); await a.waitForSelector("#rematch"); await snap(a, "21-stage-cleared", w, h);
    check((await a.innerText("#rematch")) === "Next stage", "a cleared stage offers the next one"); await a.click("#rematch"); await wait(500); check(await get(a, "teatime.match.g.setup.stage === 1"), "the next stage starts"); await a.reload(); await a.waitForSelector("#soloIt"); await a.click("#soloIt"); await a.waitForSelector("input[name=stage]"); check(await get(a, "!document.querySelector('input[name=stage][value=\"1\"]').disabled && document.querySelector('input[name=stage][value=\"2\"]').disabled"), "the phone remembers the furthest stage");
    await c1.close(); await c2.close();
  }
} finally { await browser.close(); server.stop(); }
console.log(faults.length ? `${faults.length} FAILED` : "All screen checks passed");
process.exit(faults.length ? 1 : 0);
