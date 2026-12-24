import { BRICK, CODE, ICE, LARGE, OPEN, SMALL, STEEL, TREES, WATER } from "./maps";
import { think } from "./bots";

/* The rules of the game. No screen, clock or Math.random in here: the phone, the server and the tests
   all run this file and must reach the same result. Distances are in half tiles. Directions: 0 up, 1 right, 2 down, 3 left.
   Sides are numbered 0 bottom, 1 left, 2 top, 3 right. */

export type Mode = "ffa" | "duo" | "coop";
export type Rule = "bases" | "last" | "kills" | "hold";
export type PupKind = "star" | "shield" | "walls" | "freeze" | "bomb" | "life";

export interface Entrant { name: string; color: number; side: number; /** true when the computer drives */ bot: boolean; /** campaign enemy or grey filler */ cpu: boolean }
export interface Setup { mode: Mode; rule: Rule; big: boolean; map: number; stage: number; seed: number; team: number; entrants: Entrant[] }

export interface Brain { think: number; see: number; seen: number; lag: number; wander: number; stuck: number; role: number; taste: number; field: Uint16Array | null }
export interface Tank {
  id: number; side: number; color: number; name: string; bot: boolean; cpu: boolean; slot: number;
  x: number; y: number; dir: number; up: boolean; out: boolean; wait: number;
  star: number; shield: number; reload: number; live: number; hp: number; kind: number; speed: number;
  kills: number; deaths: number; lives: number; slide: number; odo: number; ping: number;
  want: number; fire: boolean; moved: boolean; brain: Brain;
}
export interface Shell { id: number; x: number; y: number; d: number; v: number; owner: number; side: number; steel: boolean; dead: boolean }
export interface Pup { id: number; x: number; y: number; k: PupKind; t: number }
export interface Base { side: number; x: number; y: number; hp: number; up: boolean; safe: number }
export interface GameEvent { k: "shot" | "boom" | "base" | "brick" | "crack" | "tick" | "ping" | "clank" | "spawn" | "get" | "sudden"; x: number; y: number; id?: number; by?: number; c?: number; p?: PupKind }
export interface Game {
  setup: Setup; T: number; N: number; m: number; seed: number; tick: number; t: number; wait: number;
  cell: Uint8Array; changes: number[]; version: number; cost: Uint8Array; costVersion: number;
  tanks: Tank[]; shells: Shell[]; pups: Pup[]; bases: Base[]; ev: GameEvent[];
  pool: Record<number, number>; score: Record<number, number>; gone: Record<number, number>; walls: Record<number, number>;
  freeze: number; freezeSide: number; nextPup: number; nextId: number; spawned: number; sudden: boolean; limit: number;
  over: { win: number } | null;
}

export const DT = 1 / 30;
export const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];
/** Seconds between shots, and shells allowed in the air, by star level. This is what stops rapid tapping from winning. */
export const RELOAD = [0.6, 0.6, 0.45, 0.45], SHELLS = [1, 1, 2, 2];
/** When two shells meet in the air, each gun is jolted by up to this many seconds. Without it, two tanks firing nose to nose cancel each other out for ever. */
export const JOLT = 0.3;
export const BASE_HP = 3, BASE_SAFE = 6, SPAWN_SHIELD = 2.5, RESPAWN = 2.2, SUDDEN_AT = 150, /** player vs player never runs longer than this */ FINAL_AT = 240, KILLS_TIME = 120, /** longest wait for a deciding kill */ OVERTIME = 60, STAGES = 9;
export const TANK_SPEED = 5.6;

