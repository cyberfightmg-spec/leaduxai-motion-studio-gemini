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
import { drawCover, drawTopBottomScrim } from "./SavitskayaKit";
import { drawAuthorCutout } from "./PinterestKit";

interface CoverAssets {
  searchDesk: HTMLImageElement;
  authorExplain: HTMLImageElement;
  leaduxWhite: HTMLImageElement;
}

export const PinterestCoverComposition: React.FC = () => {
  const { width, height } = useVideoConfig();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [assets, setAssets] = useState<CoverAssets | null>(null);
  const [handle] = useState(() => delayRender("Load Pinterest Business Cover assets"));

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
      loadImg("assets/pinterest-2026/pin_visual_search_desk.jpg"),
      loadImg("assets/realistic/talk_explain.png"),
      loadImg("logo/leadux_logo_white_hd.png"),
    ])
      .then(([, searchDesk, authorExplain, leaduxWhite]) => {
        if (cancelled) return;
        setAssets({ searchDesk, authorExplain, leaduxWhite });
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
    const ctx = canvasRef.current.getContext("2d");
    if (!ctx) return;

    const W = width;
    const H = height;
    ctx.fillStyle = "#0B0E14";
    ctx.fillRect(0, 0, W, H);

    // 1. Full-bleed dark slate visual discovery desk with crimson pushpins & brass loupe (shines cleanly behind Vyacheslav!)
    ctx.save();
    ctx.translate(W / 2, H / 2);
    drawCover(ctx, assets.searchDesk, W * 1.06, H * 1.06, 0.45, 0.5);
    ctx.fillStyle = "rgba(8, 11, 16, 0.34)";
    ctx.fillRect(-W / 2, -H / 2, W, H);
    ctx.restore();

    // 2. Real photorealistic Vyacheslav cutout anchored bottom-center (clean editorial framing!)
    drawAuthorCutout(ctx, assets.authorExplain, W / 2 + 12, 1505, 760, false);

    // 3. Strong top & subtle bottom cinema scrims for maximum 15:1 contrast
    drawTopBottomScrim(ctx, W, H, 920, 0.92, 340, 0.72);

    // 4. Clean top brand kicker + crimson editorial badge
    ctx.save();
    ctx.font = `700 28px ${fontTypewriter}, monospace`;
    ctx.fillStyle = "rgba(232, 202, 140, 0.92)";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("LEADUX · СИСТЕМНЫЙ ТРАФИК", W / 2, 168);

    ctx.fillStyle = "#C91E28";
    ctx.fillRect(W / 2 - 260, 218, 520, 56);
    ctx.font = `700 32px ${fontTypewriter}, monospace`;
    ctx.fillStyle = "#F7F1E5";
    ctx.fillText("ТРАФИК ДЛЯ БИЗНЕСА", W / 2, 248);
    ctx.restore();

    // 5. Giant crisp centered 9:16 Reels/Shorts thumbnail title
    const drawTitleLine = (text: string, y: number, size: number, color: string) => {
      ctx.save();
      ctx.font = `700 ${size}px ${fontCondensed}, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.shadowColor = "rgba(0, 0, 0, 0.92)";
      ctx.shadowBlur = 28;
      ctx.shadowOffsetY = 10;
      ctx.fillStyle = color;
      ctx.fillText(text, W / 2, y);
      clearShadow(ctx);
      ctx.restore();
    };

    drawTitleLine("5 ОШИБОК", 418, 174, "#F7F1E5");
    drawTitleLine("В PINTEREST", 574, 160, "#E33238");
    drawTitleLine("И АВТОМАТИЗАЦИЯ ПОД КЛЮЧ", 704, 64, "#E8CA8C");

    // Subtle analog film grain pass
    const grain = buildGrainTiles()[0];
    ctx.save();
    ctx.globalAlpha = 0.08;
    const pat = ctx.createPattern(grain, "repeat");
    if (pat) {
      ctx.fillStyle = pat;
      ctx.fillRect(0, 0, W, H);
    }
    ctx.restore();
  }, [assets, width, height]);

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
