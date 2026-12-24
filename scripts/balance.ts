/* Computer-only matches: do they finish, is any side favoured, and how hard is each campaign stage?
   node scripts/run.mjs scripts/balance.ts [pvp|coop] [matches] */
import { lineUp, newGame, stageRule, step, STAGES, type Game, type Mode, type Rule } from "../src/game/rules";

const what = process.argv[2] ?? "all", count = Number(process.argv[3] ?? 200), only = process.argv[4]?.split(",").map(Number);
const pct = (n: number, of: number) => `${Math.round((100 * n) / of)}%`;
function play(mode: Mode, rule: Rule, big: boolean, people: number, stage: number, map: number, seed: number): Game {
  const folk = Array.from({ length: people }, (_, i) => ({ name: `P${i}`, color: i, team: i % 2 }));
  const entrants = lineUp(mode, folk, { fill: people > 2, stage }).map((e) => ({ ...e, bot: true, cpu: mode === "coop" && e.side === 2 }));
  const g = newGame({ mode, rule, big, map, stage, seed, team: 0, entrants });
  while (!g.over && g.t < 900) { step(g); g.ev.length = 0; g.changes.length = 0; }
  return g;
}
let bad = 0;
if (what !== "coop") {
  console.log(`Player vs player, ${count} matches each. Share of wins by side; target 15% to 35% with four equal tanks, 40% to 60% with two sides.`);
  for (const big of [false, true]) for (const [mode, people] of [["ffa", 2], ["ffa", 3], ["ffa", 4], ["duo", 4]] as [Mode, number][]) for (const rule of ["bases", "last", "kills"] as Rule[]) {
    const wins: Record<number, number> = {}, times: number[] = []; let open = 0, kills = 0;
    for (let i = 0; i < count; i++) { const g = play(mode, rule, big, people, 0, i, 1000 + i * 7919); if (!g.over) open++; else wins[g.over.win] = (wins[g.over.win] ?? 0) + 1; times.push(g.t); kills += g.tanks.reduce((s, t) => s + t.kills, 0); }
    times.sort((a, b) => a - b);
    const four = mode === "ffa" && people > 2, sides = four ? [0, 1, 2, 3] : [0, 2], shares = sides.map((s) => (wins[s] ?? 0) / count), ok = !open && shares.every((s) => (four ? s >= 0.15 && s <= 0.35 : s >= 0.4 && s <= 0.6));
    if (!ok) bad++;
    console.log(`${ok ? "PASS" : "FAIL"} ${big ? "large" : "small"} ${mode} ${people} ${rule.padEnd(5)} wins ${shares.map((s) => pct(s, 1)).join(" ").padEnd(16)} unfinished ${open}  median ${times[count >> 1].toFixed(0)} s  longest ${times[count - 1].toFixed(0)} s  kills ${(kills / count).toFixed(1)}`);
  }
}
if (what !== "pvp") {
  console.log(`Campaign, ${count} matches each, computer players standing in for people. Target: stage 1 at least 80%, stage 9 25% to 60%, every stage clearable.`);
  for (const big of [false, true]) for (let stage = 0; stage < STAGES; stage++) {
    if (only && !only.includes(stage + 1)) continue;
    const row: string[] = []; let ok = true;
    for (const people of [1, 2, 3]) {
      let won = 0, time = 0;
      for (let i = 0; i < count; i++) { const g = play("coop", stageRule(stage), big, people, stage, stage, 500 + i * 7919); if (g.over?.win === 0) won++; time += g.t; }
      const share = won / count;
      if (won === 0 || (stage === 0 && share < 0.8) || (stage === 8 && (share < 0.25 || share > 0.6))) ok = false;
      row.push(`${people}p ${pct(won, count).padStart(4)} (${(time / count).toFixed(0)} s)`);
    }
    if (!ok) bad++;
    console.log(`${ok ? "PASS" : "FAIL"} ${big ? "large" : "small"} stage ${stage + 1} ${stageRule(stage).padEnd(5)} ${row.join("  ")}`);
  }
}
console.log(bad ? `${bad} FAILED` : "All balance checks passed");
process.exit(bad ? 1 : 0);
