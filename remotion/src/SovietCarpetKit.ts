import {
  fontCondensed,
  fontEditorialSerif,
  fontMarker,
  fontTypewriter,
} from "./fonts";

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (v: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const quintic01 = (t: number) => {
  const c = clamp(t, 0, 1);
  return c * c * c * (c * (c * 6 - 15) + 10);
};
export const easeOutCubic = (t: number) => {
  const c = clamp(t, 0, 1);
  return 1 - Math.pow(1 - c, 3);
};
export const prog = (f: number, start: number, dur: number) =>
  clamp((f - start) / Math.max(1, dur), 0, 1);

export interface CamKey {
  f: number;
  x: number;
  y: number;
  z: number;
  rot: number;
}

export function pchipScalar(xs: number[], ys: number[], x: number): number {
  const n = xs.length;
  if (x <= xs[0]) return ys[0];
  if (x >= xs[n - 1]) return ys[n - 1];

  const d: number[] = new Array(n - 1);
  const h: number[] = new Array(n - 1);
  for (let i = 0; i < n - 1; i++) {
    h[i] = xs[i + 1] - xs[i];
    d[i] = (ys[i + 1] - ys[i]) / h[i];
  }

  const m: number[] = new Array(n);
  m[0] = d[0];
  m[n - 1] = d[n - 2]; // Safe final tangent (zero NaN!)
  for (let i = 1; i < n - 1; i++) {
    if (d[i - 1] * d[i] <= 0) {
      m[i] = 0;
    } else {
      const w1 = 2 * h[i] + h[i - 1];
      const w2 = h[i] + 2 * h[i - 1];
      m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
    }
  }

  let i = 0;
  for (let k = 0; k < n - 1; k++) {
    if (x >= xs[k] && x <= xs[k + 1]) {
      i = k;
      break;
    }
  }

  const t = (x - xs[i]) / h[i];
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    (2 * t3 - 3 * t2 + 1) * ys[i] +
    (t3 - 2 * t2 + t) * h[i] * m[i] +
    (-2 * t3 + 3 * t2) * ys[i + 1] +
    (t3 - t2) * h[i] * m[i + 1]
  );
}

export function createCameraEvaluator(
  keys: CamKey[],
  impactFrames: number[],
  fps = 30
) {
  const fs = keys.map((k) => k.f);
  const xs = keys.map((k) => k.x);
  const ys = keys.map((k) => k.y);
  const zs = keys.map((k) => k.z);
  const rs = keys.map((k) => k.rot);

  return (f: number) => {
    let x = pchipScalar(fs, xs, f);
    let y = pchipScalar(fs, ys, f);
    const z = pchipScalar(fs, zs, f);
    let rot = pchipScalar(fs, rs, f);

    const t = f / fps;
    const driftAmp = clamp(z, 0.35, 1.15);
    x += (Math.sin(t * 0.63) * 4.5 + Math.sin(t * 1.42 + 0.8) * 1.8) / driftAmp;
    y += (Math.cos(t * 0.54 + 0.4) * 5.0 + Math.cos(t * 1.24) * 1.9) / driftAmp;
    rot += Math.sin(t * 0.42) * 0.003 + Math.cos(t * 1.02) * 0.0011;

    for (const hit of impactFrames) {
      const dt = f - hit;
      if (dt >= 0 && dt < 16) {
        const decay = Math.exp(-dt * 0.34);
        x += Math.sin(dt * 2.8) * 13 * decay;
        y += Math.cos(dt * 3.1) * 16 * decay;
        rot += Math.sin(dt * 2.5) * 0.009 * decay;
      }
    }
    return { x, y, z, rot };
  };
}

