import { BRICK, STEEL, WATER } from "./maps";
import { DT, DX, DY, baseOf, dist, hiddenAt, rnd, skillOf, type Game, type Tank } from "./rules";

/** Cost of entering each half-tile position. 99 means never. */
function costs(g: Game): Uint8Array {
  if (g.costVersion === g.version) return g.cost;
  const { N, cost } = g;
  g.costVersion = g.version;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let c = 1;
    if (x > N - 2 || y > N - 2) c = 99;
    else for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const v = g.cell[(y + j) * N + x + i]; if (v === STEEL || v === WATER) c = 99; else if (v === BRICK && c < 99) c += 2; }
    if (c < 99 && g.bases.some((b) => Math.abs(b.x - x) < 2 && Math.abs(b.y - y) < 2)) c = 99;
    cost[y * N + x] = c;
  }
  return cost;
}
/** Fills the tank's field with the cheapest way to the target from everywhere. */
export function route(g: Game, t: Tank, tx: number, ty: number): Uint16Array {
  const { N } = g, C = costs(g), F = t.brain.field?.length === N * N ? t.brain.field : (t.brain.field = new Uint16Array(N * N));
  F.fill(9999);
  const queue: number[][] = Array.from({ length: 10 }, () => []);
  let left = 1;
  F[ty * N + tx] = 0; queue[0].push(ty * N + tx);
  for (let d = 0; left > 0 && d < 4000; d++) {
    const bucket = queue[d % 10];
    while (bucket.length) {
      const i = bucket.pop()!; left--;
      if (F[i] !== d) continue;
      const x = i % N, y = (i / N) | 0, c = C[i] > 50 ? 1 : C[i];
      for (let k = 0; k < 4; k++) {
        const a = x + DX[k], b = y + DY[k];
        if (a < 0 || b < 0 || a > N - 2 || b > N - 2) continue;
        const j = b * N + a, near = Math.abs(a - tx) < 2 && Math.abs(b - ty) < 2;
        if (C[j] > 50 && !near) continue;
        if (d + c < F[j]) { F[j] = d + c; queue[(d + c) % 10].push(j); left++; }
      }
    }
  }
  return F;
}
/** Trees hide a tank from the computer too, unless it is close. */
const unseen = (g: Game, o: Tank, t: Tank) => hiddenAt(g, o.x, o.y) && dist(o, t) > 5;

function choose(g: Game, t: Tank): { x: number; y: number } {
  const foes = g.tanks.filter((o) => o.up && o.side !== t.side), b = t.brain;
  if (!(t.cpu && g.setup.mode === "coop")) { const p = g.pups.find((q) => dist(q, t) < 9); if (p) return p; }
  const targets = g.bases.filter((o) => o.up && o.side !== t.side);
  if (targets.length && (b.role < skillOf(g, t).raid || !foes.length)) return targets[Math.floor(b.taste * targets.length)];
  const own = baseOf(g, t.side), from = own?.up && b.role > 0.7 ? own : t;
  foes.sort((p, q) => dist(p, from) - dist(q, from));
  return foes[b.taste > 0.65 && foes.length > 1 ? 1 : 0] ?? { x: g.m * 2, y: g.m * 2 };
}
/** Direction and distance of the nearest target in a straight line, or [-1]. */
function aim(g: Game, t: Tank): [number, number] {
  let best = -1, reach = 99;
  const cx = t.x + 1, cy = t.y + 1;
  const look = (o: { x: number; y: number }) => {
    const dx = o.x + 1 - cx, dy = o.y + 1 - cy, d = Math.abs(dx) < 0.9 ? (dy < 0 ? 0 : 2) : Math.abs(dy) < 0.9 ? (dx > 0 ? 1 : 3) : -1, L = Math.abs(dx) + Math.abs(dy);
    if (d < 0 || L >= reach || L > 18) return;
    let bricks = 0;
    for (let s = 1.2; s < L - 1; s++) {
      const x = Math.floor(cx - 0.3 + DX[d] * s), y = Math.floor(cy - 0.3 + DY[d] * s);
      if (x < 0 || y < 0 || x >= g.N || y >= g.N) break;
      const c = g.cell[y * g.N + x];
      if ((c === STEEL && t.star < 3) || (c === BRICK && ++bricks > 2)) return;
    }
    reach = L; best = d;
  };
  for (const o of g.tanks) if (o.up && o.side !== t.side && o.shield <= 0.3 && !unseen(g, o, t)) look(o);
  for (const o of g.bases) if (o.up && o.side !== t.side && o.safe <= 0.5) look(o);
  return [best, reach];
}
/** Decides steering and fire for one tick. */
export function think(g: Game, t: Tank) {
  const b = t.brain;
  t.fire = false;
  if ((b.think -= DT) <= 0) {
    b.think = rnd(g, 0.8, 0.45);
    const o = choose(g, t), clamp = (v: number) => Math.max(0, Math.min(g.N - 2, Math.round(v)));
    route(g, t, clamp(o.x), clamp(o.y));
  }
  const [d, reach] = aim(g, t);
  if (d >= 0) {
    if (b.see !== d) { b.seen = 0; b.lag = rnd(g, ...skillOf(g, t).lag); } else b.seen += DT;
    b.see = d;
    if (b.seen > b.lag) { t.want = t.dir === d && reach < 5 ? -1 : d; t.fire = t.dir === d; return; }
  } else b.see = -1;
  if ((b.wander -= DT) > 0) { t.fire = true; return; }
  const rx = Math.round(t.x), ry = Math.round(t.y), C = costs(g), in_ = (x: number, y: number) => x >= 0 && y >= 0 && x <= g.N - 2 && y <= g.N - 2;
  if (t.want < 0 || (Math.abs(t.x - rx) < 0.12 && Math.abs(t.y - ry) < 0.12)) {
    let pick = -1, low = 9999;
    if (b.field) for (let k = 0; k < 4; k++) {
      const x = rx + DX[k], y = ry + DY[k];
      if (!in_(x, y)) continue;
      const c = C[y * g.N + x];
      if (c > 50) continue;
      const q = b.field[y * g.N + x] + c + (k === t.want ? -0.5 : 0);
      if (q < low) { low = q; pick = k; }
    }
    t.want = pick;
  }
  if (t.want >= 0) {
    const x = rx + DX[t.want], y = ry + DY[t.want];
    if (in_(x, y) && C[y * g.N + x] > 1 && C[y * g.N + x] < 50) t.fire = true;
    b.stuck = t.moved ? 0 : b.stuck + DT;
    if (b.stuck > 1.1) { b.stuck = 0; b.wander = rnd(g, 0.7, 0.3); t.want = Math.floor(rnd(g, 4)); }
  }
}
