import path from "node:path";
import { bundle } from "@remotion/bundler";

const outDir = path.resolve("build-savitskaya");
const bundled = await bundle({
  entryPoint: path.resolve("src/index.ts"),
  outDir,
});
console.log("Bundled Savitskaya 1981 cleanly to:", bundled);
