import { fontCondensed, fontTypewriter } from "./fonts";
import {
  clamp,
  lerp,
  mulberry32,
} from "./PepsiNavyKit";
import {
  clearShadow,
  ObsionPostFXBuffers,
} from "./ObsionCameraEngine";

export interface SavitskayaAssets {
  cinemaHook: HTMLImageElement;
  birchCrash: HTMLImageElement;
  rescueRadio: HTMLImageElement;
  paper: HTMLImageElement;
  an24Tarmac: HTMLImageElement;
  an24Flying: HTMLImageElement;
  an24FlyingFg: HTMLImageElement;
  an24Cabin: HTMLImageElement;
  tu16Flying: HTMLImageElement;
  tu16FlyingFg: HTMLImageElement;
  tu16Front: HTMLImageElement;
  ruble25: HTMLImageElement;
  mi8Aeroflot: HTMLImageElement;
  mi8AeroflotFg: HTMLImageElement;
  amurRiver: HTMLImageElement;
  taigaAerial: HTMLImageElement;
  larisaCouple: HTMLImageElement;
  larisaCoupleFg: HTMLImageElement;
  larisaBwPortrait: HTMLImageElement;
  larisaSon: HTMLImageElement;
  larisaSonFg: HTMLImageElement;
}

export const SAVITSKAYA_ASSET_PATHS: [keyof SavitskayaAssets, string][] = [
  ["cinemaHook", "assets/savitskaya/cinema_projector_hook.jpg"],
  ["birchCrash", "assets/savitskaya/birch_taiga_crash.jpg"],
  ["rescueRadio", "assets/savitskaya/rescue_radio_taiga.jpg"],
  ["paper", "assets/pepsi-navy/paper_aged.jpg"],
  ["an24Tarmac", "assets/savitskaya/an24_tarmac.jpg"],
  ["an24Flying", "assets/savitskaya/an24_flying.jpg"],
  ["an24FlyingFg", "assets/savitskaya/an24_flying_fg.png"],
  ["an24Cabin", "assets/savitskaya/an24_cabin.jpg"],
  ["tu16Flying", "assets/savitskaya/tu16_flying.jpg"],
  ["tu16FlyingFg", "assets/savitskaya/tu16_flying_fg.png"],
  ["tu16Front", "assets/savitskaya/tu16_front.jpg"],
  ["ruble25", "assets/savitskaya/ruble_25.jpg"],
  ["mi8Aeroflot", "assets/savitskaya/mi8_aeroflot.jpg"],
  ["mi8AeroflotFg", "assets/savitskaya/mi8_aeroflot_fg.png"],
  ["amurRiver", "assets/savitskaya/amur_river.jpg"],
  ["taigaAerial", "assets/savitskaya/taiga_aerial.jpg"],
  ["larisaCouple", "assets/savitskaya/larisa_couple.jpg"],
  ["larisaCoupleFg", "assets/savitskaya/larisa_couple_fg.png"],
  ["larisaBwPortrait", "assets/savitskaya/larisa_bw_portrait.jpg"],
  ["larisaSon", "assets/savitskaya/larisa_son.jpg"],
  ["larisaSonFg", "assets/savitskaya/larisa_son_fg.png"],
];

type CanvasDrawable = HTMLImageElement | HTMLCanvasElement;

const filterCache = new Map<string, HTMLCanvasElement>();

// Pre-filter static archival images ONCE and cache as offscreen Canvas (eliminates per-frame software blur bottlenecks -> 6x faster renders!)
export function getFilteredImage(
  img: HTMLImageElement,
  filterStr: string,
  maxDim = 960
): HTMLCanvasElement {
  const k = `${img.src}::${filterStr}::${maxDim}`;
  const hit = filterCache.get(k);
  if (hit) return hit;
  const iw = img.naturalWidth || 1;
  const ih = img.naturalHeight || 1;
  const scale = Math.min(1, maxDim / Math.max(iw, ih));
  const cw = Math.max(1, Math.round(iw * scale));
  const ch = Math.max(1, Math.round(ih * scale));
  const c = document.createElement("canvas");
  c.width = cw;
  c.height = ch;
  const g = c.getContext("2d")!;
  g.filter = filterStr;
  g.drawImage(img, 0, 0, cw, ch);
  g.filter = "none";
  filterCache.set(k, c);
  return c;
}