/** How sharp the computer is. lag and reload are [longest, shortest] in seconds; raid is how often it goes for a base. */
export interface Skill { lag: [number, number]; reload: [number, number]; raid: number; speed: number }
export const FRIEND: Skill = { lag: [1, 0.45], reload: [1.8, 0.9], raid: 0.45, speed: TANK_SPEED };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const hold = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
/** Campaign enemies: 0 is gentle, 1 is sharp, 2 is as good as it gets. */
export function enemySkill(k: number): Skill {
  return {
    lag: [hold(mix(1.9, 1.25, k), 0.6, 2.6), hold(mix(0.95, 0.58, k), 0.22, 1.4)], reload: [hold(mix(3.4, 2.3, k), 1.2, 4.6), hold(mix(1.8, 1.15, k), 0.6, 2.5)],
    raid: hold(mix(0.26, 0.36, k), 0.12, 0.5), speed: hold(mix(3.6, 4.6, k), 3, 5.6),
  };
}
const squad = (g: Game) => g.tanks.reduce((n, t) => n + (t.side === 0 ? 1 : 0), 0);
export const skillOf = (g: Game, t: Tank): Skill => (t.cpu && g.setup.mode === "coop" ? enemySkill(SHARP[+g.setup.big][g.setup.stage][squad(g) - 1]) : FRIEND);
/** Spare tanks the team shares, for 1, 2 and 3 players. */
export const TEAM_SPARES = [5, 7, 9];
/** Tanks the enemy sends in Hold and Shootout stages. Each round sends more. */
export const enemyTotal = (stage: number, people: number) => { const round = Math.floor(stage / 3), i = people - 1; return stage % 3 === 0 ? [8, 14, 20][i] + round * [1, 2, 2][i] : [8, 13, 18][i] + round * [1, 2, 3][i]; };
/** Seconds before a Siege enemy comes back, for 1, 2 and 3 players. */
export const SIEGE_WAIT = [7, 5, 4];
/** How sharp the enemy is. Set by scripts/tune.ts so each stage is a little harder than the last for every team size.
    First index: 0 whole arena, 1 large map. Then the stage, then 1, 2 or 3 players. */
export const SHARP: number[][][] = [
  [[-0.9, -0.72, 0.28], [0.82, 0.82, 0.82], [-0.19, 0.46, 1.17], [-0.48, 0.22, 0.34], [0.94, 0.94, 0.88], [0.58, 0.94, 1.65], [0.4, 0.58, 0.7], [0.94, 0.94, 0.9], [0.62, 1.53, 1.77]],
  [[-0.72, -0.6, 0.12], [0.28, 0.58, 0.7], [-0.13, 0.11, 0.7], [-0.1, 0.2, 0.22], [0.8, 0.64, 0.76], [0.82, 0.58, 0.82], [0, 0.26, 0.46], [0.82, 0.82, 0.94], [1.05, 1, 1.35]],
];
export const stageRule = (stage: number): Rule => (["hold", "last", "bases"] as Rule[])[stage % 3];

export function rnd(g: { seed: number }, a = 1, b = 0): number {
  let z = (g.seed = (g.seed + 0x6d2b79f5) | 0);
  z = Math.imul(z ^ (z >>> 15), z | 1);
  z ^= z + Math.imul(z ^ (z >>> 7), z | 61);
  return b + (((z ^ (z >>> 14)) >>> 0) / 4294967296) * (a - b);
}
export const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);
/** Turns a square of size S a quarter clockwise, k times. */
export function quarter(S: number, x: number, y: number, k: number): [number, number] {
  for (; k > 0; k--) [x, y] = [S - 1 - y, x];
  return [x, y];
}

/** Short, so they fit the score strip. */
export const CPU_NAMES = ["Scone", "Bun", "Tart", "Jam"];
export interface Person { name: string; color: number; team?: number }
/** Works out who sits where. People come first; the computer fills what the mode needs. */
export function lineUp(mode: Mode, people: Person[], opts: { fill: boolean; stage?: number }): Entrant[] {
  const spare = [0, 1, 2, 3, 4, 5].filter((c) => !people.some((p) => p.color === c));
  const helper = (side: number, i: number): Entrant => ({ name: CPU_NAMES[i - 1], color: spare.shift() ?? 6, side, bot: true, cpu: true });
  if (mode === "coop") {
    const us = people.slice(0, 3).map((p): Entrant => ({ name: p.name, color: p.color, side: 0, bot: false, cpu: false }));
    const foes = us.length === 1 ? 2 : 3;
    return [...us, ...Array.from({ length: foes }, (): Entrant => ({ name: "CPU", color: 6, side: 2, bot: true, cpu: true }))];
  }
  if (mode === "duo") {
    const team: Entrant[][] = [[], []];
    people.slice(0, 4).forEach((p, i) => { const want = p.team ?? i % 2, k = team[want].length < 2 ? want : 1 - want; team[k].push({ name: p.name, color: p.color, side: k * 2, bot: false, cpu: false }); });
    let n = 1;
    for (const k of [0, 1]) while (team[k].length < 2) team[k].push(helper(k * 2, n++));
    return [...team[0], ...team[1]];
  }
  // Free-for-all. Two face each other. Three or more use all four sides, so nobody has an empty neighbour.
  const two = people.length <= 2 && !opts.fill, sides = two ? [0, 2] : [0, 2, 1, 3];
  let n = 1;
  return sides.map((side, i): Entrant => (people[i] ? { name: people[i].name, color: people[i].color, side, bot: false, cpu: false } : helper(side, n++)));
}

