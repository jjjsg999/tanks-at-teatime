// Bundles one TypeScript script and runs it: node scripts/run.mjs scripts/balance.ts [args]
import { build } from "esbuild";
import { spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";
const [file, ...args] = process.argv.slice(2), out = `node_modules/.cache/tt/${file.replace(/\W/g, "-")}-${process.pid}.mjs`;
mkdirSync("node_modules/.cache/tt", { recursive: true });
await build({ entryPoints: [file], bundle: true, platform: "node", format: "esm", outfile: out, packages: "external", logLevel: "error" });
process.exit(spawnSync(process.execPath, [out, ...args], { stdio: "inherit" }).status ?? 1);