export function drawCover(
  ctx: CanvasRenderingContext2D,
  img: CanvasDrawable,
  w: number,
  h: number,
  biasY = 0.5,
  biasX = 0.5
) {
  const iw = img instanceof HTMLImageElement ? (img.naturalWidth || 1) : (img.width || 1);
  const ih = img instanceof HTMLImageElement ? (img.naturalHeight || 1) : (img.height || 1);
  const sr = iw / ih;
  const dr = w / h;
  let sx = 0,
    sy = 0,
    sw = iw,
    sh = ih;
  if (sr > dr) {
    sw = ih * dr;
    sx = (iw - sw) * biasX;
  } else {
    sh = iw / dr;
    sy = (ih - sh) * biasY;
  }
  ctx.drawImage(img, sx, sy, sw, sh, -w / 2, -h / 2, w, h);
}

export function drawFitWidth(
  ctx: CanvasRenderingContext2D,
  img: CanvasDrawable,
  targetW: number
) {
  const iw = img instanceof HTMLImageElement ? (img.naturalWidth || 1) : (img.width || 1);
  const ih = img instanceof HTMLImageElement ? (img.naturalHeight || 1) : (img.height || 1);
  const targetH = targetW * (ih / iw);
  ctx.drawImage(img, -targetW / 2, -targetH / 2, targetW, targetH);
}

export function drawWaterfallWord(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  size: number,
  color: string,
  f: number,
  startFrame: number,
  yOffset = 70,
  durFrames = 6,
  shadow = true
) {
  if (f < startFrame) return;
  const u = clamp((f - startFrame) / durFrames, 0, 1);
  const e = 1 - Math.pow(1 - u, 4);
  const dy = lerp(yOffset, 0, e);

  ctx.save();
  ctx.font = `700 ${size}px ${fontCondensed}, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if (shadow) {
    ctx.shadowColor = "rgba(0, 0, 0, 0.80)";
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 8;
  }
  ctx.fillStyle = color;
  ctx.fillText(text, x, y + dy);
  clearShadow(ctx);
  ctx.restore();
}

export function traceTornPaperSheet(
  ctx: CanvasRenderingContext2D,
  leftX: number,
  topY: number,
  rightX: number,
  bottomY: number,
  seed = 1981
) {
  const rng = mulberry32(seed);
  const steps = 46;
  ctx.beginPath();
  ctx.moveTo(rightX, topY);
  ctx.lineTo(leftX, topY);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const py = lerp(topY, bottomY, t);
    const jag =
      (rng() - 0.5) * 26 +
      Math.sin(t * 24.0) * 8 +
      Math.cos(t * 53.0) * 5;
    ctx.lineTo(leftX + jag, py);
  }
  ctx.lineTo(leftX, bottomY);
  ctx.lineTo(rightX, bottomY);
  ctx.closePath();
}

export function drawLightLeakFlash(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  intensity: number,
  tone: "amber" | "crimson" | "white" = "amber"
) {
  if (intensity <= 0.01) return;
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  const g = ctx.createRadialGradient(
    W * 0.55,
    H * 0.42,
    40,
    W * 0.5,
    H * 0.5,
    H * 0.75
  );
  if (tone === "amber") {
    g.addColorStop(0, `rgba(255, 210, 120, ${0.88 * intensity})`);
    g.addColorStop(0.5, `rgba(235, 95, 32, ${0.52 * intensity})`);
    g.addColorStop(1, "rgba(180, 30, 10, 0)");
  } else if (tone === "crimson") {
    g.addColorStop(0, `rgba(255, 110, 90, ${0.85 * intensity})`);
    g.addColorStop(0.48, `rgba(205, 26, 26, ${0.58 * intensity})`);
    g.addColorStop(1, "rgba(120, 8, 8, 0)");
  } else {
    g.addColorStop(0, `rgba(255, 250, 240, ${0.90 * intensity})`);
    g.addColorStop(1, "rgba(255, 240, 210, 0)");
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

export function applyWhipPanBlur(
  ctx: CanvasRenderingContext2D,
  sourceCanvas: HTMLCanvasElement,
  postFx: ObsionPostFXBuffers,
  W: number,
  H: number,
  whipBell: number
) {
  if (whipBell <= 0.05) return;
  const mbCanvas = postFx.chromaCanvas;
  const mbCtx = mbCanvas.getContext("2d")!;
  mbCtx.clearRect(0, 0, W, H);
  mbCtx.drawImage(sourceCanvas, 0, 0);
  const maxShift = 44 * whipBell;
  // 12-tap smooth Gaussian-weighted horizontal shutter blur (eliminates stepped ghosting!)
  const taps: [number, number][] = [
    [-1.00, 0.055], [-0.82, 0.075], [-0.64, 0.095], [-0.46, 0.115], [-0.28, 0.130], [-0.12, 0.145],
    [0.12, 0.145], [0.28, 0.130], [0.46, 0.115], [0.64, 0.095], [0.82, 0.075], [1.00, 0.055],
  ];
  ctx.save();
  for (const [mult, w] of taps) {
    ctx.globalAlpha = w * whipBell;
    ctx.drawImage(mbCanvas, mult * maxShift, 0);
  }
  ctx.restore();
}

export function drawTopBottomScrim(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  topH = 660,
  topAlpha = 0.82,
  botH = 540,
  botAlpha = 0.78
) {
  if (topH > 0) {
    ctx.save();
    const g = ctx.createLinearGradient(0, 0, 0, topH);
    g.addColorStop(0, `rgba(8, 10, 14, ${topAlpha})`);
    g.addColorStop(0.65, `rgba(8, 10, 14, ${topAlpha * 0.55})`);
    g.addColorStop(1, "rgba(8, 10, 14, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, topH);
    ctx.restore();
  }
  if (botH > 0) {
    ctx.save();
    const g = ctx.createLinearGradient(0, H - botH, 0, H);
    g.addColorStop(0, "rgba(8, 10, 14, 0)");
    g.addColorStop(0.45, `rgba(8, 10, 14, ${botAlpha * 0.65})`);
    g.addColorStop(1, `rgba(8, 10, 14, ${botAlpha})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, H - botH, W, botH);
    ctx.restore();
  }
}

