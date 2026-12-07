import React, { useEffect, useRef, useState } from "react";
import {
  AbsoluteFill,
  continueRender,
  delayRender,
  staticFile,
  useVideoConfig,
} from "remotion";
import { fontCondensed, fontTypewriter } from "./fonts";
import { buildGrainTiles } from "./PepsiNavyKit";
import { clearShadow } from "./ObsionCameraEngine";
import { drawCover, drawFitWidth, drawTopBottomScrim } from "./SavitskayaKit";

interface CoverProps {
  episode: 1 | 2;
}

interface CoverImgs {
  birchCrash: HTMLImageElement;
  an24FlyingFg: HTMLImageElement;
  tu16FlyingFg: HTMLImageElement;
  larisaBw: HTMLImageElement;
  ruble25: HTMLImageElement;
}

export const SavitskayaCoverComposition: React.FC<CoverProps> = ({ episode }) => {
  const { width, height } = useVideoConfig();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [imgs, setImgs] = useState<CoverImgs | null>(null);
  const [handle] = useState(() => delayRender(`Load Savitskaya Cover ${episode}`));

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
      loadImg("assets/savitskaya/birch_taiga_crash.jpg"),
      loadImg("assets/savitskaya/an24_flying_fg.png"),
      loadImg("assets/savitskaya/tu16_flying_fg.png"),
      loadImg("assets/savitskaya/larisa_bw_portrait.jpg"),
      loadImg("assets/savitskaya/ruble_25.jpg"),
    ])
      .then(([, birchCrash, an24FlyingFg, tu16FlyingFg, larisaBw, ruble25]) => {
        if (cancelled) return;
        setImgs({ birchCrash, an24FlyingFg, tu16FlyingFg, larisaBw, ruble25 });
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
    if (!imgs || !canvasRef.current) return;
    const ctx = canvasRef.current.getContext("2d");
    if (!ctx) return;

    const W = width;
    const H = height;
    ctx.fillStyle = "#0B0E14";
    ctx.fillRect(0, 0, W, H);

    if (episode === 1) {
      // BACKGROUND: Haunting full-bleed misty Amur birch taiga & riveted wing wreckage!
      ctx.save();
      ctx.translate(W / 2, H / 2);
      drawCover(ctx, imgs.birchCrash, W * 1.04, H * 1.04, 0.52, 0.5);
      ctx.fillStyle = "rgba(8, 16, 26, 0.42)";
      ctx.fillRect(-W / 2, -H / 2, W, H);
      ctx.restore();

      // Atmospheric subtle crimson radar/altitude rings behind center title
      ctx.save();
      ctx.translate(W / 2, H * 0.48);
      ctx.strokeStyle = "rgba(220, 44, 38, 0.22)";
      ctx.lineWidth = 2.5;
      for (const r of [210, 360, 510]) {
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();

      // HERO AIRCRAFT: Real Aeroflot An-24 cutout banking dramatically above the title!
      ctx.save();
      ctx.translate(W / 2 + 15, 515);
      ctx.rotate(-0.10);
      ctx.shadowColor = "rgba(0, 0, 0, 0.85)";
      ctx.shadowBlur = 42;
      ctx.shadowOffsetY = 22;
      drawFitWidth(ctx, imgs.an24FlyingFg, 820);
      clearShadow(ctx);
      ctx.restore();

      // Center dramatic cinema scrim so centered hero typography hits 15:1 contrast!
      ctx.save();
      const midScrim = ctx.createRadialGradient(W / 2, H * 0.50, 90, W / 2, H * 0.50, 560);
      midScrim.addColorStop(0, "rgba(7, 10, 15, 0.84)");
      midScrim.addColorStop(0.65, "rgba(7, 10, 15, 0.52)");
      midScrim.addColorStop(1, "rgba(7, 10, 15, 0)");
      ctx.fillStyle = midScrim;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();

      drawTopBottomScrim(ctx, W, H, 420, 0.85, 420, 0.84);
    } else {
      // EPISODE 2: Matching dark-noir full-bleed documentary cover (zero cropped seams, 3x25=75₽, crisp upright seal!)
      ctx.save();
      ctx.translate(W / 2, H / 2);
      drawCover(ctx, imgs.birchCrash, W * 1.08, H * 1.08, 0.32, 0.5);
      ctx.fillStyle = "rgba(7, 10, 16, 0.66)";
      ctx.fillRect(-W * 0.6, -H * 0.6, W * 1.2, H * 1.2);
      ctx.restore();

      // Subtle atmospheric red radar rings matching Cover 1's visual geometry
      ctx.save();
      ctx.translate(W / 2, H * 0.48);
      ctx.strokeStyle = "rgba(220, 44, 38, 0.22)";
      ctx.lineWidth = 2.5;
      for (const r of [210, 360, 510]) {
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();

      // Soviet Tu-16K strategic bomber silhouette flying nose-right across upper sky
      ctx.save();
      ctx.translate(W / 2 + 15, 500);
      ctx.rotate(-0.04);
      ctx.shadowColor = "rgba(0, 0, 0, 0.88)";
      ctx.shadowBlur = 40;
      ctx.shadowOffsetY = 20;
      drawFitWidth(ctx, imgs.tu16FlyingFg, 920);
      clearShadow(ctx);
      ctx.restore();

      // Lower foreground: THREE authentic 1961 Soviet 25-ruble banknotes fanned cleanly (= EXACTLY 75 RUBLES!)
      const bills: [number, number, number][] = [
        [W / 2 - 115, 1365, -0.11],
        [W / 2 + 15, 1410, -0.02],
        [W / 2 + 115, 1465, 0.08],
      ];
      for (const [bx, by, brot] of bills) {
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(brot);
        ctx.shadowColor = "rgba(0,0,0,0.82)";
        ctx.shadowBlur = 32;
        ctx.shadowOffsetY = 16;
        ctx.drawImage(imgs.ruble25, -245, -122, 490, 245);
        clearShadow(ctx);
        ctx.restore();
      }

      // Crisp upright rectangular crimson archival stamp resting cleanly ON TOP of the light banknote paper!
      ctx.save();
      ctx.translate(W / 2 + 155, 1365);
      ctx.rotate(-0.12);
      ctx.fillStyle = "rgba(242, 232, 212, 0.92)";
      ctx.fillRect(-142, -32, 284, 64);
      ctx.strokeStyle = "rgba(196, 26, 24, 0.95)";
      ctx.lineWidth = 5;
      ctx.strokeRect(-142, -32, 284, 64);
      ctx.fillStyle = "rgba(196, 26, 24, 0.96)";
      ctx.font = `700 36px ${fontCondensed}, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("СЕКРЕТНО · 1981", 0, 2);
      ctx.restore();

      // Center dramatic cinema scrim so centered hero typography pops identically to Cover 1!
      ctx.save();
      const midScrim = ctx.createRadialGradient(W / 2, H * 0.50, 100, W / 2, H * 0.50, 560);
      midScrim.addColorStop(0, "rgba(7, 10, 15, 0.88)");
      midScrim.addColorStop(0.68, "rgba(7, 10, 15, 0.58)");
      midScrim.addColorStop(1, "rgba(7, 10, 15, 0)");
      ctx.fillStyle = midScrim;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();

      drawTopBottomScrim(ctx, W, H, 420, 0.86, 400, 0.84);
    }

    // ========================================================================
    // UNIFIED SERIES HEADER & CENTERED HERO TYPOGRAPHY (IDENTICAL GRID ON BOTH!)
    // ========================================================================
    ctx.save();
    ctx.font = `700 32px ${fontTypewriter}, monospace`;
    ctx.fillStyle = "#E8CA8C";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("НЕВЕРОЯТНО, НО БЫЛО · 1981", W / 2, 200);

    // Unified crimson episode badge pill
    ctx.fillStyle = "#D42622";
    ctx.fillRect(W / 2 - 140, 248, 280, 62);
    ctx.font = `700 38px ${fontCondensed}, sans-serif`;
    ctx.fillStyle = "#FFF8EE";
    ctx.fillText(episode === 1 ? "СЕРИЯ 1" : "СЕРИЯ 2", W / 2, 280);
    ctx.restore();

    // GIANT CENTERED HERO TITLE (dead-center of 9:16 frame!)
    const drawTitleLine = (text: string, y: number, size: number, color: string) => {
      ctx.save();
      ctx.font = `700 ${size}px ${fontCondensed}, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.shadowColor = "rgba(0, 0, 0, 0.92)";
      ctx.shadowBlur = 32;
      ctx.shadowOffsetY = 10;
      ctx.fillStyle = color;
      ctx.fillText(text, W / 2, y);
      clearShadow(ctx);
      ctx.restore();
    };

    if (episode === 1) {
      drawTitleLine("ОНА УПАЛА", 805, 146, "#F7F1E3");
      drawTitleLine("С НЕБА", 968, 166, "#E3322C");
      drawTitleLine("И ВЫЖИЛА", 1128, 146, "#F7F1E3");
    } else {
      drawTitleLine("ПОЧЕМУ В СССР", 805, 126, "#F7F1E3");
      drawTitleLine("СКРЫВАЛИ", 958, 158, "#E3322C");
      drawTitleLine("ЕЁ ИСТОРИЮ?", 1122, 132, "#F7F1E3");
    }

    // Subtle crimson accent line under centered title
    ctx.fillStyle = "#E3322C";
    ctx.fillRect(W / 2 - 110, 1222, 220, 6);

    // Unified archival bottom kicker (safely above 220px Safe Area!)
    ctx.save();
    ctx.font = `700 32px ${fontTypewriter}, monospace`;
    ctx.fillStyle = "#E8CA8C";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.shadowColor = "rgba(0,0,0,0.85)";
    ctx.shadowBlur = 16;
    ctx.fillText(
      episode === 1
        ? "5220 МЕТРОВ · АМУРСКАЯ ТАЙГА"
        : "75 РУБЛЕЙ · ЗАКРЫТОЕ ДЕЛО",
      W / 2,
      1635
    );
    clearShadow(ctx);
    ctx.restore();

    // Subtle 35mm cinema grain + matte film vignette
    const vig = ctx.createRadialGradient(W / 2, H / 2, W * 0.32, W / 2, H / 2, H * 0.72);
    vig.addColorStop(0, "rgba(0,0,0,0)");
    vig.addColorStop(1, "rgba(4,6,10,0.68)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);

    const tiles = buildGrainTiles();
    if (tiles.length > 0) {
      const pat = ctx.createPattern(tiles[0], "repeat");
      if (pat) {
        ctx.save();
        ctx.globalAlpha = 0.42;
        ctx.fillStyle = pat;
        ctx.fillRect(0, 0, W, H);
        ctx.restore();
      }
    }
  }, [imgs, episode, width, height]);

  return (
    <AbsoluteFill style={{ backgroundColor: "#0B0E14" }}>
      <canvas
        ref={canvasRef}
        width={width}
        height={height}
        style={{ width: "100%", height: "100%", display: "block" }}
      />
    </AbsoluteFill>
  );
};
