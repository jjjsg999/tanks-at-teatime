import { STAGES, lineUp, newGame, stageRule, step, type Game } from "../game/rules";
import { HOLD_SECONDS, MAX_PEOPLE, TICK_MS, cellsOf, cleanName, pack, type FromRoom, type Member, type Options, type Phase, type Row, type Table, type ToRoom, type Why } from "./protocol";

export interface Line { send(text: string): void; close(why: Why): void }
interface Person {
  id: number; token: string; name: string; color: number; ready: boolean; team: number; line: Line | null; left: number;
  tank: number; seq: number; next: number; d: number; f: boolean; allowance: number; seen: number; strikes: number;
  /** number in the group, or null */ m: number | null; /** tokens from phones that this person has moved on from */ was: string[];
}
export interface RoomHooks { code: string; now(): number; seed(): number; token(): string; /** solo play on one phone */ solo?: boolean; /** a group's own room, where people may have numbers */ ours?: boolean; /** the computer drives everyone, for the home page */ demo?: boolean; /** tells the owner how often to call advance */ pace?(playing: boolean): void; empty?(): void }

/** Messages a phone may send each second, and in one burst. */
export const RATE = 40, BURST = 80;
const IDLE_MS = 15 * 60_000;

/** A room: who is in it, what they chose, and the match being played. Knows nothing about sockets or screens. */
export class RoomCore {
  people: Person[] = [];
  host = 0;
  phase: Phase = "room";
  o: Options = { mode: "ffa", rule: "bases", big: false, stage: 0, fill: true };
  game: Game | null = null;
  received = 0;
  private lines = new Map<Line, Person>();
  private nextId = 1;
  private last = 0;
  private owed = 0;
  private linger = 0;
  private busyAt: number;
  private matches = 0;
  private closed = false;
  constructor(private hooks: RoomHooks) { this.busyAt = hooks.now(); }

