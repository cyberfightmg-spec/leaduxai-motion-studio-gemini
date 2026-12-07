import { fontTypewriter } from "./fonts";
import {
  buildGrainTiles,
  CamKey,
  clamp,
  createCameraEvaluator,
  drawBraidedYarn,
  drawHandCircle,
  drawHandSignature,
  drawHighlighter,
  drawPolaroid,
  drawPushpin,
  drawRealDocument,
  drawRoundWetSeal,
  drawRubberStamp,
  drawTornHeadline,
  drawTornSheet,
  easeOutCubic,
  lerp,
  mulberry32,
  prog,
} from "./SovietCarpetKit";

export {
  buildGrainTiles,
  clamp,
  createCameraEvaluator,
  drawBraidedYarn,
  drawHandCircle,
  drawHandSignature,
  drawHighlighter,
  drawPolaroid,
  drawPushpin,
  drawRealDocument,
  drawRoundWetSeal,
  drawRubberStamp,
  drawTornHeadline,
  drawTornSheet,
  easeOutCubic,
  lerp,
  mulberry32,
  prog,
};
export type { CamKey };

// 1. SEAMLESS COLD WAR DARK NAVAL INTELLIGENCE SLATE DESK (Z=0)
export function drawNavalDeskBackground(
  ctx: CanvasRenderingContext2D,
  slateTile: HTMLImageElement,
  worldBounds: { minX: number; maxX: number; minY: number; maxY: number }
) {
  const tile = 1080;
  for (let y = worldBounds.minY; y <= worldBounds.maxY; y += tile) {
    for (let x = worldBounds.minX; x <= worldBounds.maxX; x += tile) {
      ctx.drawImage(slateTile, x, y, tile, tile);
    }
  }
}

// 2. DIAGONAL / VERTICAL PERFORATED 35MM CINEMA FILM STRIP (Z=0.5 — Vintage Documentary Slideshow ref!)
export function draw35mmFilmStrip(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  length: number,
  angle: number,
  stripW = 148
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);

  // Soft cast shadow onto dark slate desk
  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.65)";
  ctx.shadowBlur = 20;
  ctx.shadowOffsetX = 6;
  ctx.shadowOffsetY = 10;
  ctx.fillStyle = "rgba(10, 11, 14, 0.92)";
  ctx.fillRect(-stripW / 2, -length / 2, stripW, length);
  ctx.restore();

  // Celluloid edge shine
  ctx.strokeStyle = "rgba(160, 175, 195, 0.14)";
  ctx.lineWidth = 2;
  ctx.strokeRect(-stripW / 2, -length / 2, stripW, length);

  // Sprocket holes along left and right rails + subtle dark amber film frames
  const pitch = 34;
  const frameH = 122;
  ctx.fillStyle = "rgba(28, 34, 44, 0.88)";
  for (let y = -length / 2 + 12; y < length / 2 - 12; y += pitch) {
    ctx.beginPath();
    ctx.roundRect(-stripW / 2 + 8, y, 16, 20, 3);
    ctx.roundRect(stripW / 2 - 24, y, 16, 20, 3);
    ctx.fill();
  }

  // Translucent frame windows & Kodak-style edge numbering
  let idx = 14;
  for (let y = -length / 2 + 24; y < length / 2 - frameH; y += frameH + 14) {
    ctx.fillStyle = "rgba(42, 48, 56, 0.36)";
    ctx.fillRect(-stripW / 2 + 32, y, stripW - 64, frameH);
    ctx.strokeStyle = "rgba(195, 165, 115, 0.16)";
    ctx.lineWidth = 1.2;
    ctx.strokeRect(-stripW / 2 + 32, y, stripW - 64, frameH);

    ctx.font = `700 12px ${fontTypewriter}, monospace`;
    ctx.fillStyle = "rgba(210, 165, 92, 0.42)";
    ctx.textAlign = "center";
    ctx.fillText(`${idx}A`, -stripW / 2 + 16, y + 6);
    idx++;
  }
  ctx.restore();
}

