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
import { fontCondensed } from "./fonts";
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
  drawFitWidth,
  drawLightLeakFlash,
  drawTopBottomScrim,
  drawWaterfallWord,
  getFilteredImage,
  traceTornPaperSheet,
} from "./SavitskayaKit";
import {
  drawAuthorCutout,
  drawCompoundingArc,
  drawEditorialHighlight,
  drawEditorialSpread,
  drawErrorBadge,
  drawGiantSandwichedType,
  drawLeaduxMark,
  drawVisualSearchReticle,
  PINTEREST_ASSET_PATHS,
  PinterestAssets,
} from "./PinterestKit";

export const PINTEREST_BUSINESS_DURATION = 3615; // 120.50s @ 30fps (clean 2.33s closing CTA Reading Hold)
export const PINTEREST_BUSINESS_FPS = 30;

export const PinterestBusinessV3Composition: React.FC = () => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const grainRef = useRef<HTMLCanvasElement[] | null>(null);
  const particlesRef = useRef<ObsionParticleField | null>(null);
  const postFxRef = useRef<ObsionPostFXBuffers | null>(null);
  const [assets, setAssets] = useState<PinterestAssets | null>(null);
  const [handle] = useState(() => delayRender("Load Pinterest Business v3 assets"));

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
      ...PINTEREST_ASSET_PATHS.map(([, p]) => loadImg(p)),
    ])
      .then((res) => {
        if (cancelled) return;
        const map = {} as PinterestAssets;
        PINTEREST_ASSET_PATHS.forEach(([k], idx) => {
          map[k] = res[idx + 1] as HTMLImageElement;
        });
        grainRef.current = buildGrainTiles();
        particlesRef.current = buildObsionParticleField(
          { minX: -700, maxX: 700, minY: -1100, maxY: 1100 },
          42,
          "warm",
          2026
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
    let lampTint: "warm" | "cool" = "warm";

    // ========================================================================
    // BEAT 1 (0..294): HOOK — 2.5D AUTHOR CUTOUT #1 + GIANT SANDWICHED PINTEREST
    // ========================================================================
    if (f < 294) {
      const u = clamp(f / 290, 0, 1);
      const camZoom = Math.exp(lerp(Math.log(1.06), Math.log(1.18), aeBellSoft(u)));

      // Layer 1 (Z=-180): Blurred dark architectural visual-search desk background
      ctx.save();
      ctx.translate(W / 2, H / 2);
      const bgZ = camZoom * zFactor(-180) * 1.54;
      ctx.scale(bgZ, bgZ);
      drawCover(ctx, getFilteredImage(assets.searchDesk, "blur(9px) brightness(0.62) contrast(1.16)", 680), W, H, 0.5, 0.5);
      ctx.fillStyle = "rgba(10, 12, 18, 0.42)";
      ctx.fillRect(-W / 2, -H / 2, W, H);
      ctx.restore();

      // Layer 2 (Z=-20): Giant crimson "PINTEREST" cleanly framed inside 1080px rising above Vyacheslav's shoulders!
      const riseP = easeOutCubic(prog(f, 10, 18));
      ctx.save();
      ctx.translate(W / 2, lerp(820, 685, riseP));
      const midZ = camZoom * zFactor(-25);
      ctx.scale(midZ, midZ);
      drawGiantSandwichedType(ctx, "PINTEREST", 0, 0, 170, "rgba(217, 35, 46, 0.92)", 0.94);
      ctx.restore();

      // Layer 3 (Z=+55): Real photorealistic Vyacheslav cutout #1 raised cleanly so open palms sit ABOVE bottom headline!
      const authIn = easeOutCubic(prog(f, 0, 14));
      ctx.save();
      ctx.translate(W / 2, lerp(1370, 1295, authIn));
      const fgZ = camZoom * zFactor(50);
      ctx.scale(fgZ, fgZ);
      drawAuthorCutout(ctx, assets.authorDoubt, 0, 0, 725, false);
      ctx.restore();

      // Smooth grounded dark bottom fade dissolving waist cleanly into #0B0E14 right below palms
      ctx.save();
      const b1Fade = ctx.createLinearGradient(0, 1525, 0, 1820);
      b1Fade.addColorStop(0, "rgba(11, 14, 20, 0)");
      b1Fade.addColorStop(0.32, "rgba(11, 14, 20, 0.92)");
      b1Fade.addColorStop(0.65, "rgba(11, 14, 20, 1.0)");
      b1Fade.addColorStop(1, "rgba(11, 14, 20, 1.0)");
      ctx.fillStyle = b1Fade;
      ctx.fillRect(0, 1525, W, H - 1525);
      ctx.restore();

      drawTopBottomScrim(ctx, W, H, 620, 0.88, 220, 0.45);
      drawLeaduxMark(ctx, assets.leaduxWhite, W / 2, 168, 42, 0.78);
      drawWaterfallWord(ctx, "ЕСТЬ БИЗНЕС?", W / 2, 276, 104, "#F5ECD8", f, 2, 58, 6);
      drawWaterfallWord(ctx, "ТЕРЯЕТЕ КЛИЕНТОВ", W / 2, 408, 104, "#E33238", f, 96, 66, 6);
      drawWaterfallWord(ctx, "ЗАПУСКАЙТЕ СЕЙЧАС", W / 2, 1630, 84, "#E8CA8C", f, 215, 56, 6);
    }

    // ========================================================================
    // BEAT 2 (280..608): TORN PAPER WIPE -> INSTAGRAM DAYS VS PINTEREST MONTHS
    // ========================================================================
    if (f >= 280 && f < 608) {
      isLightScene = true;
      const localF = f - 280;
      const wipeU = clamp(localF / 14, 0, 1);
      const wipeLeftX = lerp(W + 60, -60, aeBellFast(wipeU));
      const bgZoom = Math.exp(lerp(Math.log(1.08), Math.log(1.02), aeBellSoft(clamp(localF / 328, 0, 1))));

      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,0.82)";
      ctx.shadowBlur = 46;
      ctx.shadowOffsetX = -22;
      ctx.fillStyle = "#EFE6D5";
      traceTornPaperSheet(ctx, wipeLeftX, -60, W + 120, H + 60, 280);
      ctx.fill();
      clearShadow(ctx);
      ctx.clip();

      drawEditorialSpread(
        ctx,
        W,
        H,
        assets.paper,
        assets.interior,
        assets.jewelry,
        "СРОК ЖИЗНИ КОНТЕНТА · СРАВНЕНИЕ",
        "КРАТКОСРОЧНАЯ ЛЕНТА ПРОТИВ ВИЗУАЛЬНОГО ПОИСКА",
        bgZoom,
        0.54,
        0.48
      );

      // Top comparison row: Instagram (crossed out by crimson redaction marker!)
      drawWaterfallWord(ctx, "INSTAGRAM · ПАРА ДНЕЙ", W / 2, 760, 74, "rgba(28, 22, 18, 0.72)", f, 294, 48, 5, false);
      drawRedactionBar(ctx, 130, 758, 820, 14, prog(f, 345, 12), -0.015, "rgba(201, 30, 40, 0.88)");

      // Hero pivot: Pinterest months of traffic
      drawEditorialHighlight(ctx, 120, 932, 840, 122, prog(f, 444, 14), "rgba(232, 178, 52, 0.36)");
      drawWaterfallWord(ctx, "PINTEREST", W / 2, 934, 138, "#C91E28", f, 446, 66, 5, false);
      drawWaterfallWord(ctx, "МЕСЯЦЫ ТРАФИКА", W / 2, 1068, 96, "#16120E", f, 480, 58, 5, false);

      drawRubberStamp(ctx, W / 2, 1218, "ВЕЧНОЗЕЛЁНЫЙ КАНАЛ", -0.025, 515, f, 62);
      ctx.restore();
      if (wipeU < 1) camSpeed = 82;
    }

    // ========================================================================
    // BEAT 3 (608..1005): STROBE + 4 VISUAL NICHES ("У ВАС ВСЁ УЖЕ ЕСТЬ")
    // ========================================================================
    if (f >= 608 && f < 1005) {
      const localF = f - 608;
      if (localF < 45) {
        // 3a: 1.50s (45f) Hyper-Speed Editorial Magazine Strobe (full >=1.5s Reading Hold!)
        const strobeImgs = [
          assets.interior,
          assets.jewelry,
          assets.furniture,
          assets.searchDesk,
          assets.websiteLaptop,
          assets.automation,
        ];
        const idx = Math.floor(localF / 7.5) % strobeImgs.length;
        const subU = (localF % 7.5) / 7.5;
        ctx.save();
        ctx.translate(W / 2, H / 2);
        ctx.rotate((idx % 2 === 0 ? 1 : -1) * 0.032);
        ctx.scale(lerp(1.10, 1.24, subU), lerp(1.10, 1.24, subU));
        drawCover(ctx, strobeImgs[idx], W, H, 0.5, 0.5);
        ctx.restore();

        ctx.save();
        ctx.fillStyle = "rgba(10, 12, 16, 0.90)";
        ctx.fillRect(0, H / 2 - 96, W, 192);
        ctx.fillStyle = "#D9232E";
        ctx.fillRect(0, H / 2 - 100, W, 6);
        ctx.fillRect(0, H / 2 + 94, W, 6);
        ctx.font = `700 74px ${fontCondensed}, sans-serif`;
        ctx.fillStyle = "#F7F1E5";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("НОВЫЙ КОНТЕНТ НЕ НУЖЕН", W / 2, H / 2 + 2);
        ctx.restore();
        if (localF % 8 === 0) drawLightLeakFlash(ctx, W, H, 0.44, "amber");
        camSpeed = 76;
      } else if (f < 785) {
        // 3b: Niche 1 — Luxury Interior Design
        const u = clamp((f - 653) / 132, 0, 1);
        const zoom = Math.exp(lerp(Math.log(1.06), Math.log(1.20), aeBellSoft(u)));
        ctx.save();
        ctx.translate(W / 2, H / 2);
        ctx.scale(zoom, zoom);
        drawCover(ctx, assets.interior, W * 1.12, H * 1.12, 0.52, 0.48);
        ctx.fillStyle = "rgba(10, 12, 16, 0.24)";
        ctx.fillRect(-W * 0.6, -H * 0.6, W * 1.2, H * 1.2);
        ctx.restore();

        drawTopBottomScrim(ctx, W, H, 650, 0.86, 460, 0.78);
        drawWaterfallWord(ctx, "УЖЕ ЕСТЬ КОНТЕНТ", W / 2, 265, 70, "#E8CA8C", f, 656, 52, 6);
        drawWaterfallWord(ctx, "ДИЗАЙН ИНТЕРЬЕРА", W / 2, 392, 94, "#F5ECD8", f, 706, 62, 6);
      } else if (f < 868) {
        // 3c: Niche 2 & 3 — Fashion Boutique & Fine Jewelry
        const u = clamp((f - 785) / 83, 0, 1);
        const zoom = Math.exp(lerp(Math.log(1.06), Math.log(1.20), aeBellSoft(u)));
        ctx.save();
        ctx.translate(W / 2, H / 2);
        ctx.scale(zoom, zoom);
        drawCover(ctx, assets.jewelry, W * 1.12, H * 1.12, 0.50, 0.50);
        ctx.fillStyle = "rgba(10, 12, 16, 0.20)";
        ctx.fillRect(-W * 0.6, -H * 0.6, W * 1.2, H * 1.2);
        ctx.restore();

        drawTopBottomScrim(ctx, W, H, 650, 0.86, 460, 0.78);
        drawWaterfallWord(ctx, "ОДЕЖДА", W / 2, 275, 118, "#F5ECD8", f, 788, 60, 6);
        drawWaterfallWord(ctx, "И ЮВЕЛИРНЫЕ БРЕНДЫ", W / 2, 405, 86, "#E8CA8C", f, 804, 58, 6);
      } else {
        // 3d: Niche 4 — Bespoke Furniture Atelier -> "У ВАС ВСЁ УЖЕ ЕСТЬ" (exits via Whip-Pan at f=994)
        const u = clamp((f - 868) / 137, 0, 1);
        const zoom = Math.exp(lerp(Math.log(1.06), Math.log(1.20), aeBellSoft(u)));
        const exitU = clamp((f - 994) / 11, 0, 1);
        const exitX = lerp(0, -W, aeBellFast(exitU));

        ctx.save();
        ctx.beginPath();
        ctx.rect(exitX, 0, W + 2, H);
        ctx.clip();

        ctx.save();
        ctx.translate(W / 2 + exitX, H / 2);
        ctx.scale(zoom, zoom);
        drawCover(ctx, assets.furniture, W * 1.12, H * 1.12, 0.54, 0.50);
        ctx.fillStyle = "rgba(10, 12, 16, 0.22)";
        ctx.fillRect(-W * 0.6, -H * 0.6, W * 1.2, H * 1.2);
        ctx.restore();

        drawTopBottomScrim(ctx, W, H, 650, 0.86, 520, 0.86);
        drawWaterfallWord(ctx, "МЕБЕЛЬНОЕ ПРОИЗВОДСТВО", W / 2 + exitX, 295, 70, "#F5ECD8", f, 872, 54, 6);
        drawWaterfallWord(ctx, "У ВАС ВСЁ УЖЕ ЕСТЬ", W / 2 + exitX, 1550, 84, "#E8CA8C", f, 926, 58, 6);

        ctx.restore();
        if (exitU > 0) camSpeed = 88;
      }
    }

    // ========================================================================
    // BEAT 4 (994..1130): 180° WHIP-PAN -> 5 MISTAKES PIVOT (AUTHOR CUTOUT #2!)
    // ========================================================================
    if (f >= 994 && f < 1130) {
      const localF = f - 994;
      const inU = clamp(localF / 11, 0, 1);
      const inX = lerp(W, 0, aeBellFast(inU));
      const u = clamp(localF / 136, 0, 1);
      const camZoom = Math.exp(lerp(Math.log(1.06), Math.log(1.18), aeBellSoft(u)));

      ctx.save();
      ctx.beginPath();
      ctx.rect(inX, 0, W + 2, H);
      ctx.clip();

      // Layer 1: Dark bokeh carpentry studio
      ctx.save();
      ctx.translate(W / 2 + inX, H / 2);
      const bgZ = camZoom * zFactor(-180) * 1.54;
      ctx.scale(bgZ, bgZ);
      drawCover(ctx, getFilteredImage(assets.furniture, "blur(9px) brightness(0.54) contrast(1.2)", 680), W, H, 0.5, 0.5);
      ctx.fillStyle = "rgba(8, 10, 16, 0.44)";
      ctx.fillRect(-W / 2, -H / 2, W, H);
      ctx.restore();

      // Layer 2: Giant crimson editorial "05" sandwiched cleanly inside 1080px behind Vyacheslav!
      ctx.save();
      ctx.translate(W / 2 + inX * 1.03, 740);
      const midZ = camZoom * zFactor(-20);
      ctx.scale(midZ, midZ);
      drawGiantSandwichedType(ctx, "05", 0, 0, 355, "rgba(217, 35, 46, 0.88)", 0.90);
      ctx.restore();

      // Layer 3: Real photorealistic Vyacheslav cutout #2 (talk_explain.png — raising index finger!)
      ctx.save();
      ctx.translate(W / 2 + inX * 1.07, 1390);
      const fgZ = camZoom * zFactor(60);
      ctx.scale(fgZ, fgZ);
      drawAuthorCutout(ctx, assets.authorExplain, 0, 0, 740, false);
      ctx.restore();

      drawTopBottomScrim(ctx, W, H, 640, 0.88, 380, 0.72);
      drawWaterfallWord(ctx, "5 ГЛАВНЫХ ОШИБОК", W / 2 + inX, 285, 96, "#E33238", f, 1008, 62, 6);
      drawWaterfallWord(ctx, "ПРИ ЗАПУСКЕ PINTEREST", W / 2 + inX, 412, 80, "#F5ECD8", f, 1036, 56, 6);

      ctx.restore();
      if (inU < 1) camSpeed = 90;
    }

    // ========================================================================
    // BEAT 5 (1130..1441): ОШИБКА №1 — VISUAL SEARCH ENGINE (NOT SOCIAL MEDIA)
    // ========================================================================
    if (f >= 1130 && f < 1441) {
      lampTint = "warm";
      const localF = f - 1130;
      const u = clamp(localF / 311, 0, 1);
      const zoom = Math.exp(lerp(Math.log(1.05), Math.log(1.22), aeBellSoft(u)));

      ctx.save();
      ctx.translate(W / 2, H / 2 + 30);
      ctx.scale(zoom, zoom);
      drawCover(ctx, assets.searchDesk, W * 1.12, H * 1.12, 0.50, 0.50);
      ctx.fillStyle = "rgba(8, 11, 16, 0.24)";
      ctx.fillRect(-W * 0.6, -H * 0.6, W * 1.2, H * 1.2);
      ctx.restore();

      // Animated editorial optical viewfinder reticle locking onto the brass loupe & prints
      const retX = W / 2 + lerp(-85, 55, aeBellSoft(u));
      const retY = H * 0.53 + lerp(25, -18, aeBellSoft(u));
      drawVisualSearchReticle(ctx, retX, retY, 210, localF);

      drawTopBottomScrim(ctx, W, H, 680, 0.88, 480, 0.84);
      drawErrorBadge(ctx, W / 2, 206, "ОШИБКА №1", f, 1132);
      drawWaterfallWord(ctx, "ОБЫЧНАЯ СОЦСЕТЬ", W / 2, 336, 86, "rgba(245, 236, 216, 0.86)", f, 1170, 56, 6);
      drawRedactionBar(ctx, 165, 334, 750, 14, prog(f, 1255, 12), -0.018, "rgba(227, 50, 56, 0.92)");
      drawWaterfallWord(ctx, "ВИЗУАЛЬНЫЙ ПОИСК", W / 2, 474, 96, "#E33238", f, 1280, 64, 6);
      drawWaterfallWord(ctx, "ИДЕИ · ТОВАРЫ · РЕШЕНИЯ", W / 2, 1548, 64, "#E8CA8C", f, 1335, 52, 6);
    }

    // ========================================================================
    // BEAT 6 (1427..1798): TORN PAPER WIPE -> ОШИБКА №2 (BLIND REPOST VS SEO)
    // ========================================================================
    if (f >= 1427 && f < 1798) {
      isLightScene = true;
      const localF = f - 1427;
      const wipeU = clamp(localF / 14, 0, 1);
      const wipeLeftX = lerp(W + 60, -60, aeBellFast(wipeU));
      const bgZoom = Math.exp(lerp(Math.log(1.08), Math.log(1.02), aeBellSoft(clamp(localF / 371, 0, 1))));

      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,0.82)";
      ctx.shadowBlur = 46;
      ctx.shadowOffsetX = -22;
      ctx.fillStyle = "#EFE6D5";
      traceTornPaperSheet(ctx, wipeLeftX, -60, W + 120, H + 60, 1427);
      ctx.fill();
      clearShadow(ctx);
      ctx.clip();

      drawEditorialSpread(
        ctx,
        W,
        H,
        assets.paper,
        assets.furniture,
        assets.searchDesk,
        "ОШИБКА №2 · ПОИСКОВАЯ ОПТИМИЗАЦИЯ",
        "ПРОСТОЙ ПЕРЕНОС ФОТО БЕЗ SEO ОГРАНИЧИВАЕТ ОХВАТ",
        bgZoom,
        0.54,
        0.50
      );

      drawWaterfallWord(ctx, "ПРОСТО ПЕРЕНОС ФОТО", W / 2, 745, 76, "rgba(24, 20, 16, 0.72)", f, 1440, 48, 5, false);
      drawRedactionBar(ctx, 140, 743, 800, 14, prog(f, 1525, 12), -0.015, "rgba(201, 30, 40, 0.88)");

      // Three physical amber highlighter sweeps behind SEO pillars
      drawEditorialHighlight(ctx, 155, 882, 770, 72, prog(f, 1595, 12), "rgba(232, 178, 52, 0.42)");
      drawWaterfallWord(ctx, "ЗАГОЛОВКИ", W / 2, 884, 82, "#16120E", f, 1598, 48, 5, false);

      drawEditorialHighlight(ctx, 155, 986, 770, 72, prog(f, 1622, 12), "rgba(232, 178, 52, 0.42)");
      drawWaterfallWord(ctx, "ОПИСАНИЯ", W / 2, 988, 82, "#16120E", f, 1625, 48, 5, false);

      drawEditorialHighlight(ctx, 155, 1090, 770, 72, prog(f, 1649, 12), "rgba(232, 178, 52, 0.42)");
      drawWaterfallWord(ctx, "КЛЮЧЕВЫЕ СЛОВА", W / 2, 1092, 82, "#C91E28", f, 1652, 52, 5, false);

      drawRubberStamp(ctx, W / 2, 1228, "ПОИСКОВОЕ ПРОДВИЖЕНИЕ", -0.022, 1705, f, 54);
      ctx.restore();
      if (wipeU < 1) camSpeed = 82;
    }

    // ========================================================================
    // BEAT 7 (1798..2204): ОШИБКА №3 — BLOCKED PLATFORMS VS BRAND WEBSITE
    // ========================================================================
    if (f >= 1798 && f < 2204) {
      lampTint = "warm";
      const localF = f - 1798;
      const u = clamp(localF / 406, 0, 1);
      const zoom = Math.exp(lerp(Math.log(1.06), Math.log(1.22), aeBellSoft(u)));
      const exitU = clamp((f - 2193) / 11, 0, 1);
      const exitX = lerp(0, -W, aeBellFast(exitU));

      ctx.save();
      ctx.beginPath();
      ctx.rect(exitX, 0, W + 2, H);
      ctx.clip();

      ctx.save();
      ctx.translate(W / 2 + exitX, H / 2 + 20);
      ctx.scale(zoom, zoom);
      drawCover(ctx, assets.websiteLaptop, W * 1.12, H * 1.12, 0.52, 0.50);
      ctx.fillStyle = "rgba(8, 10, 16, 0.24)";
      ctx.fillRect(-W * 0.6, -H * 0.6, W * 1.2, H * 1.2);
      ctx.restore();

      drawTopBottomScrim(ctx, W, H, 680, 0.88, 480, 0.86);
      drawErrorBadge(ctx, W / 2 + exitX, 206, "ОШИБКА №3", f, 1802);

      if (f < 2055) {
        drawWaterfallWord(ctx, "INSTAGRAM / TELEGRAM", W / 2 + exitX, 342, 78, "#F5ECD8", f, 1852, 54, 6);
        drawRedactionBar(ctx, 115 + exitX, 340, 850, 14, prog(f, 1945, 12), -0.015, "rgba(227, 50, 56, 0.92)");
        drawWaterfallWord(ctx, "БАРЬЕР ДОСТУПА", W / 2 + exitX, 470, 102, "#E33238", f, 1955, 62, 6);
      } else {
        drawWaterfallWord(ctx, "ВЕДИТЕ НА САЙТ", W / 2 + exitX, 392, 124, "#E8CA8C", f, 2060, 64, 6);
      }
      drawWaterfallWord(ctx, "ПРОДУКТ И ЦЕННОСТЬ СРАЗУ", W / 2 + exitX, 1552, 64, "#F5ECD8", f, 2115, 52, 6);

      ctx.restore();
      if (exitU > 0) camSpeed = 88;
    }

    // ========================================================================
    // BEAT 8 (2193..2493): 180° WHIP-PAN -> ОШИБКА №4 (CHAOTIC POSTING BURST!)
    // ========================================================================
    if (f >= 2193 && f < 2493) {
      lampTint = "cool";
      const localF = f - 2193;
      const inU = clamp(localF / 11, 0, 1);
      const inX = lerp(W, 0, aeBellFast(inU));
      const u = clamp(localF / 300, 0, 1);
      const zoom = Math.exp(lerp(Math.log(1.06), Math.log(1.18), aeBellSoft(u)));

      ctx.save();
      ctx.beginPath();
      ctx.rect(inX, 0, W + 2, H);
      ctx.clip();

      // Dark moody charcoal slate tabletop base
      ctx.save();
      ctx.translate(W / 2 + inX, H / 2);
      ctx.scale(zoom, zoom);
      drawCover(ctx, getFilteredImage(assets.searchDesk, "blur(8px) brightness(0.45) contrast(1.22)", 680), W * 1.12, H * 1.12, 0.5, 0.5);
      ctx.fillStyle = "rgba(8, 10, 16, 0.50)";
      ctx.fillRect(-W * 0.6, -H * 0.6, W * 1.2, H * 1.2);
      ctx.restore();

      // Dynamic physical 10-photo chaotic slam onto the dark slate desk ("10 фотографий сегодня...")
      const photoPool = [
        assets.interior,
        assets.jewelry,
        assets.furniture,
        assets.websiteLaptop,
        assets.searchDesk,
      ];
      const silenceDim = clamp(prog(f, 2418, 14), 0, 1);
      const chaoticPrints: [number, number, number, number, number][] = [
        [2235, -245, -145, -0.18, 0],
        [2255, 225, -125, 0.14, 1],
        [2365, -155, 45, -0.09, 2],
        [2370, 170, 72, 0.20, 3],
        [2375, -18, -110, 0.06, 4],
        [2380, -225, 155, 0.15, 1],
        [2385, 210, -25, -0.16, 0],
        [2390, 42, 130, -0.11, 2],
        [2395, -85, -15, 0.08, 3],
        [2400, 18, 22, -0.05, 0],
      ];
      ctx.save();
      ctx.translate(W / 2 + inX, 995);
      // Keep every print 100% opaque physical paper (zero X-ray translucency!)
      for (const [sf, px, py, rot, pIdx] of chaoticPrints) {
        if (f >= sf) {
          const pIn = easeOutCubic(prog(f, sf, 8));
          const sc = lerp(1.38, 1.0, pIn);
          ctx.save();
          ctx.translate(px, lerp(py - 90, py, pIn));
          ctx.rotate(rot);
          ctx.scale(sc, sc);
          ctx.shadowColor = "rgba(0,0,0,0.75)";
          ctx.shadowBlur = 26;
          ctx.shadowOffsetY = 14;
          ctx.fillStyle = "#F4EEE2";
          ctx.fillRect(-132, -162, 264, 324);
          clearShadow(ctx);
          ctx.save();
          ctx.beginPath();
          ctx.rect(-118, -148, 236, 268);
          ctx.clip();
          drawCover(ctx, photoPool[pIdx], 246, 278, 0.5, 0.5);
          ctx.restore();
          ctx.restore();
        }
      }
      ctx.restore();

      // Smooth dark silence veil dimming the solid print pile during "2 месяца тишины"
      if (silenceDim > 0.01) {
        ctx.save();
        ctx.fillStyle = `rgba(8, 10, 16, ${lerp(0, 0.54, silenceDim).toFixed(3)})`;
        ctx.fillRect(inX, 0, W, H);
        ctx.restore();
      }

      drawTopBottomScrim(ctx, W, H, 660, 0.88, 520, 0.86);
      drawErrorBadge(ctx, W / 2 + inX, 206, "ОШИБКА №4", f, 2208);
      drawWaterfallWord(ctx, "ХАОТИЧНЫЙ ПОСТИНГ", W / 2 + inX, 338, 92, "#F5ECD8", f, 2252, 56, 6);
      drawWaterfallWord(ctx, "10 ФОТО СЕГОДНЯ · 2 МЕСЯЦА ТИШИНЫ", W / 2 + inX, 456, 52, "#E8CA8C", f, 2320, 48, 6);
      drawRubberStamp(ctx, W / 2 + inX, 1540, "НУЖНА СИСТЕМА", -0.03, 2422, f, 76);

      ctx.restore();
      if (inU < 1) camSpeed = 90;
    }

    // ========================================================================
    // BEAT 9 (2493..2865): ОШИБКА №5 — COMPOUNDING TRAFFIC CURVE ("НАЧИНАЙТЕ СЕЙЧАС")
    // ========================================================================
    if (f >= 2493 && f < 2865) {
      lampTint = "warm";
      const localF = f - 2493;
      const u = clamp(localF / 372, 0, 1);
      const zoom = Math.exp(lerp(Math.log(1.06), Math.log(1.20), aeBellSoft(u)));

      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.scale(zoom, zoom);
      drawCover(ctx, getFilteredImage(assets.interior, "brightness(0.42) contrast(1.22) saturate(0.75)", 900), W * 1.12, H * 1.12, 0.52, 0.50);
      ctx.fillStyle = "rgba(8, 10, 16, 0.44)";
      ctx.fillRect(-W * 0.6, -H * 0.6, W * 1.2, H * 1.2);
      ctx.restore();

      // Editorial ink compounding growth arc (clean architectural trajectory, NOT a dashboard!)
      drawCompoundingArc(ctx, 130, 1345, 820, 560, prog(f, 2585, 160));

      drawTopBottomScrim(ctx, W, H, 660, 0.88, 480, 0.84);
      drawErrorBadge(ctx, W / 2, 206, "ОШИБКА №5", f, 2496);
      drawWaterfallWord(ctx, "МГНОВЕННЫЕ ПРОДАЖИ", W / 2, 336, 82, "rgba(245, 236, 216, 0.82)", f, 2532, 54, 6);
      drawRedactionBar(ctx, 145, 334, 790, 14, prog(f, 2582, 12), -0.015, "rgba(227, 50, 56, 0.92)");
      drawWaterfallWord(ctx, "НАКОПИТЕЛЬНЫЙ ТРАФИК", W / 2, 472, 78, "#E33238", f, 2608, 60, 6);
      drawWaterfallWord(ctx, "НАЧИНАЙТЕ СЕЙЧАС", W / 2, 1554, 96, "#E8CA8C", f, 2712, 58, 6);
    }

    // ========================================================================
    // BEAT 10 (2865..3315): 2.5D PRECISION AUTOMATION ENGINE (SANDWICHED BRASS!)
    // ========================================================================
    if (f >= 2865 && f < 3315) {
      lampTint = "warm";
      const localF = f - 2865;
      const u = clamp(localF / 440, 0, 1);
      const camZoom = Math.exp(lerp(Math.log(1.06), Math.log(1.18), aeBellSoft(u)));
      const exitU = clamp((f - 3304) / 11, 0, 1);
      const exitX = lerp(0, -W, aeBellFast(exitU));

      ctx.save();
      ctx.beginPath();
      ctx.rect(exitX, 0, W + 2, H);
      ctx.clip();

      // Layer 1 (Z=-180): Darkened walnut automation studio optical bokeh
      ctx.save();
      ctx.translate(W / 2 + exitX, H / 2);
      const bgZ = camZoom * zFactor(-180) * 1.54;
      ctx.scale(bgZ, bgZ);
      drawCover(ctx, getFilteredImage(assets.automation, "blur(9px) brightness(0.48) contrast(1.22)", 680), W, H, 0.5, 0.5);
      ctx.fillStyle = "rgba(8, 10, 15, 0.44)";
      ctx.fillRect(-W / 2, -H / 2, W, H);
      ctx.restore();

      // Layer 2 (Z=-20): Giant crimson "24 / 7" raised to y=538 (196px) so both 24 & 7 read unmistakably above the brass housing!
      ctx.save();
      ctx.translate(W / 2 + exitX * 1.03, 538);
      const midZ = camZoom * zFactor(-25);
      ctx.scale(midZ, midZ);
      drawGiantSandwichedType(ctx, "24 / 7", 0, 0, 196, "rgba(217, 35, 46, 0.86)", 0.90);
      ctx.restore();

      // Layer 3 (Z=+85): Razor-sharp brushed brass gears & stacked ivory print feeder cutout!
      const mechIn = easeOutCubic(prog(f, 2868, 18));
      ctx.save();
      ctx.translate(W / 2 + exitX * 1.07 + lerp(110, 0, mechIn), 955);
      const fgZ = camZoom * zFactor(55);
      ctx.scale(fgZ, fgZ);
      ctx.shadowColor = "rgba(0,0,0,0.86)";
      ctx.shadowBlur = 44;
      ctx.shadowOffsetY = 24;
      drawFitWidth(ctx, assets.automationFg, 890);
      clearShadow(ctx);
      ctx.restore();

      drawTopBottomScrim(ctx, W, H, 620, 0.88, 640, 0.92);
      drawWaterfallWord(ctx, "ВЕСЬ ПРОЦЕСС", W / 2 + exitX, 248, 76, "#E8CA8C", f, 2872, 52, 6);
      drawWaterfallWord(ctx, "АВТОМАТИЗИРУЕТСЯ", W / 2 + exitX, 376, 98, "#F5ECD8", f, 2905, 62, 6);

      // Rhythmic bare editorial checklist ticks locking cleanly to VO steps (NO SaaS cards!)
      const items: [number, string, number, string][] = [
        [2975, "•  ФОТО · ЗАГОЛОВКИ · ОПИСАНИЯ", 1365, "#F5ECD8"],
        [3075, "•  КЛЮЧЕВЫЕ СЛОВА И ССЫЛКИ", 1452, "#F5ECD8"],
        [3135, "•  ПУБЛИКАЦИЯ И АНАЛИТИКА", 1539, "#E8CA8C"],
      ];
      for (const [sf, txt, py, col] of items) {
        drawWaterfallWord(ctx, txt, W / 2 + exitX, py, 50, col, f, sf, 38, 5);
      }
      drawWaterfallWord(ctx, "БЕЗ РУЧНОЙ РУТИНЫ", W / 2 + exitX, 1638, 68, "#E33238", f, 3212, 48, 6);

      ctx.restore();
      if (exitU > 0) camSpeed = 88;
    }

    // ========================================================================
    // BEAT 11 (3304..3615): 180° WHIP-PAN -> AUTHOR #3 TURNKEY CTA (3.33s HOLD!)
    // ========================================================================
    if (f >= 3304) {
      lampTint = "warm";
      const localF = f - 3304;
      const inU = clamp(localF / 11, 0, 1);
      const inX = lerp(W, 0, aeBellFast(inU));
      const u = clamp(localF / 311, 0, 1);
      const camZoom = Math.exp(lerp(Math.log(1.06), Math.log(1.16), aeBellSoft(u)));

      ctx.save();
      ctx.beginPath();
      ctx.rect(inX, 0, W + 2, H);
      ctx.clip();

      // Layer 1 (Z=-180): Warm dark architectural oak atelier bokeh
      ctx.save();
      ctx.translate(W / 2 + inX, H / 2);
      const bgZ = camZoom * zFactor(-180) * 1.54;
      ctx.scale(bgZ, bgZ);
      drawCover(ctx, getFilteredImage(assets.furniture, "blur(9px) brightness(0.58) contrast(1.16)", 680), W, H, 0.5, 0.5);
      ctx.fillStyle = "rgba(10, 12, 18, 0.38)";
      ctx.fillRect(-W / 2, -H / 2, W, H);
      ctx.restore();

      // Layer 2 (Z=-20): Giant crimson "LEADUX" cleanly framed at y=612 right above Vyacheslav's head!
      ctx.save();
      ctx.translate(W / 2 + inX * 1.03, 612);
      const midZ = camZoom * zFactor(-25);
      ctx.scale(midZ, midZ);
      drawGiantSandwichedType(ctx, "LEADUX", 0, 0, 196, "rgba(217, 35, 46, 0.88)", 0.92);
      ctx.restore();

      // Layer 3 (Z=+45): Real photorealistic Vyacheslav cutout #3 raised & tightened (cy=1165, w=650) so pointing fingertips end cleanly around y~1475!
      ctx.save();
      ctx.translate(W / 2 + inX * 1.07, 1165);
      const fgZ = camZoom * zFactor(45);
      ctx.scale(fgZ, fgZ);
      drawAuthorCutout(ctx, assets.authorCta, 0, 0, 650, false);
      ctx.restore();

      // Smooth opaque bottom-dissolve scrim starting strictly BELOW his fingertips (y=1485..1560) so pointing gesture stays 100% crisp & unobstructed while lower edge melts invisibly into #0B0E14!
      ctx.save();
      const ctaFade = ctx.createLinearGradient(0, 1480, 0, 1650);
      ctaFade.addColorStop(0, "rgba(11, 14, 20, 0)");
      ctaFade.addColorStop(0.45, "rgba(11, 14, 20, 0.96)");
      ctaFade.addColorStop(0.80, "rgba(11, 14, 20, 1.0)");
      ctaFade.addColorStop(1, "rgba(11, 14, 20, 1.0)");
      ctx.fillStyle = ctaFade;
      ctx.fillRect(inX, 1480, W, H - 1480);
      ctx.restore();

      drawTopBottomScrim(ctx, W, H, 580, 0.88, 180, 0.35);
      drawLeaduxMark(ctx, assets.leaduxWhite, W / 2 + inX, 168, 42, 0.82);
      drawWaterfallWord(ctx, "РЕШЕНИЯ ПОД КЛЮЧ", W / 2 + inX, 276, 94, "#F5ECD8", f, 3322, 58, 6);
      drawWaterfallWord(ctx, "ДОПОЛНИТЕЛЬНЫЙ ТРАФИК", W / 2 + inX, 398, 70, "#E8CA8C", f, 3412, 54, 6);

      // Bold final CTA cleanly BELOW Vyacheslav's pointing fingertips (zero collision, 3.33s Reading Hold, strictly inside 220px Safe Area!)
      drawWaterfallWord(ctx, "ПОДРОБНОСТИ", W / 2 + inX, 1575, 84, "#F5ECD8", f, 3492, 56, 6);
      drawWaterfallWord(ctx, "ПО ССЫЛКЕ В ПРОФИЛЕ", W / 2 + inX, 1658, 70, "#E33238", f, 3512, 60, 6);

      ctx.restore();
      if (inU < 1) camSpeed = 90;
    }

    // ========================================================================
    // 180-DEGREE SHUTTER WHIP-PAN HORIZONTAL MOTION BLUR ON WHIP CUTS!
    // ========================================================================
    for (const whipStart of [994, 2193, 3304]) {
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
      draw3DDepthParticles(ctx, W, H, dustCam, f, particlesRef.current, PINTEREST_BUSINESS_FPS);
    }

    // Kodak 35mm Warm/Crimson Film-Burn Light-Leak Flashes on high-energy cuts!
    const flashes: [number, "amber" | "crimson", number][] = [
      [604, "amber", 0.78],
      [864, "amber", 0.72],
      [1126, "crimson", 0.76],
      [1794, "crimson", 0.80],
      [2489, "amber", 0.76],
      [2861, "amber", 0.82],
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
        vignetteStrength: isLightScene ? 0.38 : 0.70,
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
      <Audio src={staticFile("audio/pinterest_business_with_vo.mp3")} />
    </AbsoluteFill>
  );
};