export function traceTornRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  seed: number,
  amp = 5.5,
  step = 18
) {
  const rng = mulberry32(seed);
  ctx.beginPath();
  const nx = Math.max(4, Math.round(w / step));
  const ny = Math.max(4, Math.round(h / step));
  for (let i = 0; i <= nx; i++) {
    const px = x + (w * i) / nx;
    const py = y + (i === 0 || i === nx ? 0 : (rng() - 0.5) * amp * 1.7);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  for (let i = 1; i <= ny; i++) {
    ctx.lineTo(
      x + w + (i === ny ? 0 : (rng() - 0.5) * amp * 1.7),
      y + (h * i) / ny
    );
  }
  for (let i = nx - 1; i >= 0; i--) {
    ctx.lineTo(
      x + (w * i) / nx,
      y + h + (i === 0 ? 0 : (rng() - 0.5) * amp * 1.7)
    );
  }
  for (let i = ny - 1; i >= 1; i--) {
    ctx.lineTo(x + (rng() - 0.5) * amp * 1.7, y + (h * i) / ny);
  }
  ctx.closePath();
}

export function drawTornSheet(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  h: number,
  angle: number,
  seed: number,
  fill: string,
  paperImg: HTMLImageElement,
  shadow = 30,
  amp = 5.5,
  foldCrease = false
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);

  // Heavy warm contact shadow onto the wool carpet
  ctx.save();
  ctx.shadowColor = "rgba(8, 3, 2, 0.68)";
  ctx.shadowBlur = shadow;
  ctx.shadowOffsetX = shadow * 0.34;
  ctx.shadowOffsetY = shadow * 0.52;
  traceTornRect(ctx, -w / 2, -h / 2, w, h, seed, amp, 20);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();

  ctx.save();
  traceTornRect(ctx, -w / 2, -h / 2, w, h, seed, amp, 20);
  ctx.clip();
  ctx.globalAlpha = 0.34;
  ctx.drawImage(paperImg, -w / 2 - 20, -h / 2 - 20, w + 40, h + 40);
  ctx.globalAlpha = 1;

  const edgeGrad = ctx.createRadialGradient(
    0,
    0,
    Math.min(w, h) * 0.32,
    0,
    0,
    Math.max(w, h) * 0.72
  );
  edgeGrad.addColorStop(0, "rgba(255, 250, 238, 0.09)");
  edgeGrad.addColorStop(1, "rgba(115, 84, 48, 0.17)");
  ctx.fillStyle = edgeGrad;
  ctx.fillRect(-w / 2, -h / 2, w, h);

  if (foldCrease) {
    const fg = ctx.createLinearGradient(0, -14, 0, 14);
    fg.addColorStop(0, "rgba(0,0,0,0)");
    fg.addColorStop(0.45, "rgba(35, 24, 14, 0.16)");
    fg.addColorStop(0.52, "rgba(255, 250, 240, 0.22)");
    fg.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = fg;
    ctx.fillRect(-w / 2, -14, w, 28);
  }

  ctx.strokeStyle = "rgba(62, 46, 28, 0.28)";
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.restore();
  ctx.restore();
}

// 3D Braided Yarn (antique gold OR signal crimson) so yarn pops vividly against deep burgundy wool!
export function drawBraidedYarn(
  ctx: CanvasRenderingContext2D,
  pts: Array<[number, number]>,
  progress: number,
  width = 9.0,
  tone: "gold" | "crimson" = "gold"
) {
  if (progress <= 0 || pts.length < 2) return;
  const segLens: number[] = [];
  let total = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const d = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
    segLens.push(d);
    total += d;
  }
  const target = total * clamp(progress, 0, 1);

  const trace = (sag = 0) => {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    let rem = target;
    for (let i = 0; i < segLens.length; i++) {
      if (rem <= 0) break;
      const [x1, y1] = pts[i];
      const [x2, y2] = pts[i + 1];
      if (rem >= segLens[i]) {
        const mx = (x1 + x2) / 2;
        const my = (y1 + y2) / 2 + sag;
        ctx.quadraticCurveTo(mx, my, x2, y2);
        rem -= segLens[i];
      } else {
        const r = rem / segLens[i];
        const ex = lerp(x1, x2, r);
        const ey = lerp(y1, y2, r) + sag * Math.sin(Math.PI * r) * 0.5;
        ctx.lineTo(ex, ey);
        rem = 0;
      }
    }
  };

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // 1. Offset cast shadow onto the wool carpet
  ctx.save();
  ctx.translate(10, 15);
  ctx.shadowColor = "rgba(4, 1, 1, 0.72)";
  ctx.shadowBlur = 9;
  trace(20);
  ctx.strokeStyle = "rgba(8, 2, 1, 0.62)";
  ctx.lineWidth = width * 0.96;
  ctx.stroke();
  ctx.restore();

  if (tone === "gold") {
    trace(20);
    ctx.strokeStyle = "#8B601E";
    ctx.lineWidth = width;
    ctx.stroke();

    trace(20);
    ctx.strokeStyle = "#DEB45B";
    ctx.lineWidth = width * 0.74;
    ctx.setLineDash([12, 5]);
    ctx.stroke();

    trace(20);
    ctx.strokeStyle = "rgba(255, 244, 210, 0.55)";
    ctx.lineWidth = width * 0.3;
    ctx.setLineDash([5, 12]);
    ctx.lineDashOffset = -4;
    ctx.stroke();
  } else {
    trace(20);
    ctx.strokeStyle = "#8C1212";
    ctx.lineWidth = width;
    ctx.stroke();

    trace(20);
    ctx.strokeStyle = "#E03028";
    ctx.lineWidth = width * 0.74;
    ctx.setLineDash([11, 5]);
    ctx.stroke();

    trace(20);
    ctx.strokeStyle = "rgba(255, 215, 200, 0.48)";
    ctx.lineWidth = width * 0.3;
    ctx.setLineDash([5, 11]);
    ctx.lineDashOffset = -4;
    ctx.stroke();
  }
  ctx.restore();
}