export function newGame(setup: Setup): Game {
  const T = setup.big ? 21 : 13, N = T * 2, m = (T - 1) / 2, list = setup.big ? LARGE : SMALL, def = list[setup.map % list.length];
  const g: Game = {
    setup, T, N, m, seed: setup.seed | 0, tick: 0, t: 0, wait: 3, cell: new Uint8Array(N * N), changes: [], version: 1, cost: new Uint8Array(N * N), costVersion: 0,
    tanks: [], shells: [], pups: [], bases: [], ev: [], pool: {}, score: {}, gone: {}, walls: {}, freeze: 0, freezeSide: -1, nextPup: 7, nextId: 1, spawned: 0, sudden: false,
    limit: setup.rule === "kills" ? KILLS_TIME : setup.mode !== "coop" ? FINAL_AT : 0, over: null,
  };
  const put = (x: number, y: number, v: number) => { for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) g.cell[(y * 2 + j) * N + x * 2 + i] = v; };
  def.q.forEach((row, y) => [...row].forEach((ch, x) => { for (let k = 0; k < 4; k++) { const [a, b] = quarter(T, x, y, k); put(a, b, CODE[ch]); } }));
  put(m, m, CODE[def.mid]);
  for (const side of [...new Set(setup.entrants.map((e) => e.side))]) {
    g.score[side] = 0;
    if (setup.rule === "bases" || (setup.rule === "hold" && side === 0)) {
      const [bx, by] = quarter(T, m, T - 1, side);
      put(bx, by, OPEN);
      g.bases.push({ side, x: bx * 2, y: by * 2, hp: BASE_HP, up: true, safe: 0 });
      fort(g, side, BRICK);
    }
  }
  const seat: Record<number, number> = {};
  setup.entrants.forEach((e, id) => {
    const slot = (seat[e.side] = (seat[e.side] ?? -1) + 1);
    g.tanks.push({
      id, side: e.side, color: e.color, name: e.name, bot: e.bot, cpu: e.cpu, slot, x: 0, y: 0, dir: e.side, up: false, out: false, wait: 0, star: 0, shield: 0, reload: 0, live: 0, hp: 1, kind: 0, speed: TANK_SPEED,
      kills: 0, deaths: 0, lives: setup.mode !== "coop" && setup.rule === "last" ? 2 : -1, slide: 0, odo: 0, ping: 0, want: -1, fire: false, moved: false,
      brain: { think: 0, see: -1, seen: 0, lag: 0, wander: 0, stuck: 0, role: 0, taste: 0, field: null },
    });
  });
  if (setup.mode === "coop") {
    const us = setup.entrants.filter((e) => e.side === 0).length, foes = setup.entrants.length - us;
    g.pool[0] = TEAM_SPARES[us - 1];
    if (setup.rule !== "bases") g.pool[2] = enemyTotal(setup.stage, us) - foes;
  }
  for (const t of g.tanks) spawn(g, t);
  g.changes.length = 0;
  g.ev.length = 0;
  return g;
}