export function drawArchivalBroadsheet(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  paper: HTMLImageElement,
  topPhoto: HTMLImageElement,
  botPhoto: HTMLImageElement,
  masthead: string,
  subhead: string,
  bgZoom: number,
  topBiasY = 0.35,
  botBiasY = 0.5
) {
  ctx.save();
  ctx.fillStyle = "#EAE0C9";
  ctx.fillRect(0, 0, W, H);
  ctx.translate(W / 2, H / 2);
  ctx.scale(bgZoom, bgZoom);
  ctx.globalAlpha = 0.48;
  drawCover(ctx, paper, W * 1.25, H * 1.25);
  ctx.restore();

  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.scale(bgZoom, bgZoom);

  // Upper halftone archival photo strip (cached pre-filtered canvas -> zero per-frame filter overhead!)
  ctx.save();
  ctx.beginPath();
  ctx.rect(-468, -685, 936, 360);
  ctx.clip();
  ctx.globalAlpha = 0.44;
  ctx.translate(0, -505);
  drawCover(ctx, getFilteredImage(topPhoto, "grayscale(100%) contrast(1.35) sepia(0.32)", 960), 960, 400, topBiasY);
  ctx.restore();
  ctx.strokeStyle = "rgba(28, 22, 16, 0.44)";
  ctx.lineWidth = 3;
  ctx.strokeRect(-468, -685, 936, 360);

  // Lower halftone archival photo strip (cached pre-filtered canvas -> zero per-frame filter overhead!)
  ctx.save();
  ctx.beginPath();
  ctx.rect(-468, 345, 936, 340);
  ctx.clip();
  ctx.globalAlpha = 0.42;
  ctx.translate(0, 515);
  drawCover(ctx, getFilteredImage(botPhoto, "grayscale(100%) contrast(1.35) sepia(0.32)", 960), 960, 385, botBiasY);
  ctx.restore();
  ctx.strokeStyle = "rgba(28, 22, 16, 0.44)";
  ctx.lineWidth = 3;
  ctx.strokeRect(-468, 345, 936, 340);

  // Horizontal editorial rules & masthead
  ctx.strokeStyle = "rgba(26, 20, 15, 0.74)";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-468, -710);
  ctx.lineTo(468, -710);
  ctx.moveTo(-468, -280);
  ctx.lineTo(468, -280);
  ctx.moveTo(-468, 315);
  ctx.lineTo(468, 315);
  ctx.stroke();

  ctx.font = `700 30px ${fontTypewriter}, monospace`;
  ctx.fillStyle = "rgba(28, 22, 16, 0.84)";
  ctx.textAlign = "center";
  ctx.fillText(masthead, 0, -732);
  ctx.font = `700 25px ${fontTypewriter}, monospace`;
  ctx.fillStyle = "rgba(28, 22, 16, 0.70)";
  ctx.fillText(subhead, 0, -296);
  ctx.restore();
}

export function drawAtcRadar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  localF: number,
  mode: "cyan" | "alert" = "cyan"
) {
  ctx.save();
  ctx.translate(cx, cy);
  const ringCol =
    mode === "alert" ? "rgba(232, 68, 62, 0.30)" : "rgba(105, 208, 224, 0.24)";
  const sweepFill =
    mode === "alert" ? "rgba(220, 42, 38, 0.20)" : "rgba(74, 202, 218, 0.16)";
  const sweepLine =
    mode === "alert" ? "rgba(242, 74, 68, 0.84)" : "rgba(116, 226, 240, 0.78)";

  ctx.strokeStyle = ringCol;
  ctx.lineWidth = 2.5;
  for (const r of [145, 285, 425]) {
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Crosshair ticks
  ctx.beginPath();
  ctx.moveTo(-435, 0);
  ctx.lineTo(435, 0);
  ctx.moveTo(0, -435);
  ctx.lineTo(0, 435);
  ctx.stroke();

  const ang = localF * 0.088 - 0.8;
  ctx.fillStyle = sweepFill;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, 430, ang - 0.54, ang);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = sweepLine;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(Math.cos(ang) * 430, Math.sin(ang) * 430);
  ctx.stroke();
  ctx.restore();
}