export function drawPushpin(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  kind: "red" | "brass" = "brass",
  scale = 1
) {
  if (scale <= 0.01) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  ctx.beginPath();
  ctx.ellipse(9, 13, 18, 14, 0.35, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(4, 1, 1, 0.68)";
  ctx.fill();

  ctx.beginPath();
  ctx.arc(2, 3, 13, 0, Math.PI * 2);
  ctx.strokeStyle = kind === "red" ? "#821414" : "#8B601E";
  ctx.lineWidth = 4.5;
  ctx.stroke();

  if (kind === "red") {
    const g = ctx.createRadialGradient(-7, -7, 2, 0, 0, 21);
    g.addColorStop(0, "#FF786B");
    g.addColorStop(0.45, "#D12620");
    g.addColorStop(1, "#5C0907");
    ctx.beginPath();
    ctx.arc(0, 0, 20, 0, Math.PI * 2);
    ctx.fillStyle = g;
    ctx.fill();

    ctx.beginPath();
    ctx.ellipse(-6, -6, 6, 3.8, -0.6, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255, 240, 232, 0.68)";
    ctx.fill();
  } else {
    const g = ctx.createRadialGradient(-7, -7, 2, 0, 0, 21);
    g.addColorStop(0, "#FFF5C8");
    g.addColorStop(0.48, "#D49E3D");
    g.addColorStop(1, "#5E3E10");
    ctx.beginPath();
    ctx.arc(0, 0, 20, 0, Math.PI * 2);
    ctx.fillStyle = g;
    ctx.fill();

    ctx.beginPath();
    ctx.ellipse(-6, -6, 6, 3.8, -0.6, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255, 250, 230, 0.72)";
    ctx.fill();
  }
  ctx.restore();
}

export function drawPolaroid(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  cx: number,
  cy: number,
  w: number,
  h: number,
  angle: number,
  pinKind: "red" | "brass" | null,
  caption: string | null,
  paperImg: HTMLImageElement
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);

  const padSide = 22;
  const padTop = 24;
  const padBot = caption ? 78 : 52;
  const fw = w + padSide * 2;
  const fh = h + padTop + padBot;

  ctx.save();
  ctx.shadowColor = "rgba(4, 2, 1, 0.72)";
  ctx.shadowBlur = 34;
  ctx.shadowOffsetX = 12;
  ctx.shadowOffsetY = 18;
  ctx.fillStyle = "#F2E9D8";
  ctx.fillRect(-fw / 2, -fh / 2, fw, fh);
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.rect(-fw / 2, -fh / 2, fw, fh);
  ctx.clip();
  ctx.globalAlpha = 0.22;
  ctx.drawImage(paperImg, -fw / 2, -fh / 2, fw, fh);
  ctx.restore();

  const px = -w / 2;
  const py = -fh / 2 + padTop;
  const iw = img.naturalWidth || 1;
  const ih = img.naturalHeight || 1;
  const sr = iw / ih;
  const dr = w / h;
  let sx = 0,
    sy = 0,
    sw = iw,
    sh = ih;
  if (sr > dr) {
    sw = ih * dr;
    sx = (iw - sw) / 2;
  } else {
    sh = iw / dr;
    sy = (ih - sh) / 2.6;
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(px, py, w, h);
  ctx.clip();
  ctx.drawImage(img, sx, sy, sw, sh, px, py, w, h);
  const vg = ctx.createRadialGradient(
    0,
    py + h / 2,
    Math.min(w, h) * 0.3,
    0,
    py + h / 2,
    Math.max(w, h) * 0.78
  );
  vg.addColorStop(0, "rgba(0,0,0,0)");
  vg.addColorStop(1, "rgba(12, 8, 4, 0.34)");
  ctx.fillStyle = vg;
  ctx.fillRect(px, py, w, h);
  ctx.restore();

  ctx.strokeStyle = "rgba(35, 28, 20, 0.35)";
  ctx.lineWidth = 2;
  ctx.strokeRect(px, py, w, h);

  if (caption) {
    ctx.font = `700 33px ${fontMarker}, cursive`;
    ctx.fillStyle = "#2A241E";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(caption, 0, fh / 2 - padBot / 2 + 2);
  }

  if (pinKind) {
    drawPushpin(ctx, 0, -fh / 2 + 12, pinKind, 0.96);
  }
  ctx.restore();
}

export function drawRoundWetSeal(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  ringText: string,
  centerText: string,
  color = "rgba(32, 58, 128, 0.72)",
  angle = -0.18
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;

  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(0, 0, radius - 7, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.56, 0, Math.PI * 2);
  ctx.stroke();

  ctx.font = `700 ${Math.round(radius * 0.19)}px ${fontTypewriter}, monospace`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const chars = [...ringText];
  const step = (Math.PI * 1.85) / Math.max(1, chars.length);
  for (let i = 0; i < chars.length; i++) {
    const a = -Math.PI * 0.92 + i * step;
    ctx.save();
    ctx.rotate(a + Math.PI / 2);
    ctx.fillText(chars[i], 0, -(radius * 0.75));
    ctx.restore();
  }

  ctx.font = `700 ${Math.round(radius * 0.22)}px ${fontCondensed}, sans-serif`;
  ctx.fillText(centerText, 0, 2);
  ctx.restore();
}

export function drawHandSignature(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale = 1,
  variant = 0,
  color = "rgba(28, 44, 96, 0.84)"
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.strokeStyle = color;
  ctx.lineWidth = 3.6;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  if (variant === 0) {
    ctx.moveTo(-60, 14);
    ctx.bezierCurveTo(-48, -32, -24, -26, -26, 8);
    ctx.bezierCurveTo(-28, 22, -6, -18, 4, -8);
    ctx.bezierCurveTo(14, 2, 10, 16, 26, -4);
    ctx.bezierCurveTo(38, -18, 48, 8, 72, -10);
    ctx.moveTo(-42, 22);
    ctx.quadraticCurveTo(16, 12, 78, 16);
  } else {
    ctx.moveTo(-55, 8);
    ctx.bezierCurveTo(-30, -28, -12, 26, 6, -14);
    ctx.bezierCurveTo(18, -32, 26, 18, 48, -6);
    ctx.quadraticCurveTo(64, -18, 82, 4);
    ctx.moveTo(-48, 18);
    ctx.lineTo(76, 10);
  }
  ctx.stroke();
  ctx.restore();
}

export function drawHighlighter(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  progress: number,
  color = "rgba(238, 192, 34, 0.56)"
) {
  if (progress <= 0) return;
  const p = easeOutCubic(progress);
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y - h / 2, w * p, h, 5);
  ctx.fill();
  ctx.restore();
}

