/* Draws the app icons, the link picture and a sheet of every map with the game's own drawing code.
   node scripts/run.mjs scripts/pictures.ts */
import { build } from "esbuild";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";
const inside = `
import { View, sprite } from "./src/client/draw";
import { Match } from "./src/client/match";
import { cellsOf, pack } from "./src/net/protocol";
import { lineUp, newGame, step } from "./src/game/rules";
const canvas = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
function scene(map, big, wide, high, px, seconds, at) {
  const g = newGame({ mode: "ffa", rule: "bases", big, map, stage: 0, seed: 11, team: 0, entrants: lineUp("ffa", [{ name: "a", color: 0 }], { fill: true }).map((e) => ({ ...e, bot: true })) });
  const start = cellsOf(g), setup = g.setup, c = canvas(10, 10), v = new View(c, wide, high, true); let now = 0;
  Object.defineProperty(window, "devicePixelRatio", { value: 2, configurable: true });
  const m = new Match(setup, start, 0, () => {}, () => now); v.setMap(g.N, m.cells()); v.fit(px / 2); m.onCell = (x, y, k) => v.setCell(x, y, k); m.onEvent = (e, x, y) => v.effect(e, x, y, false);
  g.wait = 0; for (let i = 0; i < seconds * 30; i++) { step(g); if (i % 3 !== 2) m.receive({ ...pack(g), a: 0 }); now += 1000 / 30; const s = m.show(1 / 30); for (const t of s.tanks) t.mine = false; s.focus = at ?? null; v.draw(s, 1 / 30); }
  return c;
}
window.icon = (size) => { const c = canvas(size, size), x = c.getContext("2d"); x.fillStyle = "#13596a"; x.fillRect(0, 0, size, size); const n = 4, q = size / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if ((i + j) % 2) { x.fillStyle = "#176576"; x.fillRect(i * q, j * q, q, q); } const z = Math.round(size * 0.66); x.fillStyle = "rgba(4,30,38,.38)"; x.beginPath(); x.arc(size / 2, size * 0.57, z * 0.46, 0, 7); x.fill(); x.drawImage(sprite(0, 0, 0, 0, z), (size - z) / 2, (size - z) / 2); return c.toDataURL("image/png"); };
window.share = async () => { await document.fonts.load("400 100px Lilita"); await document.fonts.load("700 30px Rubik"); const c = canvas(1200, 630), x = c.getContext("2d"); x.fillStyle = "#0d4351"; x.fillRect(0, 0, 1200, 630); const s = scene(1, false, 13, 13, 630, 9); x.drawImage(s, 570, 0, 630, 630); x.fillStyle = "#fff"; x.font = "400 104px Lilita"; x.fillText("Tanks at", 56, 250); x.fillText("Teatime", 56, 356); x.fillStyle = "#bfe3ea"; x.font = "500 34px Rubik"; x.fillText("Tank battles for 2 to 4 phones", 60, 424); return c.toDataURL("image/png"); };
window.maps = (big) => { const z = 300, c = canvas(z * 5 + 40, z * 2 + 10), x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); for (let i = 0; i < 9; i++) x.drawImage(scene(i, big, big ? 21 : 13, big ? 21 : 13, 600, 0.1), (i % 5) * (z + 10), Math.floor(i / 5) * (z + 10), z, z); return c.toDataURL("image/png"); };
`;
const { outputFiles } = await build({ stdin: { contents: inside, resolveDir: process.cwd(), loader: "ts" }, bundle: true, write: false, format: "iife" }), font = (f: string) => readFileSync(`public/fonts/${f}.woff2`).toString("base64");
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome", args: ["--no-sandbox"] }), page = await browser.newPage();
await page.setContent(`<style>@font-face{font-family:Lilita;src:url(data:font/woff2;base64,${font("lilita-one")})}@font-face{font-family:Rubik;font-weight:300 900;src:url(data:font/woff2;base64,${font("rubik")})}</style>`); await page.addScriptTag({ content: outputFiles[0].text });
const put = async (file: string, js: string) => { writeFileSync(file, Buffer.from((await page.evaluate(js) as string).split(",")[1], "base64")); console.log(file); };
mkdirSync("proofs", { recursive: true });
for (const s of [180, 192, 512]) await put(`public/icon-${s}.png`, `icon(${s})`);
await put("public/share.png", "share()"); await put("proofs/maps-whole.png", "maps(false)"); await put("proofs/maps-large.png", "maps(true)");
await browser.close();
