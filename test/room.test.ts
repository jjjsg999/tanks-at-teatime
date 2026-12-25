import { beforeEach, describe, expect, it } from "vitest";
import { HOLD_SECONDS, cleanName, type FromRoom, type ToRoom } from "../src/net/protocol";
import { BURST, RATE, RoomCore, type Line } from "../src/net/room";

/** A pretend phone: keeps everything the room sends it. */
class Phone implements Line {
  got: any[] = []; closed = "";
  constructor(private room: RoomCore, public name: string) {}
  send(t: string) { this.got.push(JSON.parse(t)); }
  close(why: string) { this.closed = why; }
  say(m: ToRoom | object) { this.room.receive(this, JSON.stringify(m)); }
  join(color = 0, token?: string) { this.say({ k: "hi", name: this.name, color, ...(token ? { token } : {}) }); return this; }
  last<K extends FromRoom["k"]>(k: K): Extract<FromRoom, { k: K }> { return this.got.filter((m) => m.k === k).at(-1); }
}
let now = 0, ended = 0, room: RoomCore, n = 0;
const make = () => new RoomCore({ code: "TEST", now: () => now, seed: () => 7, token: () => `t${++n}`, empty: () => ended++ });
const pass = (seconds: number) => { for (let i = 0; i < seconds * 60; i++) { now += 1000 / 60; room.advance(); } };
beforeEach(() => { now = 1000; ended = 0; room = make(); });