export function drawRealDocument(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  h: number,
  angle: number,
  seed: number,
  paperImg: HTMLImageElement,
  opts: {
    topKicker: string;
    title: string;
    dateLine: string;
    bodyLines: string[];
    highlightDateProg?: number;
    sealRing: string;
    sealCenter: string;
    sealColor?: string;
    signatureVariant?: number;
    pinKind?: "red" | "brass";
  }
) {
  drawTornSheet(
    ctx,
    cx,
    cy,
    w,
    h,
    angle,
    seed,
    "#EFE4CD",
    paperImg,
    36,
    4.5,
    true
  );

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);

  const left = -w / 2 + 52;
  const right = w / 2 - 52;
  const top = -h / 2 + 60;

  ctx.font = `700 22px ${fontTypewriter}, monospace`;
  ctx.fillStyle = "rgba(52, 42, 32, 0.76)";
  ctx.textAlign = "center";
  ctx.fillText(opts.topKicker, 0, top);

  ctx.strokeStyle = "rgba(38, 30, 22, 0.62)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(left, top + 20);
  ctx.lineTo(right, top + 20);
  ctx.stroke();
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(left, top + 26);
  ctx.lineTo(right, top + 26);
  ctx.stroke();

  ctx.font = `700 38px ${fontEditorialSerif}, serif`;
  ctx.fillStyle = "#1D1813";
  ctx.fillText(opts.title, 0, top + 72);

  const dateY = top + 124;
  if (opts.highlightDateProg && opts.highlightDateProg > 0) {
    ctx.font = `700 30px ${fontTypewriter}, monospace`;
    const dw = ctx.measureText(opts.dateLine).width + 26;
    drawHighlighter(ctx, -dw / 2, dateY, dw, 40, opts.highlightDateProg);
  }
  ctx.font = `700 30px ${fontTypewriter}, monospace`;
  ctx.fillStyle = "#1E1914";
  ctx.fillText(opts.dateLine, 0, dateY + 8);

  ctx.font = `400 20px ${fontTypewriter}, monospace`;
  ctx.fillStyle = "rgba(38, 32, 26, 0.56)";
  ctx.textAlign = "left";
  let curY = dateY + 54;
  for (const line of opts.bodyLines) {
    ctx.fillText(line, left, curY);
    curY += 31;
  }

  const sealR = h < 600 ? 54 : 68;
  const botY = h / 2 - (h < 600 ? 78 : 112);
  drawRoundWetSeal(
    ctx,
    left + sealR + 24,
    botY,
    sealR,
    opts.sealRing,
    opts.sealCenter,
    opts.sealColor ?? "rgba(32, 58, 128, 0.72)"
  );
  drawHandSignature(
    ctx,
    right - 120,
    botY + 6,
    h < 600 ? 0.95 : 1.12,
    opts.signatureVariant ?? 0
  );

  ctx.strokeStyle = "rgba(45, 38, 30, 0.35)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(right - 225, botY + 34);
  ctx.lineTo(right - 15, botY + 34);
  ctx.stroke();

  if (opts.pinKind) {
    drawPushpin(ctx, 0, -h / 2 + 16, opts.pinKind, 0.95);
  }
  ctx.restore();
}

