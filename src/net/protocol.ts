import { DT, newGame, type Game, type GameEvent, type Mode, type PupKind, type Rule, type Setup } from "../game/rules";

/* Everything phones and the room say to each other. Phones only ever send steering, fire and choices. */
export interface Options { mode: Mode; rule: Rule; big: boolean; stage: number; fill: boolean }
export type ToRoom =
  /** m: the person's number in their group. Only a group's own room looks at it. */
  | { k: "hi"; name: string; color: number; token?: string; m?: number }
  /** n: message number. c: the phone's own tick. d: direction or -1. f: 1 when firing. */
  | { k: "i"; n: number; c: number; d: number; f: number }
  | { k: "opt"; o: Partial<Options> }
  | { k: "color"; c: number } | { k: "name"; name: string } | { k: "ready"; on: boolean } | { k: "team" } | { k: "start" } | { k: "lobby" } | { k: "bye" }
  | { k: "ping"; t: number };
export type Why = "full" | "code" | "colour" | "gone" | "busy" | "limit" | "fast" | "idle" | "three" | "old";
export interface Member { id: number; name: string; color: number; ready: boolean; team: number; away: boolean }
export interface Row { name: string; color: number; side: number; cpu: boolean; kills: number; deaths: number; me: number }
export type Phase = "room" | "play" | "done";
export type FromRoom =
  /** first: this phone has just opened its group's own room. */
  | { k: "you"; id: number; token: string; code: string; first?: true }
  | { k: "room"; members: Member[]; host: number; o: Options; phase: Phase }
  | { k: "go"; setup: Setup; tank: number; cells: string }
  | Snap
  | { k: "end"; win: number; rows: Row[]; side: number; stage: number }
  | { k: "no"; why: Why; c?: number }
  | { k: "pong"; t: number };
export interface Snap {
  k: "s"; /** room tick */ n: number; /** last phone tick the room has played for you */ a: number; t: number[][]; h: number[][]; p: [number, number, number, PupKind, number][]; b: number[][];
  c: number[]; e: GameEvent[]; w: number; time: number; u: [number, number]; z: [number, number]; q: number;
}
/** Rooms one address may open, and over how many seconds. Phones on one home network share an address, so this is generous. */
export const ROOMS_PER_ADDRESS = 20, ROOM_WINDOW = 600;
export const MAX_PEOPLE = 4, HOLD_SECONDS = 30, SENDS_PER_SECOND = 20;
export const CODE_LETTERS = "BCDFGHJKLMNPQRSTVWXZ";
export const cleanCode = (s: string) => s.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
/** A group's own room has 24 characters in place of a code. It is always there, and opens when somebody arrives. */
export const isOurs = (code: string) => /^[0-9a-f]{24}$/.test(code);
/** Who is in a group's own room, for J Games Library. m: their number, or null for a guest. seated: the numbers with a tank in the match. */
export interface Table { phase: "lobby" | "play"; people: { m: number | null; name: string }[]; seated: number[] }
export const emptyTable = (): Table => ({ phase: "lobby", people: [], seated: [] });
export const cleanName = (s: unknown) => String(s ?? "").replace(/[\p{C}<>&"'`]/gu, "").replace(/\s+/g, " ").trim().slice(0, 10) || "Player";

const r2 = (v: number) => Math.round(v * 100) / 100;
/** The state of a match as short lists. Clears the events and wall changes it has passed on. */
export function pack(g: Game): Omit<Snap, "a"> {
  const snap: Omit<Snap, "a"> = {
    k: "s", n: g.tick,
    t: g.tanks.map((t) => [r2(t.x), r2(t.y), t.dir, (t.up ? 1 : 0) | (t.out ? 2 : 0) | (t.bot ? 4 : 0) | (t.moved ? 8 : 0), t.star, r2(t.shield), r2(t.reload), t.kills, t.deaths, t.lives, r2(t.wait), t.kind, r2(t.ping), r2(t.speed), t.live]),
    h: g.shells.map((s) => [s.id, r2(s.x), r2(s.y), s.d, s.v, s.owner]), p: g.pups.map((p) => [p.id, p.x, p.y, p.k, r2(p.t)]), b: g.bases.map((b) => [b.hp, b.up ? 1 : 0, r2(b.safe)]),
    c: g.changes, e: g.ev.map((e) => ({ ...e, x: r2(e.x), y: r2(e.y) })), w: r2(g.wait), time: r2(g.t), u: [g.pool[0] ?? -1, g.pool[2] ?? -1], z: [r2(Math.max(0, g.freeze - g.t)), g.freezeSide], q: g.sudden ? 1 : 0,
  };
  g.changes = []; g.ev = [];
  return snap;
}
/** Builds the phone's copy of a match. */
export function mirror(setup: Setup, cells: string): Game {
  const g = newGame(setup);
  for (let i = 0; i < g.cell.length; i++) g.cell[i] = cells.charCodeAt(i) - 48;
  g.version++;
  return g;
}
export const cellsOf = (g: Game) => String.fromCharCode(...Array.from(g.cell, (v) => 48 + v));
/** Copies a snapshot into the phone's match. The tank being steered on this phone keeps its own position. */
export function unpack(g: Game, s: Snap, keep = -1) {
  g.tick = s.n; g.wait = s.w; g.t = s.time; g.sudden = !!s.q; g.freeze = s.time + s.z[0]; g.freezeSide = s.z[1];
  if (s.u[0] >= 0) g.pool[0] = s.u[0];
  if (s.u[1] >= 0) g.pool[2] = s.u[1];
  s.t.forEach((v, i) => {
    const t = g.tanks[i];
    if (i !== keep) { t.x = v[0]; t.y = v[1]; t.dir = v[2]; }
    t.up = !!(v[3] & 1); t.out = !!(v[3] & 2); t.bot = !!(v[3] & 4); t.moved = !!(v[3] & 8);
    [t.star, t.shield, t.reload, t.kills, t.deaths, t.lives, t.wait, t.kind, t.ping, t.speed, t.live] = v.slice(4);
  });
  g.shells = s.h.map(([id, x, y, d, v, owner]) => ({ id, x, y, d, v, owner, side: g.tanks[owner].side, steel: false, dead: false }));
  g.pups = s.p.map(([id, x, y, k, t]) => ({ id, x, y, k, t }));
  s.b.forEach((v, i) => { g.bases[i].hp = v[0]; g.bases[i].up = !!v[1]; g.bases[i].safe = v[2]; });
  for (let i = 0; i < s.c.length; i += 3) g.cell[s.c[i + 1] * g.N + s.c[i]] = s.c[i + 2];
  if (s.c.length) g.version++;
}
export const TICK_MS = DT * 1000;
