import { fontCondensed, fontTypewriter } from "./fonts";
import { clearShadow } from "./ObsionCameraEngine";
import { clamp, easeOutCubic, lerp, prog } from "./PepsiNavyKit";
import { drawCover, getFilteredImage } from "./SavitskayaKit";

export interface PinterestAssets {
  interior: HTMLImageElement;
  jewelry: HTMLImageElement;
  furniture: HTMLImageElement;
  searchDesk: HTMLImageElement;
  websiteLaptop: HTMLImageElement;
  automation: HTMLImageElement;
  automationFg: HTMLImageElement;
  authorDoubt: HTMLImageElement;
  authorExplain: HTMLImageElement;
  authorCta: HTMLImageElement;
  leaduxWhite: HTMLImageElement;
  paper: HTMLImageElement;
}

export const PINTEREST_ASSET_PATHS: [keyof PinterestAssets, string][] = [
  ["interior", "assets/pinterest-2026/pin_interior_studio.jpg"],
  ["jewelry", "assets/pinterest-2026/pin_fashion_jewelry.jpg"],
  ["furniture", "assets/pinterest-2026/pin_furniture_craft.jpg"],
  ["searchDesk", "assets/pinterest-2026/pin_visual_search_desk.jpg"],
  ["websiteLaptop", "assets/pinterest-2026/pin_website_showcase.jpg"],
  ["automation", "assets/pinterest-2026/pin_automation_studio.jpg"],
  ["automationFg", "assets/pinterest-2026/pin_automation_mech_fg.png"],
  ["authorDoubt", "assets/pinterest-2026/author_hook_clean.png"],
  ["authorExplain", "assets/pinterest-2026/author_explain_clean.png"],
  ["authorCta", "assets/pinterest-2026/author_cta_clean.png"],
  ["leaduxWhite", "logo/leadux_logo_white_hd.png"],
  ["paper", "assets/pepsi-navy/paper_aged.jpg"],
];

/**
 * Tactile Editorial Magazine Broadsheet (zero empty beige void — rich halftone editorial
 * photo strips top & bottom + crisp magazine masthead rules).
 */
export function drawEditorialSpread(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  paper: HTMLImageElement,
  topImg: HTMLImageElement,
  bottomImg: HTMLImageElement,
  masthead: string,
  subline: string,
  zoom: number,
  topFocalY = 0.5,
  botFocalY = 0.5
) {
  ctx.save();
  ctx.fillStyle = "#EFE6D5";
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.scale(zoom, zoom);
  ctx.globalAlpha = 0.42;
  drawCover(ctx, paper, W * 1.24, H * 1.24);
  ctx.restore();

  // Top editorial halftone photograph strip
  ctx.save();
  ctx.beginPath();
  ctx.rect(52, 248, W - 104, 340);
  ctx.clip();
  ctx.translate(W / 2, 418);
  ctx.scale(zoom, zoom);
  drawCover(
    ctx,
    getFilteredImage(topImg, "grayscale(88%) contrast(1.18) sepia(0.18)", 980),
    W - 92,
    380,
    topFocalY
  );
  ctx.restore();
  ctx.strokeStyle = "rgba(28, 22, 16, 0.44)";
  ctx.lineWidth = 3;
  ctx.strokeRect(52, 248, W - 104, 340);

  // Bottom editorial halftone photograph strip
  ctx.save();
  ctx.beginPath();
  ctx.rect(52, 1345, W - 104, 330);
  ctx.clip();
  ctx.translate(W / 2, 1510);
  ctx.scale(zoom, zoom);
  drawCover(
    ctx,
    getFilteredImage(bottomImg, "grayscale(88%) contrast(1.18) sepia(0.18)", 980),
    W - 92,
    370,
    botFocalY
  );
  ctx.restore();
  ctx.strokeStyle = "rgba(28, 22, 16, 0.44)";
  ctx.lineWidth = 3;
  ctx.strokeRect(52, 1345, W - 104, 330);

  // Editorial Masthead & Hairline Dividers (strictly inside Safe Area y >= 185!)
  ctx.fillStyle = "#1E1914";
  ctx.fillRect(52, 224, W - 104, 5);
  ctx.fillRect(52, 646, W - 104, 4);
  ctx.fillRect(52, 1316, W - 104, 4);

  ctx.font = `700 32px ${fontTypewriter}, monospace`;
  ctx.fillStyle = "rgba(28, 22, 16, 0.86)";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(masthead, W / 2, 198);

  ctx.font = `700 26px ${fontTypewriter}, monospace`;
  ctx.fillStyle = "rgba(38, 30, 22, 0.78)";
  ctx.fillText(subline, W / 2, 616);
  ctx.restore();
}

/**
 * Editorial Highlighter Sweep (amber translucent ink brush sliding behind editorial words on light cotton paper).
 */
export function drawEditorialHighlight(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  p: number,
  color = "rgba(232, 178, 52, 0.42)"
) {
  const t = easeOutCubic(clamp(p, 0, 1));
  if (t <= 0.01) return;
  ctx.save();
  ctx.fillStyle = color;
  ctx.fillRect(x, y - h / 2, w * t, h);
  ctx.restore();
}

/**
 * Editorial Visual-Search Optical Focus Reticle (brass/crimson viewfinder scanning across moodboard prints).
 */
