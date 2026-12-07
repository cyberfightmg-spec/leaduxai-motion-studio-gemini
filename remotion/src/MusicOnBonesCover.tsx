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

export const MusicOnBonesCoverComposition: React.FC = () => {
  const { width, height } = useVideoConfig();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [heroImg, setHeroImg] = useState<HTMLImageElement | null>(null);
  const [handle] = useState(() => delayRender("Load Music on Bones Cover"));

  useEffect(() => {
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      if (!cancelled) {
        setHeroImg(img);
        continueRender(handle);
      }
    };
    img.onerror = () => continueRender(handle);
    document.fonts.ready.then(() => {
      img.src = staticFile("assets/music-on-bones/stylus_rib_macro.jpg");
    });
    return () => {
      cancelled = true;
    };
  }, [handle]);

  useEffect(() => {
    if (!heroImg || !canvasRef.current) return;
    const ctx = canvasRef.current.getContext("2d");
    if (!ctx) return;

    const W = width;
    const H = height;
    ctx.fillStyle = "#090C11";
    ctx.fillRect(0, 0, W, H);

    // Full-bleed macro steel needle resting on glowing white ribcage vinyl groove!
    ctx.save();
    ctx.translate(W / 2, H / 2 + 120);
    drawCover(ctx, heroImg, W * 1.06, H * 1.06, 0.44, 0.50);
    ctx.fillStyle = "rgba(8, 12, 18, 0.30)";
    ctx.fillRect(-W / 2, -H / 2, W, H);
    ctx.restore();

    // Strong top & lower cinematic scrims for razor-sharp thumbnail readability
    drawTopBottomScrim(ctx, W, H, 900, 0.90, 560, 0.88);

    // Subtle series header & crimson archive year badge
    ctx.save();
    ctx.font = `700 28px ${fontTypewriter}, monospace`;
    ctx.fillStyle = "rgba(232, 202, 140, 0.92)";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("НЕВЕРОЯТНО, НО БЫЛО", W / 2, 175);

    ctx.fillStyle = "#C41E24";
    ctx.fillRect(W / 2 - 220, 224, 440, 56);
    ctx.font = `700 32px ${fontTypewriter}, monospace`;
    ctx.fillStyle = "#F7F1E5";
    ctx.fillText("СССР · 1940–1950-Е", W / 2, 254);
    ctx.restore();

    const drawTitle = (text: string, y: number, size: number, color: string) => {
      ctx.save();
      ctx.font = `700 ${size}px ${fontCondensed}, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.shadowColor = "rgba(0, 0, 0, 0.94)";
      ctx.shadowBlur = 32;
      ctx.shadowOffsetY = 10;
      ctx.fillStyle = color;
      ctx.fillText(text, W / 2, y);
      clearShadow(ctx);
      ctx.restore();
    };

    drawTitle("МУЗЫКА", 422, 198, "#F5EFE2");
    drawTitle("НА КОСТЯХ", 614, 166, "#E32E34");

    // Bottom poetic teaser strictly inside Safe Area (above y=1700)
    drawTitle("КАК РЕНТГЕН СТАЛ ПЛАСТИНКОЙ", 1605, 62, "#E8CA8C");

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
  }, [heroImg, width, height]);

  return (
    <AbsoluteFill style={{ backgroundColor: "#090C11" }}>
      <canvas
        ref={canvasRef}
        width={width}
        height={height}
        style={{ width: "100%", height: "100%", display: "block" }}
      />
    </AbsoluteFill>
  );
};
