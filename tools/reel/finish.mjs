// Final export after Remotion: re-encodes to true yuv420p (Remotion outputs yuvj420p) and normalizes loudness.
//   node finish.mjs in.mp4 [out.mp4] [--i -17]
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";

const FFMPEG = process.env.FFMPEG || "ffmpeg";
const a = process.argv.slice(2);
const opt = (k, d) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : d; };
const src = path.resolve(a[0]);
const out = path.resolve(a[1] && !a[1].startsWith("--") ? a[1] : src.replace(/\.[^.]+$/, "_final.mp4"));
const I = opt("--i", "-17");

execFileSync(FFMPEG, ["-v", "error", "-y", "-i", src, "-c:v", "libx264", "-preset", "slow", "-crf", "17", "-pix_fmt", "yuv420p", "-color_range", "tv",
  "-af", `loudnorm=I=${I}:TP=-1.5:LRA=11`, "-ar", "48000", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", out]);
const r = spawnSync(FFMPEG, ["-hide_banner", "-i", out, "-af", "ebur128=peak=true", "-f", "null", "-"], { encoding: "utf8" }).stderr;
const lufs = [...r.matchAll(/I:\s+(-?[\d.]+) LUFS/g)].pop()?.[1];
const peak = [...r.matchAll(/Peak:\s+(-?[\d.]+) dBFS/g)].pop()?.[1];
console.log(`loudness ${lufs ?? "?"} LUFS, peak ${peak ?? "?"} dBFS -> ${out}`);
