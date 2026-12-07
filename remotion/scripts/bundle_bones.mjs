import path from "node:path";
import { fileURLToPath } from "node:url";
import { bundle } from "@remotion/bundler";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const outDir = path.resolve(root, "build-bones");

const bundled = await bundle({
  entryPoint: path.resolve(root, "src/index.ts"),
  outDir,
});
console.log("Bundled Music on Bones cleanly to:", bundled);
