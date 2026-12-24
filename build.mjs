// Makes dist: the files in public, plus the phone's code in one file. Runs after npm install, and with npm run build.
import { build, context } from "esbuild";
import { cpSync, mkdirSync, rmSync } from "node:fs";
const watch = process.argv.includes("--watch");
rmSync("dist", { recursive: true, force: true }); mkdirSync("dist"); cpSync("public", "dist", { recursive: true });
const options = { entryPoints: ["src/client/main.ts"], outfile: "dist/app.js", bundle: true, format: "esm", target: "es2022", minify: !watch, sourcemap: true, logLevel: "warning" };
if (watch) await (await context(options)).watch(); else await build(options);
console.log("dist is ready");
