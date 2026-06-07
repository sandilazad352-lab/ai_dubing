// Bundles the extension source files with esbuild. Outputs to dist/extension.
import { build } from "esbuild";
import { mkdir, copyFile, readdir, stat } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { existsSync } from "node:fs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, "..");
const srcDir = resolve(root, "src");
const outDir = resolve(root, "dist");

const entryPoints = ["background.ts", "content.ts", "audio-injector.ts", "popup.ts", "options.ts"].map((f) => resolve(srcDir, f));

await mkdir(outDir, { recursive: true });

await build({
  entryPoints,
  bundle: true,
  format: "esm",
  target: "chrome120",
  platform: "browser",
  outdir: outDir,
  outExtension: { ".js": ".js" },
  sourcemap: true,
  minify: false,
  logLevel: "info",
});

await copyFile(resolve(root, "manifest.json"), resolve(outDir, "manifest.json"));
await copyFile(resolve(root, "popup.html"), resolve(outDir, "popup.html"));
await copyFile(resolve(root, "options.html"), resolve(outDir, "options.html"));

const iconsDir = resolve(root, "icons");
if (existsSync(iconsDir)) {
  await mkdir(resolve(outDir, "icons"), { recursive: true });
  for (const f of await readdir(iconsDir)) {
    await copyFile(resolve(iconsDir, f), resolve(outDir, "icons", f));
  }
}

console.log("Built extension to", outDir);