  /** One raw message from a phone. Anything broken is ignored, and a phone that keeps sending rubbish is cut off. */
  receive(line: Line, raw: unknown) {
    this.received++;
    const now = this.hooks.now(), p = this.lines.get(line);
    if (p) {
      p.allowance = Math.min(BURST, p.allowance + ((now - p.seen) / 1000) * RATE); p.seen = now;
      if (p.allowance < 1) { if (++p.strikes > 200) this.drop(line, "fast"); return; }
      p.allowance--;
    }
    let m: ToRoom | null = null;
    if (typeof raw === "string" && raw.length <= 400) try { m = JSON.parse(raw); } catch { /* broken */ }
    if (!m || typeof m !== "object" || typeof m.k !== "string") { if (p) p.strikes += 5; return; }
    this.busyAt = now;
    if (m.k === "hi") { if (!p) this.enter(line, m); return; }
    if (!p) return;
    switch (m.k) {
      case "i":
        if (!Number.isInteger(m.n) || m.n <= p.seq || !Number.isInteger(m.c)) return;
        p.seq = m.n; p.next = m.c; p.d = [0, 1, 2, 3].includes(m.d) ? m.d : -1; p.f = m.f === 1;
        return;
      case "ping": if (Number.isFinite(m.t)) this.tell(p, { k: "pong", t: m.t }); return;
      case "bye": this.remove(p); return;
      case "name": p.name = cleanName(m.name); break;
      case "ready": p.ready = m.on === true; break;
      case "color":
        if (![0, 1, 2, 3, 4, 5].includes(m.c)) return;
        if (this.people.some((q) => q !== p && q.color === m.c)) { this.tell(p, { k: "no", why: "colour", c: m.c }); return; }
        p.color = m.c; break;
      case "team": if (this.people.filter((q) => q !== p && q.team === 1 - p.team).length < 2) p.team = 1 - p.team; break;
      case "opt": if (p.id !== this.host || this.phase === "play") return; this.choose(m.o); break;
      case "lobby": if (p.id !== this.host || this.phase !== "done") return; this.phase = "room"; for (const q of this.people) q.ready = false; break;
      case "start": if (p.id !== this.host || this.phase === "play") return; this.start(p); return;
      default: return;
    }
    this.share();
  }
  private choose(o: Partial<Options>) {
    if (!o || typeof o !== "object") return;
    if (o.mode && ["ffa", "duo", "coop"].includes(o.mode)) this.o.mode = o.mode;
    if (o.rule && ["bases", "last", "kills"].includes(o.rule)) this.o.rule = o.rule;
    if (typeof o.big === "boolean") this.o.big = o.big;
    if (typeof o.fill === "boolean") this.o.fill = o.fill;
    if (Number.isInteger(o.stage)) this.o.stage = Math.max(0, Math.min(STAGES - 1, o.stage!));
  }
  private enter(line: Line, m: Extract<ToRoom, { k: "hi" }>) {
    const now = this.hooks.now();
    let p = typeof m.token === "string" ? this.people.find((q) => q.token === m.token) : undefined;
    if (m.token && !p) { this.refuse(line, this.people.some((q) => q.was.includes(m.token!)) ? "old" : "gone"); return; }
    const number = this.hooks.ours && Number.isSafeInteger(m.m) && m.m! >= 0 ? m.m! : null, first = !this.people.length;
    if (!p && number !== null && (p = this.people.find((q) => q.m === number))) { // the same person, on another phone
      p.was = [...p.was.slice(-7), p.token]; p.token = this.hooks.token(); p.name = cleanName(m.name);
    }
    if (p) { // back to the same seat
      if (p.line) { this.lines.delete(p.line); p.line.close("old"); }
      p.line = line; p.left = 0; p.d = -1; p.f = false; p.seq = -1;
    } else {
      if (this.people.length >= MAX_PEOPLE) { this.refuse(line, "full"); return; }
      const wish = [0, 1, 2, 3, 4, 5].includes(m.color) ? m.color : 0, taken = this.people.some((q) => q.color === wish), color = taken ? [0, 1, 2, 3, 4, 5].find((c) => !this.people.some((q) => q.color === c))! : wish;
      p = { id: this.nextId++, token: this.hooks.token(), name: cleanName(m.name), color, ready: false, team: this.people.filter((q) => q.team === 0).length <= this.people.filter((q) => q.team === 1).length ? 0 : 1, line, left: 0, tank: -1, seq: -1, next: 0, d: -1, f: false, allowance: BURST, seen: now, strikes: 0, m: number, was: [] };
      this.people.push(p);
      if (!this.host) this.host = p.id;
      if (taken) queueMicrotask(() => p && this.tell(p, { k: "no", why: "colour", c: wish }));
    }
    this.lines.set(line, p);
    p.allowance = BURST; p.seen = now; p.strikes = 0;
    if (!this.person(this.host)?.line) this.host = p.id;
    this.tell(p, { k: "you", id: p.id, token: p.token, code: this.hooks.code, ...(this.hooks.ours && first ? { first } : {}) });
    this.share();
    if (this.game && this.phase === "play" && p.tank >= 0) this.tell(p, { k: "go", setup: this.game.setup, tank: p.tank, cells: cellsOf(this.game) });
    this.hooks.pace?.(this.phase === "play");
  }
  /** The phone's connection ended. Its seat is held for a while, with the computer driving. */
  lost(line: Line) {
    const p = this.lines.get(line);
    this.lines.delete(line);
    if (!p || p.line !== line) return;
    p.line = null; p.left = this.hooks.now(); p.d = -1; p.f = false;
    this.passHost();
    this.share();
  }
  private person(id: number) { return this.people.find((p) => p.id === id); }
  private passHost() { if (!this.person(this.host)?.line) this.host = this.people.find((p) => p.line)?.id ?? this.host; }
  private remove(p: Person) {
    if (p.line) { this.lines.delete(p.line); p.line.close("gone"); p.line = null; }
    if (this.game && p.tank >= 0) this.game.tanks[p.tank].bot = true;
    this.people = this.people.filter((q) => q !== p);
    if (this.host === p.id) this.host = 0;
    if (!this.host) this.host = (this.people.find((q) => q.line) ?? this.people[0])?.id ?? 0;
    this.share();
    if (!this.people.length) this.shut();
  }
  private refuse(line: Line, why: Why) { line.send(JSON.stringify({ k: "no", why } satisfies FromRoom)); line.close(why); }
  private drop(line: Line, why: Why) { const p = this.lines.get(line); if (p) this.tell(p, { k: "no", why }); this.lost(line); line.close(why); }
  private shut() { if (this.closed) return; this.closed = true; this.game = null; this.phase = "room"; this.hooks.empty?.(); }
  get done() { return this.closed; }
  /** Who is here. Changes nothing. A seat being held still counts as seated, because its tank is waiting. */
  look(): Table {
    const play = this.phase === "play";
    return { phase: play ? "play" : "lobby", people: this.people.filter((p) => p.line).map((p) => ({ m: p.m, name: p.name })), seated: this.people.flatMap((p) => (play && p.tank >= 0 && p.m !== null ? [p.m] : [])) };
  }

