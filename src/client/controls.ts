/* Turns thumbs (or arrow keys) into a direction and a fire state. */
export type Steering = "dpad" | "stick";
export class Controls {
  dir = -1; private held = false; private until = 0; private pid: number | null = null; private ox = 0; private oy = 0; private keys: string[] = [];
  steered = 0; fired = 0;
  constructor(private el: { pad: HTMLElement; cross: HTMLElement; ring: HTMLElement; fire: HTMLElement }, private kind: () => Steering) {
    const { pad, fire } = el;
    pad.addEventListener("pointerdown", (e) => { if (this.pid !== null) return; e.preventDefault(); this.pid = e.pointerId; try { pad.setPointerCapture(e.pointerId); } catch { /* gone */ } this.ox = e.clientX; this.oy = e.clientY; this.thumb(e); });
    pad.addEventListener("pointermove", (e) => { if (e.pointerId === this.pid) this.thumb(e); });
    for (const k of ["pointerup", "pointercancel", "lostpointercapture"] as const) pad.addEventListener(k, (e) => { if (e.pointerId === this.pid) { this.pid = null; this.steer(-1); this.rest(); } });
    fire.addEventListener("pointerdown", (e) => { e.preventDefault(); try { fire.setPointerCapture(e.pointerId); } catch { /* gone */ } this.hold(true); });
    for (const k of ["pointerup", "pointercancel", "lostpointercapture"] as const) fire.addEventListener(k, () => this.hold(false));
    const KEY: Record<string, number> = { ArrowUp: 0, KeyW: 0, ArrowRight: 1, KeyD: 1, ArrowDown: 2, KeyS: 2, ArrowLeft: 3, KeyA: 3 };
    addEventListener("keydown", (e) => { if ((e.target as HTMLElement).tagName === "INPUT" || !this.live) return; if (e.code in KEY) { e.preventDefault(); if (!this.keys.includes(e.code)) this.keys.unshift(e.code); this.steer(KEY[this.keys[0]]); } if (e.code === "Space") { e.preventDefault(); if (!e.repeat) this.hold(true); } });
    addEventListener("keyup", (e) => { if (e.code in KEY) { this.keys = this.keys.filter((k) => k !== e.code); this.steer(this.keys.length ? KEY[this.keys[0]] : -1); } if (e.code === "Space") this.hold(false); });
  }
  live = false;
  /** A quick tap counts for a tenth of a second, so it is never lost between ticks. */
  get fire() { return this.held || performance.now() < this.until; }
  release() { this.keys = []; this.pid = null; this.held = false; this.until = 0; this.steer(-1); this.el.fire.classList.remove("on"); this.rest(); }
  rest() { const { ring, pad } = this.el; ring.style.left = "88px"; ring.style.top = pad.clientHeight / 2 + "px"; ring.style.opacity = ".6"; (ring.firstElementChild as HTMLElement).style.transform = ""; }
  private hold(on: boolean) { if (on) { this.until = performance.now() + 110; this.fired++; } this.held = on; this.el.fire.classList.toggle("on", on); }
  private steer(d: number) { if (d === this.dir) return; this.dir = d; if (d >= 0) this.steered++; this.el.cross.querySelectorAll<SVGElement>("[data-d]").forEach((a) => a.classList.toggle("on", Number(a.dataset.d) === d)); }
  /** Four directions with a little stickiness, so a thumb near a diagonal doesn't flicker. */
  private four(x: number, y: number, dead: number) { if (Math.sqrt(x * x + y * y) < dead) return -1; const keep = this.dir < 0 ? 1 : this.dir & 1 ? 0.78 : 1.28; return Math.abs(x) > Math.abs(y) * keep ? (x > 0 ? 1 : 3) : y > 0 ? 2 : 0; }
  private thumb(e: PointerEvent) {
    const { pad, cross, ring } = this.el;
    if (this.kind() === "dpad") { const q = cross.getBoundingClientRect(); this.steer(this.four(e.clientX - q.left - q.width / 2, e.clientY - q.top - q.height / 2, 10)); return; }
    let x = e.clientX - this.ox, y = e.clientY - this.oy;
    const r = pad.getBoundingClientRect(), d = Math.sqrt(x * x + y * y), m = 46;
    if (d > m) { this.ox += x * (1 - m / d); this.oy += y * (1 - m / d); x *= m / d; y *= m / d; }
    ring.style.left = this.ox - r.left + "px"; ring.style.top = this.oy - r.top + "px"; ring.style.opacity = "1"; (ring.firstElementChild as HTMLElement).style.transform = `translate(${x}px,${y}px)`;
    this.steer(this.four(x, y, 12));
  }
}
