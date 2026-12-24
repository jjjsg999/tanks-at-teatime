/* Finds how sharp the enemy should be in each campaign stage to reach a target win rate, with computer players standing
   in for people. Paste the result into SHARP in src/game/rules.ts.
   node scripts/run.mjs scripts/tune.ts <0 whole arena | 1 large map> [matches] [people] */
import { SHARP, lineUp, newGame, stageRule, step } from "../src/game/rules";
const size = Number(process.argv[2] ?? 0), count = Number(process.argv[3] ?? 80), TARGET = [0.93, 0.88, 0.83, 0.77, 0.71, 0.65, 0.58, 0.51, 0.42];
function share(stage: number, people: number) {
  let won = 0;
  for (let i = 0; i < count; i++) {
    const folk = Array.from({ length: people }, (_, n) => ({ name: "", color: n }));
    const g = newGame({ mode: "coop", rule: stageRule(stage), big: size === 1, map: stage, stage, seed: 77 + i * 104729, team: 0, entrants: lineUp("coop", folk, { fill: true }).map((e) => ({ ...e, bot: true })) });
    while (!g.over && g.t < 900) { step(g); g.ev.length = 0; g.changes.length = 0; }
    if (g.over?.win === 0) won++;
  }
  return won / count;
}
for (let stage = 0; stage < 9; stage++) {
  const line: string[] = [];
  for (let p = 0; p < 3; p++) {
    let lo = -1.2, hi = 2.6, best = 0, gap = 9, at = 0;
    for (let n = 0; n < 6; n++) {
      const k = Math.round(((lo + hi) / 2) * 100) / 100; SHARP[size][stage][p] = k;
      const s = share(stage, p + 1), d = Math.abs(s - TARGET[stage]);
      if (d < gap) { gap = d; best = k; at = s; }
      if (s > TARGET[stage]) lo = k; else hi = k;
    }
    SHARP[size][stage][p] = best; line.push(`${best} ${Math.round(at * 100)}%`);
  }
  console.log(size, stage + 1, stageRule(stage).padEnd(5), "target", TARGET[stage], line.join(" | "));
}
console.log("TABLE", JSON.stringify(SHARP[size]));