// Authentic 19th-century torn book page (for M. Yu. Lermontov "Княгиня Лиговская", 1836)
export function drawBookPage(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  h: number,
  angle: number,
  seed: number,
  paperImg: HTMLImageElement,
  opts: {
    runningHeader: string;
    chapterTitle: string;
    lines: Array<{ text: string; highlight?: boolean }>;
    highlightProg: number;
    pageNumber: string;
  }
) {
  drawTornSheet(
    ctx,
    cx,
    cy,
    w,
    h,
    angle,
    seed,
    "#F3E8D0",
    paperImg,
    36,
    6,
    false
  );

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);

  const left = -w / 2 + 54;
  const right = w / 2 - 54;
  const top = -h / 2 + 56;

  // Classic 19th-century running header + thin rule
  ctx.font = `400 22px ${fontEditorialSerif}, serif`;
  ctx.fillStyle = "rgba(42, 34, 24, 0.65)";
  ctx.textAlign = "center";
  ctx.fillText(opts.runningHeader, 0, top);

  ctx.strokeStyle = "rgba(42, 34, 24, 0.35)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(left + 40, top + 16);
  ctx.lineTo(right - 40, top + 16);
  ctx.stroke();

  // Chapter heading
  ctx.font = `700 32px ${fontEditorialSerif}, serif`;
  ctx.fillStyle = "#1E1710";
  ctx.fillText(opts.chapterTitle, 0, top + 64);

  // Body lines with amber marker highlight on verified quote lines
  ctx.font = `400 26px ${fontEditorialSerif}, serif`;
  ctx.textAlign = "left";
  let curY = top + 124;
  let hiIdx = 0;
  for (const ln of opts.lines) {
    if (ln.highlight) {
      const tw = ctx.measureText(ln.text).width;
      const p = clamp(opts.highlightProg * 2.4 - hiIdx * 0.32, 0, 1);
      drawHighlighter(ctx, left - 6, curY - 7, tw + 14, 34, p, "rgba(238, 190, 32, 0.56)");
      hiIdx++;
    }
    ctx.fillStyle = ln.highlight ? "#140F0A" : "rgba(38, 30, 22, 0.52)";
    ctx.fillText(ln.text, left, curY);
    curY += 42;
  }

  // Page number at bottom
  ctx.font = `400 22px ${fontEditorialSerif}, serif`;
  ctx.fillStyle = "rgba(42, 34, 24, 0.65)";
  ctx.textAlign = "center";
  ctx.fillText(`— ${opts.pageNumber} —`, 0, h / 2 - 44);
  ctx.restore();
}

