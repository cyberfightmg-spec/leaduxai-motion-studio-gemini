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
  drawAeroflotBoardingPass,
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

export const SAVITSKAYA_EP1_DURATION = 3410; // 113.67s @ 30fps (clean 2.2s closing Reading Hold)
export const SAVITSKAYA_EP1_FPS = 30;

export const SavitskayaEp1V3Composition: React.FC = () => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const grainRef = useRef<HTMLCanvasElement[] | null>(null);
  const particlesRef = useRef<ObsionParticleField | null>(null);
  const postFxRef = useRef<ObsionPostFXBuffers | null>(null);
  const [assets, setAssets] = useState<SavitskayaAssets | null>(null);
  const [handle] = useState(() => delayRender("Load Savitskaya Ep1 v3 assets"));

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
          1981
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
    // BEAT 1 (0..136): 1981 CINEMA PROJECTOR MACRO HOOK
    // ========================================================================
    if (f < 136) {
      lampTint = "warm";
      const u = clamp(f / 136, 0, 1);
      const zoom = Math.exp(lerp(Math.log(1.18), Math.log(1.06), aeBellSoft(u)));
      const roll = lerp(-0.014, 0.010, aeBellSoft(u));

      ctx.save();
      ctx.translate(W / 2, H / 2 + 65);
      ctx.rotate(roll);
      ctx.scale(zoom, zoom);
      drawCover(ctx, assets.cinemaHook, W * 1.12, H * 1.12, 0.5, 0.5);
      ctx.restore();

      drawTopBottomScrim(ctx, W, H, 740, 0.90, 260, 0.45);
      drawWaterfallWord(ctx, "ПРЕДСТАВЬТЕ...", W / 2, 220, 54, "#E8CA8C", f, 2, 42, 6);
      drawWaterfallWord(ctx, "ВЫ СМОТРИТЕ ФИЛЬМ", W / 2, 330, 96, "#F5ECD8", f, 24, 66, 6);
      drawWaterfallWord(ctx, "ОБ АВИАКАТАСТРОФЕ", W / 2, 458, 98, "#E3322C", f, 48, 72, 6);
    }

    // ========================================================================
    // BEAT 2 (136..256): FULL-BLEED 2.5D AEROFLOT AN-24 IN STORM SKY
    // ========================================================================
    if (f >= 136 && f < 256) {
      const localF = f - 136;
      const u = clamp(localF / 110, 0, 1);
      const zoom = Math.exp(lerp(Math.log(1.06), Math.log(1.22), aeBellSoft(u)));
      const roll = lerp(0.018, -0.016, aeBellSoft(u));
      const exitU = clamp((f - 244) / 11, 0, 1);
      const exitX = lerp(0, -W, aeBellFast(exitU));

      ctx.save();
      ctx.beginPath();
      ctx.rect(exitX, 0, W + 2, H);
      ctx.clip();

      // Background stormy clouds (cached pre-blurred sky -> zero per-frame blur cost!)
      ctx.save();
      ctx.translate(W / 2 + exitX, H / 2);
      ctx.rotate(roll * 0.45);
      const bgZ = zoom * zFactor(-180) * 1.54;
      ctx.scale(bgZ, bgZ);
      drawCover(ctx, getFilteredImage(assets.an24Flying, "blur(6px) brightness(0.76) contrast(1.18)", 720), W, H, 0.3, 0.5);
      ctx.fillStyle = "rgba(8, 16, 28, 0.56)";
      ctx.fillRect(-W / 2, -H / 2, W, H);
      ctx.restore();

      drawAtcRadar(ctx, W / 2 + exitX, H * 0.56, localF, "cyan");

      // Fixed screen-space HUD
      drawWaterfallWord(ctx, "В ТОЧНО ТАКОЙ ЖЕ", W / 2 + exitX, 340, 102, "#F5ECD8", f, 146, 68, 6);
      drawWaterfallWord(ctx, "СИТУАЦИИ", W / 2 + exitX, 472, 142, "#E3322C", f, 178, 76, 6);

      // Foreground 2.5D Aeroflot An-24 cutout banking NOSE-FIRST left->right! (an24_flying_fg normalized nose-right!)
      ctx.save();
      ctx.translate(W / 2 + exitX * 1.06 + lerp(-55, 45, aeBellSoft(u)), H / 2 + 125);
      ctx.rotate(roll - 0.03);
      const fgZ = zoom * zFactor(95);
      ctx.scale(fgZ, fgZ);
      ctx.shadowColor = "rgba(0,0,0,0.82)";
      ctx.shadowBlur = 42;
      ctx.shadowOffsetY = 24;
      drawFitWidth(ctx, assets.an24FlyingFg, W * 1.18);
      clearShadow(ctx);
      ctx.restore();

      ctx.restore();
      if (exitU > 0) camSpeed = 88;
    }

    // ========================================================================
    // BEAT 3 (244..372): AN-24 CABIN AISLE + MEMORY OF THE FILM
    // ========================================================================
    if (f >= 244 && f < 372) {
      const localF = f - 244;
      const inU = clamp(localF / 11, 0, 1);
      const inX = lerp(W, 0, aeBellFast(inU));
      const u = clamp(localF / 128, 0, 1);
      const zoom = Math.exp(lerp(Math.log(1.06), Math.log(1.24), aeBellSoft(u)));
      const roll = lerp(-0.022, 0.016, aeBellSoft(u));

      ctx.save();
      ctx.beginPath();
      ctx.rect(inX, 0, W + 2, H);
      ctx.clip();

      ctx.save();
      ctx.translate(W / 2 + inX, H / 2);
      ctx.rotate(roll);
      ctx.scale(zoom, zoom);
      drawCover(ctx, assets.an24Cabin, W * 1.14, H * 1.14, 0.45, 0.5);
      ctx.fillStyle = "rgba(10, 14, 22, 0.44)";
      ctx.fillRect(-W * 0.6, -H * 0.6, W * 1.2, H * 1.2);
      ctx.restore();

      drawTopBottomScrim(ctx, W, H, 640, 0.84, 520, 0.82);
      drawWaterfallWord(ctx, "ВОСПОМИНАНИЕ", W / 2 + inX, 325, 108, "#E8CA8C", f, 256, 68, 6);
      drawWaterfallWord(ctx, "ПОМОГАЕТ ВЫЖИТЬ", W / 2 + inX, 452, 102, "#F5ECD8", f, 300, 72, 6);
      drawWaterfallWord(ctx, "БОРЬБА ЗА ЖИЗНЬ", W / 2 + inX, 1525, 86, "#E3322C", f, 322, 64, 6);

      ctx.restore();
      if (inU < 1) camSpeed = 90;
    }

    // ========================================================================
    // BEAT 4 (372..446): HYPER-SPEED 6-FRAME ARCHIVAL STROBE ("ГОЛЛИВУД?")
    // ========================================================================
    if (f >= 372 && f < 446) {
      const localF = f - 372;
      const strobeImgs = [
        assets.an24Tarmac,
        assets.tu16Front,
        assets.birchCrash,
        assets.taigaAerial,
        assets.mi8Aeroflot,
        assets.amurRiver,
      ];
      const idx = Math.floor(localF / 7) % strobeImgs.length;
      const subU = (localF % 7) / 7;
      const zoom = lerp(1.12, 1.26, subU);
      const tilt = (idx % 2 === 0 ? 1 : -1) * 0.036;

      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.rotate(tilt);
      ctx.scale(zoom, zoom);
      drawCover(ctx, strobeImgs[idx], W, H, 0.45, 0.5);
      ctx.restore();

      // Deep obsidian high-contrast editorial matte bar framed by crimson rules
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
      ctx.fillText("СЦЕНАРИЙ ГОЛЛИВУДА?", W / 2, H / 2 + 2);
      ctx.restore();

      if (localF % 7 === 0) {
        drawLightLeakFlash(ctx, W, H, 0.45, "amber");
      }
      camSpeed = 75;
    }

    // ========================================================================
    // BEAT 5 (446..548): RICH ARCHIVAL BROADSHEET ("ПРОИЗОШЛА В СССР")
    // ========================================================================
    if (f >= 446 && f < 548) {
      isLightScene = true;
      const localF = f - 446;
      const u = clamp(localF / 102, 0, 1);
      const bgZoom = Math.exp(lerp(Math.log(1.12), Math.log(1.03), aeBellSoft(u)));

      drawArchivalBroadsheet(
        ctx,
        W,
        H,
        assets.paper,
        assets.an24Tarmac,
        assets.taigaAerial,
        "ХРОНИКА СССР · АРХИВ АВИАЦИИ 1981",
        "ДАЛЬНИЙ ВОСТОК · АМУРСКАЯ ОБЛАСТЬ",
        bgZoom
      );

      drawWaterfallWord(ctx, "ЭТА ИСТОРИЯ", W / 2, 815, 118, "#15120F", f, 449, 64, 5, false);
      drawWaterfallWord(ctx, "ПРОИЗОШЛА В СССР", W / 2, 948, 102, "#C41E1E", f, 476, 70, 5, false);
      drawRubberStamp(ctx, W / 2, 1130, "ПОДТВЕРЖДЁННЫЙ ФАКТ", -0.035, 488, f, 64);
    }

    // ========================================================================
    // BEAT 6 & 7 (548..850): BENCHMARK 2.5D PARALLAX — "1981" BEHIND LARISA & HUSBAND!
    // ========================================================================
    if (f >= 548 && f < 850) {
      lampTint = "warm";
      const localF = f - 548;
      const u = clamp(localF / 290, 0, 1);
      const camZoom = Math.exp(lerp(Math.log(1.04), Math.log(1.24), aeBellSoft(u)));
      const camX = lerp(-34, 34, aeBellSoft(u));
      const roll = lerp(-0.018, 0.016, aeBellSoft(u));

      // Layer 1: Cached optical DOF bokeh of original 1981 couple photo!
      ctx.save();
      ctx.translate(W / 2 - camX * 0.5, H / 2 - 20);
      ctx.rotate(roll * 0.45);
      const bgZ = camZoom * zFactor(-200) * 1.54;
      ctx.scale(bgZ, bgZ);
      drawCover(ctx, getFilteredImage(assets.larisaCouple, "blur(10px) brightness(0.76)", 640), W, H, 0.35, 0.5);
      ctx.fillStyle = "rgba(38, 24, 14, 0.32)";
      ctx.fillRect(-W / 2, -H / 2, W, H);
      ctx.restore();

      // Layer 2: Fixed HUD date/headline + GIANT CRIMSON "1981" RISING BEHIND LARISA & VLADIMIR!
      if (f < 735) {
        drawWaterfallWord(ctx, "24 АВГУСТА", W / 2, 315, 118, "#F7EFE0", f, 552, 74, 6);
      } else {
        drawWaterfallWord(ctx, "СВАДЕБНОЕ", W / 2, 248, 86, "#E8CA8C", f, 738, 54, 6);
        drawWaterfallWord(ctx, "ПУТЕШЕСТВИЕ", W / 2, 368, 96, "#F7EFE0", f, 756, 60, 6);
      }

      const y81 = prog(f, 598, 16);
      if (y81 > 0) {
        const e = 1 - Math.pow(1 - y81, 4);
        const dy = lerp(240, 0, e);
        ctx.save();
        ctx.translate(W / 2 - camX * 0.65, 650 + dy);
        ctx.rotate(roll * 0.4);
        ctx.font = `700 325px ${fontCondensed}, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.shadowColor = "rgba(0, 0, 0, 0.68)";
        ctx.shadowBlur = 32;
        ctx.fillStyle = "#D42622";
        ctx.fillText("1981", 0, 0);
        clearShadow(ctx);
        ctx.restore();
      }

      // Layer 3 (Z = +105): RAZOR-SHARP SOLID CUTOUT OF YOUNG LARISA & VLADIMIR (flush to bottom edge — zero gap!)
      ctx.save();
      ctx.translate(W / 2 - camX * 1.2, H / 2 + 375);
      ctx.rotate(roll);
      const fgZ = camZoom * zFactor(105);
      ctx.scale(fgZ, fgZ);
      ctx.shadowColor = "rgba(0,0,0,0.78)";
      ctx.shadowBlur = 36;
      ctx.shadowOffsetY = 18;
      drawFitWidth(ctx, assets.larisaCoupleFg, W * 1.32);
      clearShadow(ctx);
      ctx.restore();

      // Bottom archival torn ribbon safely above 220px Safe Area!
      if (f >= 695) {
        ctx.save();
        ctx.translate(W / 2, 1555);
        drawTornHeadline(
          ctx,
          0,
          0,
          [{ text: "ЛАРИСА САВИЦКАЯ · ", accent: "20 ЛЕТ", size: 48 }],
          -0.01,
          811,
          assets.paper,
          prog(f, 695, 14),
          28,
          16
        );
        ctx.restore();
      }
    }

    // ========================================================================
    // BEAT 8 (834..1016): ORGANIC TORN PAPER WIPE -> AEROFLOT 811 DELAYED TICKET
    // ========================================================================
    if (f >= 834 && f < 1016) {
      isLightScene = true;
      const localF = f - 834;
      const wipeU = clamp(localF / 14, 0, 1);
      const wipeLeftX = lerp(W + 60, -60, aeBellFast(wipeU));
      const holdU = clamp((localF - 12) / 160, 0, 1);
      const tableZoom = Math.exp(lerp(0, Math.log(1.08), aeBellSoft(holdU)));

      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,0.82)";
      ctx.shadowBlur = 46;
      ctx.shadowOffsetX = -22;
      ctx.fillStyle = "#EFE4CC";
      traceTornPaperSheet(ctx, wipeLeftX, -60, W + 120, H + 60, 811);
      ctx.fill();
      clearShadow(ctx);
      ctx.clip();

      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.globalAlpha = 0.46;
      drawCover(ctx, assets.paper, W * 1.25, H * 1.25);
      ctx.restore();

      // Archival halftone tarmac strip subtly embedded at top & bottom (cached pre-filtered!)
      ctx.save();
      ctx.beginPath();
      ctx.rect(72, 286, W - 144, 245);
      ctx.clip();
      ctx.globalAlpha = 0.24;
      ctx.translate(W / 2, 408);
      drawCover(ctx, getFilteredImage(assets.an24Tarmac, "grayscale(100%) contrast(1.3) sepia(0.35)", 960), W - 120, 290, 0.55);
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      ctx.rect(72, 1265, W - 144, 200);
      ctx.clip();
      ctx.globalAlpha = 0.20;
      ctx.translate(W / 2, 1365);
      drawCover(ctx, getFilteredImage(assets.an24Cabin, "grayscale(100%) contrast(1.3) sepia(0.35)", 960), W - 120, 260, 0.45);
      ctx.restore();

      // Top metadata header
      ctx.strokeStyle = "rgba(42, 32, 22, 0.34)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(72, 266);
      ctx.lineTo(W - 72, 266);
      ctx.moveTo(72, 550);
      ctx.lineTo(W - 72, 550);
      ctx.stroke();
      ctx.font = `700 34px ${fontTypewriter}, monospace`;
      ctx.fillStyle = "rgba(38, 28, 18, 0.86)";
      ctx.textAlign = "center";
      ctx.fillText("АЭРОПОРТ КОМСОМОЛЬСК · 24.08.1981", W / 2, 232);

      // Synchronized immediate headline + boarding pass entry right with the wipe (ZERO blank beige frame!)
      drawWaterfallWord(ctx, "РЕЙС ЗАДЕРЖАН", W / 2, 370, 114, "#16120E", f, 836, 54, 6, false);
      drawWaterfallWord(ctx, "НА НЕСКОЛЬКО ЧАСОВ", W / 2, 492, 76, "#C41E1E", f, 846, 56, 6, false);

      // Authentic Aeroflot 1981 Boarding Pass zooming gently (zero colliding round seal!)
      ctx.save();
      ctx.translate(W / 2, 995);
      ctx.scale(tableZoom, tableZoom);
      const tIn = easeOutCubic(prog(f, 836, 12));
      drawAeroflotBoardingPass(
        ctx,
        lerp(-420, 0, tIn),
        0,
        -0.03,
        1.06,
        assets.paper,
        "ЗАДЕРЖАН",
        f,
        870
      );
      ctx.restore();

      drawRubberStamp(ctx, W / 2, 1525, "ПАССАЖИРЫ СДАЮТ БИЛЕТЫ", -0.02, 946, f, 62);
      ctx.restore();
      if (wipeU < 1) camSpeed = 80;
    }

    // ========================================================================
    // BEAT 9 (1016..1240): AN-24 CABIN AISLE -> MOVING TO TAIL SECTION
    // ========================================================================
    if (f >= 1016 && f < 1240) {
      const localF = f - 1016;
      const u = clamp(localF / 212, 0, 1);
      const zoom = Math.exp(lerp(Math.log(1.06), Math.log(1.30), aeBellSoft(u)));
      const roll = lerp(0.016, -0.012, aeBellSoft(u));
      const exitU = clamp((f - 1228) / 11, 0, 1);
      const exitX = lerp(0, -W, aeBellFast(exitU));

      ctx.save();
      ctx.beginPath();
      ctx.rect(exitX, 0, W + 2, H);
      ctx.clip();

      ctx.save();
      ctx.translate(W / 2 + exitX, H / 2);
      ctx.rotate(roll);
      ctx.scale(zoom, zoom);
      drawCover(ctx, assets.an24Cabin, W * 1.12, H * 1.12, 0.42, 0.5);
      ctx.fillStyle = "rgba(12, 16, 24, 0.36)";
      ctx.fillRect(-W * 0.6, -H * 0.6, W * 1.2, H * 1.2);
      ctx.restore();

      drawTopBottomScrim(ctx, W, H, 620, 0.84, 520, 0.80);
      if (f < 1096) {
        drawWaterfallWord(ctx, "ПОСАДКА В САМОЛЁТ", W / 2 + exitX, 340, 92, "#E8CA8C", f, 1022, 54, 6);
      } else {
        drawWaterfallWord(ctx, "ПЕРЕСАЖИВАЮТСЯ", W / 2 + exitX, 325, 94, "#F5ECD8", f, 1098, 64, 6);
        drawWaterfallWord(ctx, "В ХВОСТОВУЮ ЧАСТЬ", W / 2 + exitX, 452, 94, "#E3322C", f, 1130, 68, 6);
      }
      drawWaterfallWord(ctx, "СВОБОДНЫЕ МЕСТА В ХВОСТЕ", W / 2 + exitX, 1540, 60, "#E8CA8C", f, 1175, 54, 6);

      ctx.restore();
      if (exitU > 0) camSpeed = 88;
    }

    // ========================================================================
    // BEAT 10 (1228..1354): AN-24RV ON SOVIET TARMAC ("РОКОВОЕ РЕШЕНИЕ")
    // ========================================================================
    if (f >= 1228 && f < 1354) {
      const localF = f - 1228;
      const inU = clamp(localF / 11, 0, 1);
      const inX = lerp(W, 0, aeBellFast(inU));
      const u = clamp(localF / 126, 0, 1);
      const zoom = Math.exp(lerp(Math.log(1.16), Math.log(1.06), aeBellSoft(u)));

      ctx.save();
      ctx.beginPath();
      ctx.rect(inX, 0, W + 2, H);
      ctx.clip();

      ctx.save();
      ctx.translate(W / 2 + inX, H / 2 + 40);
      ctx.scale(zoom, zoom);
      drawCover(ctx, assets.an24Tarmac, W * 1.14, H * 1.14, 0.55, 0.56);
      ctx.fillStyle = "rgba(8, 12, 18, 0.42)";
      ctx.fillRect(-W * 0.6, -H * 0.6, W * 1.2, H * 1.2);
      ctx.restore();

      drawTopBottomScrim(ctx, W, H, 620, 0.85, 480, 0.78);
      drawWaterfallWord(ctx, "ОНИ ЕЩЁ НЕ ЗНАЮТ", W / 2 + inX, 325, 86, "#E8CA8C", f, 1244, 60, 6);
      drawWaterfallWord(ctx, "РОКОВОЕ РЕШЕНИЕ", W / 2 + inX, 452, 112, "#F5ECD8", f, 1285, 68, 6);
      drawWaterfallWord(ctx, "АН-24РВ · РЕЙС 811", W / 2 + inX, 1550, 62, "#E3322C", f, 1300, 50, 6);

      ctx.restore();
      if (inU < 1) camSpeed = 90;
    }

    // ========================================================================
    // BEAT 11 (1354..1484): CALM FLIGHT -> SUDDEN VIOLENT IMPACT SHAKE!
    // ========================================================================
    if (f >= 1354 && f < 1484) {
      const localF = f - 1354;
      const u = clamp(localF / 130, 0, 1);
      const zoom = Math.exp(lerp(Math.log(1.06), Math.log(1.22), aeBellSoft(u)));

      // Impact tremor right on "от страшного удара" (f=1468..1484)!
      let sx = 0, sy = 0;
      if (f >= 1468) {
        const dec = Math.exp(-(f - 1468) * 0.16);
        sx = Math.sin(f * 3.1) * 28 * dec;
        sy = Math.cos(f * 2.7) * 24 * dec;
        camSpeed = 92;
      }

      ctx.save();
      ctx.translate(W / 2 + sx, H / 2 + sy);
      ctx.scale(zoom, zoom);
      drawCover(ctx, getFilteredImage(assets.an24Flying, "blur(5px) brightness(0.75)", 720), W * 1.15, H * 1.15, 0.3, 0.5);
      ctx.fillStyle = f >= 1468 ? "rgba(75, 10, 12, 0.54)" : "rgba(10, 18, 30, 0.52)";
      ctx.fillRect(-W * 0.6, -H * 0.6, W * 1.2, H * 1.2);
      ctx.restore();

      // Gliding An-24 cutout
      ctx.save();
      ctx.translate(W / 2 + sx * 1.4, H / 2 + 120 + sy * 1.4);
      ctx.rotate(f >= 1468 ? 0.14 : -0.03);
      drawFitWidth(ctx, assets.an24FlyingFg, W * 1.12);
      ctx.restore();

      drawTopBottomScrim(ctx, W, H, 620, 0.80, 380, 0.65);
      if (f < 1464) {
        drawWaterfallWord(ctx, "ВО ВРЕМЯ ПОЛЁТА", W / 2, 325, 92, "#E8CA8C", f, 1364, 58, 6);
        drawWaterfallWord(ctx, "ЛАРИСА ЗАСЫПАЕТ", W / 2, 448, 102, "#F5ECD8", f, 1388, 62, 6);
      } else {
        drawWaterfallWord(ctx, "СТРАШНЫЙ УДАР", W / 2, 415, 132, "#E3322C", f, 1466, 75, 4);
      }
    }

    // ========================================================================
    // BEAT 12 (1484..1670): SIGNATURE 2.5D COLLISION — 5220 M + AN-24 & TU-16K!
    // ========================================================================
    if (f >= 1484 && f < 1670) {
      const localF = f - 1484;
      const u = clamp(localF / 186, 0, 1);
      const camZoom = Math.exp(lerp(Math.log(1.06), Math.log(1.22), aeBellSoft(u)));

      // Full-bleed dark stormy sky (cached pre-blurred!)
      ctx.save();
      ctx.translate(W / 2, H / 2);
      const bgZ = camZoom * zFactor(-180) * 1.54;
      ctx.scale(bgZ, bgZ);
      drawCover(ctx, getFilteredImage(assets.tu16Flying, "blur(6px) brightness(0.60) contrast(1.25)", 720), W, H, 0.25, 0.5);
      ctx.fillStyle = "rgba(10, 14, 24, 0.58)";
      ctx.fillRect(-W / 2, -H / 2, W, H);
      ctx.restore();

      // Sweeping Crimson Alert ATC Radar behind both aircraft!
      drawAtcRadar(ctx, W / 2, H * 0.56, localF, "alert");

      // LAYER 2: GIANT CRIMSON "5220 М" SANDWICHED BEHIND BOTH CONVERGING AIRCRAFT!!
      drawWaterfallWord(ctx, "ВЫСОТА СТОЛКНОВЕНИЯ", W / 2, 265, 62, "#E8CA8C", f, 1502, 48, 6);
      ctx.save();
      ctx.translate(W / 2, 465);
      ctx.font = `700 260px ${fontCondensed}, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.shadowColor = "rgba(0,0,0,0.78)";
      ctx.shadowBlur = 32;
      ctx.fillStyle = "#E3322C";
      ctx.fillText("5220 М", 0, 0);
      clearShadow(ctx);
      ctx.restore();

      // LAYER 3: CONVERGING 2.5D CUTOUTS — BOTH FLYING STRICTLY NOSE-FIRST!!
      // An-24 (nose pointing RIGHT) flies LEFT -> CENTER; Tu-16K flipped horizontally (nose pointing LEFT) flies RIGHT -> CENTER!
      const convU = aeBellSoft(clamp((f - 1515) / 130, 0, 1));
      ctx.save();
      ctx.translate(lerp(210, 445, convU), 935);
      ctx.rotate(lerp(-0.04, 0.04, convU));
      ctx.shadowColor = "rgba(0,0,0,0.85)";
      ctx.shadowBlur = 36;
      drawFitWidth(ctx, assets.an24FlyingFg, 740);
      clearShadow(ctx);
      ctx.restore();

      ctx.save();
      ctx.translate(lerp(880, 610, convU), 1245);
      ctx.rotate(lerp(0.04, -0.05, convU));
      ctx.scale(-1, 1); // Flip so Tu-16K nose points LEFT (flying nose-first toward An-24!)
      ctx.shadowColor = "rgba(0,0,0,0.85)";
      ctx.shadowBlur = 36;
      drawFitWidth(ctx, assets.tu16FlyingFg, 880);
      clearShadow(ctx);
      ctx.restore();

      drawWaterfallWord(ctx, "АН-24РВ × БОМБАРДИРОВЩИК ТУ-16К", W / 2, 1565, 50, "#F5ECD8", f, 1585, 52, 6);
    }

    // ========================================================================
    // BEAT 13 (1670..1774): MENACING TU-16K NOSE — AIRCRAFT BREAKUP IN MIDAIR
    // ========================================================================
    if (f >= 1670 && f < 1774) {
      const localF = f - 1670;
      const u = clamp(localF / 104, 0, 1);
      const zoom = Math.exp(lerp(Math.log(1.24), Math.log(1.06), aeBellSoft(u)));
      const roll = lerp(-0.032, 0.022, aeBellSoft(u));

      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.rotate(roll);
      ctx.scale(zoom, zoom);
      drawCover(ctx, getFilteredImage(assets.tu16Front, "grayscale(75%) contrast(1.25)", 1100), W * 1.14, H * 1.14, 0.45, 0.5);
      ctx.fillStyle = "rgba(12, 12, 18, 0.46)";
      ctx.fillRect(-W * 0.6, -H * 0.6, W * 1.2, H * 1.2);
      ctx.restore();

      drawTopBottomScrim(ctx, W, H, 620, 0.86, 480, 0.80);
      drawWaterfallWord(ctx, "САМОЛЁТ РАЗРУШАЕТСЯ", W / 2, 330, 88, "#F5ECD8", f, 1678, 64, 6);
      drawWaterfallWord(ctx, "ПРЯМО В ВОЗДУХЕ", W / 2, 456, 108, "#E3322C", f, 1712, 70, 6);

      // Live plummeting altitude telemetry bar (5220 -> 3850 М)
      const alt = Math.round(lerp(5220, 3850, u));
      ctx.save();
      ctx.font = `700 44px ${fontTypewriter}, monospace`;
      ctx.fillStyle = "#E8CA8C";
      ctx.textAlign = "center";
      ctx.fillText(`ВЫСОТА: ${alt} М  ▼`, W / 2, 1555);
      ctx.restore();
    }

    // ========================================================================
    // BEAT 14 (1774..1958): FREEFALL WITH WRECKAGE OVER FAR EAST TAIGA
    // ========================================================================
    if (f >= 1774 && f < 1958) {
      const localF = f - 1774;
      const u = clamp(localF / 184, 0, 1);
      const zoom = Math.exp(lerp(Math.log(1.06), Math.log(1.36), aeBellSoft(u)));
      const roll = lerp(0.035, -0.035, aeBellSoft(u));

      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.rotate(roll);
      ctx.scale(zoom, zoom);
      drawCover(ctx, getFilteredImage(assets.taigaAerial, "saturate(0.45) contrast(1.18)", 1100), W * 1.18, H * 1.18, 0.5, 0.5);
      ctx.fillStyle = "rgba(8, 18, 28, 0.46)";
      ctx.fillRect(-W * 0.6, -H * 0.6, W * 1.2, H * 1.2);
      ctx.restore();

      drawTopBottomScrim(ctx, W, H, 620, 0.84, 520, 0.82);
      drawWaterfallWord(ctx, "ПАДЕНИЕ", W / 2, 330, 146, "#F5ECD8", f, 1815, 72, 6);
      drawWaterfallWord(ctx, "С ОБЛОМКАМИ", W / 2, 470, 114, "#E3322C", f, 1895, 76, 6);

      const alt = Math.round(lerp(3850, 1400, u));
      ctx.save();
      ctx.font = `700 48px ${fontTypewriter}, monospace`;
      ctx.fillStyle = "#E8CA8C";
      ctx.textAlign = "center";
      ctx.fillText(`▼  ${alt} МЕТРОВ`, W / 2, 1550);
      ctx.restore();
    }

    // ========================================================================
    // BEAT 15 (1958..2190): FLASHBACK TO THE FILM «ЧУДЕСА ЕЩЁ СЛУЧАЮТСЯ»
    // ========================================================================
    if (f >= 1958 && f < 2190) {
      lampTint = "warm";
      const localF = f - 1958;
      const u = clamp(localF / 220, 0, 1);
      const zoom = Math.exp(lerp(Math.log(1.10), Math.log(1.24), aeBellSoft(u)));
      const exitU = clamp((f - 2178) / 11, 0, 1);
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

      // Authentic 35mm perforated cinema film sprocket holes along left & right edges!
      ctx.fillStyle = "rgba(8, 8, 10, 0.86)";
      ctx.fillRect(exitX, 0, 56, H);
      ctx.fillRect(exitX + W - 56, 0, 56, H);
      ctx.fillStyle = "rgba(235, 215, 175, 0.28)";
      const scrollY = (localF * 12) % 86;
      for (let py = -86; py < H + 86; py += 86) {
        ctx.fillRect(exitX + 14, py + scrollY, 28, 44);
        ctx.fillRect(exitX + W - 42, py + scrollY, 28, 44);
      }

      drawTopBottomScrim(ctx, W, H, 700, 0.88, 300, 0.55);
      drawWaterfallWord(ctx, "ОНА ВСПОМИНАЕТ ФИЛЬМ", W / 2 + exitX, 232, 62, "#E8CA8C", f, 1988, 52, 6);
      drawWaterfallWord(ctx, "«ЧУДЕСА ЕЩЁ", W / 2 + exitX, 362, 114, "#F5ECD8", f, 2030, 68, 6);
      drawWaterfallWord(ctx, "СЛУЧАЮТСЯ»", W / 2 + exitX, 498, 122, "#E3322C", f, 2052, 72, 6);

      ctx.restore();
      if (exitU > 0) camSpeed = 88;
    }

    // ========================================================================
    // BEAT 16 (2178..2404): CLINGING TO THE SEAT ARMRESTS IN AN-24 CABIN
    // ========================================================================
    if (f >= 2178 && f < 2404) {
      const localF = f - 2178;
      const inU = clamp(localF / 11, 0, 1);
      const inX = lerp(W, 0, aeBellFast(inU));
      const u = clamp(localF / 226, 0, 1);
      const zoom = Math.exp(lerp(Math.log(1.12), Math.log(1.32), aeBellSoft(u)));
      const rumbleX = Math.sin(f * 1.9) * 5;
      const rumbleY = Math.cos(f * 2.3) * 4;

      ctx.save();
      ctx.beginPath();
      ctx.rect(inX, 0, W + 2, H);
      ctx.clip();

      ctx.save();
      ctx.translate(W / 2 + inX + rumbleX, H / 2 + rumbleY);
      ctx.rotate(lerp(-0.04, 0.04, u));
      ctx.scale(zoom, zoom);
      drawCover(ctx, assets.an24Cabin, W * 1.18, H * 1.18, 0.62, 0.5);
      ctx.fillStyle = "rgba(8, 12, 18, 0.44)";
      ctx.fillRect(-W * 0.6, -H * 0.6, W * 1.2, H * 1.2);
      ctx.restore();

      drawTopBottomScrim(ctx, W, H, 620, 0.86, 520, 0.82);
      if (f < 2280) {
        drawWaterfallWord(ctx, "КАК ГЕРОИНЯ ФИЛЬМА", W / 2 + inX, 335, 86, "#E8CA8C", f, 2186, 54, 6);
      } else {
        drawWaterfallWord(ctx, "ЗАБИРАЕТСЯ В КРЕСЛО", W / 2 + inX, 335, 92, "#F5ECD8", f, 2282, 60, 6);
      }
      drawWaterfallWord(ctx, "ВЖИМАЕТСЯ В ПОДЛОКОТНИКИ", W / 2 + inX, 1535, 64, "#E3322C", f, 2340, 56, 6);

      ctx.restore();
      if (inU < 1) camSpeed = 90;
    }

    // ========================================================================
    // BEAT 17 (2404..2590): FAR EAST BIRCH TAIGA -> IMPACT!
    // ========================================================================
    if (f >= 2404 && f < 2590) {
      const localF = f - 2404;
      const u = clamp(localF / 186, 0, 1);
      const zoom = Math.exp(lerp(Math.log(1.06), Math.log(1.26), aeBellSoft(u)));

      let sx = 0, sy = 0;
      if (f >= 2506 && f < 2540) {
        const dec = Math.exp(-(f - 2506) * 0.14);
        sx = Math.sin(f * 3.3) * 32 * dec;
        sy = Math.cos(f * 2.9) * 28 * dec;
        camSpeed = 92;
      }

      ctx.save();
      ctx.translate(W / 2 + sx, H / 2 + sy);
      ctx.scale(zoom, zoom);
      drawCover(ctx, assets.birchCrash, W * 1.14, H * 1.14, 0.52, 0.5);
      ctx.fillStyle = "rgba(8, 16, 24, 0.34)";
      ctx.fillRect(-W * 0.6, -H * 0.6, W * 1.2, H * 1.2);
      ctx.restore();

      drawTopBottomScrim(ctx, W, H, 640, 0.84, 420, 0.72);
      if (f < 2504) {
        drawWaterfallWord(ctx, "ДАЛЬНЕВОСТОЧНАЯ", W / 2, 315, 94, "#F5ECD8", f, 2412, 60, 6);
        drawWaterfallWord(ctx, "ТАЙГА", W / 2, 452, 148, "#E8CA8C", f, 2436, 68, 6);
      } else {
        drawWaterfallWord(ctx, "УДАР", W / 2, 395, 196, "#E3322C", f, 2504, 80, 4);
      }
    }

    // ========================================================================
    // BEAT 18 (2590..2888): DAY 3 RESCUE RADIO -> "ЖИВОЙ ЧЕЛОВЕК"!!
    // ========================================================================
    if (f >= 2590 && f < 2888) {
      const localF = f - 2590;
      const u = clamp(localF / 298, 0, 1);
      const zoom = Math.exp(lerp(Math.log(1.06), Math.log(1.22), aeBellSoft(u)));

      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.scale(zoom, zoom);
      drawCover(ctx, assets.rescueRadio, W * 1.12, H * 1.12, 0.52, 0.5);
      ctx.restore();

      // Animated subtle tactical radio waveform bars over misty canopy!
      ctx.save();
      ctx.translate(W / 2, 745);
      for (let i = -18; i <= 18; i++) {
        const bh = 8 + Math.abs(Math.sin(f * 0.34 + i * 0.62) * Math.cos(f * 0.19 - i * 0.35)) * 54;
        ctx.fillStyle = f >= 2800 ? "rgba(230, 56, 48, 0.78)" : "rgba(232, 202, 140, 0.58)";
        ctx.fillRect(i * 20 - 5, -bh / 2, 10, bh);
      }
      ctx.restore();

      drawTopBottomScrim(ctx, W, H, 680, 0.84, 340, 0.60);
      if (f < 2798) {
        drawWaterfallWord(ctx, "ТРЕТИЙ ДЕНЬ ПОИСКОВ", W / 2, 282, 82, "#E8CA8C", f, 2600, 56, 6);
        drawWaterfallWord(ctx, "СООБЩЕНИЕ ПО РАЦИИ", W / 2, 424, 92, "#F5ECD8", f, 2700, 62, 6);
      } else {
        drawWaterfallWord(ctx, "СРЕДИ ОБЛОМКОВ", W / 2, 278, 86, "#F5ECD8", f, 2800, 54, 5);
        drawWaterfallWord(ctx, "ЖИВОЙ ЧЕЛОВЕК", W / 2, 434, 126, "#E3322C", f, 2832, 68, 5);
      }
    }

    // ========================================================================
    // BEAT 19 (2888..3060): DRAMATIC B&W PORTRAIT OF LARISA ("ПОСЛЕ СПАСЕНИЯ")
    // ========================================================================
    if (f >= 2888 && f < 3060) {
      const localF = f - 2888;
      const u = clamp(localF / 172, 0, 1);
      const zoom = Math.exp(lerp(Math.log(1.06), Math.log(1.20), aeBellSoft(u)));

      ctx.save();
      ctx.translate(W / 2, H / 2 + 45);
      ctx.scale(zoom, zoom);
      drawCover(ctx, getFilteredImage(assets.larisaBwPortrait, "grayscale(100%) blur(1.4px) contrast(1.18)", 900), W * 1.12, H * 1.12, 0.22, 0.5);
      ctx.fillStyle = "rgba(8, 10, 14, 0.36)";
      ctx.fillRect(-W * 0.6, -H * 0.6, W * 1.2, H * 1.2);
      ctx.restore();

      drawTopBottomScrim(ctx, W, H, 560, 0.84, 520, 0.84);
      drawWaterfallWord(ctx, "ЧТО ПРОИЗОШЛО", W / 2, 305, 96, "#E8CA8C", f, 2925, 60, 6);
      drawWaterfallWord(ctx, "ПОСЛЕ СПАСЕНИЯ?", W / 2, 1525, 108, "#F5ECD8", f, 2982, 66, 6);
    }

    // ========================================================================
    // BEAT 20 (3044..3208): TORN PAPER WIPE -> CENSORED SOVIET PRESS BROADSHEET
    // ========================================================================
    if (f >= 3044 && f < 3208) {
      isLightScene = true;
      const localF = f - 3044;
      const wipeU = clamp(localF / 14, 0, 1);
      const wipeLeftX = lerp(W + 60, -60, aeBellFast(wipeU));
      const bgZoom = Math.exp(lerp(Math.log(1.10), Math.log(1.03), aeBellSoft(clamp(localF / 164, 0, 1))));

      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,0.82)";
      ctx.shadowBlur = 46;
      ctx.shadowOffsetX = -22;
      ctx.fillStyle = "#EAE0C9";
      traceTornPaperSheet(ctx, wipeLeftX, -60, W + 120, H + 60, 1982);
      ctx.fill();
      clearShadow(ctx);
      ctx.clip();

      drawArchivalBroadsheet(
        ctx,
        W,
        H,
        assets.paper,
        assets.larisaBwPortrait,
        assets.an24Tarmac,
        "ПО ВОСПОМИНАНИЯМ ЛАРИСЫ САВИЦКОЙ",
        "СОВЕТСКАЯ ПРЕССА · ПО СЛОВАМ ВЫЖИВШЕЙ",
        bgZoom,
        0.25,
        0.52
      );

      // Aggressive censor redaction bar slashing across top archive strip (cleanly above subtitle!)
      drawRedactionBar(ctx, 180, 525, 720, 26, prog(f, 3085, 10), -0.04, "rgba(196, 24, 24, 0.90)");

      drawWaterfallWord(ctx, "СОВЕТСКАЯ ПРЕССА", W / 2, 810, 96, "#15120F", f, 3058, 62, 5, false);
      drawWaterfallWord(ctx, "ДРУГАЯ ИСТОРИЯ", W / 2, 940, 114, "#C41E1E", f, 3118, 68, 5, false);
      drawRubberStamp(ctx, W / 2, 1130, "ОБСТОЯТЕЛЬСТВА ИЗМЕНЕНЫ", -0.03, 3136, f, 54);

      ctx.restore();
      if (wipeU < 1) camSpeed = 80;
    }

    // ========================================================================
    // BEAT 21 (3208..3410): SERIES CLIFFHANGER CLOSER (2.2s READING HOLD!)
    // ========================================================================
    if (f >= 3208) {
      const localF = f - 3208;
      const u = clamp(localF / 202, 0, 1);
      const zoom = Math.exp(lerp(Math.log(1.18), Math.log(1.06), aeBellSoft(u)));

      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.scale(zoom, zoom);
      drawCover(ctx, assets.birchCrash, W * 1.12, H * 1.12, 0.48, 0.5);
      ctx.fillStyle = "rgba(8, 12, 18, 0.62)";
      ctx.fillRect(-W * 0.6, -H * 0.6, W * 1.2, H * 1.2);
      ctx.restore();

      // Subtle bomber shadow passing overhead STRICTLY NOSE-FIRST (right -> left with horizontal flip!)
      ctx.save();
      ctx.translate(lerp(W * 0.78, W * 0.28, u), 480);
      ctx.scale(-1, 1);
      ctx.globalAlpha = 0.24;
      drawFitWidth(ctx, assets.tu16FlyingFg, 820);
      ctx.restore();

      drawTopBottomScrim(ctx, W, H, 520, 0.78, 520, 0.84);
      drawWaterfallWord(ctx, "ЗАЧЕМ СКРЫВАЛИ", W / 2, 745, 112, "#F5ECD8", f, 3214, 64, 6);
      drawWaterfallWord(ctx, "ОБСТОЯТЕЛЬСТВА?", W / 2, 878, 98, "#E3322C", f, 3245, 68, 6);

      // Bold crimson Episode 2 cliffhanger pill cleanly centered & held >= 2.3s!
      if (f >= 3305) {
        const p = easeOutCubic(prog(f, 3305, 12));
        ctx.save();
        ctx.translate(W / 2, 1085 + lerp(45, 0, p));
        ctx.fillStyle = "#D42622";
        ctx.fillRect(-370, -56, 740, 112);
        ctx.font = `700 62px ${fontCondensed}, sans-serif`;
        ctx.fillStyle = "#FFF7EC";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("ОБ ЭТОМ ВО 2-Й СЕРИИ", 0, 2);
        ctx.restore();
      }
    }

    // ========================================================================
    // 180-DEGREE SHUTTER WHIP-PAN HORIZONTAL MOTION BLUR ON ALL 3 WHIP CUTS!
    // ========================================================================
    for (const whipStart of [244, 1228, 2178]) {
      if (f >= whipStart && f <= whipStart + 11) {
        applyWhipPanBlur(ctx, canvas, postFxRef.current, W, H, bellPulse((f - whipStart) / 11));
      }
    }

    // 3D Atmospheric Dust Motes on dark cinema beats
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
      draw3DDepthParticles(ctx, W, H, dustCam, f, particlesRef.current, SAVITSKAYA_EP1_FPS);
    }

    // Kodak 35mm Warm/Crimson Film-Burn Light-Leak Flashes precisely on high-energy cuts!
    const flashes: [number, "amber" | "crimson", number][] = [
      [132, "crimson", 0.78],
      [544, "amber", 0.82],
      [1012, "crimson", 0.72],
      [1474, "crimson", 0.92],
      [1954, "amber", 0.84],
      [2504, "crimson", 0.88],
      [2884, "amber", 0.74],
      [3204, "crimson", 0.82],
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
      <Audio src={staticFile("audio/savitskaya_ep1_with_vo.mp3")} />
    </AbsoluteFill>
  );
};
