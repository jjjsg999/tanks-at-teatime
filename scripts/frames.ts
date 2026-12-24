/* Drawing speed at phone size: six tanks, shells and constant explosions for ten seconds. node scripts/run.mjs scripts/frames.ts */
import { build } from "esbuild";
import { chromium } from "playwright-core";
const inside = `
import { View } from "./src/client/draw"; import { Match } from "./src/client/match"; import { cellsOf, pack } from "./src/net/protocol"; import { lineUp, newGame, step } from "./src/game/rules";
window.go = (big) => new Promise((done) => {
  const fresh = () => { const g = newGame({ mode: "coop", rule: "bases", big, map: 2, stage: 8, seed: 5, team: 0, entrants: lineUp("coop", [0, 1, 2].map((c) => ({ name: "a", color: c })), { fill: true }).map((e) => ({ ...e, bot: true })) }); g.wait = 0; g.pool[0] = 999; for (const b of g.bases) b.hp = 999; return g; };
  const g = fresh(), c = document.getElementById("a"), wide = big ? 9 : 13, v = new View(c, wide, wide, false), m = new Match(g.setup, cellsOf(g), 0, () => {}, () => performance.now()); v.setMap(g.N, m.cells()); v.fit(393); m.onCell = (x, y, k) => v.setCell(x, y, k); m.onEvent = (e, x, y) => v.effect(e, x, y, false);
  let n = 0, owed = 0, then = performance.now(), start = then, slow = 0, tanks = 0, cost = 0; const gaps = [];
  const f = (t) => { const dt = Math.min(0.1, (t - then) / 1000); then = t; if (n) gaps.push(dt * 1000); owed += dt * 30; while (owed >= 1) { owed--; for (const k of g.tanks) if (!k.up && !k.out) k.wait = Math.min(k.wait, 0.2); step(g); m.receive({ ...pack(g), a: 0 }); }
    if (n % 8 === 0) for (const k of g.tanks) if (k.up) v.effect({ k: "boom", x: 0, y: 0, c: k.color }, ...m.spin(k.x + 1, k.y + 1), false);
    const s = m.show(dt); if (!big) s.focus = null; const q = performance.now(); v.draw(s, dt); cost += performance.now() - q; tanks += s.tanks.filter((k) => k.seen).length; n++;
    if (t - start < 10000) requestAnimationFrame(f); else { gaps.sort((a, b) => a - b); done({ fps: n / ((t - start) / 1000), worst: gaps[Math.floor(gaps.length * 0.99)], tanks: tanks / n, cost: cost / n, over: !!g.over }); } };
  requestAnimationFrame(f); });`;
const { outputFiles } = await build({ stdin: { contents: inside, resolveDir: process.cwd(), loader: "ts" }, bundle: true, write: false, format: "iife" });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome", args: ["--no-sandbox"] }), c = await browser.newContext({ viewport: { width: 393, height: 736 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }), page = await c.newPage();
await page.setContent('<body style="margin:0"><canvas id="a" style="width:393px;height:393px"></canvas>'); await page.addScriptTag({ content: outputFiles[0].text });
let bad = 0;
for (const big of [false, true]) { const r = await page.evaluate(`go(${big})`) as { fps: number; worst: number; tanks: number; cost: number }; const ok = r.fps >= 55; if (!ok) bad++; console.log(`${ok ? "PASS" : "FAIL"} ${big ? "follow camera" : "whole arena"}: ${r.fps.toFixed(1)} frames a second, 99% within ${r.worst.toFixed(0)} ms, ${r.tanks.toFixed(1)} tanks on the field, ${r.cost.toFixed(1)} ms to draw one`); }
await browser.close(); process.exit(bad);
