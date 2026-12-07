// Technical QA of a rendered reel: node qa.mjs video.mp4 --out dir [--cuts 160,572]
// Writes a contact sheet (every 0.5 s) and a spectrogram, prints frame jumps and loudness (target -16...-18 LUFS).
// Jumps within 2 frames of a planned cut in --cuts are not counted: hard cuts are allowed here, unplanned jumps are not.
import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";

const FFMPEG = process.env.FFMPEG || "ffmpeg";
const FFPROBE = process.env.FFPROBE || "ffprobe";
const a = process.argv.slice(2);
const opt = (k, d) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : d; };
const v = a[0];
const dir = opt("--out", path.dirname(v));
fs.mkdirSync(dir, { recursive: true });
const base = path.join(dir, path.basename(v).replace(/\.[^.]+$/, ""));
const cuts = (opt("--cuts", "") || "").split(",").filter(Boolean).map(Number);
const dur = +execFileSync(FFPROBE, ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", v]).toString().trim();
const [num, den] = execFileSync(FFPROBE, ["-v", "error", "-select_streams", "v", "-show_entries", "stream=r_frame_rate", "-of", "default=nw=1:nk=1", v]).toString().trim().split("/").map(Number);
const fps = num / den;

const rows = Math.ceil((dur * 2) / 11);
execFileSync(FFMPEG, ["-v", "error", "-y", "-i", v, "-vf", `fps=2,scale=135:-1,tile=11x${rows}:padding=2:color=black`, "-frames:v", "1", base + ".sheet.jpg"]);
execFileSync(FFMPEG, ["-v", "error", "-y", "-i", v, "-lavfi", "showspectrumpic=s=1000x260:legend=0:scale=log:fscale=log", base + ".spectrum.png"]);

const meta = spawnSync(FFMPEG, ["-hide_banner", "-i", v, "-vf", "scale=180:320,select='gte(scene,0)',metadata=print:file=-", "-an", "-f", "null", "-"], { encoding: "utf8", maxBuffer: 1 << 28 }).stdout;
const sc = [...meta.matchAll(/scene_score=([\d.]+)/g)].map((m) => +m[1]);
const ts = [...meta.matchAll(/pts_time:([\d.]+)/g)].map((m) => +m[1]);
const jumps = sc.map((x, i) => [x, ts[i]]).filter(([x, t]) => x > 0.08 && !cuts.some((c) => Math.abs(c - t * fps) <= 2));
const lufs = (spawnSync(FFMPEG, ["-hide_banner", "-i", v, "-af", "ebur128", "-f", "null", "-"], { encoding: "utf8" }).stderr.match(/I:\s+(-?[\d.]+) LUFS/g) ?? []).pop();

console.log(`duration ${dur.toFixed(2)} s`);
console.log(`unplanned jumps (scene > 0.08): ${jumps.length}${jumps.length ? " -> " + jumps.map(([x, t]) => `${t.toFixed(2)}s(${x.toFixed(2)})`).join(" ") : ""}`);
console.log(`max frame jump ${Math.max(...sc).toFixed(3)}`);
console.log(`loudness ${lufs ?? "?"}`);
console.log(`sheet ${base}.sheet.jpg, spectrum ${base}.spectrum.png`);