export function setCell(g: Game, x: number, y: number, v: number) {
  const i = y * g.N + x;
  if (g.cell[i] !== v) { g.cell[i] = v; g.changes.push(x, y, v); g.version++; }
}
function fort(g: Game, side: number, v: number) {
  const { N, m } = g;
  for (let y = N - 3; y < N; y++) for (let x = 2 * m - 1; x <= 2 * m + 2; x++) {
    if (y >= N - 2 && (x === 2 * m || x === 2 * m + 1)) continue;
    const [a, b] = quarter(N, x, y, side);
    if (v === OPEN || !g.tanks.some((t) => t.up && a > t.x - 1 && a < t.x + 2 && b > t.y - 1 && b < t.y + 2)) setCell(g, a, b, v);
  }
}
export const baseOf = (g: Game, side: number) => g.bases.find((b) => b.side === side);
export const solid = (g: Game, x: number, y: number) => x < 0 || y < 0 || x >= g.N || y >= g.N || g.cell[y * g.N + x] === BRICK || g.cell[y * g.N + x] === STEEL;
/** Can a tank stand with its top-left corner here? Ignores other tanks. */
export function free(g: Game, x: number, y: number): boolean {
  const e = 0.02;
  for (let j = Math.floor(y + e); j <= Math.floor(y + 2 - e); j++) for (let i = Math.floor(x + e); i <= Math.floor(x + 2 - e); i++) if (solid(g, i, j) || g.cell[j * g.N + i] === WATER) return false;
  return !g.bases.some((b) => Math.abs(b.x - x) < 2 - e && Math.abs(b.y - y) < 2 - e);
}

function spots(g: Game, t: Tank): [number, number][] {
  const { T, m, setup } = g, own: [number, number][] = [[m - 2, T - 1], [m + 2, T - 1], [m, T - 3]];
  if (setup.rule === "hold" && t.side === 2) return [[0, 0], [m, 0], [T - 1, 0]].map((_, i, a) => a[(i + t.slot + g.spawned) % 3] as [number, number]);
  if ((setup.rule === "last" || setup.rule === "kills") && g.t > 0.1) {
    const all: [number, number][] = [];
    for (let k = 0; k < 4; k++) all.push(quarter(T, ...own[0], k), quarter(T, 0, 0, k));
    const near = (p: [number, number]) => Math.min(99, ...g.tanks.filter((o) => o.up && o.side !== t.side).map((o) => dist(o, { x: p[0] * 2, y: p[1] * 2 })));
    return all.map((p) => ({ p, d: near(p) + rnd(g, 4) })).sort((a, b) => b.d - a.d).map((q) => q.p);
  }
  return [0, 1, 2].map((i) => quarter(T, ...own[(i + t.slot) % 3], t.side));
}
function spawn(g: Game, t: Tank) {
  for (const [sx, sy] of spots(g, t)) {
    const x = sx * 2, y = sy * 2;
    if (g.tanks.some((o) => o.up && Math.abs(o.x - x) < 2 && Math.abs(o.y - y) < 2)) continue;
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) if (solid(g, x + i, y + j) || g.cell[(y + j) * g.N + x + i] === WATER) setCell(g, x + i, y + j, OPEN);
    const enemy = t.cpu && g.setup.mode === "coop";
    Object.assign(t, { x, y, dir: t.side, up: true, star: 0, live: 0, reload: 0.3, shield: enemy ? 0.8 : SPAWN_SHIELD, hp: 1, kind: 0, speed: TANK_SPEED, want: -1, slide: 0 });
    Object.assign(t.brain, { think: 0, see: -1, wander: 0, stuck: 0, role: rnd(g), taste: rnd(g) });
    if (enemy) {
      g.spawned++; t.speed = skillOf(g, t).speed;
      if (g.spawned % 5 === 0) { t.kind = 2; t.hp = 3; t.speed *= 0.8; } else if (g.spawned % 3 === 0) { t.kind = 1; t.speed *= 1.45; }
    }
    g.ev.push({ k: "spawn", x: x + 1, y: y + 1, c: t.color, id: t.id });
    return;
  }
  t.wait = 0.3;
}