// Authentic scanned Soviet department store receipt ("ТОВАРНЫЙ ЧЕК · КОВЁР ШЕРСТЯНОЙ")
export function drawSovietReceipt(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  h: number,
  angle: number,
  seed: number,
  paperImg: HTMLImageElement,
  highlightProg: number
) {
  drawTornSheet(
    ctx,
    cx,
    cy,
    w,
    h,
    angle,
    seed,
    "#EFE6D1",
    paperImg,
    36,
    5,
    true
  );

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);

  const left = -w / 2 + 48;
  const right = w / 2 - 48;
  const top = -h / 2 + 54;

  ctx.font = `700 20px ${fontTypewriter}, monospace`;
  ctx.fillStyle = "rgba(48, 38, 28, 0.78)";
  ctx.textAlign = "center";
  ctx.fillText("МИНИСТЕРСТВО ТОРГОВЛИ СССР · МОСТОРГ", 0, top);

  ctx.font = `700 42px ${fontCondensed}, sans-serif`;
  ctx.fillStyle = "#1B1611";
  ctx.fillText("ТОВАРНЫЙ ЧЕК № 0482", 0, top + 56);

  ctx.font = `400 20px ${fontTypewriter}, monospace`;
  ctx.fillStyle = "rgba(48, 38, 28, 0.72)";
  ctx.fillText("ОТДЕЛ «КОВРЫ» · ПО ОЧЕРЕДИ / ТАЛОНУ", 0, top + 92);

  // Authentic Soviet receipt table lines
  const tblTop = top + 118;
  ctx.strokeStyle = "rgba(38, 30, 22, 0.58)";
  ctx.lineWidth = 2.2;
  ctx.strokeRect(left, tblTop, right - left, 186);

  // Header divider (stop vertical column line at row 2 bottom so footer row is clean full-width!)
  ctx.beginPath();
  ctx.moveTo(left, tblTop + 44);
  ctx.lineTo(right, tblTop + 44);
  ctx.moveTo(left, tblTop + 124);
  ctx.lineTo(right, tblTop + 124);
  ctx.moveTo(right - 176, tblTop);
  ctx.lineTo(right - 176, tblTop + 124);
  ctx.stroke();

  ctx.font = `700 20px ${fontTypewriter}, monospace`;
  ctx.textAlign = "left";
  ctx.fillStyle = "#2A221A";
  ctx.fillText("НАИМЕНОВАНИЕ ТОВАРА", left + 14, tblTop + 29);
  ctx.fillText("СУММА", right - 156, tblTop + 29);

  // Highlighted item row!
  if (highlightProg > 0) {
    drawHighlighter(
      ctx,
      left + 8,
      tblTop + 84,
      right - left - 16,
      58,
      highlightProg,
      "rgba(238, 192, 34, 0.55)"
    );
  }

  ctx.font = `700 24px ${fontTypewriter}, monospace`;
  ctx.fillStyle = "#16120D";
  ctx.fillText("Ковёр шерстяной 2×3 м", left + 14, tblTop + 76);
  ctx.font = `400 18px ${fontTypewriter}, monospace`;
  ctx.fillStyle = "rgba(40, 32, 24, 0.78)";
  ctx.fillText("Арт. 184-Ш · 1-й сорт (дефицит)", left + 14, tblTop + 106);

  ctx.font = `700 22px ${fontTypewriter}, monospace`;
  ctx.fillStyle = "#16120D";
  ctx.fillText("2–3 ЗАРПЛ.", right - 164, tblTop + 91);

  ctx.font = `700 21px ${fontTypewriter}, monospace`;
  ctx.fillStyle = "#2A221A";
  ctx.fillText("ОТПЕЧАТАНО В КАССЕ · СРОК ОЖИДАНИЯ: МЕСЯЦЫ", left + 14, tblTop + 162);

  // Bottom blue wet store stamp + cashier signature
  const botY = h / 2 - 96;
  drawRoundWetSeal(
    ctx,
    left + 86,
    botY,
    62,
    "МОСТОРГ · УНИВЕРМАГ · КАССА №4 · ",
    "ОПЛАЧЕНО",
    "rgba(32, 58, 132, 0.74)",
    -0.22
  );
  drawHandSignature(ctx, right - 115, botY + 8, 1.05, 1);

  ctx.font = `400 18px ${fontTypewriter}, monospace`;
  ctx.fillStyle = "rgba(48, 38, 28, 0.65)";
  ctx.textAlign = "right";
  ctx.fillText("Кассир / Продавец", right - 20, botY + 48);

  ctx.restore();
}

