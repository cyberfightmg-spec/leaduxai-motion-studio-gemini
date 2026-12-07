// Storyboard before full animation: one still per scene plus a contact sheet. Run from this project's root.
//   node scripts/storyboard.mjs storyboard.json --comp <CompositionId> --out <dir> [--only 3,5]
// storyboard.json: [{ "scene": 1, "frame": 42, "phrase": "...", "idea": "...", "accent": "...", "visual": "..." }]
// frame is the absolute frame where the scene is fully assembled.
import { bundle } from "@remotion/bundler";
import { renderStill, selectComposition } from "@remotion/renderer";
import { execFileSync } from "node:child_process";
import path from "node:path";
import fs from "node:fs";

const FFMPEG = process.env.FFMPEG || "ffmpeg";
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const comp = opt("--comp");
const out = path.resolve(opt("--out", "out/storyboard"));
const only = opt("--only");
if (!args[0] || !comp) throw new Error("usage: storyboard.mjs storyboard.json --comp <CompositionId> --out <dir>");

const scenes = JSON.parse(fs.readFileSync(path.resolve(args[0]), "utf8")).sort((a, b) => a.scene - b.scene);
fs.mkdirSync(out, { recursive: true });
const name = (s) => path.join(out, `scene_${String(s.scene).padStart(2, "0")}.png`);

const serveUrl = await bundle({ entryPoint: path.resolve("src/index.ts"), publicDir: path.resolve("public") });
const composition = await selectComposition({ serveUrl, id: comp });
const pick = only ? new Set(only.split(",").map(Number)) : null;
for (const s of scenes) {
  if (pick && !pick.has(s.scene)) continue;
  if (!(s.frame >= 0 && s.frame < composition.durationInFrames))
    throw new Error(`scene ${s.scene}: frame ${s.frame} is outside 0-${composition.durationInFrames - 1}`);
  await renderStill({ composition, serveUrl, output: name(s), frame: s.frame, imageFormat: "png", scale: 0.5 });
  console.log(`scene ${s.scene} (frame ${s.frame}) -> ${name(s)}`);
}

const files = scenes.map(name).filter((f) => fs.existsSync(f));
const sheet = path.join(out, "storyboard_sheet.jpg");
const cols = Math.min(4, files.length);
const rows = Math.ceil(files.length / cols);
execFileSync(FFMPEG, ["-v", "error", "-y", ...files.flatMap((f) => ["-i", f]), "-filter_complex",
  files.map((_, i) => `[${i}:v]scale=270:-2,pad=iw+16:ih+16:8:8:white[c${i}]`).join(";") + ";" + files.map((_, i) => `[c${i}]`).join("") +
  (files.length > 1 ? `xstack=inputs=${files.length}:layout=${files.map((_, i) => `${(i % cols) * 286}_${Math.floor(i / cols) * 496}`).join("|")}:fill=white,` : "") +
  `pad=${cols * 286}:${rows * 496}:0:0:white`, "-frames:v", "1", sheet]);
console.log(`storyboard: ${files.length} scenes, sheet ${sheet}`);