/** Turns a tank. When it turns a corner it lines up with the half-tile grid, favouring the opening. */
export function face(g: Game, t: Tank, d: number) {
  if (d === t.dir) return;
  if ((d ^ t.dir) & 1) {
    const across = d & 1, p = across ? t.y : t.x, lo = Math.floor(p + 0.001), hi = Math.ceil(p - 0.001), order = p - lo <= hi - p ? [lo, hi] : [hi, lo];
    const ok = (q: number) => (across ? free(g, t.x, q) : free(g, q, t.y)), open = (q: number) => (across ? free(g, t.x + DX[d] * 0.5, q) : free(g, q, t.y + DY[d] * 0.5));
    const q = order.find((v) => ok(v) && open(v)) ?? order.find(ok);
    if (q !== undefined) { if (across) t.y = q; else t.x = q; }
  }
  t.dir = d;
}
export function move(g: Game, t: Tank, d: number, s: number): boolean {
  let x = t.x + DX[d] * s, y = t.y + DY[d] * s;
  for (const o of g.tanks) if (o !== t && o.up) {
    const a = Math.abs(o.x - x), b = Math.abs(o.y - y);
    if (a < 1.95 && b < 1.95 && a + b < Math.abs(o.x - t.x) + Math.abs(o.y - t.y)) return false;
  }
  if (!free(g, x, y)) {
    x = DX[d] ? Math.round(t.x) : t.x; y = DY[d] ? Math.round(t.y) : t.y;
    if (!free(g, x, y) || Math.abs(x - t.x) + Math.abs(y - t.y) > s) return false;
    const stayed = x === t.x && y === t.y;
    t.x = x; t.y = y;
    return !stayed;
  }
  t.x = x; t.y = y; t.odo += s;
  return true;
}
/** One tick of steering. The phone calls this too, to move its own tank before the server answers. */
export function drive(g: Game, t: Tank, want: number): boolean {
  if (g.freeze > g.t && t.side !== g.freezeSide) want = -1;
  const cx = Math.min(g.N - 1, Math.round(t.x + 0.5)), cy = Math.min(g.N - 1, Math.round(t.y + 0.5)), ice = g.cell[cy * g.N + cx] === ICE;
  if (want >= 0) { face(g, t, want); t.slide = ice ? 0.4 : 0; return move(g, t, want, t.speed * DT); }
  if (t.slide > 0 && ice) { t.slide -= DT; return move(g, t, t.dir, t.speed * 0.8 * DT); }
  return false;
}

function hurt(g: Game, t: Tank, by?: Tank) {
  if (t.shield > 0) { g.ev.push({ k: "ping", x: t.x + 1, y: t.y + 1 }); return; }
  if (--t.hp > 0) { g.ev.push({ k: "clank", x: t.x + 1, y: t.y + 1 }); return; }
  const enemy = t.cpu && g.setup.mode === "coop", us = g.tanks.filter((o) => o.side === 0).length;
  t.up = false; t.deaths++; t.wait = enemy ? (g.setup.rule === "bases" ? SIEGE_WAIT[us - 1] : 1.6) : RESPAWN;
  g.ev.push({ k: "boom", x: t.x + 1, y: t.y + 1, c: t.color, id: t.id, by: by?.id });
  if (by) { by.kills++; g.score[by.side]++; }
  if (t.kind === 2 && g.pups.length < 3) drop(g, Math.round(t.x), Math.round(t.y));
  if (g.pool[t.side] !== undefined) { if (g.pool[t.side] > 0) g.pool[t.side]--; else t.out = true; }
  else if (t.lives >= 0) { if (t.lives > 0) t.lives--; else t.out = true; }
}
export function pupKinds(g: Game): PupKind[] {
  const coop = g.setup.mode === "coop", list: PupKind[] = ["star", "star", "shield"];
  if (g.bases.length) list.push("walls");
  if (coop) list.push("freeze", "bomb");
  if (coop || g.setup.rule === "last") list.push("life");
  return list;
}
export function drop(g: Game, x?: number, y?: number, k?: PupKind) {
  if (x === undefined || y === undefined) for (let i = 0; i < 60 && x === undefined; i++) {
    const a = 2 * Math.floor(rnd(g, g.T)), b = 2 * Math.floor(rnd(g, g.T));
    if (free(g, a, b) && !g.tanks.some((o) => o.up && Math.abs(o.x - a) < 3 && Math.abs(o.y - b) < 3)) { x = a; y = b; }
  }
  const list = pupKinds(g);
  if (x !== undefined && y !== undefined) g.pups.push({ id: g.nextId++, x, y, k: k ?? list[Math.floor(rnd(g, list.length))], t: 14 });
}
function take(g: Game, t: Tank, p: Pup) {
  g.ev.push({ k: "get", x: p.x + 1, y: p.y + 1, id: t.id, p: p.k });
  if (p.k === "star") t.star = Math.min(3, t.star + 1);
  if (p.k === "shield") t.shield = 8;
  if (p.k === "walls") { fort(g, t.side, STEEL); g.walls[t.side] = g.t + 14; }
  if (p.k === "life") { if (g.pool[t.side] !== undefined) g.pool[t.side]++; else if (t.lives >= 0) t.lives++; }
  if (p.k === "freeze") { g.freeze = g.t + 6; g.freezeSide = t.side; }
  if (p.k === "bomb") for (const o of g.tanks) if (o.up && o.side !== t.side) { o.hp = 1; o.shield = 0; hurt(g, o, t); }
}

