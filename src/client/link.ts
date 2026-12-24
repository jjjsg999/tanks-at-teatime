import type { FromRoom, ToRoom, Why } from "../net/protocol";
import { RoomCore } from "../net/room";

/** A connection to a room: over the internet, or to one inside this phone for solo play. */
export interface Link { send(m: ToRoom): void; close(): void; /** for the tests: lose the connection */ cut?(): void }
export interface Ears { open(): void; hear(m: FromRoom): void; lost(why: Why | "net"): void }
/** ?lag=150 adds that many milliseconds to every round trip, to try out a slow connection. */
export const fakeLag = Math.max(0, Math.min(1000, Number(new URLSearchParams(location.search).get("lag")) || 0));
const late = (fn: () => void) => (fakeLag ? void setTimeout(fn, fakeLag / 2) : fn());

export function online(code: string, ears: Ears): Link {
  const ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/api/rooms/${code}/ws`);
  let shut = false, why: Why | "net" = "net";
  const timer = setTimeout(() => { if (ws.readyState === 0) ws.close(); }, 8000);
  ws.onopen = () => { clearTimeout(timer); ears.open(); };
  ws.onmessage = (e) => late(() => { if (shut) return; let m: FromRoom; try { m = JSON.parse(e.data); } catch { return; } if (m.k === "no") why = m.why; ears.hear(m); });
  ws.onclose = (e) => { clearTimeout(timer); if (!shut) { shut = true; ears.lost(e.code === 4000 ? (e.reason as Why) : why === "colour" || why === "three" ? "net" : why); } };
  return { send: (m) => late(() => { if (ws.readyState === 1) ws.send(JSON.stringify(m)); }), close: () => { shut = true; try { ws.close(); } catch { /* closed */ } }, cut: () => ws.close() };
}
export function solo(ears: Ears, demo = false): Link & { pause(on: boolean): void; core: RoomCore } {
  let timer = 0, still = false, held = 0, since = 0;
  const now = () => (still ? since : performance.now()) - held;
  const core = new RoomCore({ code: "", solo: true, demo, now, seed: () => crypto.getRandomValues(new Int32Array(1))[0], token: () => "solo" });
  const line = { send: (t: string) => late(() => ears.hear(JSON.parse(t))), close: () => {} };
  timer = window.setInterval(() => { if (!still) core.advance(); }, 1000 / 60);
  late(() => ears.open());
  return {
    core, send: (m) => late(() => core.receive(line, JSON.stringify(m))), close: () => clearInterval(timer),
    pause: (on) => { if (on === still) return; if (on) since = performance.now(); else held += performance.now() - since; still = on; },
  };
}
