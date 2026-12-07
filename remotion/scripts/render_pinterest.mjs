import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { openBrowser, renderMedia, renderStill, selectComposition } from "@remotion/renderer";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, "..");
const serveUrl = path.resolve(projectRoot, "build-pinterest");
const baseOut = path.resolve(projectRoot, "../deliverables/pinterest-business-2026");
const workspaceOut = path.resolve(projectRoot, "..");
const mode = process.argv[2] || "cover";

fs.mkdirSync(baseOut, { recursive: true });

if (mode === "cover" || mode === "probes") {
  const browser = await openBrowser("chrome");
  try {
    if (mode === "cover") {
      const c = await selectComposition({
        serveUrl,
        id: "PinterestBusinessCover",
        puppeteerInstance: browser,
        timeoutInMilliseconds: 120000,
      });
      const dst1 = path.join(baseOut, "pinterest_business_cover.png");
      const dst2 = path.join(workspaceOut, "pinterest_business_cover.png");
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
        id: "PinterestBusinessV3",
        puppeteerInstance: browser,
        timeoutInMilliseconds: 120000,
      });
      // Probe frames passed via env PROBE_FRAMES="f1:name1,f2:name2" or defaults
      const rawSpec = process.env.PROBE_FRAMES || "60:01_hook";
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
  const outMp4 = path.join(baseOut, "pinterest_business_final.mp4");
  const comp = await selectComposition({
    serveUrl,
    id: "PinterestBusinessV3",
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
        console.log(`PinterestBusinessV3 render: ${pct}%`);
      }
    },
  });
  fs.copyFileSync(outMp4, path.join(workspaceOut, "pinterest_business_final.mp4"));
  console.log("PinterestBusinessV3 MP4 complete:", outMp4);
}