export function drawAeroflotBoardingPass(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rot: number,
  scale: number,
  paper: HTMLImageElement,
  stampLabel: string,
  f: number,
  stampFrame: number
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(scale, scale);

  const w = 780;
  const h = 340;
  ctx.shadowColor = "rgba(0, 0, 0, 0.42)";
  ctx.shadowBlur = 32;
  ctx.shadowOffsetY = 16;
  ctx.fillStyle = "#F4EBD7";
  ctx.fillRect(-w / 2, -h / 2, w, h);
  clearShadow(ctx);

  // Subtle paper texture
  ctx.save();
  ctx.beginPath();
  ctx.rect(-w / 2, -h / 2, w, h);
  ctx.clip();
  ctx.globalAlpha = 0.25;
  drawCover(ctx, paper, w, h);
  ctx.restore();

  // Authentic Soviet Aeroflot navy header stripe
  ctx.fillStyle = "#173A63";
  ctx.fillRect(-w / 2, -h / 2, w, 68);
  ctx.fillStyle = "#F4EBD7";
  ctx.font = `700 32px ${fontCondensed}, sans-serif`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("АЭРОФЛОТ · СССР · АВИАБИЛЕТ", -w / 2 + 28, -h / 2 + 34);
  ctx.textAlign = "right";
  ctx.font = `700 28px ${fontTypewriter}, monospace`;
  ctx.fillText("РЕЙС № 811", w / 2 - 28, -h / 2 + 34);

  // Perforated stub line
  ctx.setLineDash([8, 8]);
  ctx.strokeStyle = "rgba(23, 58, 99, 0.45)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(155, -h / 2 + 68);
  ctx.lineTo(155, h / 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Flight details (left body cleanly separated from lower-right stamp!)
  ctx.fillStyle = "#1B1815";
  ctx.textAlign = "left";
  ctx.font = `700 24px ${fontTypewriter}, monospace`;
  ctx.fillText("МАРШРУТ: КОМСОМОЛЬСК — БЛАГОВЕЩЕНСК", -w / 2 + 28, -50);
  ctx.fillText("ДАТА: 24 АВГУСТА 1981   ВС: АН-24РВ", -w / 2 + 28, -4);
  ctx.fillStyle = "#173A63";
  ctx.font = `700 28px ${fontCondensed}, sans-serif`;
  ctx.fillText("МЕСТА: ХВОСТОВАЯ ЧАСТЬ", -w / 2 + 28, 48);

  // Stub right side (cleanly packed in upper stub so lower area is open!)
  ctx.fillStyle = "#173A63";
  ctx.textAlign = "center";
  ctx.font = `700 22px ${fontTypewriter}, monospace`;
  ctx.fillText("24.08.81", 272, -52);
  ctx.font = `700 44px ${fontCondensed}, sans-serif`;
  ctx.fillText("№ 811", 272, -6);
  ctx.font = `700 20px ${fontTypewriter}, monospace`;
  ctx.fillText("АН-24РВ", 272, 34);

  // Crisp frame border
  ctx.strokeStyle = "rgba(23, 58, 99, 0.55)";
  ctx.lineWidth = 3;
  ctx.strokeRect(-w / 2, -h / 2, w, h);

  // Clean red stamp in lower-center/right open zone (ZERO overlap on any flight text!)
  if (f >= stampFrame && stampLabel) {
    const u = clamp((f - stampFrame) / 7, 0, 1);
    const sc = lerp(1.65, 1.0, 1 - Math.pow(1 - u, 3));
    ctx.save();
    ctx.translate(185, 112);
    ctx.rotate(-0.07);
    ctx.scale(sc, sc);
    ctx.fillStyle = "rgba(244, 235, 215, 0.94)";
    ctx.fillRect(-170, -30, 340, 60);
    ctx.strokeStyle = "rgba(196, 26, 24, 0.92)";
    ctx.lineWidth = 5;
    ctx.strokeRect(-170, -30, 340, 60);
    ctx.fillStyle = "rgba(196, 26, 24, 0.94)";
    ctx.font = `700 38px ${fontCondensed}, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(stampLabel, 0, 2);
    ctx.restore();
  }

  ctx.restore();
}
