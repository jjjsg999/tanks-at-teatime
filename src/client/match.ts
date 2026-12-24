import { DT, DX, DY, RELOAD, SHELLS, dist, drive, solid, type Game, type GameEvent, type Setup, type Tank } from "../game/rules";
import { TICK_MS, mirror, unpack, type Snap, type ToRoom } from "../net/protocol";
import type { Shown } from "./draw";

/* The phone's side of a match. The room decides everything; this makes it feel instant:
   - your own tank moves at once and is eased back if the room disagrees
   - everyone else is shown a moment in the past, moving smoothly between the room's updates */
export class Match {
  g: Game; readonly side: number; readonly turn: number; tick = 0;
  /** Called when a wall changes, in this phone's turned view. */
  onCell: (x: number, y: number, v: number) => void = () => {};
  onEvent: (e: GameEvent, x: number, y: number, mine: boolean) => void = () => {};
  private snaps: Snap[] = []; private arrivals: number[] = []; private base = 0; private delay = 3; private history: number[] = []; private sent = { d: -1, f: 0, at: -99, n: 0 };
  private ex = 0; private ey = 0; private queue: { n: number; e: GameEvent }[] = []; private mute = 0; private muteAt = 0; private ready = 0; private odo: number[] = []; private last: { x: number; y: number }[] = []; private birth = new Map<number, { x: number; y: number }>();
  correction = 0;
  constructor(setup: Setup, cells: string, readonly me: number, private send: (m: ToRoom) => void, private now: () => number) {
    this.g = mirror(setup, cells);
    this.side = this.g.tanks[me].side; this.turn = (4 - this.side) % 4;
  }
  get tank(): Tank { return this.g.tanks[this.me]; }
  /** Turns a point so this phone's base is at the bottom. */
  spin(x: number, y: number): [number, number] { for (let k = this.turn; k > 0; k--) [x, y] = [this.g.N - y, x]; return [x, y]; }
  /** Walls in the turned view. */
  cells(): Uint8Array { const { N, cell } = this.g, out = new Uint8Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const [a, b] = this.spin(x + 0.5, y + 0.5); out[Math.floor(b) * N + Math.floor(a)] = cell[y * N + x]; } return out; }

  /** One tick of this phone's own clock. screenDir is as the thumb sees it. */
  step(screenDir: number, fire: boolean) {
    const d = screenDir < 0 ? -1 : (screenDir + this.side) % 4, f = fire ? 1 : 0, t = this.tank, g = this.g;
    this.tick++;
    this.history[this.tick % 256] = d;
    if (d !== this.sent.d || f !== this.sent.f || this.tick - this.sent.at >= 30) { this.sent = { d, f, at: this.tick, n: this.sent.n + 1 }; this.send({ k: "i", n: this.sent.n, c: this.tick, d, f }); }
    this.ready = Math.max(0, this.ready - DT);
    if (!t.up || g.wait > 0 || g.over) return;
    drive(g, t, d);
    const held = g.freeze > g.t && t.side !== g.freezeSide;
    if (fire && !held && this.ready <= 0 && t.reload <= 0.05 && t.live < SHELLS[t.star] && this.now() - this.muteAt > 150) { // flash and bang now; the room's own shot follows
      this.ready = RELOAD[t.star]; this.mute++; this.muteAt = this.now();
      this.emit({ k: "shot", x: t.x + 1 + DX[t.dir] * 1.2, y: t.y + 1 + DY[t.dir] * 1.2, id: this.me });
    }
  }
  /** 0 when the gun is ready, 1 just after a shot. */
  get reloading() { const t = this.tank; return t.up ? Math.min(1, Math.max(this.ready, t.reload) / RELOAD[t.star]) : 0; }

  receive(s: Snap) {
    const at = this.now(), g = this.g, t = this.tank, was = { x: t.x, y: t.y, up: t.up };
    this.snaps.push(s); if (this.snaps.length > 30) this.snaps.shift();
    this.arrivals.push(at - s.n * TICK_MS); if (this.arrivals.length > 60) this.arrivals.shift();
    const low = Math.min(...this.arrivals), spread = Math.max(...this.arrivals.slice(-30)) - low;
    this.base = low; this.delay += (Math.max(2.5, Math.min(9, 2 + spread / TICK_MS)) - this.delay) * 0.08;
    unpack(g, s, this.me);
    for (const h of s.h) if (!this.birth.has(h[0])) this.birth.set(h[0], { x: h[1], y: h[2] });
    if (this.birth.size > 60) { const live = new Set(this.snaps.flatMap((q) => q.h.map((h) => h[0]))); for (const id of this.birth.keys()) if (!live.has(id)) this.birth.delete(id); }
    for (let i = 0; i < s.c.length; i += 3) { const [x, y] = this.spin(s.c[i] + 0.5, s.c[i + 1] + 0.5); this.onCell(Math.floor(x), Math.floor(y), s.c[i + 2]); }
    // Replay the steering the room has not seen yet, on top of where it says the tank was.
    const v = s.t[this.me];
    t.x = v[0]; t.y = v[1]; t.dir = v[2];
    if (t.up && g.wait <= 0) for (let c = Math.max(s.a + 1, this.tick - 60); c <= this.tick; c++) if (c > 0) drive(g, t, this.history[c % 256] ?? -1);
    if (was.up && t.up) { this.ex += was.x - t.x; this.ey += was.y - t.y; this.correction = Math.max(Math.abs(was.x - t.x), Math.abs(was.y - t.y)); if (Math.abs(this.ex) + Math.abs(this.ey) > 3) this.ex = this.ey = 0; } else this.ex = this.ey = 0;
    for (const e of s.e) {
      if (e.k === "shot" && e.id === this.me && this.mute > 0) { this.mute--; continue; }
      if (e.id === this.me || e.by === this.me || e.k === "sudden") this.emit(e); else this.queue.push({ n: s.n, e });
    }
    if (at - this.muteAt > 700) this.mute = 0;
  }
  private emit(e: GameEvent) { const [x, y] = this.spin(e.x, e.y); this.onEvent(e, x, y, e.id === this.me || e.by === this.me); }

  /** What to draw right now. */
  show(dt: number): Shown {
    const g = this.g, present = (this.now() - this.base) / TICK_MS, past = present - this.delay, k = Math.exp(-dt * 12), me = this.tank;
    this.ex *= k; this.ey *= k;
    while (this.queue.length && this.queue[0].n <= past) this.emit(this.queue.shift()!.e);
    let i = this.snaps.length - 1;
    while (i > 0 && this.snaps[i].n > past) i--;
    const a = this.snaps[i], b = this.snaps[i + 1] ?? a, w = a && b !== a ? Math.max(0, Math.min(1, (past - a.n) / (b.n - a.n))) : 0, frozen = g.freeze > g.t;
    const spun = (x: number, y: number, d: number) => { const [X, Y] = this.spin(x, y); return { x: X, y: Y, dir: (d + this.turn) % 4 }; };
    const tanks = g.tanks.map((t, n) => {
      let x = t.x, y = t.y, d = t.dir, seen = t.up;
      if (n === this.me) { x += this.ex; y += this.ey; }
      else if (a) { const p = a.t[n], q = b.t[n], jump = Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) > 2.5; x = jump ? p[0] : p[0] + (q[0] - p[0]) * w; y = jump ? p[1] : p[1] + (q[1] - p[1]) * w; d = w > 0.5 && !jump ? q[2] : p[2]; seen = !!(p[3] & 1); }
      const from = (this.last[n] ??= { x, y }), gone = dist(from, { x, y }); this.odo[n] = (this.odo[n] ?? 0) + (gone < 2 ? gone : 0); this.last[n] = { x, y };
      return { id: n, ...spun(x + 1, y + 1, d), color: t.color, kind: t.kind, star: t.star, shield: t.shield, odo: this.odo[n], mate: n !== this.me && t.side === this.side, mine: n === this.me, frozen: frozen && t.side !== g.freezeSide, seen };
    });
    const shells: Shown["shells"] = [], newest = this.snaps[this.snaps.length - 1];
    const put = (h: number[], late: number) => {
      const [id, x, y, d, v] = h; let far = v * DT * late;
      for (let s = 0.5; s < far; s += 0.5) if (solid(g, Math.floor(x + DX[d] * s), Math.floor(y + DY[d] * s))) { far = s; break; }
      const X = x + DX[d] * far, Y = y + DY[d] * far, from = this.birth.get(id);
      if (from && (X - from.x) * DX[d] + (Y - from.y) * DY[d] < -0.6) return;
      const q = spun(X, Y, d); shells.push({ x: q.x, y: q.y, d: q.dir });
    };
    if (newest) for (const h of newest.h) if (h[5] === this.me) put(h, Math.max(0, Math.min(4, present - newest.n)));
    if (a) for (const h of a.h) if (h[5] !== this.me) put(h, Math.max(0, Math.min(3, past - a.n)));
    const watch = me.out ? tanks.find((t) => t.seen) ?? tanks[this.me] : tanks[this.me];
    return {
      N: g.N, time: this.now() / 1000, me: this.me, focus: { x: watch.x, y: watch.y }, tanks, shells,
      pups: g.pups.map((p) => { const [x, y] = this.spin(p.x + 1, p.y + 1); return { x, y, k: p.k, t: p.t }; }),
      bases: g.bases.map((q) => { const [x, y] = this.spin(q.x + 1, q.y + 1); return { x, y, color: g.tanks.find((t) => t.side === q.side)!.color, hp: q.hp, up: q.up, safe: q.safe }; }),
    };
  }
}
