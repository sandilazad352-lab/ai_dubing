import { build } from "esbuild";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { context } from "esbuild";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, "..");
const srcDir = resolve(root, "src");

const entryPoints = ["background.ts", "content.ts", "audio-injector.ts", "popup.ts", "options.ts"].map((f) => resolve(srcDir, f));

const ctx = await context({
  entryPoints,
  bundle: true,
  format: "esm",
  target: "chrome120",
  platform: "browser",
  outdir: resolve(root, "dist"),
  sourcemap: true,
  logLevel: "info",
});

await ctx.watch();
console.log("Watching extension sources…");
