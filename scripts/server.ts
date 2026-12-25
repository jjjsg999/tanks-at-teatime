/* Starts the real server on this computer for the online checks, and stops it afterwards. */
import { spawn } from "node:child_process";
export async function serve(port: number, /** another folder to run it from */ cwd?: string, more: string[] = []) {
  const p = spawn("npx", ["wrangler", "dev", "--port", String(port), "--ip", "127.0.0.1", "--var", "DEV:1", "--show-interactive-dev-session=false", ...more], { cwd, detached: true, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, WRANGLER_HIDE_BANNER: "true", WRANGLER_SEND_METRICS: "false" } });
  let log = ""; p.stdout.on("data", (d) => (log += d)); p.stderr.on("data", (d) => (log += d));
  const url = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 240; i++) { try { if ((await fetch(url)).ok) return { url, log: () => log, stop: () => { try { process.kill(-p.pid!, "SIGTERM"); } catch { /* gone */ } } }; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 500)); }
  throw new Error("server did not start\n" + log);
}
export const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