describe("joining", () => {
  it("gives the first phone the room, and the fifth a clear no", () => { const p = [0, 1, 2, 3].map((c) => new Phone(room, `P${c}`).join(c)); expect(p[0].last("room").host).toBe(p[0].last("you").id); const late = new Phone(room, "E").join(4); expect(late.last("no").why).toBe("full"); expect(late.closed).toBe("full"); expect(room.people.length).toBe(4); });
  it("moves a taken colour to a free one and says so", async () => { new Phone(room, "A").join(2); const b = new Phone(room, "B").join(2); await Promise.resolve(); expect(b.last("no")).toEqual({ k: "no", why: "colour", c: 2 }); expect(new Set(room.people.map((p) => p.color)).size).toBe(2); b.say({ k: "color", c: 2 }); expect(b.last("no").why).toBe("colour"); });
  it("cleans names", () => { expect(cleanName("  <b>Al\u0000ice</b>  ")).toBe("bAlice/b"); expect(cleanName("")).toBe("Player"); expect(cleanName("A very long name indeed").length).toBeLessThanOrEqual(10); });
  it("only lets the host choose and start", () => { const a = new Phone(room, "A").join(0), b = new Phone(room, "B").join(1); b.say({ k: "opt", o: { mode: "coop" } }); b.say({ k: "start" }); expect(room.phase).toBe("room"); expect(room.o.mode).toBe("ffa"); a.say({ k: "opt", o: { mode: "duo", rule: "nonsense", stage: 99 } }); expect(room.o).toMatchObject({ mode: "duo", rule: "bases", stage: 8 }); a.say({ k: "start" }); expect(room.phase).toBe("play"); });
  it("keeps co-op to three", () => { const p = [0, 1, 2, 3].map((c) => new Phone(room, `P${c}`).join(c)); p[0].say({ k: "opt", o: { mode: "coop" } }); p[0].say({ k: "start" }); expect(p[0].last("no").why).toBe("three"); expect(room.phase).toBe("room"); });
});
describe("leaving and coming back", () => {
  it("holds the seat for 30 seconds with the computer driving, then lets it go", () => {
    const a = new Phone(room, "A").join(0), b = new Phone(room, "B").join(1), token = b.last("you").token; a.say({ k: "start" }); pass(4); const tank = b.last("go").tank;
    room.lost(b); expect(a.last("room").members.find((m) => m.name === "B")!.away).toBe(true); pass(1); expect(room.game!.tanks[tank].bot).toBe(true);
    const back = new Phone(room, "B").join(1, token); expect(back.last("go").tank).toBe(tank); pass(0.2); expect(room.game!.tanks[tank].bot).toBe(false);
    room.lost(back); pass(HOLD_SECONDS + 1); expect(room.people.length).toBe(1); expect(new Phone(room, "B").join(1, token).last("no").why).toBe("gone");
  });
  it("makes someone else host when the host goes", () => { const a = new Phone(room, "A").join(0), b = new Phone(room, "B").join(1); a.say({ k: "bye" }); expect(b.last("room").host).toBe(b.last("you").id); const c = new Phone(room, "C").join(2); room.lost(b); expect(c.last("room").host).toBe(c.last("you").id); });
  it("stops when nobody is left", () => { const a = new Phone(room, "A").join(0); a.say({ k: "start" }); pass(4); room.lost(a); const tick = room.game!.tick; pass(5); expect(room.game!.tick).toBe(tick); pass(HOLD_SECONDS); expect(ended).toBe(1); expect(room.done).toBe(true); });
  it("closes an idle room", () => { const a = new Phone(room, "A").join(0); pass(16 * 60); expect(a.last("no").why).toBe("idle"); expect(ended).toBe(1); });
  it("lets a latecomer wait for the next match", () => { const a = new Phone(room, "A").join(0); a.say({ k: "opt", o: { rule: "kills" } }); a.say({ k: "start" }); pass(4); const b = new Phone(room, "B").join(1); expect(b.last("room").phase).toBe("play"); expect(b.last("go")).toBeUndefined(); });
});
describe("cheats and rubbish", () => {
  it("ignores claimed positions, old messages and nonsense", () => {
    const a = new Phone(room, "A").join(0); new Phone(room, "B").join(1); a.say({ k: "start" }); pass(4); const t = room.game!.tanks[a.last("go").tank], x = t.x, y = t.y;
    a.say({ k: "i", n: 5, c: 5, d: -1, f: 0, x: 0, y: 0, tank: 1 }); pass(0.3); expect([t.x, t.y]).toEqual([x, y]);
    a.say({ k: "i", n: 3, c: 99, d: 0, f: 1 }); pass(0.2); expect([t.x, t.y]).toEqual([x, y]);
    for (const bad of ["", "{", "null", "[]", "7", '{"k":"i"}', '{"k":"i","n":"9","c":1,"d":0,"f":1}', '{"k":"i","n":9,"c":1e999,"d":0,"f":1}', '{"k":"opt"}', '{"k":"opt","o":7}', '{"k":"nope"}', '{"k":{}}', "x".repeat(5000)]) room.receive(a, bad);
    room.receive(a, new ArrayBuffer(8)); pass(0.2); expect([t.x, t.y]).toEqual([x, y]); expect(room.phase).toBe("play");
  });
  it("firing on every tick gains nothing", () => {
    const shots = (spam: boolean) => { now = 1000; room = make(); const a = new Phone(room, "A").join(0); new Phone(room, "B").join(1); a.say({ k: "opt", o: { rule: "kills", fill: false } }); a.say({ k: "start" }); pass(3.2); const id = a.last("go").tank; let i = 1; if (!spam) a.say({ k: "i", n: i++, c: 1, d: -1, f: 1 }); for (let k = 0; k < 300; k++) { now += 1000 / 30; if (spam) a.say({ k: "i", n: i++, c: k, d: -1, f: 1 }); room.advance(); } return a.got.filter((m) => m.k === "s").flatMap((s) => s.e).filter((e) => e.k === "shot" && e.id === id).length; };
    const held = shots(false); expect(held).toBeGreaterThan(3); expect(shots(true)).toBeLessThanOrEqual(held);
  });
  it("cuts off a phone that floods, and leaves the rest playing", () => { const a = new Phone(room, "A").join(0), b = new Phone(room, "B").join(1); a.say({ k: "start" }); for (let i = 0; i < BURST + 400; i++) b.say({ k: "ping", t: i }); expect(b.closed).toBe("fast"); expect(b.got.filter((m) => m.k === "pong").length).toBeLessThanOrEqual(BURST + RATE); pass(5); expect(room.phase).toBe("play"); expect(a.closed).toBe(""); });
});
describe("a whole match", () => {
  it("ends, agrees on the result and starts again in one tap", () => {
    const a = new Phone(room, "A").join(0), b = new Phone(room, "B").join(1); a.say({ k: "opt", o: { rule: "kills" } }); a.say({ k: "start" }); pass(200);
    expect(room.phase).toBe("done"); expect(a.last("end").win).toBe(b.last("end").win); expect(a.last("end").rows).toEqual(b.last("end").rows); a.say({ k: "start" }); expect(room.phase).toBe("play"); expect(b.got.filter((m) => m.k === "go").length).toBe(2);
  });
  it("sends about 20 updates a second", () => { const a = new Phone(room, "A").join(0); a.say({ k: "start" }); pass(10); const s = a.got.filter((m) => m.k === "s").length / 10; expect(s).toBeGreaterThan(18.5); expect(s).toBeLessThan(21.5); });
});
describe("a group's own room", () => {
  const OURS = "0123456789abcdef01234567";
  beforeEach(() => { room = new RoomCore({ code: OURS, ours: true, now: () => now, seed: () => 7, token: () => `t${++n}`, empty: () => ended++ }); });
  const arrive = (name: string, m?: unknown, color = 0) => { const p = new Phone(room, name); p.say({ k: "hi", name, color, ...(m === undefined ? {} : { m }) }); return p; };
  it("tells whoever opens it that they are first, and nobody else", () => { const a = arrive("A", 1), b = arrive("B", 2, 1); expect(a.last("you").first).toBe(true); expect(b.last("you")).not.toHaveProperty("first"); expect(a.last("room").host).toBe(a.last("you").id); });
  it("moves a person's seat, tank and all, to their other phone", () => {
    const a = arrive("A", 1), b = arrive("B", 0, 1); a.say({ k: "start" }); pass(4); const tank = b.last("go").tank, token = b.last("you").token;
    const c = arrive("Bea", 0, 4); expect(b.closed).toBe("old"); expect(c.last("go").tank).toBe(tank); expect(c.last("you").id).toBe(b.last("you").id); expect(c.last("you").token).not.toBe(token); expect(a.last("room").members.map((m) => [m.name, m.color])).toEqual([["A", 0], ["Bea", 1]]);
    // The first phone waking up again must not take it back by itself.
    room.lost(b); const woke = new Phone(room, "B").join(1, token); expect(woke.last("no").why).toBe("old"); expect(c.closed).toBe(""); expect(room.people.length).toBe(2);
    // The new phone keeps its seat through a dropped connection.
    room.lost(c); pass(5); expect(new Phone(room, "Bea").join(1, c.last("you").token).last("go").tank).toBe(tank);
  });
  it("gives back a held seat by number, and a fresh one after that", () => {
    const a = arrive("A", 1), b = arrive("B", 2, 1), token = b.last("you").token; a.say({ k: "opt", o: { rule: "kills" } }); a.say({ k: "start" }); pass(4); room.lost(b); pass(10); expect(arrive("B", 2).last("go").tank).toBe(b.last("go").tank);
    room.lost(room.people[1].line!); pass(HOLD_SECONDS + 1); expect(new Phone(room, "B").join(1, token).last("no").why).toBe("gone"); const late = arrive("B", 2, 1); expect(late.last("you").id).toBeGreaterThan(b.last("you").id); expect(late.last("go")).toBeUndefined(); expect(late.last("room").phase).toBe("play");
  });
  it("keeps guests apart, and ignores numbers that aren't numbers", () => { arrive("A", 1); for (const [i, m] of [undefined, "1", 1.5].entries()) arrive("G", m, i + 1); expect(room.people.map((p) => p.m)).toEqual([1, null, null, null]); expect(arrive("E", -1).last("no").why).toBe("full"); expect(arrive("A2", 1).last("you").id).toBe(1); });
  it("says who is here without changing anything", () => {
    const a = arrive("A", 1), b = arrive("B", 0, 1), g = arrive("Guest", undefined, 2); expect(room.look()).toEqual({ phase: "lobby", people: [{ m: 1, name: "A" }, { m: 0, name: "B" }, { m: null, name: "Guest" }], seated: [] });
    a.say({ k: "opt", o: { rule: "kills" } }); a.say({ k: "start" }); pass(4); const late = arrive("C", 3, 3); expect(room.look()).toMatchObject({ phase: "play", seated: [1, 0] }); expect(room.look().people.length).toBe(4);
    room.lost(b); const sent = a.got.length; expect(room.look()).toEqual({ phase: "play", people: [{ m: 1, name: "A" }, { m: null, name: "Guest" }, { m: 3, name: "C" }], seated: [1, 0] }); expect(a.got.length).toBe(sent);
    pass(HOLD_SECONDS + 1); expect(room.look().seated).toEqual([1]); pass(200); expect(room.phase).toBe("done"); expect(room.look()).toMatchObject({ phase: "lobby", seated: [] }); for (const p of [a, g, late]) p.say({ k: "bye" }); expect(ended).toBe(1); expect(room.look()).toEqual({ phase: "lobby", people: [], seated: [] });
  });
});
describe("numbers in a room with a code", () => {
  it("mean nothing", () => { const a = new Phone(room, "A"), b = new Phone(room, "B"); a.say({ k: "hi", name: "A", color: 0, m: 1 }); b.say({ k: "hi", name: "B", color: 1, m: 1 }); expect(a.closed).toBe(""); expect(room.people.length).toBe(2); expect(room.people.map((p) => p.m)).toEqual([null, null]); expect(Object.keys(a.last("you"))).toEqual(["k", "id", "token", "code"]); });
});