export function drawRubberStamp(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  text: string,
  angle: number,
  hitFrame: number,
  f: number,
  fontSize = 80,
  color = "#C41E1E"
) {
  if (f < hitFrame - 2) return;
  const p = clamp((f - hitFrame) / 5, 0, 1);
  const scale = lerp(1.5, 1.0, easeOutCubic(p));
  const alpha = clamp((f - (hitFrame - 2)) / 3, 0, 1) * 0.94;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  ctx.globalAlpha = alpha;

  ctx.font = `700 ${fontSize}px ${fontCondensed}, sans-serif`;
  const tw = ctx.measureText(text).width;
  const bw = tw + 60;
  const bh = fontSize + 38;

  ctx.fillStyle = "rgba(246, 236, 214, 0.88)";
  ctx.fillRect(-bw / 2, -bh / 2, bw, bh);

  ctx.strokeStyle = color;
  ctx.lineWidth = 7.5;
  ctx.strokeRect(-bw / 2, -bh / 2, bw, bh);
  ctx.lineWidth = 2.8;
  ctx.strokeRect(-bw / 2 + 9, -bh / 2 + 9, bw - 18, bh - 18);

  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 0, 4);
  ctx.restore();
}

export function drawTornHeadline(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  lines: Array<{ text: string; accent?: string; size?: number }>,
  angle: number,
  seed: number,
  paperImg: HTMLImageElement,
  reveal: number,
  padX = 42,
  padY = 24,
  paperColor = "#F0E5CE"
) {
  if (reveal <= 0.001) return;
  const r = easeOutCubic(reveal);
  const scale = lerp(0.92, 1.0, r);
  const dy = lerp(22, 0, r);

  ctx.save();
  ctx.translate(cx, cy + dy);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  ctx.globalAlpha = clamp(reveal * 2.2, 0, 1);

  let maxW = 0;
  let totalH = 0;
  const metrics = lines.map((ln) => {
    const sz = ln.size ?? 82;
    ctx.font = `700 ${sz}px ${fontCondensed}, sans-serif`;
    const w = ctx.measureText(ln.text + (ln.accent ?? "")).width;
    maxW = Math.max(maxW, w);
    const lh = sz * 1.18;
    totalH += lh;
    return { ...ln, sz, lh };
  });

  drawTornSheet(
    ctx,
    0,
    0,
    maxW + padX * 2,
    totalH + padY * 2,
    0,
    seed,
    paperColor,
    paperImg,
    34,
    7
  );

  let curY = -totalH / 2;
  ctx.textBaseline = "middle";
  for (const m of metrics) {
    ctx.font = `700 ${m.sz}px ${fontCondensed}, sans-serif`;
    const cyLine = curY + m.lh / 2;
    if (m.accent) {
      const wMain = ctx.measureText(m.text).width;
      const wAcc = ctx.measureText(m.accent).width;
      const startX = -(wMain + wAcc) / 2;
      ctx.textAlign = "left";
      ctx.fillStyle = "#16120E";
      ctx.fillText(m.text, startX, cyLine);
      ctx.fillStyle = "#BD1D1D";
      ctx.fillText(m.accent, startX + wMain, cyLine);
    } else {
      ctx.textAlign = "center";
      ctx.fillStyle = "#16120E";
      ctx.fillText(m.text, 0, cyLine);
    }
    curY += m.lh;
  }
  ctx.restore();
}

