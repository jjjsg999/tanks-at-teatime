/* Real connections to the real server. node scripts/run.mjs scripts/online.ts modes | abuse | session [minutes] */
import type { Mode, Rule } from "../src/game/rules";
import { Phone, openRoom, party } from "./phones";
import { serve, wait } from "./server";
const what = process.argv[2] ?? "modes", faults: string[] = [], check = (ok: boolean, t: string) => { console.log(`${ok ? "PASS" : "FAIL"} ${t}`); if (!ok) faults.push(t); };
const server = await serve({ modes: 8801, abuse: 8802, session: 8803, coop: 8804 }[what] ?? 8805), url = server.url;
const until = async (ok: () => boolean, seconds: number) => { for (let i = 0; i < seconds * 10 && !ok(); i++) await wait(100); return ok(); };
const pct = (list: number[], p: number) => [...list].sort((a, b) => a - b)[Math.floor(list.length * p)] ?? 0;
try {
  if (what === "modes") {
    const jobs: { mode: Mode; rule: Rule; people: number; lag: number }[] = [];
    for (const lag of [0, 150]) for (const rule of ["bases", "last", "kills"] as Rule[]) for (const mode of ["ffa", "duo"] as Mode[]) for (const people of [2, 3, 4]) jobs.push({ mode, rule, people, lag });
    const jumps: Record<number, number[]> = { 0: [], 150: [] }, one = async (j: (typeof jobs)[number], n: number) => {
      const phones = await party(url, j.people, j.lag); phones[0].options({ mode: j.mode, rule: j.rule, big: n % 2 === 1, fill: n % 4 < 2 }); await wait(300 + j.lag); phones[0].send({ k: "start" });
      const done = await until(() => phones.every((p) => p.ends.length > 0), 290), e = phones.map((p) => JSON.stringify([p.ends[0]?.win, p.ends[0]?.rows]));
      const seen = phones.every((p) => p.ends[0]?.rows.every((r) => { const t = p.match!.g.tanks.find((q) => q.name === r.name && q.color === r.color)!; return t.kills === r.kills && t.deaths === r.deaths; }));
      for (const p of phones) jumps[j.lag].push(...p.jumps);
      check(done && new Set(e).size === 1 && seen, `${j.mode} ${j.rule.padEnd(5)} ${j.people} phones ${String(j.lag).padStart(3)} ms: ${done ? `side ${phones[0].ends[0].win} wins on every phone, scores match` : "did not finish"}`);
      for (const p of phones) p.leave();
    };
    for (let i = 0; i < jobs.length; i += 12) await Promise.all(jobs.slice(i, i + 12).map((j, k) => one(j, i + k)));
    for (const lag of [0, 150]) console.log(`Own-tank correction with ${lag} ms: median ${pct(jumps[lag], 0.5).toFixed(3)}, 95% ${pct(jumps[lag], 0.95).toFixed(2)}, 99% ${pct(jumps[lag], 0.99).toFixed(2)} half tiles (${jumps[lag].length} updates)`);
  }
  if (what === "abuse") {
    // A normal match that must not notice any of this.
    const calm = await party(url, 2); calm[0].options({ rule: "kills" }); await wait(200); calm[0].send({ k: "start" }); await until(() => !!calm[0].match, 5); await wait(4000);
    const before = calm[0].snaps, t0 = performance.now(); calm[0].gaps = [];
    // Firing on every tick with false positions, against someone who simply holds fire.
    const rate = async (style: "spam" | "hold") => { const [a, b] = await party(url, 2); b.style = "still"; a.style = style === "hold" ? "hold" : "still"; a.options({ rule: "kills", fill: false }); await wait(200); a.send({ k: "start" }); await until(() => !!a.match, 5); await until(() => a.match!.g.wait <= 0, 6); a.shots = 0; let n = 1e6; const s = performance.now(); while (performance.now() - s < 10000) { if (style === "spam") a.raw(JSON.stringify({ k: "i", n: n++, c: 1, d: -1, f: 1, x: 0, y: 0, kills: 99 })); await wait(33); } const r = a.shots; a.leave(); b.leave(); return r; };
    const [spam, held] = await Promise.all([rate("spam"), rate("hold")]); check(spam <= held + 1 && held > 3, `firing on every tick for 10 s fires ${spam} shells; holding fires ${held}`);
    const [x, y] = await party(url, 2); x.send({ k: "start" }); await until(() => !!x.match, 5); for (const bad of ["", "{", "null", "[]", '{"k":"i"}', '{"k":"i","n":-5,"c":1,"d":9,"f":7}', '{"k":"opt","o":{"mode":"x"}}', "\u0000\u0001", "x".repeat(20000)]) y.raw(bad); await wait(500); check(!!x.match && x.closed === null && x.snaps > 3, "broken messages change nothing and crash nothing"); 
    y.style = "still"; for (let i = 0; i < 3000 && !y.closed; i++) { y.raw('{"k":"ping","t":1}'); if (i % 200 === 0) await wait(1); } await wait(800); check(y.closed === "fast", `a phone that floods its room is cut off (${y.closed})`); const was = x.snaps; await wait(1000); check(x.snaps - was > 15, "the room it flooded plays on"); x.leave(); y.stop();
    const opened = await Promise.all(Array.from({ length: 40 }, () => openRoom(url, "one-house"))), ok = opened.filter((r) => r.code).length; check(ok === 20 && opened.filter((r) => r.status === 429 && r.error === "limit").length === 20, `one address opening 40 rooms at once gets ${ok}, then a clear limit message`); check(!!(await openRoom(url, "another-house")).code, "another address can still open a room");
    const per = (calm[0].snaps - before) / ((performance.now() - t0) / 1000); check(per > 18 && pct(calm[0].gaps, 0.99) < 200, `meanwhile the normal match got ${per.toFixed(1)} updates a second, 99% within ${pct(calm[0].gaps, 0.99).toFixed(0)} ms`);
    // Coming back, being full, wrong code.
    const four = await party(url, 4), seat = four[3]; four[0].send({ k: "start" }); await until(() => !!seat.match, 5); await wait(3500); const tank = seat.match!.me; seat.cut(); await wait(700); seat.match = null; await seat.join(seat.code); await until(() => !!seat.match, 3); check((seat.match as any)?.me === tank, "a dropped phone returns to the same tank");
    check((await new Phone(url, "E", 5).join(four[0].code).then(() => "in", (e) => e.message)) === "full", "a fifth phone is told the room is full"); check((await new Phone(url, "F", 5).join("ZZZZ").then(() => "in", (e) => e.message)) === "code", "a wrong code is refused");
    four[0].leave(); await wait(600); check(four[1].host === four[1].id && four[1].phase === "play", "the host leaving hands the room to another player");
    const stats = async (c: string) => (await fetch(`${url}/api/rooms/${c}/stats`)).json() as Promise<{ running: boolean; people: number }>;
    check((await stats(four[1].code)).running, "the room is running while people are in it"); for (const p of four.slice(1)) p.stop(); await wait(33000); check(!(await stats(four[1].code)).running, "30 seconds after everyone has gone, nothing is running");
    for (const p of calm) p.leave();
  }
  if (what === "coop") {
    const team = await party(url, 3); team[0].options({ mode: "coop", stage: 0 }); await wait(300); let lost = 0, won = 0;
    // The first try is thrown away on purpose: nobody moves, so the base falls.
    for (const p of team) p.style = "still"; team[0].send({ k: "start" });
    for (let round = 1; won < 3 && round < 12; round++) {
      const ok = await until(() => team.every((p) => p.ends.length >= round), 240); if (!ok) { check(false, "campaign match did not finish"); break; }
      const e = team.map((p) => p.ends[round - 1]); if (new Set(e.map((q) => JSON.stringify([q.win, q.rows, q.stage]))).size > 1) check(false, "phones disagree");
      if (e[0].win === 0) won++; else lost++; console.log(`  stage ${e[0].stage + 1}: ${e[0].win === 0 ? "cleared" : "lost, trying again"}`);
      for (const p of team) p.style = "play"; await wait(400); if (won < 3) team[0].send({ k: "start" });
    }
    check(won === 3 && lost >= 1, `three phones cleared stages 1 to 3 in a row, with ${lost} ${lost === 1 ? "loss" : "losses"} and retries on the way`); check(team[0].ends.at(-1)!.stage === 2, "the last stage cleared was stage 3"); for (const p of team) p.leave();
  }
  if (what === "session") {
    const minutes = Number(process.argv[3] ?? 10), four = await party(url, 4); for (const p of four) p.taps = true; four[0].options({ rule: "kills", big: true }); await wait(300); const start = four.reduce((s, p) => s + p.sent, 0), t0 = performance.now(); four[0].send({ k: "start" }); let n = 1;
    while (performance.now() - t0 < minutes * 60000) { await wait(200); if (four[0].ends.length >= n) { n++; await wait(3000); four[0].options({ rule: (["bases", "last", "kills"] as Rule[])[n % 3] }); four[0].send({ k: "start" }); } }
    const sent = four.reduce((s, p) => s + p.sent, 0) - start, secs = (performance.now() - t0) / 1000, per = sent / secs, hours = (100000 * 20) / per / 3600;
    console.log(`Four phones tapping Fire non-stop, ${(secs / 60).toFixed(1)} minutes, ${four[0].matches} matches: ${sent} messages sent, ${per.toFixed(1)} a second in all, ${(per / 4).toFixed(1)} a phone.`); console.log(`The Workers Free plan's 100,000 requests a day, at 20 messages a request, allow about ${hours.toFixed(1)} hours of four-player play a day.`); check(four.every((p) => p.closed === null), "all four stayed connected"); check(hours > 4, "enough for an evening of play"); for (const p of four) p.leave();
  }
} finally { server.stop(); }
await wait(300); console.log(faults.length ? `${faults.length} FAILED` : `All ${what} checks passed`); process.exit(faults.length ? 1 : 0);
