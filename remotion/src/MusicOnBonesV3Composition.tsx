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
  drawCover,
  drawLightLeakFlash,
  drawTopBottomScrim,
  drawWaterfallWord,
  getFilteredImage,
  traceTornPaperSheet,
} from "./SavitskayaKit";
import {
  drawEditorialHighlight,
  drawEditorialSpread,
  drawGiantSandwichedType,
} from "./PinterestKit";
import {
  BONE_MUSIC_ASSET_PATHS,
  BoneMusicAssets,
  drawSpinningXrayDisc,
  drawVinylGrooveWave,
} from "./MusicOnBonesKit";

export const MUSIC_ON_BONES_DURATION = 3465; // 115.50s @ 30fps (clean 2.84s final Reading Hold)
export const MUSIC_ON_BONES_FPS = 30;

export const MusicOnBonesV3Composition: React.FC = () => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const grainRef = useRef<HTMLCanvasElement[] | null>(null);
  const particlesRef = useRef<ObsionParticleField | null>(null);
  const postFxRef = useRef<ObsionPostFXBuffers | null>(null);
  const [assets, setAssets] = useState<BoneMusicAssets | null>(null);
  const [handle] = useState(() => delayRender("Load Music on Bones v3 assets"));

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
      ...BONE_MUSIC_ASSET_PATHS.map(([, p]) => loadImg(p)),
    ])
      .then((res) => {
        if (cancelled) return;
        const map = {} as BoneMusicAssets;
        BONE_MUSIC_ASSET_PATHS.forEach(([k], idx) => {
          map[k] = res[idx + 1] as HTMLImageElement;
        });
        grainRef.current = buildGrainTiles();
        particlesRef.current = buildObsionParticleField(
          { minX: -700, maxX: 700, minY: -1100, maxY: 1100 },
          44,
          "warm",
          1954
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

    ctx.fillStyle = "#090C11";
    ctx.fillRect(0, 0, W, H);

    let camSpeed = 14;
    let isLightScene = false;
    let lampTint: "warm" | "cool" = "cool";

    // ========================================================================
    // BEAT 1 (0..210): HOOK — MACRO CHROME NEEDLE ON GLOWING HUMAN RIB GROOVE
    // ========================================================================
    if (f < 210) {
      lampTint = "warm";
      const u = clamp(f / 210, 0, 1);
      const zoom = Math.exp(lerp(Math.log(1.06), Math.log(1.22), aeBellSoft(u)));

      ctx.save();
      ctx.translate(W / 2, H / 2 + 20);
      ctx.scale(zoom, zoom);
      drawCover(ctx, assets.stylusMacro, W * 1.12, H * 1.12, 0.48, 0.50);
      ctx.fillStyle = "rgba(8, 12, 18, 0.24)";
      ctx.fillRect(-W * 0.6, -H * 0.6, W * 1.2, H * 1.2);
      ctx.restore();

      drawVinylGrooveWave(ctx, W / 2, 1440, 620, f, 0.58);

      drawTopBottomScrim(ctx, W, H, 660, 0.88, 520, 0.86);
      drawWaterfallWord(ctx, "МУЗЫКА НА СНИМКЕ", W / 2, 278, 86, "#F5EFE2", f, 2, 58, 6);
      drawWaterfallWord(ctx, "ЧУЖИХ РЁБЕР И ЧЕРЕПА", W / 2, 404, 72, "#E32E34", f, 108, 62, 6);
      drawWaterfallWord(ctx, "ПРЕДСТАВЬТЕ ЭТО", W / 2, 1552, 74, "#E8CA8C", f, 140, 52, 6);
    }

    // ========================================================================
    // BEAT 2 (210..428): LIVE SPINNING 2.5D X-RAY RIBCAGE DISC — "МУЗЫКА НА КОСТЯХ"
    // ========================================================================
    if (f >= 210 && f < 428) {
      lampTint = "cool";
      const localF = f - 210;
      const u = clamp(localF / 218, 0, 1);
      const camZoom = Math.exp(lerp(Math.log(1.06), Math.log(1.18), aeBellSoft(u)));

      // Layer 1 (Z=-180): Dark bokeh clandestine night room
      ctx.save();
      ctx.translate(W / 2, H / 2);
      const bgZ = camZoom * zFactor(-180) * 1.54;
      ctx.scale(bgZ, bgZ);
      drawCover(ctx, getFilteredImage(assets.nightPatefon, "blur(9px) brightness(0.46) contrast(1.2)", 680), W, H, 0.5, 0.5);
      ctx.fillStyle = "rgba(6, 10, 16, 0.44)";
      ctx.fillRect(-W / 2, -H / 2, W, H);
      ctx.restore();

      // Layer 2 (Z=-20): Giant crimson "СССР" rising cleanly above the spinning X-ray disc!
      ctx.save();
      ctx.translate(W / 2, 578);
      const midZ = camZoom * zFactor(-25);
      ctx.scale(midZ, midZ);
      drawGiantSandwichedType(ctx, "СССР", 0, 0, 248, "rgba(217, 40, 46, 0.88)", 0.90);
      ctx.restore();

      // Layer 3 (Z=+60): LIVE SPINNING 2.5D X-RAY RIBCAGE VINYL DISC!
      const discIn = easeOutCubic(prog(f, 212, 16));
      ctx.save();
      ctx.translate(W / 2, lerp(1120, 995, discIn));
      const fgZ = camZoom * zFactor(50);
      ctx.scale(fgZ, fgZ);
      drawSpinningXrayDisc(ctx, assets.xrayDiscFg, 0, 0, 690, f, 16);
      ctx.restore();

      drawTopBottomScrim(ctx, W, H, 560, 0.86, 520, 0.88);
      drawWaterfallWord(ctx, "В СОВЕТСКОМ СОЮЗЕ", W / 2, 258, 86, "#F5EFE2", f, 218, 56, 6);
      drawWaterfallWord(ctx, "ЭТО БЫЛО РЕАЛЬНОСТЬЮ", W / 2, 378, 70, "#E8CA8C", f, 274, 54, 6);
      drawWaterfallWord(ctx, "«МУЗЫКА НА КОСТЯХ»", W / 2, 1554, 86, "#E32E34", f, 345, 62, 6);
    }

    // ========================================================================
    // BEAT 3 (414..695): TORN PAPER WIPE -> 1940–1950s FORBIDDEN MUSIC BROADSHEET
    // ========================================================================
    if (f >= 414 && f < 695) {
      isLightScene = true;
      const localF = f - 414;
      const wipeU = clamp(localF / 14, 0, 1);
      const wipeLeftX = lerp(W + 60, -60, aeBellFast(wipeU));
      const bgZoom = Math.exp(lerp(Math.log(1.08), Math.log(1.02), aeBellSoft(clamp(localF / 281, 0, 1))));
      const exitU = clamp((f - 684) / 11, 0, 1);
      const exitX = lerp(0, -W, aeBellFast(exitU));

      ctx.save();
      if (exitU > 0) {
        ctx.beginPath();
        ctx.rect(exitX, 0, W + 2, H);
        ctx.clip();
      }

      ctx.save();
      ctx.translate(exitX, 0);
      ctx.shadowColor = "rgba(0,0,0,0.82)";
      ctx.shadowBlur = 46;
      ctx.shadowOffsetX = -22;
      ctx.fillStyle = "#EFE6D5";
      traceTornPaperSheet(ctx, wipeLeftX, -60, W + 120, H + 60, 414);
      ctx.fill();
      clearShadow(ctx);
      ctx.clip();

      drawEditorialSpread(
        ctx,
        W,
        H,
        assets.paper,
        assets.armstrongBw,
        assets.moscowCrowd,
        "СССР · 1940–1950-Е ГОДЫ",
        "ЗАПАДНАЯ МУЗЫКА И ПЕСНИ ЭМИГРАЦИИ ВНЕ ОФИЦИАЛЬНОГО ПРОКАТА",
        bgZoom,
        0.30,
        0.48
      );

      // Immediate post-wipe titles (zero blank beige frames!)
      drawWaterfallWord(ctx, "1940–1950-Е ГОДЫ", W / 2, 756, 94, "#16120E", f, 426, 54, 5, false);

      drawEditorialHighlight(ctx, 130, 898, 820, 78, prog(f, 520, 14), "rgba(232, 178, 52, 0.42)");
      drawWaterfallWord(ctx, "ДЖАЗ · РОК-Н-РОЛЛ", W / 2, 900, 82, "#C91E28", f, 524, 54, 5, false);

      drawEditorialHighlight(ctx, 130, 1022, 820, 74, prog(f, 595, 14), "rgba(232, 178, 52, 0.36)");
      drawWaterfallWord(ctx, "ПЕСНИ ЭМИГРАЦИИ", W / 2, 1024, 78, "#16120E", f, 598, 52, 5, false);

      drawRubberStamp(ctx, W / 2, 1185, "НЕЛЬЗЯ РАСПРОСТРАНЯТЬ", -0.025, 622, f, 52);

      ctx.restore();
      ctx.restore();
      if (wipeU < 1 || exitU > 0) camSpeed = 84;
    }

    // ========================================================================
    // BEAT 4 (684..910): 180° WHIP-PAN -> REAL 1955 LOUIS ARMSTRONG + DEFIANCE
    // ========================================================================
    if (f >= 684 && f < 910) {
      lampTint = "warm";
      const localF = f - 684;
      const inU = clamp(localF / 11, 0, 1);
      const inX = lerp(W, 0, aeBellFast(inU));
      const u = clamp(localF / 226, 0, 1);
      const zoom = Math.exp(lerp(Math.log(1.03), Math.log(1.13), aeBellSoft(u)));

      ctx.save();
      ctx.beginPath();
      ctx.rect(inX, 0, W + 2, H);
      ctx.clip();

      ctx.save();
      ctx.translate(W / 2 + inX, H / 2 + 120);
      ctx.scale(zoom, zoom);
      drawCover(ctx, getFilteredImage(assets.armstrongBw, "contrast(1.16) brightness(0.86)", 1100), W * 1.08, H * 1.08, 0.45, 0.12);
      ctx.fillStyle = "rgba(8, 10, 16, 0.28)";
      ctx.fillRect(-W * 0.6, -H * 0.6, W * 1.2, H * 1.2);
      ctx.restore();

      drawTopBottomScrim(ctx, W, H, 650, 0.88, 560, 0.90);
      drawWaterfallWord(ctx, "ПОД ЗАПРЕТОМ", W / 2 + inX, 268, 98, "#F5EFE2", f, 696, 56, 6);
      drawRubberStamp(ctx, W / 2 + inX, 1305, "НЕЛЬЗЯ ОФИЦИАЛЬНО", -0.028, 745, f, 56);
      drawWaterfallWord(ctx, "НО ЛЮДИ ХОТЕЛИ СЛУШАТЬ", W / 2 + inX, 1550, 72, "#E8CA8C", f, 822, 54, 6);

      ctx.restore();
      if (inU < 1) camSpeed = 90;
    }

    // ========================================================================
    // BEAT 5 (910..1225): SOVIET HOSPITAL X-RAY LIGHTBOX (RIBS, SKULL, ARM)
    // ========================================================================
    if (f >= 910 && f < 1225) {
      lampTint = "cool";
      const localF = f - 910;
      const u = clamp(localF / 315, 0, 1);
      const zoom = Math.exp(lerp(Math.log(1.04), Math.log(1.22), aeBellSoft(u)));

      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.scale(zoom, zoom);
      drawCover(ctx, assets.hospitalLightbox, W * 1.12, H * 1.12, 0.48, 0.48);
      ctx.fillStyle = "rgba(6, 12, 18, 0.20)";
      ctx.fillRect(-W * 0.6, -H * 0.6, W * 1.2, H * 1.2);
      ctx.restore();

      drawTopBottomScrim(ctx, W, H, 620, 0.88, 500, 0.86);
      drawWaterfallWord(ctx, "В ПОДПОЛЬЕ ПРИДУМАЛИ", W / 2, 262, 72, "#E8CA8C", f, 920, 52, 6);
      drawWaterfallWord(ctx, "СПИСАННЫЕ РЕНТГЕНЫ", W / 2, 386, 86, "#F5EFE2", f, 1020, 58, 6);
      drawWaterfallWord(ctx, "ИЗ СОВЕТСКИХ БОЛЬНИЦ", W / 2, 1552, 76, "#E32E34", f, 1118, 56, 6);
    }

    // ========================================================================
    // BEAT 6 (1225..1495): UNDERGROUND CRAFT — SCISSORS, CIGARETTE & REAL LATHE!
    // ========================================================================
    if (f >= 1225 && f < 1495) {
      lampTint = "warm";
      if (f < 1375) {
        // 6a: Overhead basement workbench (scissors, X-ray scraps, scorched cigarette hole!)
        const u = clamp((f - 1225) / 150, 0, 1);
        const zoom = Math.exp(lerp(Math.log(1.06), Math.log(1.24), aeBellSoft(u)));
        ctx.save();
        ctx.translate(W / 2, H / 2 + 48);
        ctx.scale(zoom, zoom);
        drawCover(ctx, assets.workbench, W * 1.12, H * 1.12, 0.48, 0.50);
        ctx.fillStyle = "rgba(8, 10, 14, 0.22)";
        ctx.fillRect(-W * 0.6, -H * 0.6, W * 1.2, H * 1.2);
        ctx.restore();

        drawTopBottomScrim(ctx, W, H, 620, 0.88, 480, 0.84);
        drawWaterfallWord(ctx, "ВЫРЕЗАЛИ КРУГИ", W / 2, 265, 92, "#F5EFE2", f, 1234, 56, 6);
        drawWaterfallWord(ctx, "ПРОЖИГАЛИ СИГАРЕТОЙ", W / 2, 390, 82, "#E32E34", f, 1300, 58, 6);
      } else {
        // 6b: Authentic Wikimedia museum photo of real Soviet Samizdat record-cutting lathe!
        const u = clamp((f - 1375) / 120, 0, 1);
        const zoom = Math.exp(lerp(Math.log(1.06), Math.log(1.20), aeBellSoft(u)));
        ctx.save();
        ctx.translate(W / 2, H / 2 + 20);
        ctx.scale(zoom, zoom);
        drawCover(ctx, assets.realLathe, W * 1.12, H * 1.12, 0.50, 0.50);
        ctx.fillStyle = "rgba(8, 10, 14, 0.28)";
        ctx.fillRect(-W * 0.6, -H * 0.6, W * 1.2, H * 1.2);
        ctx.restore();

        drawTopBottomScrim(ctx, W, H, 620, 0.88, 480, 0.86);
        drawWaterfallWord(ctx, "САМОДЕЛЬНЫЕ АППАРАТЫ", W / 2, 268, 76, "#F5EFE2", f, 1380, 54, 6);
        drawWaterfallWord(ctx, "НАРЕЗАЛИ ДОРОЖКИ", W / 2, 1550, 82, "#E8CA8C", f, 1418, 56, 6);
      }
    }

    // ========================================================================
    // BEAT 7 (1495..1812): RIB/SKULL -> RECORD + 2.70s VO-SYNCED GENRE STROBE
    // ========================================================================
    if (f >= 1495 && f < 1812) {
      if (f < 1665) {
        // 7a: Spinning X-ray disc over eerie medical skull radiograph
        lampTint = "cool";
        const u = clamp((f - 1495) / 170, 0, 1);
        const camZoom = Math.exp(lerp(Math.log(1.06), Math.log(1.18), aeBellSoft(u)));

        ctx.save();
        ctx.translate(W / 2, H / 2);
        const bgZ = camZoom * zFactor(-180) * 1.54;
        ctx.scale(bgZ, bgZ);
        drawCover(ctx, getFilteredImage(assets.realSkull, "blur(5px) brightness(0.58) contrast(1.26)", 760), W, H, 0.5, 0.48);
        ctx.fillStyle = "rgba(6, 14, 22, 0.34)";
        ctx.fillRect(-W / 2, -H / 2, W, H);
        ctx.restore();

        ctx.save();
        ctx.translate(W / 2, 1005);
        const fgZ = camZoom * zFactor(50);
        ctx.scale(fgZ, fgZ);
        drawSpinningXrayDisc(ctx, assets.xrayDiscFg, 0, 0, 680, f, 20);
        ctx.restore();

        drawTopBottomScrim(ctx, W, H, 620, 0.88, 500, 0.88);
        drawWaterfallWord(ctx, "ГРУДНАЯ КЛЕТКА ИЛИ РУКА", W / 2, 270, 72, "#E8CA8C", f, 1502, 52, 6);
        drawWaterfallWord(ctx, "ПРЕВРАЩАЛАСЬ В ПЛАСТИНКУ", W / 2, 1552, 68, "#F5EFE2", f, 1556, 54, 6);
      } else if (f < 1746) {
        // 7b: 81-frame (2.70s) Underground Genre Strobe — frame-synced to "танго, джаз, рок-н-ролл" (55.92s..58.30s)!
        const localF = f - 1665;
        const strobeImgs = [
          assets.armstrongBw,
          assets.realLathe,
          assets.xrayDiscRaw,
          assets.nightPatefon,
          assets.workbench,
          assets.hospitalLightbox,
        ];
        const idx = Math.floor(localF / 9) % strobeImgs.length;
        const subU = (localF % 9) / 9;
        ctx.save();
        ctx.translate(W / 2, H / 2);
        ctx.rotate((idx % 2 === 0 ? 1 : -1) * 0.032);
        ctx.scale(lerp(1.10, 1.24, subU), lerp(1.10, 1.24, subU));
        drawCover(ctx, strobeImgs[idx], W, H, 0.48, 0.50);
        ctx.restore();

        ctx.save();
        ctx.fillStyle = "rgba(10, 12, 16, 0.90)";
        ctx.fillRect(0, H / 2 - 96, W, 192);
        ctx.fillStyle = "#D9232E";
        ctx.fillRect(0, H / 2 - 100, W, 6);
        ctx.fillRect(0, H / 2 + 94, W, 6);
        ctx.font = `700 72px ${fontCondensed}, sans-serif`;
        ctx.fillStyle = "#F7F1E5";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("ТАНГО · ДЖАЗ · РОК-Н-РОЛЛ", W / 2, H / 2 + 2);
        ctx.restore();
        if (localF % 9 === 0) drawLightLeakFlash(ctx, W, H, 0.42, "amber");
        camSpeed = 76;
      } else {
        // 7c: Settle onto moody night patefon room — "ЗАПРЕЩЁННЫЕ ПЕСНИ" synced to "или запрещённые песни" (58.30s..59.78s, 1.73s Reading Hold!)
        lampTint = "warm";
        const u = clamp((f - 1746) / 66, 0, 1);
        const zoom = Math.exp(lerp(Math.log(1.06), Math.log(1.16), aeBellSoft(u)));
        ctx.save();
        ctx.translate(W / 2, H / 2);
        ctx.scale(zoom, zoom);
        drawCover(ctx, assets.nightPatefon, W * 1.12, H * 1.12, 0.50, 0.50);
        ctx.fillStyle = "rgba(8, 10, 16, 0.24)";
        ctx.fillRect(-W * 0.6, -H * 0.6, W * 1.2, H * 1.2);
        ctx.restore();

        drawTopBottomScrim(ctx, W, H, 620, 0.86, 480, 0.84);
        drawWaterfallWord(ctx, "ЗАПРЕЩЁННЫЕ ПЕСНИ", W / 2, 320, 88, "#E32E34", f, 1746, 54, 6);
      }
    }

    // ========================================================================
    // BEAT 8 (1798..2115): TORN PAPER WIPE -> SCRATCHY QUALITY & SHORT LIFE
    // ========================================================================
    if (f >= 1798 && f < 2115) {
      isLightScene = true;
      const localF = f - 1798;
      const wipeU = clamp(localF / 14, 0, 1);
      const wipeLeftX = lerp(W + 60, -60, aeBellFast(wipeU));
      const bgZoom = Math.exp(lerp(Math.log(1.08), Math.log(1.02), aeBellSoft(clamp(localF / 317, 0, 1))));
      const exitU = clamp((f - 2104) / 11, 0, 1);
      const exitX = lerp(0, -W, aeBellFast(exitU));

      ctx.save();
      if (exitU > 0) {
        ctx.beginPath();
        ctx.rect(exitX, 0, W + 2, H);
        ctx.clip();
      }

      ctx.save();
      ctx.translate(exitX, 0);
      ctx.shadowColor = "rgba(0,0,0,0.82)";
      ctx.shadowBlur = 46;
      ctx.shadowOffsetX = -22;
      ctx.fillStyle = "#EFE6D5";
      traceTornPaperSheet(ctx, wipeLeftX, -60, W + 120, H + 60, 1798);
      ctx.fill();
      clearShadow(ctx);
      ctx.clip();

      drawEditorialSpread(
        ctx,
        W,
        H,
        assets.paper,
        assets.realLathe,
        assets.stylusMacro,
        "РЕНТГЕНИЗДАТ · ОСОБЕННОСТИ ЗАПИСИ",
        "ХРИПЫ, ШУМ И БЫСТРЫЙ ИЗНОС ГИБКОЙ ПЛЁНКИ",
        bgZoom,
        0.52,
        0.48
      );

      drawWaterfallWord(ctx, "ПЛОХОЕ КАЧЕСТВО", W / 2, 756, 86, "#16120E", f, 1810, 52, 5, false);
      // Crimson strikethrough triggers right with "Но людей это не останавливало" (67.67s / f=2030)!
      drawRedactionBar(ctx, 165, 754, 750, 12, prog(f, 2030, 10), -0.015, "rgba(201, 30, 40, 0.85)");

      drawEditorialHighlight(ctx, 120, 902, 840, 74, prog(f, 1938, 14), "rgba(232, 178, 52, 0.42)");
      drawWaterfallWord(ctx, "ВСЕГО НЕСКОЛЬКО", W / 2, 904, 84, "#16120E", f, 1942, 52, 5, false);
      drawWaterfallWord(ctx, "ПРОСЛУШИВАНИЙ", W / 2, 1018, 86, "#C91E28", f, 1978, 56, 5, false);

      drawRubberStamp(ctx, W / 2, 1185, "НО ЭТО НЕ ОСТАНАВЛИВАЛО", -0.024, 2036, f, 48);

      ctx.restore();
      ctx.restore();
      if (wipeU < 1 || exitU > 0) camSpeed = 84;
    }

    // ========================================================================
    // BEAT 9 (2104..2525): 180° WHIP-PAN -> CLANDESTINE FREEDOM & ANOTHER WORLD
    // ========================================================================
    if (f >= 2104 && f < 2525) {
      lampTint = "warm";
      const localF = f - 2104;
      const inU = clamp(localF / 11, 0, 1);
      const inX = lerp(W, 0, aeBellFast(inU));
      const u = clamp(localF / 421, 0, 1);
      const zoom = Math.exp(lerp(Math.log(1.06), Math.log(1.22), aeBellSoft(u)));

      ctx.save();
      ctx.beginPath();
      ctx.rect(inX, 0, W + 2, H);
      ctx.clip();

      ctx.save();
      ctx.translate(W / 2 + inX, H / 2);
      ctx.scale(zoom, zoom);
      drawCover(ctx, assets.nightPatefon, W * 1.12, H * 1.12, 0.50, 0.50);
      ctx.fillStyle = "rgba(8, 10, 16, 0.24)";
      ctx.fillRect(-W * 0.6, -H * 0.6, W * 1.2, H * 1.2);
      ctx.restore();

      drawTopBottomScrim(ctx, W, H, 650, 0.88, 540, 0.90);
      drawWaterfallWord(ctx, "НЕ ПРОСТО МУЗЫКА", W / 2 + inX, 260, 88, "#F5EFE2", f, 2118, 56, 6);
      drawWaterfallWord(ctx, "ДОСТУП К ДРУГОМУ МИРУ", W / 2 + inX, 384, 72, "#E8CA8C", f, 2208, 54, 6);
      drawWaterfallWord(ctx, "СВОБОДА · СТИЛЬ · ЗВУЧАНИЕ", W / 2 + inX, 1536, 62, "#F5EFE2", f, 2292, 50, 6);
      drawWaterfallWord(ctx, "ТО, ЧТО ЗАПРЕЩЕНО СЛЫШАТЬ", W / 2 + inX, 1630, 56, "#E32E34", f, 2410, 50, 6);

      ctx.restore();
      if (inU < 1) camSpeed = 90;
    }

    // ========================================================================
    // BEAT 10 (2525..2720): UNDERGROUND STREET TRADE — HAND TO HAND
    // ========================================================================
    if (f >= 2525 && f < 2720) {
      lampTint = "warm";
      const localF = f - 2525;
      const u = clamp(localF / 195, 0, 1);
      const zoom = Math.exp(lerp(Math.log(1.04), Math.log(1.18), aeBellSoft(u)));

      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.scale(zoom, zoom);
      drawCover(ctx, assets.undergroundTrade, W * 1.08, H * 1.08, 0.50, 0.50);
      ctx.fillStyle = "rgba(8, 12, 18, 0.22)";
      ctx.fillRect(-W * 0.6, -H * 0.6, W * 1.2, H * 1.2);
      ctx.restore();

      drawTopBottomScrim(ctx, W, H, 650, 0.88, 480, 0.86);
      drawWaterfallWord(ctx, "ПРОДАВАЛИ ПОДПОЛЬНО", W / 2, 268, 78, "#E32E34", f, 2534, 56, 6);
      drawWaterfallWord(ctx, "ИЗ РУК В РУКИ", W / 2, 396, 100, "#F5EFE2", f, 2588, 60, 6);
      drawWaterfallWord(ctx, "СЛУШАЛИ ТАЙКОМ", W / 2, 1550, 88, "#E8CA8C", f, 2638, 56, 6);
    }

    // ========================================================================
    // BEAT 11 (2720..3120): THE REAL WONDER — 2.5D SPINNING DISC + "ЖЕЛАНИЕ"
    // ========================================================================
    if (f >= 2720 && f < 3120) {
      lampTint = "cool";
      const localF = f - 2720;
      const u = clamp(localF / 400, 0, 1);
      const camZoom = Math.exp(lerp(Math.log(1.06), Math.log(1.18), aeBellSoft(u)));
      const exitU = clamp((f - 3109) / 11, 0, 1);
      const exitX = lerp(0, -W, aeBellFast(exitU));

      ctx.save();
      ctx.beginPath();
      ctx.rect(exitX, 0, W + 2, H);
      ctx.clip();

      // Layer 1 (Z=-180): Darkened skull radiograph optical bokeh
      ctx.save();
      ctx.translate(W / 2 + exitX, H / 2);
      const bgZ = camZoom * zFactor(-180) * 1.54;
      ctx.scale(bgZ, bgZ);
      drawCover(ctx, getFilteredImage(assets.realSkull, "blur(9px) brightness(0.36) contrast(1.25)", 680), W, H, 0.5, 0.5);
      ctx.fillStyle = "rgba(6, 12, 20, 0.48)";
      ctx.fillRect(-W / 2, -H / 2, W, H);
      ctx.restore();

      // Layer 2 (Z=-20): Giant crimson "ЖЕЛАНИЕ" rising cleanly above the spinning X-ray disc!
      ctx.save();
      ctx.translate(W / 2 + exitX * 1.03, 578);
      const midZ = camZoom * zFactor(-25);
      ctx.scale(midZ, midZ);
      drawGiantSandwichedType(ctx, "ЖЕЛАНИЕ", 0, 0, 182, "rgba(217, 40, 46, 0.88)", 0.90);
      ctx.restore();

      // Layer 3 (Z=+50): Spinning 2.5D X-ray ribcage record
      ctx.save();
      ctx.translate(W / 2 + exitX * 1.07, 1005);
      const fgZ = camZoom * zFactor(50);
      ctx.scale(fgZ, fgZ);
      drawSpinningXrayDisc(ctx, assets.xrayDiscFg, 0, 0, 670, f, 16);
      ctx.restore();

      drawTopBottomScrim(ctx, W, H, 560, 0.88, 520, 0.90);
      drawWaterfallWord(ctx, "УДИВИТЕЛЬНЕЕ ВСЕГО", W / 2 + exitX, 260, 76, "#E8CA8C", f, 2732, 54, 6);
      drawWaterfallWord(ctx, "СИЛА ЖЕЛАНИЯ СЛУШАТЬ", W / 2 + exitX, 384, 72, "#F5EFE2", f, 2940, 56, 6);
      drawWaterfallWord(ctx, "МЕДИЦИНСКИЙ СНИМОК → ПЛАСТИНКА", W / 2 + exitX, 1554, 49, "#E32E34", f, 3032, 48, 6);

      ctx.restore();
      if (exitU > 0) camSpeed = 88;
    }

    // ========================================================================
    // BEAT 12 (3109..3465): 180° WHIP-PAN -> POETIC BOOKEND FINALE (4.67s HOLD!)
    // ========================================================================
    if (f >= 3109) {
      lampTint = "warm";
      const localF = f - 3109;
      const inU = clamp(localF / 11, 0, 1);
      const inX = lerp(W, 0, aeBellFast(inU));
      const u = clamp(localF / 356, 0, 1);
      const zoom = Math.exp(lerp(Math.log(1.16), Math.log(1.06), aeBellSoft(u)));

      ctx.save();
      ctx.beginPath();
      ctx.rect(inX, 0, W + 2, H);
      ctx.clip();

      ctx.save();
      ctx.translate(W / 2 + inX, H / 2 + 10);
      ctx.scale(zoom, zoom);
      drawCover(ctx, assets.stylusMacro, W * 1.12, H * 1.12, 0.46, 0.50);
      ctx.fillStyle = "rgba(8, 12, 18, 0.34)";
      ctx.fillRect(-W * 0.6, -H * 0.6, W * 1.2, H * 1.2);
      ctx.restore();

      drawVinylGrooveWave(ctx, W / 2 + inX, 1345, 560, f, prog(f, 3260, 20) * 0.52);

      drawTopBottomScrim(ctx, W, H, 650, 0.88, 640, 0.92);
      drawWaterfallWord(ctx, "БОРЬБА ЗА СВОБОДУ", W / 2 + inX, 260, 86, "#F5EFE2", f, 3128, 56, 6);
      drawWaterfallWord(ctx, "НЕ С ОРУЖИЯ И ЛОЗУНГОВ", W / 2 + inX, 384, 66, "#E8CA8C", f, 3188, 52, 6);

      drawWaterfallWord(ctx, "А С ИГЛЫ ПРОИГРЫВАТЕЛЯ", W / 2 + inX, 1468, 68, "#F5EFE2", f, 3260, 52, 6);
      drawWaterfallWord(ctx, "НА ЧУЖОМ РЕНТГЕНОВСКОМ РЕБРЕ", W / 2 + inX, 1568, 54, "#E32E34", f, 3318, 54, 6);

      ctx.save();
      ctx.font = `700 28px ${fontTypewriter}, monospace`;
      ctx.fillStyle = "rgba(232, 202, 140, 0.90)";
      ctx.textAlign = "center";
      ctx.fillText("НЕВЕРОЯТНО, НО БЫЛО · СССР 1940–1950-Е", W / 2 + inX, 1656);
      ctx.restore();

      ctx.restore();
      if (inU < 1) camSpeed = 90;
    }

    // ========================================================================
    // 180-DEGREE SHUTTER WHIP-PAN HORIZONTAL MOTION BLUR ON WHIP CUTS!
    // ========================================================================
    for (const whipStart of [684, 2104, 3109]) {
      if (f >= whipStart && f <= whipStart + 11) {
        applyWhipPanBlur(ctx, canvas, postFxRef.current, W, H, bellPulse((f - whipStart) / 11));
      }
    }

    // 3D Atmospheric Dust Motes on dark scenes
    if (particlesRef.current && !isLightScene) {
      const dustCam: ObsionCamState = {
        x: Math.sin(f * 0.02) * 28,
        y: Math.cos(f * 0.015) * 18,
        z: 1.0,
        rot: 0,
        vx: 0,
        vy: 0,
        speed: camSpeed,
      };
      draw3DDepthParticles(ctx, W, H, dustCam, f, particlesRef.current, MUSIC_ON_BONES_FPS);
    }

    // Kodak 35mm Warm/Crimson Film-Burn Light-Leak Flashes on high-energy cuts!
    const flashes: [number, "amber" | "crimson", number][] = [
      [206, "crimson", 0.78],
      [906, "amber", 0.72],
      [1221, "amber", 0.76],
      [1371, "crimson", 0.70],
      [1491, "amber", 0.74],
      [2521, "amber", 0.76],
      [2716, "crimson", 0.80],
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
        bloomStrength: isLightScene ? 0.10 : 0.24,
        lampTint,
        lampAlpha: isLightScene ? 0.05 : 0.11,
        vignetteStrength: isLightScene ? 0.38 : 0.72,
      }
    );
  }, [assets, frame, width, height]);

  return (
    <AbsoluteFill style={{ backgroundColor: "#090C11" }}>
      <canvas
        ref={canvasRef}
        width={width}
        height={height}
        style={{ width: "100%", height: "100%", display: "block" }}
      />
      <Audio src={staticFile("audio/music_on_bones_with_vo.mp3")} />
    </AbsoluteFill>
  );
};