export function drawVisualSearchReticle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  localF: number
) {
  ctx.save();
  ctx.translate(cx, cy);
  const pulse = 1 + 0.025 * Math.sin(localF * 0.14);
  ctx.scale(pulse, pulse);

  // Outer brass optical ring
  ctx.strokeStyle = "rgba(232, 202, 140, 0.52)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.stroke();

  // Inner dashed focal ring rotating gently
  ctx.save();
  ctx.rotate(localF * 0.015);
  ctx.strokeStyle = "rgba(217, 35, 46, 0.72)";
  ctx.lineWidth = 2.5;
  ctx.setLineDash([28, 22]);
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.76, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // Fine architectural corner crop marks
  const c = radius * 1.15;
  const arm = 28;
  ctx.strokeStyle = "rgba(245, 236, 216, 0.65)";
  ctx.lineWidth = 3;
  for (const [sx, sy] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ]) {
    ctx.beginPath();
    ctx.moveTo(sx * c, sy * (c - arm));
    ctx.lineTo(sx * c, sy * c);
    ctx.lineTo(sx * (c - arm), sy * c);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Editorial Architectural Compounding Growth Curve (pure magazine ink trajectory on dark studio plate — NOT a SaaS dashboard!).
 */
export function drawCompoundingArc(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  w: number,
  h: number,
  progress: number
) {
  const p = easeOutCubic(clamp(progress, 0, 1));
  if (p <= 0.01) return;

  ctx.save();
  // Subtle baseline rule & monthly tick marks (editorial blueprint feel)
  ctx.strokeStyle = "rgba(232, 202, 140, 0.34)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x0 + w, y0);
  ctx.stroke();

  const labels = ["МЕС 1", "МЕС 2", "МЕС 3", "МЕС 6", "МЕС 12"];
  ctx.font = `700 24px ${fontTypewriter}, monospace`;
  ctx.fillStyle = "rgba(232, 202, 140, 0.78)";
  ctx.textAlign = "center";
  labels.forEach((lbl, idx) => {
    const tx = x0 + (w * idx) / (labels.length - 1);
    ctx.beginPath();
    ctx.moveTo(tx, y0 - 8);
    ctx.lineTo(tx, y0 + 8);
    ctx.stroke();
    ctx.fillText(lbl, tx, y0 + 34);
  });

  // Smooth exponential compounding crimson-gold trajectory curve
  const steps = Math.max(2, Math.floor(80 * p));
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const u = i / 80;
    const px = x0 + u * w;
    const py = y0 - Math.pow(u, 2.35) * h;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.strokeStyle = "#E53538";
  ctx.lineWidth = 9;
  ctx.lineCap = "round";
  ctx.shadowColor = "rgba(229, 53, 56, 0.55)";
  ctx.shadowBlur = 20;
  ctx.stroke();
  clearShadow(ctx);

  // Glowing live tip marker
  const tipU = steps / 80;
  const tipX = x0 + tipU * w;
  const tipY = y0 - Math.pow(tipU, 2.35) * h;
  ctx.fillStyle = "#F5ECD8";
  ctx.beginPath();
  ctx.arc(tipX, tipY, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#E53538";
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.restore();
}

/**
 * Editorial Error Number Stamp Badge (sleek crimson architectural tape strip at top HUD).
 */
export function drawErrorBadge(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  label: string,
  frame: number,
  startFrame: number
) {
  const p = prog(frame, startFrame, 10);
  if (p <= 0.01) return;
  const u = easeOutCubic(p);
  const scale = lerp(1.18, 1.0, u);

  ctx.save();
  ctx.globalAlpha = clamp(u * 1.4, 0, 1);
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  ctx.font = `700 38px ${fontTypewriter}, monospace`;
  const tw = ctx.measureText(label).width;
  const bw = tw + 68;
  const bh = 62;

  ctx.shadowColor = "rgba(0, 0, 0, 0.65)";
  ctx.shadowBlur = 20;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = "#C91E28";
  ctx.fillRect(-bw / 2, -bh / 2, bw, bh);
  clearShadow(ctx);

  ctx.fillStyle = "#F7F1E5";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, 0, 2);
  ctx.restore();
}

/**
 * Subtle LeadUX top brand watermark (clean white logo mark inside top Safe Area).
 */
export function drawLeaduxMark(
  ctx: CanvasRenderingContext2D,
  logo: HTMLImageElement,
  cx: number,
  cy: number,
  targetH = 44,
  alpha = 0.85
) {
  if (!logo.naturalWidth) return;
  const w = (logo.naturalWidth / logo.naturalHeight) * targetH;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.drawImage(logo, cx - w / 2, cy - targetH / 2, w, targetH);
  ctx.restore();
}

/**
 * Crisp white cutout outline helper for physical sticker feel on photorealistic author cutouts (optional subtle 4px halo).
 */
export function drawAuthorCutout(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  cx: number,
  cy: number,
  targetW: number,
  outline = false
) {
  if (!img.naturalWidth) return;
  const targetH = (img.naturalHeight / img.naturalWidth) * targetW;
  ctx.save();
  ctx.translate(cx, cy);
  if (outline) {
    // Soft crisp shadow-grounded cutout separation
    ctx.shadowColor = "rgba(247, 241, 229, 0.32)";
    ctx.shadowBlur = 10;
    ctx.drawImage(img, -targetW / 2, -targetH / 2, targetW, targetH);
  }
  ctx.shadowColor = "rgba(0, 0, 0, 0.82)";
  ctx.shadowBlur = 42;
  ctx.shadowOffsetY = 18;
  ctx.drawImage(img, -targetW / 2, -targetH / 2, targetW, targetH);
  clearShadow(ctx);
  ctx.restore();
}

/**
 * Giant editorial 2.5D background typography sandwiched BEHIND foreground cutout subjects!
 */
export function drawGiantSandwichedType(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  fontSize: number,
  color: string,
  alpha = 0.92
) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `700 ${fontSize}px ${fontCondensed}, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.shadowColor = "rgba(0, 0, 0, 0.72)";
  ctx.shadowBlur = 28;
  ctx.fillStyle = color;
  ctx.fillText(text, cx, cy);
  clearShadow(ctx);
  ctx.restore();
}