// 3. SEMI-TRANSLUCENT MASKING TAPE STRIP ("МАЛЯРНЫЙ СКОТЧ" — Vintage Documentary ref!)
export function drawMaskingTape(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w = 138,
  h = 34,
  angle = -0.06,
  seed = 77
) {
  const rng = mulberry32(seed);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);

  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.32)";
  ctx.shadowBlur = 8;
  ctx.shadowOffsetX = 2;
  ctx.shadowOffsetY = 4;

  // Torn-end masking tape polygon
  ctx.beginPath();
  ctx.moveTo(-w / 2, -h / 2);
  ctx.lineTo(w / 2, -h / 2);
  for (let i = 1; i <= 5; i++) {
    ctx.lineTo(w / 2 + (rng() - 0.5) * 9, -h / 2 + (h * i) / 5);
  }
  ctx.lineTo(-w / 2, h / 2);
  for (let i = 4; i >= 1; i--) {
    ctx.lineTo(-w / 2 + (rng() - 0.5) * 9, -h / 2 + (h * i) / 5);
  }
  ctx.closePath();

  const grad = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
  grad.addColorStop(0, "rgba(232, 218, 182, 0.72)");
  grad.addColorStop(0.5, "rgba(242, 229, 196, 0.78)");
  grad.addColorStop(1, "rgba(220, 204, 165, 0.68)");
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = "rgba(185, 166, 128, 0.45)";
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
  ctx.restore();
}

// 4. RED MARKER REDACTION / CENSOR BAR (Orbitvideos Cold Case ref!)
export function drawRedactionBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  progress: number,
  angle = -0.015,
  color = "rgba(196, 28, 28, 0.88)"
) {
  if (progress <= 0) return;
  const p = easeOutCubic(progress);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(0, -h / 2, w * p, h, 3);
  ctx.fill();
  ctx.restore();
}

// 5. POLAROID FASTENED WITH MASKING TAPE (zero double pushpins!)
export function drawTapedPolaroid(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  cx: number,
  cy: number,
  w: number,
  h: number,
  angle: number,
  caption: string | null,
  paperImg: HTMLImageElement,
  tapeSeed = 42
) {
  drawPolaroid(ctx, img, cx, cy, w, h, angle, null, caption, paperImg);
  const padTop = 24;
  const padBot = caption ? 78 : 52;
  const fh = h + padTop + padBot;
  const tx = cx + Math.sin(angle) * (fh / 2);
  const ty = cy - Math.cos(angle) * (fh / 2);
  drawMaskingTape(ctx, tx, ty + 4, Math.min(160, w * 0.48), 34, angle - 0.05, tapeSeed);
}

