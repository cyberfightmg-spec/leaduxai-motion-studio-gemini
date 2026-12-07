import { clearShadow } from "./ObsionCameraEngine";

export interface BoneMusicAssets {
  stylusMacro: HTMLImageElement;
  xrayDiscFg: HTMLImageElement;
  xrayDiscRaw: HTMLImageElement;
  hospitalLightbox: HTMLImageElement;
  workbench: HTMLImageElement;
  nightPatefon: HTMLImageElement;
  realLathe: HTMLImageElement;
  armstrongBw: HTMLImageElement;
  realSkull: HTMLImageElement;
  moscowCrowd: HTMLImageElement;
  undergroundTrade: HTMLImageElement;
  paper: HTMLImageElement;
}

export const BONE_MUSIC_ASSET_PATHS: [keyof BoneMusicAssets, string][] = [
  ["stylusMacro", "assets/music-on-bones/stylus_rib_macro.jpg"],
  ["xrayDiscFg", "assets/music-on-bones/xray_disc_fg.png"],
  ["xrayDiscRaw", "assets/music-on-bones/xray_disc_raw.jpg"],
  ["hospitalLightbox", "assets/music-on-bones/hospital_lightbox.jpg"],
  ["workbench", "assets/music-on-bones/underground_workbench.jpg"],
  ["nightPatefon", "assets/music-on-bones/night_patefon_room.jpg"],
  ["realLathe", "assets/music-on-bones/real_samizdat_lathe.jpg"],
  ["armstrongBw", "assets/music-on-bones/armstrong_1955_bw.jpg"],
  ["realSkull", "assets/music-on-bones/real_skull_xray.jpg"],
  ["moscowCrowd", "assets/music-on-bones/moscow_1950s_crowd.jpg"],
  ["undergroundTrade", "assets/music-on-bones/underground_trade.jpg"],
  ["paper", "assets/pepsi-navy/paper_aged.jpg"],
];

/**
 * Live rotating 2.5D X-ray vinyl disc with realistic specular groove highlight & ground shadow.
 */
export function drawSpinningXrayDisc(
  ctx: CanvasRenderingContext2D,
  discImg: HTMLImageElement,
  cx: number,
  cy: number,
  diameter: number,
  frame: number,
  rpm = 18
) {
  if (!discImg.naturalWidth) return;
  const r = diameter / 2;
  const angle = (frame / 30) * ((rpm * Math.PI * 2) / 60);

  ctx.save();
  ctx.translate(cx, cy);

  // Subtle eerie cyan-blue medical backlight halo behind the translucent X-ray vinyl
  const glow = ctx.createRadialGradient(0, 0, r * 0.25, 0, 0, r * 1.18);
  glow.addColorStop(0, "rgba(128, 196, 224, 0.26)");
  glow.addColorStop(0.75, "rgba(74, 134, 168, 0.10)");
  glow.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.18, 0, Math.PI * 2);
  ctx.fill();

  // Rotating physical X-ray disc with deep drop shadow
  ctx.save();
  ctx.rotate(angle);
  ctx.shadowColor = "rgba(0, 0, 0, 0.88)";
  ctx.shadowBlur = 46;
  ctx.shadowOffsetY = 22;
  ctx.drawImage(discImg, -r, -r, diameter, diameter);
  clearShadow(ctx);
  ctx.restore();

  // Stationary directional studio light specular sheen across the spinning grooves!
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.97, 0, Math.PI * 2);
  ctx.clip();
  const sheen = ctx.createLinearGradient(-r, -r, r, r);
  sheen.addColorStop(0, "rgba(255, 255, 255, 0)");
  sheen.addColorStop(0.45, "rgba(255, 255, 255, 0)");
  sheen.addColorStop(0.50, "rgba(235, 245, 255, 0.13)");
  sheen.addColorStop(0.55, "rgba(255, 255, 255, 0)");
  sheen.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = sheen;
  ctx.fillRect(-r, -r, diameter, diameter);
  ctx.restore();

  ctx.restore();
}

/**
 * Subtle live warm-amber / bone-white audio waveform groove bar near the needle point (Beat 1 & Finale).
 */
export function drawVinylGrooveWave(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  width: number,
  frame: number,
  alpha = 0.65
) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(cx, cy);
  const bars = 36;
  const step = width / bars;
  for (let i = 0; i < bars; i++) {
    const dist = Math.abs(i - bars / 2) / (bars / 2);
    const env = Math.max(0.12, 1 - dist * dist);
    const h =
      (6 +
        Math.abs(
          Math.sin(frame * 0.28 + i * 0.55) * Math.cos(frame * 0.17 - i * 0.31)
        ) *
          40) *
      env;
    ctx.fillStyle = i % 3 === 0 ? "rgba(217, 46, 46, 0.85)" : "rgba(232, 202, 140, 0.78)";
    ctx.fillRect(-width / 2 + i * step, -h / 2, step * 0.52, h);
  }
  ctx.restore();
}