export function drawHandCircle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  progress: number,
  color = "#D92626",
  width = 10
) {
  if (progress <= 0) return;
  const maxAng = Math.PI * 2.16 * easeOutCubic(progress);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.shadowColor = "rgba(180, 20, 20, 0.45)";
  ctx.shadowBlur = 10;
  ctx.beginPath();
  for (let i = 0; i <= 56; i++) {
    const ang = -Math.PI * 0.6 + (i / 56) * maxAng;
    const wob = 1 + 0.03 * Math.sin(ang * 3.2);
    const px = Math.cos(ang) * rx * wob;
    const py = Math.sin(ang) * ry * wob;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();
  ctx.restore();
}

export function buildGrainTiles(): HTMLCanvasElement[] {
  const tiles: HTMLCanvasElement[] = [];
  for (let t = 0; t < 4; t++) {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 256;
    const gctx = c.getContext("2d")!;
    const img = gctx.createImageData(256, 256);
    const rng = mulberry32(1975 + t * 997);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = (rng() - 0.5) * 64;
      img.data[i] = v > 0 ? 255 : 0;
      img.data[i + 1] = v > 0 ? 245 : 0;
      img.data[i + 2] = v > 0 ? 226 : 0;
      img.data[i + 3] = Math.min(24, Math.abs(v) * 0.55);
    }
    gctx.putImageData(img, 0, 0);
    tiles.push(c);
  }
  return tiles;
}

// Seamless Real Soviet Wool Carpet Wall Background (covering the entire giant world!)
export function drawCarpetWallBackground(
  ctx: CanvasRenderingContext2D,
  carpetTile: HTMLImageElement,
  worldBounds: { minX: number; maxX: number; minY: number; maxY: number }
) {
  const tile = 1080;
  for (let y = worldBounds.minY; y <= worldBounds.maxY; y += tile) {
    for (let x = worldBounds.minX; x <= worldBounds.maxX; x += tile) {
      ctx.drawImage(carpetTile, x, y, tile, tile);
    }
  }
}

// Warm Soviet Bedside-Lamp Chiaroscuro + 35mm Cinema Grain Post-Pass
export function applyCarpetLampPostPass(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  frame: number,
  grainTiles: HTMLCanvasElement[] | null,
  lampWarmth = 0.14
) {
  // 1. Warm bedside-lamp tungsten glow pool
  ctx.save();
  const lamp = ctx.createRadialGradient(
    width * 0.48,
    height * 0.41,
    70,
    width * 0.50,
    height * 0.45,
    height * 0.64
  );
  lamp.addColorStop(0, `rgba(255, 224, 162, ${lampWarmth})`);
  lamp.addColorStop(0.52, "rgba(255, 198, 120, 0.04)");
  lamp.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = lamp;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();

  // 2. Deep cozy burgundy-espresso perimeter vignette
  ctx.save();
  const vig = ctx.createRadialGradient(
    width * 0.5,
    height * 0.47,
    width * 0.31,
    width * 0.5,
    height * 0.50,
    height * 0.72
  );
  vig.addColorStop(0, "rgba(0, 0, 0, 0)");
  vig.addColorStop(0.62, "rgba(18, 6, 4, 0.24)");
  vig.addColorStop(1, "rgba(8, 2, 2, 0.74)");
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();

  // 3. Animated 35mm cinema film grain (15fps cadence)
  if (grainTiles && grainTiles.length > 0) {
    const tile = grainTiles[Math.floor(frame / 2) % grainTiles.length];
    const pat = ctx.createPattern(tile, "repeat");
    if (pat) {
      ctx.save();
      ctx.globalAlpha = 0.48;
      ctx.fillStyle = pat;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }
  }
}