// 6. REALISTIC VINTAGE GLASS PEPSI BOTTLE WITH REAL SOVIET "ПЕПСИ-КОЛА" LABEL!
export function drawGlassPepsiBottle(
  ctx: CanvasRenderingContext2D,
  labelImg: HTMLImageElement,
  cx: number,
  cy: number,
  scale = 1.0,
  angle = 0
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.scale(scale, scale);

  const traceBottle = () => {
    ctx.beginPath();
    ctx.moveTo(-22, -238);
    ctx.lineTo(22, -238);
    // Neck flare
    ctx.bezierCurveTo(22, -160, 32, -125, 58, -75);
    ctx.bezierCurveTo(72, -45, 76, -15, 76, 35);
    // Waist slight contour (classic vintage glass bottle)
    ctx.bezierCurveTo(76, 110, 72, 165, 74, 210);
    ctx.quadraticCurveTo(74, 236, 48, 240);
    ctx.lineTo(-48, 240);
    ctx.quadraticCurveTo(-74, 236, -74, 210);
    ctx.bezierCurveTo(-72, 165, -76, 110, -76, 35);
    ctx.bezierCurveTo(-76, -15, -72, -45, -58, -75);
    ctx.bezierCurveTo(-32, -125, -22, -160, -22, -238);
    ctx.closePath();
  };

  // Heavy double cast shadow onto dark slate desk (Z=2 physical prop!)
  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.85)";
  ctx.shadowBlur = 42;
  ctx.shadowOffsetX = 18;
  ctx.shadowOffsetY = 26;
  traceBottle();
  ctx.fillStyle = "#0F0A08";
  ctx.fill();
  ctx.restore();

  // Dark cola liquid & amber glass rim gradient
  ctx.save();
  traceBottle();
  ctx.clip();

  const bodyGrad = ctx.createLinearGradient(-76, 0, 76, 0);
  bodyGrad.addColorStop(0, "#0A0706");
  bodyGrad.addColorStop(0.18, "#2C160C");
  bodyGrad.addColorStop(0.38, "#160B07");
  bodyGrad.addColorStop(0.68, "#0A0605");
  bodyGrad.addColorStop(0.88, "#361C10");
  bodyGrad.addColorStop(1, "#0B0807");
  ctx.fillStyle = bodyGrad;
  ctx.fillRect(-85, -245, 170, 495);

  // Subtle translucent glass neck top (above cola liquid meniscus at y=-148)
  const glassNeck = ctx.createLinearGradient(-30, -238, 30, -148);
  glassNeck.addColorStop(0, "rgba(185, 205, 220, 0.28)");
  glassNeck.addColorStop(0.5, "rgba(85, 100, 115, 0.16)");
  glassNeck.addColorStop(1, "rgba(210, 225, 240, 0.30)");
  ctx.fillStyle = glassNeck;
  ctx.fillRect(-35, -238, 70, 90);

  // REAL AUTHENTIC SOVIET "ПЕПСИ-КОЛА" LABEL wrapped cleanly around bottle waist!
  const lw = 148;
  const lh = 104;
  ctx.drawImage(labelImg, -lw / 2, 16, lw, lh);

  // Cylindrical shading over label edges so it wraps realistically around the glass!
  const wrapShade = ctx.createLinearGradient(-76, 0, 76, 0);
  wrapShade.addColorStop(0, "rgba(0, 0, 0, 0.62)");
  wrapShade.addColorStop(0.22, "rgba(0, 0, 0, 0.08)");
  wrapShade.addColorStop(0.42, "rgba(255, 255, 255, 0.12)");
  wrapShade.addColorStop(0.75, "rgba(0, 0, 0, 0.18)");
  wrapShade.addColorStop(1, "rgba(0, 0, 0, 0.68)");
  ctx.fillStyle = wrapShade;
  ctx.fillRect(-85, -245, 170, 495);

  // Crisp studio glass specular highlights
  ctx.fillStyle = "rgba(255, 255, 255, 0.26)";
  ctx.beginPath();
  ctx.roundRect(-52, -70, 11, 275, 6);
  ctx.fill();
  ctx.fillStyle = "rgba(255, 255, 255, 0.18)";
  ctx.beginPath();
  ctx.roundRect(-14, -225, 6, 115, 3);
  ctx.fill();
  ctx.fillStyle = "rgba(180, 210, 245, 0.18)";
  ctx.beginPath();
  ctx.roundRect(48, -55, 7, 255, 4);
  ctx.fill();
  ctx.restore();

  // Crisp metallic crimped crown cap (Pepsi red-silver cap)
  const capGrad = ctx.createLinearGradient(-25, -248, 25, -248);
  capGrad.addColorStop(0, "#7A1614");
  capGrad.addColorStop(0.35, "#E03A34");
  capGrad.addColorStop(0.7, "#A8201C");
  capGrad.addColorStop(1, "#4F0E0C");
  ctx.fillStyle = capGrad;
  ctx.beginPath();
  ctx.roundRect(-25, -252, 50, 18, 4);
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 240, 235, 0.45)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Outer subtle glass rim contour
  traceBottle();
  ctx.strokeStyle = "rgba(205, 222, 240, 0.25)";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.restore();
}

// 7. NAVAL BLUEPRINT SILHOUETTES (Project 613 Whiskey-class Sub, Cruiser, Destroyer, Frigate)
export function drawSubmarineSilhouette(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  color = "#DCE4EE",
  alpha = 1.0
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  const s = w / 220;
  ctx.scale(s, s);
  ctx.beginPath();
  // Classic Project 613 Whiskey-class diesel-electric hull + streamlined sail!
  ctx.moveTo(-108, 4);
  ctx.quadraticCurveTo(-100, -10, -72, -10);
  ctx.lineTo(-26, -10);
  // Conning tower (sail) + periscope mast
  ctx.lineTo(-20, -30);
  ctx.lineTo(14, -30);
  ctx.lineTo(22, -10);
  ctx.lineTo(84, -8);
  ctx.lineTo(106, -2);
  ctx.lineTo(108, 6);
  ctx.lineTo(96, 12);
  ctx.lineTo(-92, 12);
  ctx.closePath();
  ctx.fill();
  // Periscope mast
  ctx.fillRect(-6, -42, 3, 13);
  ctx.fillRect(2, -38, 2.5, 9);
  ctx.restore();
}

