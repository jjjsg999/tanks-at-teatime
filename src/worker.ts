import { DurableObject, WorkerEntrypoint } from "cloudflare:workers";
import { CODE_LETTERS, ROOMS_PER_ADDRESS, ROOM_WINDOW, cleanCode, emptyTable, isOurs, type Table, type Why } from "./net/protocol";
import { RoomCore, type Line } from "./net/room";

export interface Env { ROOMS: DurableObjectNamespace<Room>; GATES: DurableObjectNamespace<Gate>; /** set only by the tests */ DEV?: string }

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

/** One room: holds the sockets and the clock for a RoomCore. */
export class Room extends DurableObject<Env> {
  private core: RoomCore | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private fast = false;

  /** Reserves this code. False when the room is already in use. */
  async open(): Promise<boolean> {
    if (this.core || (await this.ctx.storage.get<number>("open") ?? 0) > Date.now() - 10 * 60_000) return false;
    await this.ctx.storage.put("open", Date.now());
    return true;
  }
  async fetch(request: Request): Promise<Response> {
    if (request.headers.get("Upgrade") !== "websocket") return json({ error: "code" }, 426);
    const { 0: phone, 1: server } = new WebSocketPair();
    server.accept();
    // A group's own room is always open. A room with a code has to be opened first.
    const code = decodeURIComponent(new URL(request.url).pathname.split("/")[3] ?? ""), ours = isOurs(code);
    const open = ours || this.core || (await this.ctx.storage.get("open"));
    if (!open) { server.send(JSON.stringify({ k: "no", why: "code" })); server.close(4000, "code"); return new Response(null, { status: 101, webSocket: phone }); }
    let core = (this.core ??= this.build(code));
    if (this.connections >= 12) { server.send(JSON.stringify({ k: "no", why: "full" })); server.close(4000, "full"); return new Response(null, { status: 101, webSocket: phone }); }
    this.connections++;
    const line: Line = { send: (t) => { try { server.send(t); } catch { /* closing */ } }, close: (why: Why) => { try { server.close(4000, why); } catch { /* closed */ } } };
    const over = () => { if (gone) return; gone = true; this.connections--; core.lost(line); if (ours && !this.connections && !this.core?.people.length) this.rest(); };
    let gone = false;
    server.addEventListener("message", (e) => {
      // The last person may leave a group's own room just as the next one arrives, who then opens it afresh.
      if (ours && core.done) core = this.core ??= this.build(code);
      core.receive(line, e.data);
    });
    server.addEventListener("close", over);
    server.addEventListener("error", over);
    this.pace(this.fast);
    return new Response(null, { status: 101, webSocket: phone });
  }
  private connections = 0;
  private build(code: string): RoomCore {
    return new RoomCore({
      code, ours: isOurs(code), now: () => Date.now(), seed: () => crypto.getRandomValues(new Int32Array(1))[0], token: () => crypto.randomUUID(),
      pace: (playing) => this.pace(playing),
      empty: () => { this.rest(); this.ctx.waitUntil(this.ctx.storage.deleteAll()); },
    });
  }
  private rest() { if (this.timer) clearInterval(this.timer); this.timer = null; this.core = null; }
  /** Who is here. Opens nothing and changes nothing. */
  look(): Table { return this.core?.look() ?? emptyTable(); }
  private pace(fast: boolean) {
    if (this.timer && fast === this.fast) return;
    if (this.timer) clearInterval(this.timer);
    this.fast = fast;
    this.timer = setInterval(() => this.core?.advance(), fast ? 1000 / 60 : 1000);
  }
  /** For the tests: is anything still running here? */
  async busy(): Promise<{ running: boolean; people: number; received: number }> { return { running: this.timer !== null, people: this.core?.people.length ?? 0, received: this.core?.received ?? 0 }; }
}

/** Counts how many rooms one address has opened lately. */
export class Gate extends DurableObject<Env> {
  private times: number[] = [];
  async allow(most: number, seconds: number): Promise<boolean> {
    const now = Date.now();
    this.times = this.times.filter((t) => now - t < seconds * 1000);
    if (this.times.length >= most) return false;
    this.times.push(now);
    return true;
  }
}
/** For J Games Library only, over a private line inside the same Cloudflare account. It has no public address, and this game never calls the library.
    The library can call every method in here, so there is only this one, and it only reads. */
export class Library extends WorkerEntrypoint<Env> {
  async table(room: string): Promise<Table> { return typeof room === "string" && isOurs(room) ? this.env.ROOMS.getByName(room).look() : emptyTable(); }
}
/** IPv6 homes are counted by network. */
const place = (ip: string) => (ip.includes(":") ? ip.split(":").slice(0, 4).join(":") : ip);

async function route(request: Request, env: Env): Promise<Response> {
  const { pathname } = new URL(request.url), part = pathname.split("/").filter(Boolean);
  if (part[0] !== "api" || part[1] !== "rooms") return new Response("Not found", { status: 404 });
  if (part.length === 2 && request.method === "POST") {
    const gate = env.GATES.getByName(place((env.DEV && request.headers.get("x-test-address")) || request.headers.get("CF-Connecting-IP") || "local"));
    if (!(await gate.allow(ROOMS_PER_ADDRESS, ROOM_WINDOW))) return json({ error: "limit" }, 429);
    for (let i = 0; i < 6; i++) {
      const code = [...crypto.getRandomValues(new Uint8Array(4))].map((b) => CODE_LETTERS[b % CODE_LETTERS.length]).join("");
      if (await env.ROOMS.getByName(code).open()) return json({ code });
    }
    return json({ error: "busy" }, 503);
  }
  const code = isOurs(part[2] ?? "") ? part[2] : cleanCode(part[2] ?? "");
  if (part[3] === "ws" && code.length >= 4) return env.ROOMS.getByName(code).fetch(request);
  if (env.DEV && part[3] === "stats" && code.length >= 4) return json(await env.ROOMS.getByName(code).busy());
  return json({ error: "code" }, 404);
}
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    try { return await route(request, env); } catch (e) {
      // Reached when the daily free limit is used up or Cloudflare is overloaded.
      console.error("room service failed", e instanceof Error ? e.message : e);
      return json({ error: "busy" }, 503);
    }
  },
} satisfies ExportedHandler<Env>;
