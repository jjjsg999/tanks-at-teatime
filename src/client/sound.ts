import type { GameEvent } from "../game/rules";

/* A tiny synth: every sound is made on the spot, with no files. */
let ac: AudioContext | null = null;
export const sound = { on: true };
/** Phones only allow sound after a touch, so this is called from button presses. */
export function wake() { try { ac ??= new AudioContext(); if (ac.state !== "running") void ac.resume(); } catch { /* no sound on this phone */ } }
function beep(type: OscillatorType | "noise", from: number, to: number, len: number, vol: number, after = 0) {
  if (!sound.on || !ac || ac.state !== "running") return;
  const t = ac.currentTime + after, v = ac.createGain();
  v.gain.setValueAtTime(vol, t); v.gain.exponentialRampToValueAtTime(0.001, t + len); v.connect(ac.destination);
  if (type === "noise") {
    const n = ac.createBuffer(1, Math.ceil(ac.sampleRate * len), ac.sampleRate), d = n.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const b = ac.createBufferSource(), q = ac.createBiquadFilter();
    b.buffer = n; q.type = "lowpass"; q.frequency.setValueAtTime(from, t); q.frequency.exponentialRampToValueAtTime(to, t + len); b.connect(q).connect(v); b.start(t);
  } else { const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + len); o.connect(v); o.start(t); o.stop(t + len); }
}
const buzz = (p: number | number[]) => { try { navigator.vibrate?.(p); } catch { /* not allowed */ } };
export function hear(e: Pick<GameEvent, "k">, mine: boolean) {
  switch (e.k) {
    case "shot": beep("square", mine ? 520 : 360, 120, 0.09, mine ? 0.07 : 0.025); break;
    case "boom": beep("noise", 2400, 90, 0.5, 0.3); if (mine) buzz(40); break;
    case "base": beep("noise", 3000, 50, 1.1, 0.5); buzz([60, 40, 120]); break;
    case "crack": beep("noise", 1800, 400, 0.08, 0.1); break;
    case "tick": beep("triangle", 900, 500, 0.04, 0.04); break;
    case "clank": beep("square", 240, 180, 0.12, 0.07); break;
    case "ping": beep("triangle", 1400, 900, 0.08, 0.06); break;
    case "get": if (mine) { beep("square", 520, 520, 0.08, 0.05); beep("square", 780, 1040, 0.14, 0.05, 0.08); } break;
    case "sudden": beep("sawtooth", 300, 600, 0.5, 0.06); break;
  }
}
export function fanfare(win: boolean) { (win ? [523, 659, 784, 1047] : [392, 330, 262]).forEach((f, i) => beep("square", f, f, 0.18, 0.06, i * 0.13)); }
export function count() { beep("triangle", 660, 660, 0.12, 0.12); }
