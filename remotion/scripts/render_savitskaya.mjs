import path from "node:path";
import fs from "node:fs";
import { openBrowser, renderMedia, renderStill, selectComposition } from "@remotion/renderer";

const serveUrl = path.resolve("build-savitskaya");
const mode = process.argv[2] || "covers";
const baseOut = path.resolve("../deliverables/savitskaya-1981");
const rootOut = path.resolve("..");

if (mode === "covers" || mode === "probes") {
  const browser = await openBrowser("chrome");
  try {
    if (mode === "covers") {
      for (const [id, fn] of [
        ["SavitskayaCover1", "savitskaya_ep1_cover.png"],
        ["SavitskayaCover2", "savitskaya_ep2_cover.png"],
      ]) {
        const c = await selectComposition({ serveUrl, id, puppeteerInstance: browser });
        const dst1 = path.join(baseOut, fn);
        const dst2 = path.join(rootOut, fn);
        await renderStill({
          composition: c,
          serveUrl,
          output: dst1,
          frame: 0,
          imageFormat: "png",
          puppeteerInstance: browser,
        });
        fs.copyFileSync(dst1, dst2);
        console.log("Rendered cover:", fn);
      }
    }

    if (mode === "probes") {
      const ep1Dir = path.join(baseOut, "ep1_probes");
      const ep2Dir = path.join(baseOut, "ep2_probes");
      fs.mkdirSync(ep1Dir, { recursive: true });
      fs.mkdirSync(ep2Dir, { recursive: true });

      const c1 = await selectComposition({ serveUrl, id: "SavitskayaEp1V3", puppeteerInstance: browser });
      for (const [f, name] of [
        [75, "01_cinema_hook"],
        [205, "02_an24_sky"],
        [249, "03_whip_blur"],
        [330, "04_cabin_memory"],
        [392, "05_strobe"],
        [510, "06_broadsheet"],
        [710, "07_larisa_1981_25d"],
        [840, "08_torn_wipe"],
        [975, "09_ticket_delay"],
        [1160, "10_tail_cabin"],
        [1310, "11_tarmac_fate"],
        [1610, "12_5220m_collision"],
        [1730, "13_tu16_breakup"],
        [1915, "14_freefall_taiga"],
        [2095, "15_film_miracles"],
        [2365, "16_seat_brace"],
        [2475, "17_birch_taiga"],
        [2855, "18_radio_alive"],
        [3010, "19_larisa_after"],
        [3165, "20_censored_press"],
        [3360, "21_ep1_cliffhanger"],
      ]) {
        await renderStill({
          composition: c1,
          serveUrl,
          output: path.join(ep1Dir, `${name}.png`),
          frame: f,
          imageFormat: "png",
          puppeteerInstance: browser,
        });
        console.log("Ep1 probe:", name);
      }

      const c2 = await selectComposition({ serveUrl, id: "SavitskayaEp2V3", puppeteerInstance: browser });
      for (const [f, name] of [
        [115, "01_5km_an24"],
        [161, "02_torn_wipe"],
        [265, "03_75_rubles"],
        [415, "04_larisa_attrib"],
        [476, "05_rewind_strobe"],
        [760, "06_birch_cushion"],
        [965, "07_husband_tribute"],
        [1000, "08_whip_blur"],
        [1185, "09_amur_river"],
        [1395, "10_rain_shelter"],
        [1540, "11_mi8_day3"],
        [1715, "12_radio_shock"],
        [1985, "13_atc_investigation"],
        [2130, "14_classified_dossier"],
        [2365, "15_press_memory"],
        [2535, "16_homemade_craft"],
        [2665, "17_rehabilitation"],
        [2865, "18_larisa_son_25d"],
        [3072, "19_film_odna_2022"],
        [3290, "20_20yo_girl"],
        [3460, "21_ep2_finale"],
      ]) {
        await renderStill({
          composition: c2,
          serveUrl,
          output: path.join(ep2Dir, `${name}.png`),
          frame: f,
          imageFormat: "png",
          puppeteerInstance: browser,
        });
        console.log("Ep2 probe:", name);
      }
    }
  } finally {
    await browser.close({ silent: true });
  }
}

if (mode === "ep1" || mode === "ep2") {
  const id = mode === "ep1" ? "SavitskayaEp1V3" : "SavitskayaEp2V3";
  const outMp4 = path.join(baseOut, `savitskaya_${mode}_final.mp4`);
  const comp = await selectComposition({ serveUrl, id, timeoutInMilliseconds: 120000 });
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
        console.log(`${id} render: ${pct}%`);
      }
    },
  });
  console.log(`${id} MP4 complete:`, outMp4);
}