export function drawWarshipSilhouette(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  variant: "cruiser" | "destroyer" | "frigate",
  color = "#DCE4EE",
  alpha = 1.0
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  const s = w / 240;
  ctx.scale(s, s);
  ctx.beginPath();
  // Sleek Soviet surface combatant hull
  ctx.moveTo(-118, -4);
  ctx.lineTo(-102, 14);
  ctx.lineTo(104, 14);
  ctx.lineTo(116, -2);
  ctx.lineTo(75, -4);
  // Aft turret / helipad
  ctx.lineTo(68, -14);
  ctx.lineTo(42, -14);
  // Superstructure + funnels + radar masts
  if (variant === "cruiser") {
    ctx.lineTo(36, -34);
    ctx.lineTo(14, -34);
    ctx.lineTo(8, -22);
    ctx.lineTo(-6, -22);
    ctx.lineTo(-12, -46);
    ctx.lineTo(-38, -46);
    ctx.lineTo(-46, -24);
    ctx.lineTo(-76, -18);
  } else if (variant === "destroyer") {
    ctx.lineTo(28, -30);
    ctx.lineTo(6, -30);
    ctx.lineTo(0, -44);
    ctx.lineTo(-30, -44);
    ctx.lineTo(-42, -20);
    ctx.lineTo(-72, -16);
  } else {
    ctx.lineTo(24, -26);
    ctx.lineTo(-22, -38);
    ctx.lineTo(-40, -18);
    ctx.lineTo(-68, -14);
  }
  ctx.lineTo(-82, -6);
  ctx.closePath();
  ctx.fill();
  // Radar mast lines
  ctx.fillRect(-24, -64, 3, 22);
  ctx.fillRect(-32, -56, 18, 2.5);
  if (variant === "cruiser") {
    ctx.fillRect(22, -56, 3, 24);
  }
  ctx.restore();
}

// 8. COLD WAR INTELLIGENCE DESK CHIAROSCURO + 35MM FILM GRAIN POST-PASS
export function applyNavalChiaroscuroPostPass(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  frame: number,
  grainTiles: HTMLCanvasElement[] | null,
  coolness = 0.11
) {
  // 1. Directional intelligence-desk lamp pool (cool-tungsten silver center)
  ctx.save();
  const lamp = ctx.createRadialGradient(
    width * 0.48,
    height * 0.42,
    60,
    width * 0.50,
    height * 0.45,
    height * 0.62
  );
  lamp.addColorStop(0, `rgba(218, 230, 246, ${coolness})`);
  lamp.addColorStop(0.5, "rgba(180, 198, 220, 0.03)");
  lamp.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = lamp;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();

  // 2. Deep Cold War obsidian vignette (Orbitvideos high-contrast falloff!)
  ctx.save();
  const vig = ctx.createRadialGradient(
    width * 0.5,
    height * 0.47,
    width * 0.30,
    width * 0.5,
    height * 0.50,
    height * 0.72
  );
  vig.addColorStop(0, "rgba(0, 0, 0, 0)");
  vig.addColorStop(0.6, "rgba(6, 9, 14, 0.28)");
  vig.addColorStop(1, "rgba(3, 5, 9, 0.80)");
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();

  // 3. Animated 35mm cinema grain (15fps cadence)
  if (grainTiles && grainTiles.length > 0) {
    const tile = grainTiles[Math.floor(frame / 2) % grainTiles.length];
    const pat = ctx.createPattern(tile, "repeat");
    if (pat) {
      ctx.save();
      ctx.globalAlpha = 0.46;
      ctx.fillStyle = pat;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }
  }
}
