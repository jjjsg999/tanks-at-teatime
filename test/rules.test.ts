import { describe, expect, it } from "vitest";
import { BRICK, ICE, LARGE, OPEN, SMALL, STEEL, TREES, WATER } from "../src/game/maps";
import { route } from "../src/game/bots";
import { BASE_SAFE, DT, FINAL_AT, KILLS_TIME, OVERTIME, RELOAD, RESPAWN, SUDDEN_AT, drop, enemyTotal, free, hiddenAt, lineUp, newGame, pupKinds, quarter, setCell, stageRule, step, type Game, type Mode, type PupKind, type Rule, type Tank } from "../src/game/rules";

const folk = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `P${i}`, color: i, team: i % 2 }));
function game(mode: Mode = "ffa", rule: Rule = "bases", people = 2, more: { bare?: boolean; stage?: number; bots?: boolean; seed?: number; big?: boolean; fill?: boolean; map?: number } = {}): Game {
  const g = newGame({ mode, rule: mode === "coop" ? stageRule(more.stage ?? 0) : rule, big: !!more.big, map: more.map ?? 0, stage: more.stage ?? 0, seed: more.seed ?? 1, team: 0, entrants: lineUp(mode, folk(people), { fill: !!more.fill }).map((e) => ({ ...e, bot: !!more.bots })) });
  g.wait = 0; g.nextPup = 1e9;
  if (more.bare ?? true) { g.cell.fill(OPEN); g.version++; }
  for (const t of g.tanks) t.shield = 0;
  return g;
}
const run = (g: Game, seconds: number, each?: () => void) => { for (let i = 0; i < Math.round(seconds / DT); i++) { each?.(); step(g); } };
const at = (t: Tank, x: number, y: number, dir = 0) => Object.assign(t, { x, y, dir, want: -1, fire: false });
const only = (g: Game, ...keep: number[]) => { for (const t of g.tanks) if (!keep.includes(t.id)) { t.up = false; t.wait = 1e9; } };
/** Fires one shell from a tank and lets it land. */
const shoot = (g: Game, t: Tank, seconds = 1.6) => { t.reload = 0; t.fire = true; step(g); t.fire = false; run(g, seconds); };

