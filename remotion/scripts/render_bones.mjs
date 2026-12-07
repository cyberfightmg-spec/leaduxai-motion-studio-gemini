import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { openBrowser, renderMedia, renderStill, selectComposition } from "@remotion/renderer";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, "..");
const serveUrl = path.resolve(projectRoot, "build-bones");
const baseOut = path.resolve(projectRoot, "../deliverables/music-on-bones");
const workspaceOut = path.resolve(projectRoot, "..");
const mode = process.argv[2] || "cover";

fs.mkdirSync(baseOut, { recursive: true });

if (mode === "cover" || mode === "probes") {
  const browser = await openBrowser("chrome");
  try {
    if (mode === "cover") {
      const c = await selectComposition({
        serveUrl,
        id: "MusicOnBonesCover",
        puppeteerInstance: browser,
        timeoutInMilliseconds: 120000,
      });
      const dst1 = path.join(baseOut, "music_on_bones_cover.png");
      const dst2 = path.join(workspaceOut, "music_on_bones_cover.png");
      await renderStill({
        composition: c,
        serveUrl,
        output: dst1,
        frame: 0,
        imageFormat: "png",
        puppeteerInstance: browser,
        timeoutInMilliseconds: 120000,
      });
      fs.copyFileSync(dst1, dst2);
      console.log("Rendered cover:", dst1);
    }

    if (mode === "probes") {
      const probeDir = path.join(baseOut, "probes");
      fs.mkdirSync(probeDir, { recursive: true });
      const c = await selectComposition({
        serveUrl,
        id: "MusicOnBonesV3",
        puppeteerInstance: browser,
        timeoutInMilliseconds: 120000,
      });
      const rawSpec = process.env.PROBE_FRAMES || "165:01_hook_macro";
      for (const pair of rawSpec.split(",")) {
        const [fStr, name] = pair.split(":");
        const f = Number(fStr);
        await renderStill({
          composition: c,
          serveUrl,
          output: path.join(probeDir, `${name}.png`),
          frame: f,
          imageFormat: "png",
          puppeteerInstance: browser,
          timeoutInMilliseconds: 120000,
        });
        console.log("Rendered probe:", name, `@f=${f}`);
      }
    }
  } finally {
    await browser.close({ silent: true });
  }
}

if (mode === "video") {
  const outMp4 = path.join(baseOut, "music_on_bones_final.mp4");
  const comp = await selectComposition({
    serveUrl,
    id: "MusicOnBonesV3",
    timeoutInMilliseconds: 120000,
  });
  let lastLogged = -1;
  await renderMedia({
    composition: comp,
    serveUrl,
    codec: "h264",
    crf: 18,
    pixelFormat: "yuv420p",
    audioCodec: "aac",
    audioBitrate: "192k",
    concurrency: 4,
    timeoutInMilliseconds: 120000,
    outputLocation: outMp4,
    onProgress: ({ progress }) => {
      const pct = Math.floor(progress * 100);
      if (pct >= lastLogged + 10) {
        lastLogged = pct;
        console.log(`MusicOnBonesV3 render: ${pct}%`);
      }
    },
  });
  fs.copyFileSync(outMp4, path.join(workspaceOut, "music_on_bones_final.mp4"));
  console.log("MusicOnBonesV3 MP4 complete:", outMp4);
}

if (mode === "patch") {
  const patchDir = path.join(baseOut, "patches");
  fs.mkdirSync(patchDir, { recursive: true });
  const comp = await selectComposition({
    serveUrl,
    id: "MusicOnBonesV3",
    timeoutInMilliseconds: 120000,
  });
  const segments = [
    ["seg_beat4", 684, 909],
    ["seg_beat6a", 1225, 1374],
    ["seg_beat7_8", 1495, 2115],
  ];
  for (const [name, startF, endF] of segments) {
    const outPath = path.join(patchDir, `${name}.mp4`);
    let lastLogged = -1;
    await renderMedia({
      composition: comp,
      serveUrl,
      frameRange: [startF, endF],
      codec: "h264",
      crf: 12,
      pixelFormat: "yuv420p",
      muted: true,
      concurrency: 4,
      timeoutInMilliseconds: 120000,
      outputLocation: outPath,
      onProgress: ({ progress }) => {
        const pct = Math.floor(progress * 100);
        if (pct >= lastLogged + 20) {
          lastLogged = pct;
          console.log(`${name} (${startF}..${endF}): ${pct}%`);
        }
      },
    });
    console.log("Rendered patch segment:", outPath);
  }
}
