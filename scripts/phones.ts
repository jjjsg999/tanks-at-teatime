/* Pretend phones for the online checks. Each one runs the game's real phone code over a real WebSocket. */
import WebSocket from "ws";
import { think } from "../src/game/bots";
import { Match } from "../src/client/match";
import { TICK_MS, type FromRoom, type Options, type ToRoom } from "../src/net/protocol";

export class Phone {
  ws!: WebSocket; id = 0; token = ""; code = ""; host = 0; phase = "room"; members: { id: number; name: string }[] = []; match: Match | null = null; ends: Extract<FromRoom, { k: "end" }>[] = []; no: string[] = []; sent = 0; snaps = 0; gaps: number[] = []; jumps: number[] = []; closed: string | null = null; matches = 0;
  /** "play" steers like a person, "hold" just holds fire, "still" does nothing. */
  style: "play" | "hold" | "still" = "play"; shots = 0;
  private timer: ReturnType<typeof setInterval>; private lastSnap = 0; private owed = 0; private then = performance.now(); private brain = -1; private thumb = -1; private slow = 0; private beat = 0; /** taps Fire about five times a second instead of holding it, which sends the most messages */ taps = false;
  constructor(private url: string, public name: string, public color: number, public lag = 0) { this.timer = setInterval(() => this.tick(), 1000 / 60); }
  private late(fn: () => void) { if (this.lag) setTimeout(fn, this.lag / 2); else fn(); }
  join(code: string): Promise<this> {
    this.code = code; this.closed = null;
    return new Promise((done, fail) => {
      const ws = (this.ws = new WebSocket(`${this.url.replace("http", "ws")}/api/rooms/${code}/ws`));
      ws.on("open", () => this.send({ k: "hi", name: this.name, color: this.color, ...(this.token ? { token: this.token } : {}) }));
      ws.on("message", (d) => this.late(() => { this.hear(JSON.parse(String(d))); if (this.id) done(this); else if (this.no.length) fail(new Error(this.no.at(-1))); }));
      ws.on("close", (_c, why) => { if (ws === this.ws) this.closed = String(why) || "closed"; });
      ws.on("error", fail);
    });
  }
  send(m: ToRoom) { this.sent++; this.late(() => { if (this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); }); }
  raw(t: string) { this.sent++; if (this.ws.readyState === 1) this.ws.send(t); }
  options(o: Partial<Options>) { this.send({ k: "opt", o }); }
  private hear(m: FromRoom) {
    if (m.k === "you") { this.id = m.id; this.token = m.token; }
    if (m.k === "room") { this.host = m.host; this.phase = m.phase; this.members = m.members; }
    if (m.k === "no") this.no.push(m.why);
    if (m.k === "go") { this.match = new Match(m.setup, m.cells, m.tank, (x) => this.send(x), () => performance.now()); this.match.onEvent = () => {}; this.lastSnap = 0; this.matches++; }
    if (m.k === "end") { this.ends.push(m); }
    if (m.k === "s" && this.match) {
      const now = performance.now(); if (this.lastSnap) this.gaps.push(now - this.lastSnap); this.lastSnap = now; this.snaps++;
      this.shots += m.e.filter((e) => e.k === "shot" && e.id === this.match!.me).length;
      this.match.correction = 0; this.match.receive(m); if (this.match.correction > 0) this.jumps.push(this.match.correction);
    }
  }
  private tick() {
    const now = performance.now(); this.owed = Math.min(this.owed + now - this.then, 200); this.then = now;
    if (!this.match || this.phase !== "play") return;
    while (this.owed >= TICK_MS) {
      this.owed -= TICK_MS;
      const m = this.match, t = m.tank, g = m.g;
      let fire = this.style === "hold";
      if (this.style === "play" && t.up && g.wait <= 0) {
        t.want = this.brain; think(g, t); this.brain = t.want; fire = t.fire;
        // A thumb takes about a tenth of a second to follow the thought.
        if (this.brain === this.thumb) this.slow = 0; else if (++this.slow > 2) { this.thumb = this.brain; this.slow = 0; }
        if (this.taps) fire = this.beat++ % 6 < 3;
      } else if (this.style !== "play") this.thumb = -1;
      m.step(this.thumb < 0 ? -1 : (this.thumb - m.side + 4) % 4, fire);
      m.show(TICK_MS / 1000);
    }
  }
  leave() { clearInterval(this.timer); try { this.send({ k: "bye" }); } catch { /* gone */ } setTimeout(() => this.ws.close(), 200); }
  cut() { this.ws.terminate(); }
  stop() { clearInterval(this.timer); this.ws.terminate(); }
}
let address = 0;
export async function openRoom(url: string, from = `test-${address++}`): Promise<{ code?: string; error?: string; status: number }> { const r = await fetch(`${url}/api/rooms`, { method: "POST", headers: { "x-test-address": from } }); return { ...((await r.json()) as object), status: r.status }; }
export async function party(url: string, count: number, lag = 0): Promise<Phone[]> {
  const { code } = await openRoom(url), list: Phone[] = [];
  for (let i = 0; i < count; i++) list.push(await new Phone(url, `P${i + 1}`, i, lag).join(code!));
  return list;
}
