import { describe, expect, it } from "vitest";
import { Match } from "../src/client/match";
import { DT, lineUp, newGame, step, type Game } from "../src/game/rules";
import { TICK_MS, cellsOf, pack, type ToRoom } from "../src/net/protocol";

const start = (big = false): Game => { const g = newGame({ mode: "ffa", rule: "bases", big, map: 3, stage: 0, seed: 9, team: 0, entrants: lineUp("ffa", [0, 1, 2, 3].map((c) => ({ name: "", color: c })), { fill: true }) }); g.wait = 0; for (const t of g.tanks) t.shield = 99; return g; };
/** A tiny network: the room and one phone, with a delay each way that wobbles. */
function wire(g: Game, me: number, delay: number, wobble: number) {
  let now = 0, next = 0, d = -1; const toRoom: { at: number; m: Extract<ToRoom, { k: "i" }> }[] = [], toPhone: { at: number; t: string }[] = []; let seed = 3; const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647; let up = 0, down = 0;
  const m = new Match(g.setup, cellsOf(g), me, (x) => { if (x.k === "i") { up = Math.max(up, now + delay / 2 + rand() * wobble); toRoom.push({ at: up, m: x }); } }, () => now), jumps: number[] = [];
  m.g.wait = 0;
  const tick = (screen: number) => {
    now += TICK_MS; m.step(screen, false);
    while (toRoom.length && toRoom[0].at <= now) { const x = toRoom.shift()!.m; next = x.c; d = x.d; }
    g.tanks[me].want = d; step(g); const a = next++;
    if (g.tick % 3 !== 2) { down = Math.max(down, now + delay / 2 + rand() * wobble); toPhone.push({ at: down, t: JSON.stringify({ ...pack(g), a }) }); }
    while (toPhone.length && toPhone[0].at <= now) { m.correction = 0; m.receive(JSON.parse(toPhone.shift()!.t)); jumps.push(m.correction); }
    return m.show(DT);
  };
  return { m, tick, jumps };
}
describe("each phone's view", () => {
  it("puts your own base at the bottom and steers as your thumb expects, from all four sides", () => {
    for (const big of [false, true]) for (let me = 0; me < 4; me++) {
      const g = start(big), { m, tick } = wire(g, me, 0, 0), side = g.tanks[me].side; let s = tick(-1);
      const i = g.bases.findIndex((b) => b.side === side); expect(s.bases[i].y).toBe(g.N - 1); expect(s.bases[i].x).toBe(g.N / 2); expect(s.tanks[me].dir).toBe(0); expect(s.tanks[me].y).toBeGreaterThan(g.N - 2.1);
      const cells = m.cells(); expect(cells[(g.N - 3) * g.N + 2 * g.m]).toBe(1);
      for (const [dir, dx, dy] of [[3, -1, 0], [1, 1, 0]]) { const was = s.tanks[me]; for (let k = 0; k < 12; k++) s = tick(dir); expect(Math.sign(Math.round((s.tanks[me].x - was.x) * 4)), `side ${side}`).toBe(dx); expect(Math.round(s.tanks[me].y - was.y)).toBe(dy); expect(s.tanks[me].dir).toBe(dir); }
    }
  });
  it("shows wall changes in the right place after turning", () => { for (let me = 0; me < 4; me++) { const g = start(), { m, tick } = wire(g, me, 0, 0), view = m.cells(); m.onCell = (x, y, v) => (view[y * g.N + x] = v); g.tanks[0].fire = g.tanks[1].fire = g.tanks[2].fire = g.tanks[3].fire = true; for (let k = 0; k < 90; k++) tick(-1); expect(Array.from(m.cells())).toEqual(Array.from(view)); } });
});
describe("hiding the delay", () => {
  it("your own tank moves on the very next tick, whatever the delay", () => { const g = start(), { tick } = wire(g, 0, 300, 0); let s = tick(-1); const x = s.tanks[0].x; s = tick(3); s = tick(3); expect(s.tanks[0].x).toBeLessThan(x - 0.2); });
  it("agrees with the room after steering stops, with 150 ms and a wobbly connection", () => {
    const g = start(true), { m, tick, jumps } = wire(g, 0, 150, 40); let k = 0;
    for (const d of [3, 0, 0, 1, 0, 3, 2, 1, 1, 0]) for (let i = 0; i < 14 + (k++ % 5) * 3; i++) tick(d); for (let i = 0; i < 40; i++) tick(-1);
    expect(m.tank.x).toBeCloseTo(g.tanks[0].x, 2); expect(m.tank.y).toBeCloseTo(g.tanks[0].y, 2); jumps.sort((a, b) => a - b); expect(jumps[Math.floor(jumps.length * 0.9)]).toBeLessThan(0.6);
  });
});
