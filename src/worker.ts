import { DurableObject } from "cloudflare:workers";

export interface Env {
  ROOMS: DurableObjectNamespace<Room>;
}

/** M0 only: counts connected phones and answers pings, to prove live rooms work end to end. */
export class Room extends DurableObject<Env> {
  async fetch(request: Request): Promise<Response> {
    if (request.headers.get("Upgrade") !== "websocket") return new Response("Expected a WebSocket", { status: 426 });
    if (this.ctx.getWebSockets().length >= 20) return new Response("Room full", { status: 503 });
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    this.tellEveryone();
    return new Response(null, { status: 101, webSocket: client });
  }
  webSocketMessage(ws: WebSocket, message: string | ArrayBuffer) {
    if (typeof message === "string" && message.length < 40 && message.startsWith("ping:")) ws.send("pong:" + message.slice(5));
  }
  webSocketClose(ws: WebSocket) {
    this.tellEveryone(ws);
  }
  private tellEveryone(leaving?: WebSocket) {
    const open = this.ctx.getWebSockets().filter((s) => s !== leaving);
    for (const s of open) try { s.send("phones:" + open.length); } catch { /* already closing */ }
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname === "/api/check") return env.ROOMS.getByName("setup-check").fetch(request);
    return new Response("Not found", { status: 404 });
  },
} satisfies ExportedHandler<Env>;