describe("moving", () => {
  it("goes in all four directions at the same speed", () => {
    for (const [d, dx, dy] of [[0, 0, -1], [1, 1, 0], [2, 0, 1], [3, -1, 0]]) { const g = game(), t = g.tanks[0]; only(g, 0); at(t, 12, 8); t.want = d; run(g, 0.5); expect(t.x - 12).toBeCloseTo(dx * 2.8, 5); expect(t.y - 8).toBeCloseTo(dy * 2.8, 5); expect(t.dir).toBe(d); }
  });
  it("stops at the edge, at bases and at other tanks", () => {
    const g = game(), [t, o] = g.tanks; at(t, 0, 10, 3); t.want = 3; at(o, 20, 10); run(g, 1); expect(t.x).toBe(0);
    at(t, 4, 10); at(o, 9, 10); t.want = 1; run(g, 2); expect(t.x).toBeGreaterThan(6.8); expect(t.x).toBeLessThanOrEqual(7.05);
    const b = g.bases[0]; at(o, 0, 0); at(t, b.x - 5, b.y); t.want = 1; run(g, 2); expect(t.x).toBeCloseTo(b.x - 2, 5);
  });
  it("lines up with the opening when it turns a corner", () => {
    const g = game(), t = g.tanks[0]; only(g, 0);
    for (let x = 0; x < g.N; x++) if (x !== 10 && x !== 11) { setCell(g, x, 8, BRICK); setCell(g, x, 9, BRICK); }
    for (const start of [9.3, 9.7, 10.4, 10.8]) { at(t, start, 10, 1); t.want = 0; run(g, 0.6); expect(t.x).toBe(10); expect(t.y).toBeLessThan(8); }
  });
});
describe("tiles", () => {
  const wall = (v: number) => { const g = game(), t = g.tanks[0]; only(g, 0); at(t, 10, 14); for (let x = 8; x < 14; x++) for (const y of [8, 9]) setCell(g, x, y, v); return { g, t }; };
  it("brick blocks tanks and breaks half a tile at a time", () => { const { g, t } = wall(BRICK); shoot(g, t); expect([10, 11].map((x) => g.cell[9 * g.N + x])).toEqual([OPEN, OPEN]); expect([10, 11].map((x) => g.cell[8 * g.N + x])).toEqual([BRICK, BRICK]); expect(g.cell[9 * g.N + 9]).toBe(BRICK); t.want = 0; run(g, 2); expect(t.y).toBe(9); });
  it("steel blocks both, until the gun has three stars", () => { const { g, t } = wall(STEEL); shoot(g, t); expect(g.cell[9 * g.N + 10]).toBe(STEEL); t.want = 0; run(g, 2); expect(t.y).toBe(10); t.want = -1; at(t, 10, 14); t.star = 3; shoot(g, t); expect(g.cell[9 * g.N + 10]).toBe(OPEN); });
  it("water stops tanks and lets shells over", () => { const { g, t } = wall(WATER); t.want = 0; run(g, 2); expect(t.y).toBe(10); t.want = -1; const o = g.tanks[1]; at(o, 10, 2); o.up = true; shoot(g, t); expect(o.up).toBe(false); });
  it("trees let both through and hide a tank", () => { const { g, t } = wall(TREES); t.want = 0; run(g, 1); expect(t.y).toBeLessThan(10); expect(hiddenAt(g, 10, 8)).toBe(true); const o = g.tanks[1]; t.want = -1; at(t, 10, 14); at(o, 10, 2); o.up = true; shoot(g, t); expect(o.up).toBe(false); });
  it("ice lets a tank slide on after the thumb lifts", () => {
    const { g, t } = wall(ICE); at(t, 10, 8, 1); t.want = 1; run(g, 0.1); const x = t.x; t.want = -1; run(g, 0.3); expect(t.x).toBeGreaterThan(x + 0.8);
    const { g: h, t: u } = wall(OPEN); at(u, 10, 8, 1); u.want = 1; run(h, 0.1); const y = u.x; u.want = -1; run(h, 0.3); expect(u.x).toBe(y);
  });
});
describe("shooting", () => {
  it("rapid tapping for ten seconds never beats holding, near a wall or far from one", () => {
    const shots = (tap: boolean, far: boolean, star = 0) => {
      const g = game(), t = g.tanks[0]; only(g, 0); at(t, 10, far ? 22 : 2); t.star = star; let n = 0, i = 0;
      run(g, 10, () => { t.fire = tap ? i++ % 4 < 3 : true; g.ev.length = 0; if (!far) setCell(g, 10, 1, STEEL); const before = g.shells.length; void before; });
      n = g.nextId - 1; return n;
    };
    for (const star of [0, 1, 2]) for (const far of [false, true]) { const hold = shots(false, far, star), tap = shots(true, far, star); expect(tap).toBeLessThanOrEqual(hold); expect(hold).toBeLessThanOrEqual(Math.ceil(10 / RELOAD[star]) + 1); }
    expect(shots(false, false)).toBeGreaterThanOrEqual(15);
  });
  it("allows one shell in the air, and two from two stars", () => { const g = game(), t = g.tanks[0]; only(g, 0); at(t, 10, 24); let most = 0; run(g, 3, () => { t.fire = true; most = Math.max(most, g.shells.length); }); expect(most).toBe(1); t.star = 2; run(g, 3, () => { t.fire = true; most = Math.max(most, g.shells.length); }); expect(most).toBe(2); });
  it("opposing shells cancel each other out", () => { const g = game(), [a, b] = g.tanks; at(a, 10, 20, 0); at(b, 10, 2, 2); a.fire = b.fire = true; step(g); a.fire = b.fire = false; run(g, 2); expect(a.up && b.up).toBe(true); expect(g.shells.length).toBe(0); });
  it("two tanks holding fire nose to nose do not block each other for ever", () => { for (let seed = 1; seed < 40; seed++) { const g = game("ffa", "kills", 2, { seed }), [a, b] = g.tanks; at(a, 10, 14, 0); at(b, 10, 9, 2); let s = 0; while (a.deaths + b.deaths === 0 && s < 60) { a.fire = b.fire = true; run(g, 0.1); s += 0.1; } expect(s, `seed ${seed}`).toBeLessThan(25); } });
  it("friendly shells hurt neither teammates nor your own base", () => { const g = game("duo", "bases", 4), [a, b] = g.tanks; only(g, 0, 1); at(a, 10, 20, 0); at(b, 10, 10); shoot(g, a); expect(b.up).toBe(true); const base = g.bases[0]; at(a, base.x, base.y - 6, 2); shoot(g, a); expect(base.hp).toBe(3); });
  it("one hit destroys a tank, which returns after 2.2 seconds with a shield and no stars", () => {
    const g = game("ffa", "kills"), [a, b] = g.tanks; at(a, 10, 14); at(b, 10, 6); b.star = 3; shoot(g, a, 0.6); expect(b.up).toBe(false); expect([a.kills, b.deaths, g.score[0]]).toEqual([1, 1, 1]);
    const left = b.wait; expect(left).toBeGreaterThan(RESPAWN - 0.7); run(g, left + 0.1); expect(b.up).toBe(true); expect(b.shield).toBeGreaterThan(2.2); expect(b.star).toBe(0);
    at(a, 10, 14); at(b, 10, 6); shoot(g, a, 0.6); expect(b.up).toBe(true);
  });
});
describe("bases", () => {
  it("take three hits, with six seconds of safety after each", () => {
    const g = game(), a = g.tanks[0], base = g.bases.find((b) => b.side === 2)!; only(g, 0); at(a, base.x, base.y + 6);
    shoot(g, a, 0.7); expect(base.hp).toBe(2); expect(base.safe).toBeGreaterThan(BASE_SAFE - 1); shoot(g, a, 0.7); expect(base.hp).toBe(2);
    run(g, BASE_SAFE); shoot(g, a, 0.7); expect(base.hp).toBe(1); run(g, BASE_SAFE); shoot(g, a, 0.7); expect(base.up).toBe(false); expect(g.over).toEqual({ win: 0 });
  });
});
describe("power-ups", () => {
  const give = (g: Game, k: PupKind) => { const t = g.tanks[0]; at(t, 10, 10); drop(g, 10, 10, k); step(g); expect(g.pups.length).toBe(0); return t; };
  it("star climbs to three", () => { const g = game(); let t = g.tanks[0]; for (const n of [1, 2, 3, 3]) { t = give(g, "star"); expect(t.star).toBe(n); } });
  it("shield lasts eight seconds", () => { const g = game(), t = give(g, "shield"); expect(t.shield).toBeCloseTo(8, 1); run(g, 7.9); expect(t.shield).toBeGreaterThan(0); run(g, 0.2); expect(t.shield).toBe(0); });
  it("walls turn to steel for fourteen seconds, then back to brick", () => { const g = game("ffa", "bases", 2, { bare: false }); only(g, 0); for (let i = 0; i < 4; i++) setCell(g, 10 + i, 10, OPEN), setCell(g, 10 + i, 11, OPEN); give(g, "walls"); const cell = () => g.cell[(g.N - 3) * g.N + 2 * g.m]; expect(cell()).toBe(STEEL); run(g, 14.2); expect(cell()).toBe(BRICK); });
  it("extra tank adds a spare", () => { const g = game("ffa", "last"); expect(give(g, "life").lives).toBe(3); const c = game("coop", "hold", 2); const had = c.pool[0]; give(c, "life"); expect(c.pool[0]).toBe(had + 1); });
  it("freeze stops the enemy for six seconds", () => { const g = game("coop", "hold", 1), e = g.tanks[1]; give(g, "freeze"); at(e, 4, 4); e.want = 1; e.fire = true; run(g, 5.8); expect(e.x).toBe(4); expect(g.shells.length).toBe(0); run(g, 0.5); expect(e.x).toBeGreaterThan(4); });
  it("bomb destroys every enemy on the field, shields and armour included", () => { const g = game("coop", "hold", 3); g.tanks[3].shield = 5; g.tanks[4].hp = 3; give(g, "bomb"); expect(g.tanks.filter((t) => t.side === 2 && t.up).length).toBe(0); expect(g.tanks[0].kills).toBe(3); });
  it("freeze and bomb appear only in co-op, extra tank only where spares count, walls only with a base", () => {
    expect(new Set(pupKinds(game("ffa", "bases")))).toEqual(new Set(["star", "shield", "walls"])); expect(new Set(pupKinds(game("ffa", "last")))).toEqual(new Set(["star", "shield", "life"])); expect(new Set(pupKinds(game("ffa", "kills")))).toEqual(new Set(["star", "shield"])); expect(new Set(pupKinds(game("coop", "hold", 1)))).toEqual(new Set(["star", "shield", "walls", "freeze", "bomb", "life"]));
  });
  it("campaign enemies cannot take them", () => { const g = game("coop", "hold", 1), e = g.tanks[1]; at(e, 10, 10); drop(g, 10, 10, "star"); run(g, 0.2); expect(g.pups.length).toBe(1); });
});
describe("winning", () => {
  it("last tank: three tanks each, and the last one rolling wins", () => { const g = game("ffa", "last"), [a, b] = g.tanks; for (let i = 0; i < 3; i++) { expect(g.over).toBeNull(); while (!b.up) run(g, 0.1); b.shield = 0; at(a, 10, 14); at(b, 10, 6); shoot(g, a, 0.6); } expect(b.out).toBe(true); expect(g.over).toEqual({ win: 0 }); });
  it("most kills: ends at two minutes, and a tie waits for the next kill", () => { const g = game("ffa", "kills"), [a, b] = g.tanks; at(a, 0, 20); at(b, 20, 0); g.t = KILLS_TIME - 0.5; run(g, 2); expect(g.over).toBeNull(); b.shield = 0; at(a, 10, 14); at(b, 10, 6); shoot(g, a, 0.7); expect(g.over).toEqual({ win: 0 }); const h = game("ffa", "kills"); h.score[2] = 1; h.t = KILLS_TIME - 0.1; run(h, 0.3); expect(h.over).toEqual({ win: 2 }); });
  it("sudden death: walls fall and bases are down to one hit; spares go in Last tank", () => { const g = game("ffa", "bases", 2, { bare: false }); only(g, 0); at(g.tanks[0], 0, 24); g.t = SUDDEN_AT - 0.1; run(g, 0.3); expect(g.sudden).toBe(true); expect(g.bases.map((b) => b.hp)).toEqual([1, 1]); expect(g.cell[(g.N - 3) * g.N + 2 * g.m]).toBe(OPEN); const h = game("ffa", "last"); h.t = SUDDEN_AT - 0.1; run(h, 0.3); expect(h.tanks.map((t) => t.lives)).toEqual([0, 0]); });
  it("never runs past four minutes: most kills wins, and a tie waits for the next kill", () => { for (const rule of ["bases", "last"] as Rule[]) { const g = game("ffa", rule), [a, b] = g.tanks; at(a, 0, 20); at(b, 20, 0); g.t = FINAL_AT - 0.1; run(g, 1); expect(g.over).toBeNull(); g.score[2] = 1; run(g, 0.1); expect(g.over).toEqual({ win: 2 }); } });
  it("a tie nobody breaks ends after a minute: fewest tanks lost wins", () => { const g = game("ffa", "kills"), [a, b] = g.tanks; at(a, 0, 20); at(b, 20, 0); a.deaths = 2; g.t = KILLS_TIME + OVERTIME - 0.5; run(g, 0.3); expect(g.over).toBeNull(); run(g, 0.4); expect(g.over).toEqual({ win: 2 }); });
  it("campaign Hold: won when no enemy is left, lost with the base", () => { const g = game("coop", "hold", 2); g.pool[2] = 0; for (const t of g.tanks) if (t.side === 2) { t.up = false; t.out = true; } step(g); expect(g.over).toEqual({ win: 0 }); const h = game("coop", "hold", 2); h.bases[0].up = false; step(h); expect(h.over).toEqual({ win: 2 }); });
  it("campaign Shootout: lost when the team's shared spares run out", () => { const g = game("coop", "last", 2, { stage: 1 }); g.pool[0] = 0; const e = g.tanks[2]; for (const id of [0, 1]) { const t = g.tanks[id]; only(g, id, 2); t.up = true; t.shield = 0; at(e, 10, 4, 2); at(t, 10, 12); shoot(g, e, 0.7); expect(t.out).toBe(true); } expect(g.over).toEqual({ win: 2 }); });
  it("campaign Siege: break their base first", () => { const g = game("coop", "bases", 1, { stage: 2 }); expect(g.bases.length).toBe(2); g.bases.find((b) => b.side === 2)!.up = false; step(g); expect(g.over).toEqual({ win: 0 }); });
  it("each campaign round sends more tanks", () => { for (const p of [1, 2, 3]) for (const s of [0, 1]) expect(enemyTotal(s + 6, p)).toBeGreaterThan(enemyTotal(s, p)); });
});
describe("fairness", () => {
  it("every map is the same from all four sides, and every side can reach every other", () => {
    for (const big of [false, true]) for (let map = 0; map < (big ? LARGE : SMALL).length; map++) {
      const g = game("ffa", "bases", 4, { bare: false, big, map, fill: true }), { N } = g;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const [a, b] = quarter(N, x, y, 1); expect(g.cell[b * N + a]).toBe(g.cell[y * N + x]); }
      const F = route(g, g.tanks[0], g.tanks[0].x, g.tanks[0].y);
      for (const t of g.tanks) expect(F[t.y * N + t.x], `map ${map} side ${t.side}`).toBeLessThan(9999);
      for (const [x, y] of [[0, 0], [g.m * 2, 0], [N - 2, 0]]) if (free(g, x, y)) expect(F[y * N + x]).toBeLessThan(9999);
    }
  });
  it("the same seed and steering give exactly the same match", () => { const play = () => { const g = game("duo", "bases", 4, { bare: false, bots: true, seed: 42 }); g.nextPup = 3; run(g, 60); return JSON.stringify([g.tanks.map((t) => [t.x, t.y, t.dir, t.kills, t.deaths]), Array.from(g.cell), g.seed, g.score]); }; expect(play()).toBe(play()); });
  it("seats people first and lets the computer fill the rest", () => {
    expect(lineUp("ffa", folk(2), { fill: false }).map((e) => [e.side, e.cpu])).toEqual([[0, false], [2, false]]); expect(lineUp("ffa", folk(3), { fill: false }).map((e) => [e.side, e.cpu])).toEqual([[0, false], [2, false], [1, false], [3, true]]); expect(lineUp("ffa", folk(1), { fill: true }).filter((e) => e.cpu).length).toBe(3);
    expect(lineUp("duo", [{ name: "a", color: 0, team: 1 }, { name: "b", color: 1, team: 1 }, { name: "c", color: 2, team: 1 }], { fill: true }).map((e) => e.side)).toEqual([0, 0, 2, 2]); expect(lineUp("coop", folk(1), { fill: true }).filter((e) => e.cpu).length).toBe(2); expect(lineUp("coop", folk(3), { fill: true }).filter((e) => e.cpu).length).toBe(3); expect(new Set(lineUp("ffa", folk(2), { fill: true }).map((e) => e.color)).size).toBe(4);
  });
});
