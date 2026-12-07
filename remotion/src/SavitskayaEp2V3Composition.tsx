import React, { useEffect, useRef, useState } from "react";
import {
  AbsoluteFill,
  Audio,
  continueRender,
  delayRender,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { fontCondensed, fontTypewriter } from "./fonts";
import {
  buildGrainTiles,
  clamp,
  drawRedactionBar,
  drawRubberStamp,
  drawTornHeadline,
  easeOutCubic,
  lerp,
  mulberry32,
  prog,
} from "./PepsiNavyKit";
import {
  aeBellFast,
  aeBellSoft,
  applyObsionOpticalPostFX,
  bellPulse,
  buildObsionParticleField,
  clearShadow,
  createObsionPostFXBuffers,
  draw3DDepthParticles,
  ObsionCamState,
  ObsionParticleField,
  ObsionPostFXBuffers,
  zFactor,
} from "./ObsionCameraEngine";
import {
  applyWhipPanBlur,
  drawArchivalBroadsheet,
  drawAtcRadar,
  drawCover,
  drawFitWidth,
  drawLightLeakFlash,
  drawTopBottomScrim,
  drawWaterfallWord,
  getFilteredImage,
  SAVITSKAYA_ASSET_PATHS,
  SavitskayaAssets,
  traceTornPaperSheet,
} from "./SavitskayaKit";

export const SAVITSKAYA_EP2_DURATION = 3510; // 117.0s @ 30fps (clean 2.4s closing Reading Hold)
export const SAVITSKAYA_EP2_FPS = 30;

export const SavitskayaEp2V3Composition: React.FC = () => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const grainRef = useRef<HTMLCanvasElement[] | null>(null);
  const particlesRef = useRef<ObsionParticleField | null>(null);
  const postFxRef = useRef<ObsionPostFXBuffers | null>(null);
  const [assets, setAssets] = useState<SavitskayaAssets | null>(null);
  const [handle] = useState(() => delayRender("Load Savitskaya Ep2 v3 assets"));

  useEffect(() => {
    let cancelled = false;
    const loadImg = (rel: string): Promise<HTMLImageElement> =>
      new Promise((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.onload = () => resolve(img);
        img.onerror = (e) => reject(new Error(`Failed ${rel}: ${e}`));
        img.src = staticFile(rel);
      });

    Promise.all([
      document.fonts.ready,
      ...SAVITSKAYA_ASSET_PATHS.map(([, p]) => loadImg(p)),
    ])
      .then((res) => {
        if (cancelled) return;
        const map = {} as SavitskayaAssets;
        SAVITSKAYA_ASSET_PATHS.forEach(([k], idx) => {
          map[k] = res[idx + 1] as HTMLImageElement;
        });
        grainRef.current = buildGrainTiles();
        particlesRef.current = buildObsionParticleField(
          { minX: -700, maxX: 700, minY: -1100, maxY: 1100 },
          44,
          "warm",
          1982
        );
        setAssets(map);
        continueRender(handle);
      })
      .catch((err) => {
        console.error(err);
        continueRender(handle);
      });

    return () => {
      cancelled = true;
    };
  }, [handle]);

  useEffect(() => {
    if (!assets || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    if (!postFxRef.current) {
      postFxRef.current = createObsionPostFXBuffers(width, height);
    }

    const W = width;
    const H = height;
    const f = frame;

    ctx.fillStyle = "#0B0E14";
    ctx.fillRect(0, 0, W, H);

    let camSpeed = 14;
    let isLightScene = false;
    let lampTint: "warm" | "cool" = "cool";

    // ========================================================================
    // BEAT 1 (0..171): FULL-BLEED 2.5D AN-24 OVER 5 KM CLOUD DROP
    // ========================================================================
    if (f < 171) {
      const u = clamp(f / 170, 0, 1);
      const zoom = Math.exp(lerp(Math.log(1.06), Math.log(1.22), aeBellSoft(u)));
      const roll = lerp(-0.016, 0.014, aeBellSoft(u));

      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.rotate(roll * 0.45);
      const bgZ = zoom * zFactor(-180) * 1.54;
      ctx.scale(bgZ, bgZ);
      drawCover(ctx, getFilteredImage(assets.an24Flying, "blur(6px) brightness(0.72) contrast(1.2)", 720), W, H, 0.35, 0.5);
      ctx.fillStyle = "rgba(8, 16, 28, 0.52)";
      ctx.fillRect(-W / 2, -H / 2, W, H);
      ctx.restore();

      drawAtcRadar(ctx, W / 2, H * 0.56, f, "cyan");

      drawWaterfallWord(ctx, "УПАСТЬ С 5 КИЛОМЕТРОВ", W / 2, 295, 84, "#F5ECD8", f, 2, 62, 6);
      drawWaterfallWord(ctx, "И ВЫЖИТЬ", W / 2, 448, 144, "#E3322C", f, 62, 74, 6);

      ctx.save();
      ctx.translate(W / 2 + lerp(-22, 22, aeBellSoft(u)), H / 2 + 115);
      ctx.rotate(roll - 0.04);
      const fgZ = zoom * zFactor(55);
      ctx.scale(fgZ, fgZ);
      ctx.shadowColor = "rgba(0,0,0,0.84)";
      ctx.shadowBlur = 42;
      ctx.shadowOffsetY = 22;
      // Sized cleanly at W * 0.66 so full СССР-46472 An-24RV stays 100% intact nose-to-tail with safe margins through Beat 1!
      drawFitWidth(ctx, assets.an24FlyingFg, W * 0.66);
      clearShadow(ctx);
      ctx.restore();

      drawWaterfallWord(ctx, "НЕСКОЛЬКО ДНЕЙ В ТАЙГЕ", W / 2, 1545, 72, "#E8CA8C", f, 102, 54, 6);
    }

    // ========================================================================
    // BEAT 2 (155..296): TORN PAPER WIPE -> 3 × 25 RUBLES = 75 RUBLES!
    // ========================================================================
    if (f >= 155 && f < 296) {
      isLightScene = true;
      const localF = f - 155;
      const wipeU = clamp(localF / 14, 0, 1);
      const wipeLeftX = lerp(W + 60, -60, aeBellFast(wipeU));
      const holdU = clamp((localF - 12) / 130, 0, 1);
      const tableZoom = Math.exp(lerp(0, Math.log(1.07), aeBellSoft(holdU)));

      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,0.82)";
      ctx.shadowBlur = 46;
      ctx.shadowOffsetX = -22;
      ctx.fillStyle = "#EFE4CC";
      traceTornPaperSheet(ctx, wipeLeftX, -60, W + 120, H + 60, 75);
      ctx.fill();
      clearShadow(ctx);
      ctx.clip();

      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.globalAlpha = 0.46;
      drawCover(ctx, assets.paper, W * 1.25, H * 1.25);
      ctx.restore();

      // Subtle archival tarmac halftone strip on Beat 2 sheet (cached!)
      ctx.save();
      ctx.beginPath();
      ctx.rect(72, 284, W - 144, 245);
      ctx.clip();
      ctx.globalAlpha = 0.18;
      ctx.translate(W / 2, 405);
      drawCover(ctx, getFilteredImage(assets.an24Tarmac, "grayscale(100%) contrast(1.3) sepia(0.35)", 960), W - 120, 290, 0.55);
      ctx.restore();

      ctx.strokeStyle = "rgba(42, 32, 22, 0.32)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(72, 266);
      ctx.lineTo(W - 72, 266);
      ctx.stroke();
      ctx.font = `700 34px ${fontTypewriter}, monospace`;
      ctx.fillStyle = "rgba(38, 28, 18, 0.86)";
      ctx.textAlign = "center";
      ctx.fillText("ПО СЛОВАМ ЛАРИСЫ САВИЦКОЙ · 1981", W / 2, 232);

      // Synchronized immediately with the torn paper wipe (zero blank cream frame!)
      drawWaterfallWord(ctx, "КОМПЕНСАЦИЯ", W / 2, 355, 112, "#16120E", f, 158, 54, 6, false);
      drawWaterfallWord(ctx, "75 РУБЛЕЙ", W / 2, 522, 150, "#C41E1E", f, 206, 68, 6, false);

      // THREE authentic 1961 25-ruble purple Soviet banknotes slamming in (= 75 RUBLES!)
      ctx.save();
      ctx.translate(W / 2, 1060);
      ctx.scale(tableZoom, tableZoom);
      const bills: [number, number, number, number, number][] = [
        [158, -95, -165, -0.09, -450],
        [176, 85, -10, 0.06, 520],
        [194, -35, 145, -0.03, -450],
      ];
      for (const [sf, tx, ty, rot, startX] of bills) {
        if (f >= sf) {
          const bIn = easeOutCubic(prog(f, sf, 12));
          ctx.save();
          ctx.translate(lerp(startX, tx, bIn), ty);
          ctx.rotate(rot);
          ctx.shadowColor = "rgba(0,0,0,0.44)";
          ctx.shadowBlur = 28;
          ctx.shadowOffsetY = 14;
          ctx.drawImage(assets.ruble25, -310, -155, 620, 310);
          clearShadow(ctx);
          ctx.restore();
        }
      }
      ctx.restore();

      drawRubberStamp(ctx, W / 2, 1535, "3 × 25 РУБЛЕЙ · 1961", -0.025, 240, f, 64);
      ctx.restore();
      if (wipeU < 1) camSpeed = 80;
    }

    // ========================================================================
    // BEAT 3 (296..456): LARISA ARCHIVAL PORTRAIT + EXACT ATTRIBUTION
    // ========================================================================
    if (f >= 296 && f < 456) {
      const localF = f - 296;
      const u = clamp(localF / 160, 0, 1);
      const zoom = Math.exp(lerp(Math.log(1.06), Math.log(1.20), aeBellSoft(u)));

      ctx.save();
      ctx.translate(W / 2, H / 2 + 45);
      ctx.scale(zoom, zoom);
      drawCover(ctx, getFilteredImage(assets.larisaBwPortrait, "grayscale(100%) blur(1.8px) contrast(1.18)", 900), W * 1.12, H * 1.12, 0.22, 0.5);
      ctx.fillStyle = "rgba(8, 10, 14, 0.36)";
      ctx.fillRect(-W * 0.6, -H * 0.6, W * 1.2, H * 1.2);
      ctx.restore();

      drawTopBottomScrim(ctx, W, H, 600, 0.85, 520, 0.84);
      drawWaterfallWord(ctx, "ПО СЛОВАМ", W / 2, 295, 76, "#E8CA8C", f, 328, 52, 6);
      drawWaterfallWord(ctx, "ЛАРИСЫ САВИЦКОЙ", W / 2, 415, 98, "#F5ECD8", f, 348, 62, 6);

      if (f >= 385) {
        ctx.save();
        ctx.translate(W / 2, 1545);
        drawTornHeadline(
          ctx,
          0,
          0,
          [{ text: "ВЫПЛАТА «АЭРОФЛОТА» · ", accent: "75 РУБЛЕЙ", size: 46 }],
          -0.01,
          752,
          assets.paper,
          prog(f, 385, 14),
          28,
          16
        );
        ctx.restore();
      }
    }

    // ========================================================================
    // BEAT 4 (456..608): FLASHBACK STROBE -> "К МОМЕНТУ ПАДЕНИЯ"
    // ========================================================================
    if (f >= 456 && f < 608) {
      const localF = f - 456;
      if (localF < 42) {
        const strobeImgs = [
          assets.an24Flying,
          assets.tu16Flying,
          assets.an24Cabin,
          assets.taigaAerial,
          assets.birchCrash,
          assets.an24Tarmac,
        ];
        const idx = Math.floor(localF / 7) % strobeImgs.length;
        const subU = (localF % 7) / 7;
        ctx.save();
        ctx.translate(W / 2, H / 2);
        ctx.rotate((idx % 2 === 0 ? 1 : -1) * 0.036);
        ctx.scale(lerp(1.12, 1.26, subU), lerp(1.12, 1.26, subU));
        drawCover(ctx, strobeImgs[idx], W, H, 0.45, 0.5);
        ctx.restore();

        ctx.save();
        ctx.fillStyle = "rgba(10, 12, 16, 0.90)";
        ctx.fillRect(0, H / 2 - 96, W, 192);
        ctx.fillStyle = "#D42622";
        ctx.fillRect(0, H / 2 - 100, W, 6);
        ctx.fillRect(0, H / 2 + 94, W, 6);
        ctx.font = `700 94px ${fontCondensed}, sans-serif`;
        ctx.fillStyle = "#F7EFE0";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("К МОМЕНТУ ПАДЕНИЯ", W / 2, H / 2 + 2);
        ctx.restore();
        if (localF % 7 === 0) drawLightLeakFlash(ctx, W, H, 0.45, "amber");
        camSpeed = 75;
      } else {
        // Settle cleanly onto aerial taiga canopy zooming into impact zone
        const u = clamp((localF - 42) / 110, 0, 1);
        const zoom = Math.exp(lerp(Math.log(1.06), Math.log(1.24), aeBellSoft(u)));
        ctx.save();
        ctx.translate(W / 2, H / 2);
        ctx.scale(zoom, zoom);
        drawCover(ctx, getFilteredImage(assets.taigaAerial, "saturate(0.55) contrast(1.15)", 1100), W * 1.14, H * 1.14, 0.5, 0.5);
        ctx.fillStyle = "rgba(8, 16, 26, 0.46)";
        ctx.fillRect(-W * 0.6, -H * 0.6, W * 1.2, H * 1.2);
        ctx.restore();

        drawTopBottomScrim(ctx, W, H, 620, 0.84, 480, 0.78);
        drawWaterfallWord(ctx, "ЛАРИСЕ", W / 2, 325, 118, "#E8CA8C", f, 536, 62, 6);
        drawWaterfallWord(ctx, "НЕВЕРОЯТНО ПОВЕЗЛО", W / 2, 456, 92, "#F5ECD8", f, 554, 68, 6);
      }
    }

    // ========================================================================
    // BEAT 5 (608..805): FULL-BLEED MISTY YOUNG BIRCHES SOFTENING THE IMPACT
    // ========================================================================
    if (f >= 608 && f < 805) {
      const localF = f - 608;
      const u = clamp(localF / 197, 0, 1);
      const zoom = Math.exp(lerp(Math.log(1.06), Math.log(1.22), aeBellSoft(u)));

      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.scale(zoom, zoom);
      drawCover(ctx, assets.birchCrash, W * 1.12, H * 1.12, 0.50, 0.5);
      ctx.fillStyle = "rgba(8, 16, 24, 0.28)";
      ctx.fillRect(-W * 0.6, -H * 0.6, W * 1.2, H * 1.2);
      ctx.restore();

      drawTopBottomScrim(ctx, W, H, 640, 0.84, 480, 0.78);
      drawWaterfallWord(ctx, "МОЛОДЫЕ БЕРЁЗЫ", W / 2, 320, 108, "#F5ECD8", f, 692, 64, 6);
      drawWaterfallWord(ctx, "СМЯГЧИЛИ УДАР", W / 2, 452, 118, "#E3322C", f, 738, 70, 6);
      drawWaterfallWord(ctx, "ОБЛОМОК ФЮЗЕЛЯЖА", W / 2, 1550, 66, "#E8CA8C", f, 635, 52, 6);
    }

    // ========================================================================
    // BEAT 6 (805..1007): SOLEMN QUIET TRIBUTE — "ЕЁ МУЖ ПОГИБ"
    // ========================================================================
    if (f >= 805 && f < 1007) {
      const localF = f - 805;
      const u = clamp(localF / 190, 0, 1);
      const camZoom = Math.exp(lerp(Math.log(1.06), Math.log(1.18), aeBellSoft(u)));
      const exitU = clamp((f - 995) / 11, 0, 1);
      const exitX = lerp(0, -W, aeBellFast(exitU));

      ctx.save();
      ctx.beginPath();
      ctx.rect(exitX, 0, W + 2, H);
      ctx.clip();

      // Desaturated solemn monochrome bokeh of the young wedding couple (cached!)
      ctx.save();
      ctx.translate(W / 2 + exitX, H / 2);
      const bgZ = camZoom * zFactor(-200) * 1.54;
      ctx.scale(bgZ, bgZ);
      drawCover(ctx, getFilteredImage(assets.larisaCouple, "grayscale(100%) blur(10px) brightness(0.55)", 640), W, H, 0.35, 0.5);
      ctx.fillStyle = "rgba(6, 8, 12, 0.45)";
      ctx.fillRect(-W / 2, -H / 2, W, H);
      ctx.restore();

      ctx.save();
      ctx.translate(W / 2 + exitX * 1.06, H / 2 + 375);
      const fgZ = camZoom * zFactor(95);
      ctx.scale(fgZ, fgZ);
      ctx.shadowColor = "rgba(0,0,0,0.84)";
      ctx.shadowBlur = 38;
      drawFitWidth(ctx, getFilteredImage(assets.larisaCoupleFg, "grayscale(100%) contrast(1.16) brightness(0.86)", 1100), W * 1.32);
      clearShadow(ctx);
      ctx.restore();

      drawTopBottomScrim(ctx, W, H, 640, 0.86, 480, 0.82);
      if (f < 938) {
        drawWaterfallWord(ctx, "ВОКРУГ ТОЛЬКО", W / 2 + exitX, 315, 92, "#E8CA8C", f, 814, 56, 6);
        drawWaterfallWord(ctx, "ОБЛОМКИ САМОЛЁТА", W / 2 + exitX, 444, 96, "#F5ECD8", f, 842, 62, 6);
      } else {
        drawWaterfallWord(ctx, "ЕЁ МУЖ ПОГИБ", W / 2 + exitX, 390, 126, "#E3322C", f, 940, 62, 6);
      }

      ctx.restore();
      if (exitU > 0) camSpeed = 88;
    }

    // ========================================================================
    // BEAT 7 (995..1208): AMUR RIVER & IMPASSABLE WILD TAIGA
    // ========================================================================
    if (f >= 995 && f < 1208) {
      const localF = f - 995;
      const inU = clamp(localF / 11, 0, 1);
      const inX = lerp(W, 0, aeBellFast(inU));
      const u = clamp(localF / 213, 0, 1);
      const zoom = Math.exp(lerp(Math.log(1.06), Math.log(1.24), aeBellSoft(u)));

      ctx.save();
      ctx.beginPath();
      ctx.rect(inX, 0, W + 2, H);
      ctx.clip();

      ctx.save();
      ctx.translate(W / 2 + inX, H / 2);
      ctx.scale(zoom, zoom);
      drawCover(ctx, getFilteredImage(assets.amurRiver, "saturate(0.50) contrast(1.15) brightness(0.82)", 1100), W * 1.14, H * 1.14, 0.55, 0.5);
      ctx.fillStyle = "rgba(8, 18, 28, 0.42)";
      ctx.fillRect(-W * 0.6, -H * 0.6, W * 1.2, H * 1.2);
      ctx.restore();

      drawTopBottomScrim(ctx, W, H, 640, 0.84, 520, 0.82);
      drawWaterfallWord(ctx, "ПЫТАЛАСЬ ВЫЙТИ К ЛЮДЯМ", W / 2 + inX, 320, 76, "#F5ECD8", f, 1008, 58, 6);
      drawWaterfallWord(ctx, "ТАЙГА И РЕКА", W / 2 + inX, 452, 120, "#E3322C", f, 1086, 68, 6);
      drawWaterfallWord(ctx, "ПРИШЛОСЬ ВЕРНУТЬСЯ", W / 2 + inX, 1545, 76, "#E8CA8C", f, 1136, 56, 6);

      ctx.restore();
      if (inU < 1) camSpeed = 90;
    }

    // ========================================================================
    // BEAT 8 (1208..1436): SHELTERING UNDER WING SKIN & SEAT COVERS IN RAIN
    // ========================================================================
    if (f >= 1208 && f < 1436) {
      const localF = f - 1208;
      const u = clamp(localF / 228, 0, 1);
      const zoom = Math.exp(lerp(Math.log(1.22), Math.log(1.38), aeBellSoft(u)));

      ctx.save();
      ctx.translate(W / 2, H / 2 - 120);
      ctx.scale(zoom, zoom);
      drawCover(ctx, assets.birchCrash, W * 1.14, H * 1.14, 0.82, 0.5);
      ctx.fillStyle = "rgba(6, 14, 24, 0.42)";
      ctx.fillRect(-W * 0.6, -H * 0.6, W * 1.2, H * 1.2);
      ctx.restore();

      // Subtle cinematic angled silver rain streaks across the foggy clearing!
      const rng = mulberry32(198108);
      ctx.save();
      ctx.strokeStyle = "rgba(210, 228, 244, 0.30)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 42; i++) {
        const bx = rng() * W;
        const spd = lerp(34, 56, rng());
        const len = lerp(32, 68, rng());
        const by = ((rng() * H) + localF * spd) % (H + 80) - 40;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx - len * 0.14, by + len);
        ctx.stroke();
      }
      ctx.restore();

      drawTopBottomScrim(ctx, W, H, 660, 0.86, 480, 0.78);
      drawWaterfallWord(ctx, "УКРЫВАЛАСЬ ОТ ДОЖДЯ", W / 2, 305, 84, "#F5ECD8", f, 1220, 58, 6);
      drawWaterfallWord(ctx, "ОБШИВКОЙ И ЧЕХЛАМИ", W / 2, 434, 86, "#E8CA8C", f, 1286, 62, 6);
      drawWaterfallWord(ctx, "ТРОЕ СУТОК В ТАЙГЕ", W / 2, 1550, 74, "#E3322C", f, 1345, 54, 6);
    }

    // ========================================================================
    // BEAT 9 (1436..1580): FULL-BLEED AEROFLOT MI-8 SEARCH & RESCUE TEAM ON DAY 3!
    // ========================================================================
    if (f >= 1436 && f < 1580) {
      const localF = f - 1436;
      const u = clamp(localF / 144, 0, 1);
      const camZoom = Math.exp(lerp(Math.log(1.08), Math.log(1.24), aeBellSoft(u)));

      // Full-bleed late-August Siberian birch-taiga Mil Mi-8 search & rescue plate!
      ctx.save();
      ctx.translate(W / 2, H / 2 + 28);
      ctx.scale(camZoom, camZoom);
      drawCover(ctx, assets.mi8Aeroflot, W * 1.12, H * 1.12, 0.50, 0.50);
      ctx.fillStyle = "rgba(8, 16, 24, 0.16)";
      ctx.fillRect(-W * 0.6, -H * 0.6, W * 1.2, H * 1.2);
      ctx.restore();

      drawTopBottomScrim(ctx, W, H, 620, 0.80, 460, 0.78);
      drawWaterfallWord(ctx, "ПОИСКОВАЯ ОПЕРАЦИЯ", W / 2, 238, 66, "#E8CA8C", f, 1444, 50, 6);
      drawWaterfallWord(ctx, "3-Й ДЕНЬ", W / 2, 456, 178, "#E3322C", f, 1456, 72, 6);
      drawWaterfallWord(ctx, "ПОИСКОВАЯ ГРУППА", W / 2, 1545, 84, "#F5ECD8", f, 1495, 56, 6);
    }

    // ========================================================================
    // BEAT 10 (1580..1776): RESCUE RADIO — "СНАЧАЛА НЕ ПОВЕРИЛ"
    // ========================================================================
    if (f >= 1580 && f < 1776) {
      const localF = f - 1580;
      const u = clamp(localF / 196, 0, 1);
      const zoom = Math.exp(lerp(Math.log(1.06), Math.log(1.20), aeBellSoft(u)));

      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.scale(zoom, zoom);
      drawCover(ctx, assets.rescueRadio, W * 1.12, H * 1.12, 0.52, 0.5);
      ctx.restore();

      ctx.save();
      ctx.translate(W / 2, 745);
      for (let i = -18; i <= 18; i++) {
        const bh = 8 + Math.abs(Math.sin(f * 0.34 + i * 0.62) * Math.cos(f * 0.19 - i * 0.35)) * 54;
        ctx.fillStyle = "rgba(230, 56, 48, 0.78)";
        ctx.fillRect(i * 20 - 5, -bh / 2, 10, bh);
      }
      ctx.restore();

      drawTopBottomScrim(ctx, W, H, 680, 0.85, 340, 0.60);
      drawWaterfallWord(ctx, "СПАСАТЕЛИ ПОТРЯСЕНЫ", W / 2, 295, 82, "#E8CA8C", f, 1586, 56, 6);
      drawWaterfallWord(ctx, "НЕ ПОВЕРИЛ В ВЫЖИВШУЮ", W / 2, 422, 84, "#F5ECD8", f, 1668, 62, 6);
    }

    // ========================================================================
    // BEAT 11 (1776..2054): INVESTIGATION — CIVILIAN × MILITARY ATC FAILURE
    // ========================================================================
    if (f >= 1776 && f < 2054) {
      const localF = f - 1776;
      const u = clamp(localF / 260, 0, 1);
      const camZoom = Math.exp(lerp(Math.log(1.06), Math.log(1.20), aeBellSoft(u)));

      ctx.save();
      ctx.translate(W / 2, H / 2);
      const bgZ = camZoom * zFactor(-180) * 1.54;
      ctx.scale(bgZ, bgZ);
      drawCover(ctx, getFilteredImage(assets.tu16Flying, "blur(6px) brightness(0.56) contrast(1.25)", 720), W, H, 0.3, 0.5);
      ctx.fillStyle = "rgba(10, 14, 24, 0.56)";
      ctx.fillRect(-W / 2, -H / 2, W, H);
      ctx.restore();

      drawAtcRadar(ctx, W / 2, H * 0.57, localF, "alert");

      drawWaterfallWord(ctx, "РАССЛЕДОВАНИЕ", W / 2, 290, 110, "#F5ECD8", f, 1782, 64, 6);
      drawWaterfallWord(ctx, "СБОЙ ВОЕННЫХ И ГРАЖДАНСКИХ", W / 2, 415, 58, "#E3322C", f, 1865, 54, 6);

      // Both aircraft converging STRICTLY NOSE-FIRST!
      ctx.save();
      ctx.translate(W / 2 - 115 + lerp(-30, 30, u), 920);
      ctx.rotate(-0.03);
      ctx.shadowColor = "rgba(0,0,0,0.85)";
      ctx.shadowBlur = 36;
      drawFitWidth(ctx, assets.an24FlyingFg, 680);
      clearShadow(ctx);
      ctx.restore();

      ctx.save();
      ctx.translate(W / 2 + 95 + lerp(35, -35, u), 1235);
      ctx.rotate(0.03);
      ctx.scale(-1, 1); // Flip so Tu-16K nose points LEFT (nose-first!)
      ctx.shadowColor = "rgba(0,0,0,0.85)";
      ctx.shadowBlur = 36;
      drawFitWidth(ctx, assets.tu16FlyingFg, 820);
      clearShadow(ctx);
      ctx.restore();

      drawWaterfallWord(ctx, "СЛУЖБЫ УПРАВЛЕНИЯ ДВИЖЕНИЕМ", W / 2, 1555, 50, "#E8CA8C", f, 1955, 48, 6);
    }

    // ========================================================================
    // BEAT 12 (2038..2166): TORN PAPER WIPE -> CLASSIFIED ARCHIVE DOSSIER
    // ========================================================================
    if (f >= 2038 && f < 2166) {
      isLightScene = true;
      const localF = f - 2038;
      const wipeU = clamp(localF / 14, 0, 1);
      const wipeLeftX = lerp(W + 60, -60, aeBellFast(wipeU));
      const bgZoom = Math.exp(lerp(Math.log(1.10), Math.log(1.03), aeBellSoft(clamp(localF / 128, 0, 1))));

      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,0.82)";
      ctx.shadowBlur = 46;
      ctx.shadowOffsetX = -22;
      ctx.fillStyle = "#EAE0C9";
      traceTornPaperSheet(ctx, wipeLeftX, -60, W + 120, H + 60, 2038);
      ctx.fill();
      clearShadow(ctx);
      ctx.clip();

      drawArchivalBroadsheet(
        ctx,
        W,
        H,
        assets.paper,
        assets.tu16Front,
        assets.an24Tarmac,
        "ДЕЛО № 811 · КОМИССИЯ ПО РАССЛЕДОВАНИЮ",
        "МАТЕРИАЛЫ ОГРАНИЧЕННОГО ДОСТУПА",
        bgZoom,
        0.45,
        0.52
      );

      drawWaterfallWord(ctx, "ПОДРОБНОСТИ", W / 2, 810, 114, "#15120F", f, 2050, 62, 5, false);
      drawWaterfallWord(ctx, "ОСТАВАЛИСЬ ЗАКРЫТЫМИ", W / 2, 940, 82, "#C41E1E", f, 2086, 66, 5, false);
      drawRubberStamp(ctx, W / 2, 1130, "ЗАСЕКРЕЧЕНО", -0.04, 2100, f, 76);

      ctx.restore();
      if (wipeU < 1) camSpeed = 80;
    }

    // ========================================================================
    // BEAT 13 (2166..2410): LARISA'S MEMORY OF THE SOVIET PRESS COVER-UP
    // ========================================================================
    if (f >= 2166 && f < 2410) {
      const localF = f - 2166;
      const u = clamp(localF / 230, 0, 1);
      const zoom = Math.exp(lerp(Math.log(1.06), Math.log(1.20), aeBellSoft(u)));

      ctx.save();
      ctx.translate(W / 2, H / 2 + 45);
      ctx.scale(zoom, zoom);
      drawCover(ctx, getFilteredImage(assets.larisaBwPortrait, "grayscale(100%) blur(1.8px) contrast(1.18)", 900), W * 1.12, H * 1.12, 0.22, 0.5);
      ctx.fillStyle = "rgba(8, 10, 14, 0.36)";
      ctx.fillRect(-W * 0.6, -H * 0.6, W * 1.2, H * 1.2);
      ctx.restore();

      drawTopBottomScrim(ctx, W, H, 620, 0.86, 520, 0.84);
      drawWaterfallWord(ctx, "ПО ВОСПОМИНАНИЯМ ЛАРИСЫ", W / 2, 290, 64, "#E8CA8C", f, 2172, 50, 6);
      drawWaterfallWord(ctx, "СОВЕТСКАЯ ПРЕССА", W / 2, 412, 100, "#F5ECD8", f, 2270, 62, 6);
      drawWaterfallWord(ctx, "ИЗМЕНИЛА ОБСТОЯТЕЛЬСТВА", W / 2, 1540, 72, "#E3322C", f, 2320, 54, 6);
    }

    // ========================================================================
    // BEAT 14 (2394..2568): TORN PAPER WIPE -> "САМОДЕЛЬНЫЙ АППАРАТ" STORY
    // ========================================================================
    if (f >= 2394 && f < 2568) {
      isLightScene = true;
      const localF = f - 2394;
      const wipeU = clamp(localF / 14, 0, 1);
      const wipeLeftX = lerp(W + 60, -60, aeBellFast(wipeU));
      const bgZoom = Math.exp(lerp(Math.log(1.10), Math.log(1.03), aeBellSoft(clamp(localF / 174, 0, 1))));

      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,0.82)";
      ctx.shadowBlur = 46;
      ctx.shadowOffsetX = -22;
      ctx.fillStyle = "#EAE0C9";
      traceTornPaperSheet(ctx, wipeLeftX, -60, W + 120, H + 60, 2394);
      ctx.fill();
      clearShadow(ctx);
      ctx.clip();

      drawArchivalBroadsheet(
        ctx,
        W,
        H,
        assets.paper,
        assets.an24Tarmac,
        assets.birchCrash,
        "ПО ВОСПОМИНАНИЯМ ЛАРИСЫ САВИЦКОЙ · ПЕЧАТЬ",
        "ВЕРСИЯ В ПРЕССЕ БЕЗ УПОМИНАНИЯ АВИАКАТАСТРОФЫ",
        bgZoom,
        0.52,
        0.55
      );

      drawRedactionBar(ctx, 160, 525, 760, 26, prog(f, 2418, 10), -0.04, "rgba(196, 24, 24, 0.90)");

      // Synchronized immediately with wipe (zero 2.5s blank center!) + plain headline (Rule 4.4 Quote Hygiene!)
      drawWaterfallWord(ctx, "САМОДЕЛЬНЫЙ", W / 2, 808, 106, "#15120F", f, 2406, 58, 5, false);
      drawWaterfallWord(ctx, "ЛЕТАТЕЛЬНЫЙ АППАРАТ", W / 2, 938, 82, "#C41E1E", f, 2440, 62, 5, false);
      drawRubberStamp(ctx, W / 2, 1130, "ОФИЦИАЛЬНАЯ ВЕРСИЯ", -0.03, 2475, f, 62);

      ctx.restore();
      if (wipeU < 1) camSpeed = 80;
    }

    // ========================================================================
    // BEAT 15 (2568..2718): LONG REHABILITATION — WARMING FROM DARKNESS
    // ========================================================================
    if (f >= 2568 && f < 2718) {
      lampTint = "warm";
      const localF = f - 2568;
      const u = clamp(localF / 150, 0, 1);
      const zoom = Math.exp(lerp(Math.log(1.16), Math.log(1.06), aeBellSoft(u)));

      ctx.save();
      ctx.translate(W / 2, H / 2 + 45);
      ctx.scale(zoom, zoom);
      drawCover(ctx, getFilteredImage(assets.larisaBwPortrait, "grayscale(75%) sepia(0.28) blur(1.8px) contrast(1.10)", 900), W * 1.12, H * 1.12, 0.22, 0.5);
      ctx.fillStyle = "rgba(24, 18, 14, 0.34)";
      ctx.fillRect(-W * 0.6, -H * 0.6, W * 1.2, H * 1.2);
      ctx.restore();

      drawTopBottomScrim(ctx, W, H, 600, 0.80, 480, 0.78);
      drawWaterfallWord(ctx, "ДОЛГАЯ", W / 2, 325, 118, "#E8CA8C", f, 2588, 56, 6);
      drawWaterfallWord(ctx, "РЕАБИЛИТАЦИЯ", W / 2, 456, 122, "#F5ECD8", f, 2608, 64, 6);
    }

    // ========================================================================
    // BEAT 16 (2718..2906): FULL-BLEED TRIUMPH — LARISA & SON GEORGY BOARDING AEROFLOT!
    // ========================================================================
    if (f >= 2718 && f < 2906) {
      lampTint = "warm";
      const localF = f - 2718;
      const u = clamp(localF / 188, 0, 1);
      const camZoom = Math.exp(lerp(Math.log(1.06), Math.log(1.20), aeBellSoft(u)));
      const roll = lerp(-0.012, 0.010, aeBellSoft(u));

      // Full-bleed authentic photo of Larisa & young son Georgy boarding an Aeroflot airliner (zero double-ghost, zero ribbon over Georgy's face!)
      ctx.save();
      ctx.translate(W / 2, H / 2 + 120);
      ctx.rotate(roll);
      ctx.scale(camZoom, camZoom);
      drawCover(ctx, assets.larisaSon, W * 1.12, H * 1.12, 0.52, 0.48);
      ctx.fillStyle = "rgba(18, 14, 10, 0.16)";
      ctx.fillRect(-W * 0.6, -H * 0.6, W * 1.2, H * 1.2);
      ctx.restore();

      drawTopBottomScrim(ctx, W, H, 680, 0.86, 380, 0.62);
      drawWaterfallWord(ctx, "ВЕРНУЛАСЬ К ЖИЗНИ", W / 2, 260, 88, "#F7EFE0", f, 2736, 56, 6);
      drawWaterfallWord(ctx, "СТАЛА МАТЕРЬЮ", W / 2, 378, 96, "#E8CA8C", f, 2790, 60, 6);
      drawWaterfallWord(ctx, "И СНОВА ЛЕТАЕТ", W / 2, 502, 102, "#E3322C", f, 2838, 64, 6);
    }

    // ========================================================================
    // BEAT 17 (2906..3104): 2022 FILM «ОДНА» ON 35MM CINEMA PROJECTOR
    // ========================================================================
    if (f >= 2906 && f < 3104) {
      lampTint = "warm";
      const localF = f - 2906;
      const u = clamp(localF / 186, 0, 1);
      const zoom = Math.exp(lerp(Math.log(1.08), Math.log(1.22), aeBellSoft(u)));
      const exitU = clamp((f - 3092) / 11, 0, 1);
      const exitX = lerp(0, -W, aeBellFast(exitU));

      ctx.save();
      ctx.beginPath();
      ctx.rect(exitX, 0, W + 2, H);
      ctx.clip();

      ctx.save();
      ctx.translate(W / 2 + exitX, H / 2 + 80);
      ctx.scale(zoom, zoom);
      drawCover(ctx, assets.cinemaHook, W * 1.14, H * 1.14, 0.5, 0.5);
      ctx.restore();

      // Perforated 35mm cinema film sprocket strips
      ctx.fillStyle = "rgba(8, 8, 10, 0.86)";
      ctx.fillRect(exitX, 0, 56, H);
      ctx.fillRect(exitX + W - 56, 0, 56, H);
      ctx.fillStyle = "rgba(235, 215, 175, 0.28)";
      const scrollY = (localF * 11) % 86;
      for (let py = -86; py < H + 86; py += 86) {
        ctx.fillRect(exitX + 14, py + scrollY, 28, 44);
        ctx.fillRect(exitX + W - 42, py + scrollY, 28, 44);
      }

      drawTopBottomScrim(ctx, W, H, 700, 0.88, 300, 0.55);
      drawWaterfallWord(ctx, "2022 ГОД", W / 2 + exitX, 240, 74, "#E8CA8C", f, 2914, 52, 6);
      drawWaterfallWord(ctx, "ФИЛЬМ", W / 2 + exitX, 365, 114, "#F5ECD8", f, 2956, 62, 6);
      drawWaterfallWord(ctx, "«ОДНА»", W / 2 + exitX, 505, 168, "#E3322C", f, 2994, 72, 6);

      ctx.restore();
      if (exitU > 0) camSpeed = 88;
    }

    // ========================================================================
    // BEAT 18 (3092..3336): REAL 20-YEAR-OLD LARISA — BEYOND ANY SCRIPT
    // ========================================================================
    if (f >= 3092 && f < 3336) {
      lampTint = "warm";
      const localF = f - 3092;
      const inU = clamp(localF / 11, 0, 1);
      const inX = lerp(W, 0, aeBellFast(inU));
      const u = clamp(localF / 244, 0, 1);
      const camZoom = Math.exp(lerp(Math.log(1.06), Math.log(1.20), aeBellSoft(u)));

      ctx.save();
      ctx.beginPath();
      ctx.rect(inX, 0, W + 2, H);
      ctx.clip();

      ctx.save();
      ctx.translate(W / 2 + inX, H / 2);
      const bgZ = camZoom * zFactor(-200) * 1.54;
      ctx.scale(bgZ, bgZ);
      drawCover(ctx, getFilteredImage(assets.larisaCouple, "blur(9px) brightness(0.72)", 640), W, H, 0.35, 0.5);
      ctx.fillStyle = "rgba(28, 20, 14, 0.38)";
      ctx.fillRect(-W / 2, -H / 2, W, H);
      ctx.restore();

      ctx.save();
      ctx.translate(W / 2 + inX * 1.06, H / 2 + 375);
      const fgZ = camZoom * zFactor(95);
      ctx.scale(fgZ, fgZ);
      ctx.shadowColor = "rgba(0,0,0,0.78)";
      ctx.shadowBlur = 36;
      drawFitWidth(ctx, assets.larisaCoupleFg, W * 1.32);
      clearShadow(ctx);
      ctx.restore();

      drawTopBottomScrim(ctx, W, H, 640, 0.86, 560, 0.90);
      drawWaterfallWord(ctx, "НИКАКОЙ ФИЛЬМ", W / 2 + inX, 305, 92, "#E8CA8C", f, 3102, 60, 6);
      drawWaterfallWord(ctx, "НЕ ПЕРЕДАСТ ЭТОГО", W / 2 + inX, 430, 88, "#F5ECD8", f, 3165, 64, 6);
      drawWaterfallWord(ctx, "20-ЛЕТНЯЯ ДЕВУШКА", W / 2 + inX, 1555, 76, "#F7F1E3", f, 3260, 56, 6);

      ctx.restore();
      if (inU < 1) camSpeed = 90;
    }

    // ========================================================================
    // BEAT 19 (3336..3510): SERENE FINALE CLOSER (2.5s READING HOLD!)
    // ========================================================================
    if (f >= 3336) {
      lampTint = "warm";
      const localF = f - 3336;
      const u = clamp(localF / 174, 0, 1);
      const zoom = Math.exp(lerp(Math.log(1.16), Math.log(1.06), aeBellSoft(u)));

      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.scale(zoom, zoom);
      drawCover(ctx, assets.birchCrash, W * 1.12, H * 1.12, 0.36, 0.5);
      ctx.fillStyle = "rgba(10, 14, 20, 0.56)";
      ctx.fillRect(-W * 0.6, -H * 0.6, W * 1.2, H * 1.2);
      ctx.restore();

      drawTopBottomScrim(ctx, W, H, 520, 0.74, 520, 0.82);
      drawWaterfallWord(ctx, "ИНОГДА РЕАЛЬНОСТЬ", W / 2, 740, 90, "#F5ECD8", f, 3342, 62, 6);
      drawWaterfallWord(ctx, "НЕВЕРОЯТНЕЕ", W / 2, 875, 122, "#E3322C", f, 3386, 70, 6);
      drawWaterfallWord(ctx, "ЛЮБОГО СЦЕНАРИЯ", W / 2, 1012, 92, "#F5ECD8", f, 3412, 64, 6);

      ctx.save();
      ctx.font = `700 32px ${fontTypewriter}, monospace`;
      ctx.fillStyle = "#E8CA8C";
      ctx.textAlign = "center";
      ctx.fillText("НЕВЕРОЯТНО, НО БЫЛО · 1981", W / 2, 1575);
      ctx.restore();
    }

    // ========================================================================
    // 180-DEGREE SHUTTER WHIP-PAN HORIZONTAL MOTION BLUR ON WHIP CUTS!
    // ========================================================================
    for (const whipStart of [995, 3092]) {
      if (f >= whipStart && f <= whipStart + 11) {
        applyWhipPanBlur(ctx, canvas, postFxRef.current, W, H, bellPulse((f - whipStart) / 11));
      }
    }

    // 3D Atmospheric Dust Motes on dark beats
    if (particlesRef.current && !isLightScene) {
      const dustCam: ObsionCamState = {
        x: Math.sin(f * 0.02) * 30,
        y: Math.cos(f * 0.015) * 20,
        z: 1.0,
        rot: 0,
        vx: 0,
        vy: 0,
        speed: camSpeed,
      };
      draw3DDepthParticles(ctx, W, H, dustCam, f, particlesRef.current, SAVITSKAYA_EP2_FPS);
    }

    // Kodak 35mm Warm/Crimson Film-Burn Light-Leak Flashes on high-energy cuts!
    const flashes: [number, "amber" | "crimson", number][] = [
      [292, "amber", 0.78],
      [604, "crimson", 0.80],
      [1432, "amber", 0.76],
      [1772, "crimson", 0.84],
      [2162, "amber", 0.76],
      [2714, "amber", 0.86],
      [2902, "amber", 0.78],
      [3332, "amber", 0.82],
    ];
    for (const [sf, tone, amp] of flashes) {
      const p = bellPulse(prog(f, sf, 12));
      if (p > 0.01) drawLightLeakFlash(ctx, W, H, p * amp, tone);
    }

    // OBSION v2 Optical Post-FX
    applyObsionOpticalPostFX(
      ctx,
      canvas,
      postFxRef.current,
      W,
      H,
      f,
      isLightScene ? Math.min(camSpeed, 40) : camSpeed,
      grainRef.current,
      {
        bloomStrength: isLightScene ? 0.10 : 0.22,
        lampTint,
        lampAlpha: isLightScene ? 0.05 : 0.11,
        vignetteStrength: isLightScene ? 0.38 : 0.72,
      }
    );
  }, [assets, frame, width, height]);

  return (
    <AbsoluteFill style={{ backgroundColor: "#0B0E14" }}>
      <canvas
        ref={canvasRef}
        width={width}
        height={height}
        style={{ width: "100%", height: "100%", display: "block" }}
      />
      <Audio src={staticFile("audio/savitskaya_ep2_with_vo.mp3")} />
    </AbsoluteFill>
  );
};
