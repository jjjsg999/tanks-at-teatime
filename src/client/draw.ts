import { BRICK, ICE, OPEN, STEEL, TREES, WATER } from "../game/maps";
import { DX, DY, type GameEvent, type PupKind } from "../game/rules";

/* The Arcade look: everything is drawn in code, so there are no picture files to load. */

/** Main, light and dark shade for each tank colour. The last is the CPU's grey. */
export const PAINT = [["#e8413c", "#ff8d80", "#8f1c1e"], ["#ffc928", "#ffe88a", "#a86f00"], ["#2fb457", "#86e79a", "#146632"], ["#36b3ff", "#a5e0ff", "#0f5f9c"], ["#9a62ff", "#cdb1ff", "#4c2499"], ["#ff74b8", "#ffc0de", "#a42e6b"], ["#a3a9b3", "#dfe3e8", "#565c66"]];
type C2 = CanvasRenderingContext2D;
/** Positions are centres, in half tiles, already turned so this phone's base is at the bottom. */
export interface Shown {
  N: number; time: number; me: number; focus: { x: number; y: number } | null;
  tanks: { id: number; x: number; y: number; dir: number; color: number; kind: number; star: number; shield: number; odo: number; mate: boolean; frozen: boolean; seen: boolean; mine: boolean }[];
  shells: { x: number; y: number; d: number }[]; pups: { x: number; y: number; k: PupKind; t: number }[]; bases: { x: number; y: number; color: number; hp: number; up: boolean; safe: number }[];
}
const box = (c: C2, x: number, y: number, w: number, h: number, f: string) => { c.fillStyle = f; c.fillRect(x, y, w, h); };
const round = (c: C2, x: number, y: number, w: number, h: number, r: number, f: string) => { c.fillStyle = f; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };
const disc = (c: C2, x: number, y: number, r: number, f: string) => { c.fillStyle = f; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
const hash = (x: number, y: number) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5; return n - Math.floor(n); };
const canvas = (w: number, h = w) => { const e = document.createElement("canvas"); e.width = w; e.height = h; return e; };
const glows: Record<string, HTMLCanvasElement> = {}, sprites: Record<string, HTMLCanvasElement> = {};
function glow(col: string) {
  if (glows[col]) return glows[col];
  const e = canvas(64), c = e.getContext("2d")!, q = c.createRadialGradient(32, 32, 2, 32, 32, 32);
  q.addColorStop(0, col); q.addColorStop(0.35, col + "99"); q.addColorStop(1, col + "00"); c.fillStyle = q; c.fillRect(0, 0, 64, 64);
  return (glows[col] = e);
}
export function icon(c: C2, k: PupKind, x: number, y: number, r: number, f: string) {
  c.save(); c.translate(x, y); c.scale(r, r); c.fillStyle = c.strokeStyle = f; c.lineWidth = 0.28; c.beginPath();
  if (k === "star") for (let i = 0; i < 10; i++) { const a = -1.571 + i * 0.6283, q = i % 2 ? 0.45 : 1; c.lineTo(Math.cos(a) * q, Math.sin(a) * q); }
  if (k === "shield") { c.moveTo(0, -1); c.lineTo(0.85, -0.7); c.quadraticCurveTo(0.85, 0.5, 0, 1); c.quadraticCurveTo(-0.85, 0.5, -0.85, -0.7); }
  if (k === "walls") { c.rect(-0.95, -0.75, 0.85, 0.65); c.rect(0.1, -0.75, 0.85, 0.65); c.rect(-0.45, 0.1, 0.9, 0.65); c.rect(-0.95, 0.1, 0.35, 0.65); c.rect(0.6, 0.1, 0.35, 0.65); }
  if (k === "life") { c.rect(-0.28, -0.95, 0.56, 1.9); c.rect(-0.95, -0.28, 1.9, 0.56); }
  if (k === "bomb") { c.arc(-0.1, 0.2, 0.72, 0, 7); c.rect(0.25, -0.8, 0.35, 0.5); }
  c.fill();
  if (k === "freeze") { for (let i = 0; i < 3; i++) { const a = i * 1.0472; c.moveTo(Math.cos(a), Math.sin(a)); c.lineTo(-Math.cos(a), -Math.sin(a)); } c.stroke(); }
  c.restore();
}
function paintTank(c: C2, [m, l, d]: string[], f: number, kind: number) { // 100 x 100, facing up
  const O = "#0a2029";
  round(c, 6, 14, 26, 80, 10, O); round(c, 68, 14, 26, 80, 10, O);
  for (const x of [11, 73]) { round(c, x, 18, 16, 72, 6, "#46606b"); for (let i = 0; i < 5; i++) box(c, x, 20 + ((i * 15 + f * 7.5) % 70), 16, 5, "#9fb9c4"); }
  round(c, 20, 20, 60, 72, 14, O); round(c, 25, 25, 50, 62, 10, d); round(c, 25, 25, 50, 54, 10, m); round(c, 30, 29, 40, 9, 5, l);
  const w = kind === 2 ? 26 : kind === 1 ? 12 : 18;
  round(c, 50 - w / 2 - 4, -2, w + 8, 54, 7, O); round(c, 50 - w / 2, 2, w, 48, 4, l); round(c, 50 - w / 2 - 3, 1, w + 6, 12, 4, "#fff");
  disc(c, 50, 56, 22, O); disc(c, 50, 56, 17.5, l); disc(c, 50, 58, 13, m);
  if (kind === 2) round(c, 30, 80, 40, 7, 3, "#fff");
}
export function sprite(color: number, dir: number, frame: number, kind: number, size: number) {
  const key = [color, dir, frame, kind, size].join();
  if (sprites[key]) return sprites[key];
  const e = canvas(size), c = e.getContext("2d")!, u = size / 2;
  c.translate(u, u); c.rotate((dir * Math.PI) / 2); c.translate(-u, -u); c.scale(size / 108, size / 108); c.translate(4, 4);
  paintTank(c, PAINT[color], frame, kind);
  return (sprites[key] = e);
}
const PUP: Record<PupKind, string> = { star: "#ff9d00", shield: "#1b87f5", walls: "#6b7f8a", freeze: "#19b7d6", bomb: "#e23b3b", life: "#23a559" };
const SHADE = "rgba(4,30,38,.38)";
interface Bit { x: number; y: number; vx: number; vy: number; t: number; m: number; z: number; c: string; g: boolean; f: boolean }