/** Moves the whole match on by one tick. People's steering must already be in tank.want and tank.fire. */
export function step(g: Game) {
  if (g.over) return;
  g.tick++;
  if (g.wait > 0) { g.wait -= DT; return; }
  g.t += DT;
  // A different tank goes first each tick, in alternating order, so no seat has an edge.
  const n = g.tanks.length;
  for (let i = 0; i < n; i++) {
    const t = g.tanks[(i * (g.tick & 1 ? 1 : n - 1) + g.tick) % n];
    if (!t.up) { if (!t.out && (t.wait -= DT) <= 0) spawn(g, t); continue; }
    t.shield = Math.max(0, t.shield - DT); t.reload = Math.max(0, t.reload - DT); t.ping = Math.max(0, t.ping - DT);
    if (t.bot) think(g, t);
    const held = g.freeze > g.t && t.side !== g.freezeSide;
    t.moved = drive(g, t, t.want);
    if (t.fire && !held && t.reload <= 0 && t.live < SHELLS[t.star]) {
      t.live++; t.ping = 1.5; t.reload = t.bot ? rnd(g, ...skillOf(g, t).reload) : RELOAD[t.star];
      const x = t.x + 1 + DX[t.dir] * 0.9, y = t.y + 1 + DY[t.dir] * 0.9;
      g.shells.push({ id: g.nextId++, x, y, d: t.dir, v: t.star >= 1 ? 25 : 16, owner: t.id, side: t.side, steel: t.star >= 3, dead: false });
      g.ev.push({ k: "shot", x: x + DX[t.dir] * 0.3, y: y + DY[t.dir] * 0.3, id: t.id });
    }
    if (!(t.cpu && g.setup.mode === "coop")) for (const p of g.pups) if (p.t > 0 && Math.abs(p.x - t.x) < 1.6 && Math.abs(p.y - t.y) < 1.6) { p.t = 0; take(g, t, p); }
  }
  for (const s of g.shells) for (let k = 0; k < 3 && !s.dead; k++) fly(g, s, (s.v * DT) / 3);
  for (const a of g.shells) for (const b of g.shells) if (a.id < b.id && !a.dead && !b.dead && a.side !== b.side && Math.abs(a.x - b.x) < 0.7 && Math.abs(a.y - b.y) < 0.7) { for (const s of [a, b]) { end(g, s); g.tanks[s.owner].reload += rnd(g, JOLT); } g.ev.push({ k: "ping", x: a.x, y: a.y }); }
  g.shells = g.shells.filter((s) => !s.dead);
  for (const p of g.pups) p.t -= DT;
  g.pups = g.pups.filter((p) => p.t > 0);
  if ((g.nextPup -= DT) <= 0) { g.nextPup = rnd(g, 14, 9); if (g.pups.length < 2) drop(g); }
  for (const b of g.bases) b.safe = Math.max(0, b.safe - DT);
  for (const k of Object.keys(g.walls).map(Number)) if (g.t > g.walls[k]) { delete g.walls[k]; if (baseOf(g, k)?.up) fort(g, k, g.sudden ? OPEN : BRICK); }
  if (!g.sudden && g.t > SUDDEN_AT && (g.setup.rule === "bases" || (g.setup.rule === "last" && g.setup.mode !== "coop"))) {
    g.sudden = true; g.ev.push({ k: "sudden", x: 0, y: 0 });
    for (const b of g.bases) if (b.up) { b.hp = 1; fort(g, b.side, OPEN); }
    for (const t of g.tanks) if (t.lives > 0) t.lives = 0;
  }
  judge(g);
}
function end(g: Game, s: Shell) { s.dead = true; const o = g.tanks[s.owner]; o.live = Math.max(0, o.live - 1); }
function fly(g: Game, s: Shell, d: number) {
  s.x += DX[s.d] * d; s.y += DY[s.d] * d;
  if (s.x < 0 || s.y < 0 || s.x >= g.N || s.y >= g.N) { end(g, s); g.ev.push({ k: "tick", x: s.x, y: s.y }); return; }
  // A shell is one tile wide at the front: it checks the two half tiles it straddles.
  const up = !(s.d & 1), a = up ? [Math.floor(s.x - 0.5), Math.floor(s.y)] : [Math.floor(s.x), Math.floor(s.y - 0.5)], b = up ? [Math.floor(s.x + 0.45), a[1]] : [a[0], Math.floor(s.y + 0.45)];
  let hit = false, broke = false;
  for (const [x, y] of a[0] === b[0] && a[1] === b[1] ? [a] : [a, b]) if (x >= 0 && y >= 0 && x < g.N && y < g.N && solid(g, x, y)) {
    hit = true;
    if (g.cell[y * g.N + x] === BRICK || s.steel) { setCell(g, x, y, OPEN); broke = true; g.ev.push({ k: "brick", x: x + 0.5, y: y + 0.5 }); }
  }
  if (hit) { end(g, s); g.ev.push({ k: broke ? "crack" : "tick", x: s.x, y: s.y }); return; }
  for (const o of g.bases) if (o.up && Math.abs(s.x - o.x - 1) < 1.05 && Math.abs(s.y - o.y - 1) < 1.05) {
    end(g, s);
    if (o.side === s.side) return;
    if (o.safe > 0) { g.ev.push({ k: "ping", x: s.x, y: s.y }); return; }
    o.safe = BASE_SAFE;
    if (--o.hp <= 0) { o.up = false; g.ev.push({ k: "base", x: o.x + 1, y: o.y + 1, id: o.side }); g.score[s.side]++; } else g.ev.push({ k: "clank", x: s.x, y: s.y });
    return;
  }
  for (const t of g.tanks) if (t.up && t.id !== s.owner && Math.abs(s.x - t.x - 1) < 1.02 && Math.abs(s.y - t.y - 1) < 1.02) { end(g, s); if (t.side !== s.side) hurt(g, t, g.tanks[s.owner]); return; }
}
function judge(g: Game) {
  const sides = Object.keys(g.score).map(Number), before = sides.filter((s) => g.gone[s] === undefined);
  for (const s of before) {
    const b = baseOf(g, s);
    if ((b && !b.up) || g.tanks.every((t) => t.side !== s || t.out)) {
      g.gone[s] = g.t;
      for (const t of g.tanks) if (t.side === s) { if (t.up) { t.up = false; g.ev.push({ k: "boom", x: t.x + 1, y: t.y + 1, c: t.color, id: t.id }); } t.out = true; }
    }
  }
  const left = before.filter((s) => g.gone[s] === undefined), best = (list: number[]) => list.map((s) => ({ s, v: g.score[s] + rnd(g, 0.5) })).sort((a, b) => b.v - a.v)[0].s;
  if (left.length <= 1) { g.over = { win: left[0] ?? best(before) }; return; }
  if (g.limit && g.t >= g.limit) { const o = [...left].sort((a, b) => g.score[b] - g.score[a]); if (g.score[o[0]] > g.score[o[1]]) g.over = { win: o[0] };
    else if (g.t >= g.limit + OVERTIME) { // still level: fewest tanks lost, then luck
      const lost = (s: number) => g.tanks.reduce((n, t) => n + (t.side === s ? t.deaths : 0), 0) + rnd(g, 0.5);
      g.over = { win: o.filter((s) => g.score[s] === g.score[o[0]]).map((s) => ({ s, v: lost(s) })).sort((a, b) => a.v - b.v)[0].s };
    }
  }
}
export const hiddenAt = (g: Game, x: number, y: number) => g.cell[Math.min(g.N - 1, Math.floor(y + 1)) * g.N + Math.min(g.N - 1, Math.floor(x + 1))] === TREES;