  private tell(p: Person, m: FromRoom) { p.line?.send(JSON.stringify(m)); }
  private share() {
    const members: Member[] = this.people.map((p) => ({ id: p.id, name: p.name, color: p.color, ready: p.ready, team: p.team, away: !p.line }));
    for (const p of this.people) this.tell(p, { k: "room", members, host: this.host, o: this.o, phase: this.phase });
  }

  private start(by: Person) {
    const here = this.people.filter((p) => p.line);
    if (this.o.mode === "coop" && here.length > 3) { this.tell(by, { k: "no", why: "three" }); return; }
    const { mode, big, stage } = this.o, seed = this.hooks.seed();
    // Two teams that ended up lopsided are evened out by lineUp, so read the seats back from it.
    const entrants = lineUp(mode, here.map((p) => ({ name: p.name, color: p.color, team: p.team })), { fill: this.o.fill, stage });
    const g = newGame({ mode, rule: mode === "coop" ? stageRule(stage) : this.o.rule, big, map: mode === "coop" ? stage : this.matches++, stage, seed, team: 0, entrants });
    this.game = g; this.phase = "play"; this.linger = 0; this.last = this.hooks.now(); this.owed = 0;
    for (const p of this.people) { p.tank = p.line ? g.tanks.findIndex((t) => !entrants[t.id].cpu && t.color === p.color) : -1; p.d = -1; p.f = false; p.ready = false; p.seq = -1; p.next = 0; }
    this.share();
    const cells = cellsOf(g);
    for (const p of this.people) if (p.tank >= 0) this.tell(p, { k: "go", setup: g.setup, tank: p.tank, cells });
    this.hooks.pace?.(true);
  }

  /** Brings the room up to the present. Call often during a match and about once a second otherwise. */
  advance() {
    const now = this.hooks.now();
    for (const p of [...this.people]) if (!p.line && p.left && now - p.left > HOLD_SECONDS * 1000) this.remove(p);
    if (this.closed) return;
    if (this.phase !== "play" || !this.game) {
      if (now - this.busyAt > IDLE_MS && !this.hooks.solo) { for (const p of [...this.people]) { this.tell(p, { k: "no", why: "idle" }); this.remove(p); } }
      return;
    }
    if (!this.people.some((p) => p.line)) { this.last = now; return; } // nobody is watching: hold the match
    this.owed = Math.min(this.owed + now - this.last, TICK_MS * 6); this.last = now;
    while (this.owed >= TICK_MS - 0.01 && this.phase === "play") { this.owed -= TICK_MS; this.play(); }
  }
  private play() {
    const g = this.game!;
    for (const p of this.people) if (p.tank >= 0) { const t = g.tanks[p.tank]; t.bot = !p.line || !!this.hooks.demo; if (!t.bot) { t.want = p.d; t.fire = p.f; } }
    step(g);
    for (const p of this.people) p.next++;
    if (g.over) this.linger++;
    if (g.over || g.ev.some((e) => e.k === "sudden") || this.beat++ % 3 !== 2) this.snapshot();
    if (this.linger > 40) this.finish();
  }
  private beat = 0;
  private snapshot() {
    const rest = JSON.stringify(pack(this.game!)).slice(1);
    for (const p of this.people) if (p.tank >= 0) p.line?.send(`{"a":${p.next - 1},${rest}`);
  }
  private finish() {
    const g = this.game!, win = g.over!.win;
    this.phase = "done";
    const rows: Row[] = g.tanks.filter((t) => !(t.cpu && g.setup.mode === "coop")).map((t) => ({ name: t.name, color: t.color, side: t.side, cpu: t.cpu, kills: t.kills, deaths: t.deaths, me: this.people.find((p) => p.tank === t.id)?.id ?? 0 }))
      .sort((a, b) => Number(b.side === win) - Number(a.side === win) || b.kills - a.kills);
    for (const p of this.people) if (p.tank >= 0) this.tell(p, { k: "end", win, rows, side: g.tanks[p.tank].side, stage: g.setup.stage });
    if (g.setup.mode === "coop" && win === 0) this.o.stage = Math.min(STAGES - 1, g.setup.stage + 1);
    for (const p of this.people) p.tank = -1;
    this.game = null;
    this.share();
    this.hooks.pace?.(false);
  }
}