export class View {
  cells: Uint8Array = new Uint8Array(0); N = 0; cx = 0; cy = 0;
  private s = 0; private ctx: C2; private ground = canvas(1); private trees = canvas(1); private bits: Bit[] = []; private shake = 0; private fresh = true;
  /** wide, high: tiles on screen. calm: the phone asked for less movement. */
  constructor(private cv: HTMLCanvasElement, public wide: number, public high: number, private calm: boolean) { this.ctx = cv.getContext("2d")!; }
  setMap(N: number, cells: Uint8Array) { this.N = N; this.cells = cells; this.bits = []; this.fresh = true; if (this.s) this.layers(); }
  fit(cssWidth: number) {
    const s = Math.max(6, Math.round((cssWidth * Math.min(devicePixelRatio || 1, 2.5)) / (this.wide * 2)));
    if (s === this.s) return;
    this.s = s; this.cv.width = this.wide * 2 * s; this.cv.height = this.high * 2 * s;
    if (this.N) this.layers();
  }
  private layers() {
    const { N, s } = this;
    this.ground = canvas(N * s); this.trees = canvas(N * s); this.paint(0, 0, N - 1, N - 1);
    const c = this.trees.getContext("2d")!;
    for (const top of [false, true]) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (this.cells[y * N + x] === TREES) {
      const h = hash(x, y);
      if (!top) disc(c, (x + 0.5) * s, (y + 0.55) * s, s * 0.74, "#0d6b45");
      else { disc(c, (x + 0.5) * s, (y + 0.34) * s, s * 0.62, "#22b866"); disc(c, (x + 0.36 + h * 0.2) * s, (y + 0.18) * s, s * 0.3, "#6df09a"); }
    }
  }
  private at(x: number, y: number) { return x < 0 || y < 0 || x >= this.N || y >= this.N ? -1 : this.cells[y * this.N + x]; }
  setCell(x: number, y: number, v: number) { this.cells[y * this.N + x] = v; if (this.s) this.paint(x, y, x, y); }
  private paint(x0: number, y0: number, x1: number, y1: number) {
    const { s, N } = this, c = this.ground.getContext("2d")!, X0 = Math.max(0, x0 - 2), Y0 = Math.max(0, y0 - 2), X1 = Math.min(N - 1, x1 + 2), Y1 = Math.min(N - 1, y1 + 2);
    const all = (fn: (x: number, y: number, k: number) => void) => { for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) fn(x, y, this.at(x, y)); };
    c.save(); c.beginPath(); c.rect((x0 - 1) * s, (y0 - 1) * s, (x1 - x0 + 3) * s, (y1 - y0 + 3) * s); c.clip();
    all((x, y, k) => {
      box(c, x * s, y * s, s, s, ((x >> 1) + (y >> 1)) % 2 ? "#176576" : "#13596a");
      if (!(x & 1) && !(y & 1) && hash(x, y) > 0.86) box(c, (x + 0.7) * s, (y + 0.8) * s, 0.6 * s, 0.12 * s, "#23808f");
      if (k === WATER) {
        box(c, x * s, y * s, s, s, "#1aa7f2");
        if (this.at(x, y - 1) !== WATER) box(c, x * s, y * s, s, s * 0.3, "#0b6fb0");
        if (this.at(x - 1, y) !== WATER) box(c, x * s, y * s, s * 0.12, s, "#0b6fb0");
        if ((x + y * 3) % 5 === 0) round(c, (x + 0.15) * s, (y + 0.5) * s, s * 0.6, s * 0.13, s * 0.06, "#8fe0ff");
      }
      if (k === ICE) { box(c, x * s, y * s, s, s, "#b8f1fb"); c.fillStyle = "#fff"; c.beginPath(); c.moveTo((x + 0.1) * s, (y + 0.7) * s); c.lineTo((x + 0.7) * s, (y + 0.1) * s); c.lineTo((x + 0.9) * s, (y + 0.1) * s); c.lineTo((x + 0.1) * s, (y + 0.9) * s); c.fill(); }
    });
    all((x, y, k) => { if (k === BRICK || k === STEEL) box(c, x * s, (y + 0.7) * s, s, s * 0.75, SHADE); });
    all((x, y, k) => {
      if (k !== BRICK && k !== STEEL) return;
      const h = 0.3 * s, X = x * s, Y = y * s - h, b = k === BRICK;
      if (this.at(x, y + 1) !== k) box(c, X, Y + s, s, h, b ? "#a5331f" : "#5d7f92");
      box(c, X, Y, s, s, b ? "#ff6f4d" : "#d5e9f2");
      if (b) { box(c, X, Y + s - 0.1 * s, s, 0.1 * s, "#d64a2d"); box(c, X + (((y % 2 ? 0.5 : 0) + 0.42) % 1) * s, Y, 0.1 * s, s, "#d64a2d"); box(c, X, Y, s, 0.12 * s, "#ffa385"); }
      else { box(c, X, Y, s, 0.14 * s, "#fff"); box(c, X + 0.88 * s, Y, 0.12 * s, s, "#a9c6d4"); box(c, X, Y + 0.88 * s, s, 0.12 * s, "#a9c6d4"); disc(c, X + s / 2, Y + s / 2, s * 0.16, "#8eb0c0"); }
    });
    c.restore();
  }
  effect(e: GameEvent, x: number, y: number, mine: boolean) {
    const add = (n: number, v: number, m: number, z: number, c: string, g = false, f = false, j = 0.2) => { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, q = 1 + Math.random() * Math.max(0, v - 1); this.bits.push({ x: x + (Math.random() * 2 - 1) * j, y: y + (Math.random() * 2 - 1) * j, vx: Math.cos(a) * q, vy: Math.sin(a) * q, t: 0, m: m * (0.5 + Math.random() * 0.5), z, c, g, f }); } };
    if (e.k === "boom") { add(3, 2, 0.5, 2.4, "#ffb020", true, false, 0.4); add(12, 11, 0.7, 0.5, PAINT[e.c ?? 6][0]); add(6, 8, 0.6, 0.4, "#ffd76a"); this.shake = Math.max(this.shake, mine ? 0.55 : 0.28); }
    if (e.k === "base") { add(8, 5, 1, 3.3, "#ff8a1f", true, false, 1); add(30, 15, 1.1, 0.6, "#ffd76a"); this.shake = 1; }
    if (e.k === "brick") add(4, 5, 0.4, 0.3, "#ff7d52");
    if (e.k === "crack" || e.k === "tick") add(1, 0.2, 0.2, 0.9, "#ffd76a", true, true);
    if (e.k === "ping" || e.k === "clank") add(5, 8, 0.25, 0.22, "#ffffff");
    if (e.k === "shot") add(1, 0.1, 0.12, 0.8, "#ffe28a", true, true);
    if (e.k === "spawn") add(8, 4, 0.4, 0.3, PAINT[e.c ?? 6][1]);
    if (e.k === "get") add(12, 7, 0.6, 0.3, "#ffe28a");
    if (this.bits.length > 240) this.bits.splice(0, this.bits.length - 240);
  }
  draw(v: Shown, dt: number) {
    const { s, N, ctx: c } = this;
    if (!s || !N) return;
    const mx = Math.max(0, N - this.wide * 2), my = Math.max(0, N - this.high * 2), k = this.fresh ? 1 : 1 - Math.exp(-dt * 9), T = v.time;
    const tx = v.focus ? v.focus.x - this.wide : mx / 2, ty = v.focus ? v.focus.y - this.high : my / 2;
    this.fresh = false;
    this.cx += (Math.max(0, Math.min(mx, tx)) - this.cx) * k; this.cy += (Math.max(0, Math.min(my, ty)) - this.cy) * k;
    this.shake = this.calm ? 0 : Math.max(0, this.shake - dt * 1.8);
    const q = this.shake * this.shake * s * 0.5, r = () => (Math.random() * 2 - 1) * q;
    c.setTransform(1, 0, 0, 1, 0, 0); box(c, 0, 0, this.cv.width, this.cv.height, "#082d37");
    c.setTransform(1, 0, 0, 1, -Math.round(this.cx * s + r()), -Math.round(this.cy * s + r()));
    c.drawImage(this.ground, 0, 0);
    for (const b of v.bases) {
      const jolt = b.up && b.safe > 5.75 && !this.calm ? (Math.random() * 2 - 1) * 0.12 : 0, X = (b.x + jolt) * s, Y = b.y * s, p = PAINT[b.color];
      disc(c, X, Y + 0.25 * s, s * 0.95, SHADE);
      if (!b.up) { disc(c, X, Y, s * 0.8, "#2b3b42"); disc(c, X - 0.2 * s, Y - 0.1 * s, s * 0.4, "#4d626b"); continue; }
      disc(c, X, Y, s * 0.95, "#0a2029"); disc(c, X, Y, s * 0.84, p[2]); disc(c, X, Y - 0.1 * s, s * 0.76, p[0]); disc(c, X, Y - 0.1 * s, s * 0.5, "#0a2029"); disc(c, X, Y - 0.12 * s, s * 0.4, p[1]);
      for (let i = 0; i < 3; i++) { const a = -2.6 + i * 1.04; disc(c, X + Math.cos(a) * s * 0.64, Y - 0.1 * s + Math.sin(a) * s * 0.64, s * 0.13, i < b.hp ? "#fff" : "#0a2029"); }
      if (b.safe > 0 && (b.safe > 1.2 || ((b.safe * 8) | 0) % 2)) { c.strokeStyle = "#fff"; c.lineWidth = s * 0.13; c.beginPath(); c.arc(X, Y, s * 1.2, 0, 7); c.stroke(); }
    }
    for (const p of v.pups) {
      if (((p.t * 6) | 0) % 2 && p.t < 4) continue;
      const X = p.x * s, Y = (p.y + (this.calm ? 0 : Math.sin(T * 4) * 0.12)) * s;
      disc(c, X, (p.y + 0.8) * s, s * 0.5, SHADE); disc(c, X, Y, s * 0.92, "#fff"); disc(c, X, Y, s * 0.76, PUP[p.k]); icon(c, p.k, X, Y, s * 0.5, "#fff");
    }
    const size = Math.round(s * 2.16);
    for (const t of v.tanks) {
      if (!t.seen) continue;
      const X = t.x * s, Y = t.y * s;
      disc(c, X, Y + 0.26 * s, s * 0.95, SHADE);
      c.drawImage(sprite(t.color, t.dir, ((t.odo * 2) | 0) % 2, t.kind, size), X - size / 2, Y - size / 2);
      if (t.frozen) { c.globalAlpha = 0.5; disc(c, X, Y, s, "#a8f0ff"); c.globalAlpha = 1; }
      if (t.shield > 0 && (t.shield > 1.2 || ((t.shield * 10) | 0) % 2)) { c.strokeStyle = "#fff"; c.lineWidth = s * 0.13; c.beginPath(); c.arc(X, Y, s * (1.25 + Math.sin(T * 14) * 0.05), 0, 7); c.stroke(); }
    }
    for (const b of v.shells) {
      const X = b.x * s, Y = b.y * s;
      c.globalCompositeOperation = "lighter"; c.drawImage(glow("#ffb020"), X - 1.1 * s, Y - 1.1 * s, 2.2 * s, 2.2 * s); c.globalCompositeOperation = "source-over";
      for (let i = 3; i; i--) disc(c, X - DX[b.d] * i * 0.3 * s, Y - DY[b.d] * i * 0.3 * s, s * (0.24 - i * 0.045), "#ff9d2e");
      disc(c, X, Y, s * 0.26, "#fffbe0");
    }
    c.drawImage(this.trees, 0, 0);
    for (const t of v.tanks) {
      if (!t.seen) continue;
      const X = t.x * s, top = (t.y - 1.4) * s;
      if (t.mate) { disc(c, X, top, s * 0.34, "#0a2029"); disc(c, X, top, s * 0.24, "#fff"); }
      if (!t.mine) continue;
      if (this.at(Math.floor(t.x), Math.floor(t.y)) === TREES) { c.globalAlpha = 0.45; c.drawImage(sprite(t.color, t.dir, 0, t.kind, size), X - size / 2, t.y * s - size / 2); c.globalAlpha = 1; }
      const Y = top + (this.calm ? 0 : Math.sin(T * 5.5) * s * 0.12), z = s * 0.42;
      c.fillStyle = "#fff"; c.strokeStyle = "#0a2029"; c.lineWidth = s * 0.12; c.beginPath(); c.moveTo(X - z, Y - z); c.lineTo(X + z, Y - z); c.lineTo(X, Y); c.closePath(); c.stroke(); c.fill();
      for (let i = 0; i < t.star; i++) icon(c, "star", X + (i - (t.star - 1) / 2) * s * 0.62, (t.y + 1.3) * s, s * 0.3, "#ffd12e");
    }
    for (const b of this.bits) {
      b.t += dt; b.x += b.vx * dt; b.y += b.vy * dt; b.vx *= 1 - 3 * dt; b.vy *= 1 - 3 * dt;
      const a = 1 - b.t / b.m;
      if (a <= 0) continue;
      if (b.g) { c.globalCompositeOperation = "lighter"; c.globalAlpha = a; const z = b.z * s * (b.f ? 1 : 1.6 - a * 0.6); c.drawImage(glow(b.c), b.x * s - z, b.y * s - z, z * 2, z * 2); c.globalAlpha = 1; c.globalCompositeOperation = "source-over"; }
      else disc(c, b.x * s, b.y * s, Math.max(0.5, b.z * s * 0.5 * a), b.c);
    }
    this.bits = this.bits.filter((b) => b.t < b.m);
  }
  /** The small map beside the follow camera. */
  mini(cv: HTMLCanvasElement, v: Shown, ping: (id: number) => boolean) {
    const c = cv.getContext("2d")!, k = 2, COL: Record<number, string> = { [OPEN]: "#082d37", [BRICK]: "#c9654a", [STEEL]: "#c5d0d8", [WATER]: "#2f8fe0", [TREES]: "#2f8f4e", [ICE]: "#a9dfe8" };
    if (cv.width !== this.N * k) cv.width = cv.height = this.N * k;
    for (let y = 0; y < this.N; y++) for (let x = 0; x < this.N; x++) box(c, x * k, y * k, k, k, COL[this.cells[y * this.N + x]]);
    for (const b of v.bases) if (b.up) { box(c, b.x * k - 3, b.y * k - 3, 6, 6, "#fff"); box(c, b.x * k - 2, b.y * k - 2, 4, 4, PAINT[b.color][0]); }
    for (const t of v.tanks) if (t.seen && (t.mine || t.mate || ping(t.id))) { box(c, t.x * k - 3, t.y * k - 3, 6, 6, t.mine ? "#fff" : "#000"); box(c, t.x * k - 2, t.y * k - 2, 4, 4, PAINT[t.color][0]); }
    c.strokeStyle = "#fff"; c.lineWidth = 1; c.strokeRect(this.cx * k + 0.5, this.cy * k + 0.5, this.wide * 2 * k - 1, this.high * 2 * k - 1);
  }
}
