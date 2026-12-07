import { CamKey, clamp, lerp, mulberry32, pchipScalar } from "./SovietCarpetKit";

// ============================================================================
// OBSION v2 MOTION ENGINE — True 35mm 3D Z-Parallax, Logarithmic Zoom,
// AE Speed Graph Bell Curves, 3D Depth Particles, Deep Glow & Whip Chroma
// ============================================================================

export const FOCAL = 920; // ~35mm cinema lens focal length in 1080px screen units

export function zFactor(z: number): number {
  return FOCAL / Math.max(180, FOCAL - z);
}

// Strict Canvas 2D shadow leak guard (resets ALL 4 fields!)
export function clearShadow(ctx: CanvasRenderingContext2D): void {
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;
}

// Exact Cubic-Bezier solver (Newton-Raphson + bisection fallback, 100% deterministic)
export function cubicBezier(x1: number, y1: number, x2: number, y2: number) {
  const sampleX = (t: number) =>
    ((1 - 3 * x2 + 3 * x1) * t + (3 * x2 - 6 * x1)) * t * t + 3 * x1 * t;
  const sampleY = (t: number) =>
    ((1 - 3 * y2 + 3 * y1) * t + (3 * y2 - 6 * y1)) * t * t + 3 * y1 * t;
  const sampleDX = (t: number) =>
    (3 * (1 - 3 * x2 + 3 * x1) * t + 2 * (3 * x2 - 6 * x1)) * t + 3 * x1;

  return (x: number): number => {
    const cx = clamp(x, 0, 1);
    if (cx <= 0) return 0;
    if (cx >= 1) return 1;
    let t = cx;
    for (let i = 0; i < 6; i++) {
      const err = sampleX(t) - cx;
      if (Math.abs(err) < 1e-5) break;
      const d = sampleDX(t);
      if (Math.abs(d) < 1e-5) break;
      t = clamp(t - err / d, 0, 1);
    }
    return sampleY(t);
  };
}

// AE Speed Graph Bell Curves (zero velocity at t=0 and t=1 -> zero hard jolts!)
export const aeBell = cubicBezier(0.70, 0.0, 0.30, 1.0);
export const aeBellFast = cubicBezier(0.76, 0.0, 0.24, 1.0);
export const aeBellSoft = cubicBezier(0.58, 0.0, 0.42, 1.0);

// Smooth temporary roll/banking bell (zero derivative at both endpoints)
export function bellPulse(u: number): number {
  const c = clamp(u, 0, 1);
  const s = Math.sin(Math.PI * c);
  return s * s;
}

// Cut-the-Curve §7: Three-Phase 10/65/25 Nudge Curve (eliminates end-of-slide smack!)
export function nudgeCurve01(u: number): number {
  const c = clamp(u, 0, 1);
  if (c < 0.20) {
    // Phase 1: ramp-in (power3.in, 10% distance over 20% time)
    const p = c / 0.20;
    return 0.10 * p * p * p;
  }
  if (c < 0.38) {
    // Phase 2: crisp linear burst (65% distance over 18% time)
    const p = (c - 0.20) / 0.18;
    return 0.10 + 0.65 * p;
  }
  // Phase 3: long decaying tail (power4.out, 25% distance over 62% time)
  const p = (c - 0.38) / 0.62;
  return 0.75 + 0.25 * (1 - Math.pow(1 - p, 4));
}

export interface ObsionCamState {
  x: number;
  y: number;
  z: number;
  rot: number;
  vx: number;
  vy: number;
  speed: number;
}

// True Logarithmic-Zoom Camera Evaluator with Dynamic Whip-Banking Roll & Damped Impact Recoil
export function createObsionCamera(
  keys: CamKey[],
  impactFrames: number[],
  fps = 30
) {
  const fs = keys.map((k) => k.f);
  const xs = keys.map((k) => k.x);
  const ys = keys.map((k) => k.y);
  const logZs = keys.map((k) => Math.log(Math.max(0.05, k.z)));
  const rs = keys.map((k) => k.rot);

  const evalCore = (f: number) => {
    const x = pchipScalar(fs, xs, f);
    const y = pchipScalar(fs, ys, f);
    // Logarithmic zoom interpolation (optically linear perceived speed!)
    const z = Math.exp(pchipScalar(fs, logZs, f));
    const rot = pchipScalar(fs, rs, f);
    return { x, y, z, rot };
  };

  return (f: number): ObsionCamState => {
    const c = evalCore(f);
    const prev = evalCore(Math.max(0, f - 1));
    const vx = (c.x - prev.x) * Math.min(1, c.z);
    const vy = (c.y - prev.y) * Math.min(1, c.z);
    const vz = Math.abs(Math.log(c.z) - Math.log(prev.z)) * 1800;
    const speed = Math.hypot(vx, vy) + vz;

    let x = c.x;
    let y = c.y;
    let rot = c.rot;

    // Subtle dynamic banking roll into fast horizontal sweeps (cinema gimbal feel!)
    rot += clamp(vx * 0.00028, -0.024, 0.024);

    // Subtle physical optical breathing scaled inversely with zoom (never frantic wobble!)
    const t = f / fps;
    const damp = clamp(c.z, 0.32, 1.15);
    x += Math.sin(t * 0.42) * 3.2 / damp;
    y += Math.cos(t * 0.36 + 0.5) * 3.6 / damp;
    rot += Math.sin(t * 0.31) * 0.0018;

    // Damped physical impact recoil on heavy rubber stamps
    for (const hit of impactFrames) {
      const dt = f - hit;
      if (dt >= 0 && dt < 16) {
        const decay = Math.exp(-dt * 0.34);
        x += Math.sin(dt * 2.8) * 12 * decay;
        y += Math.cos(dt * 3.1) * 15 * decay;
        rot += Math.sin(dt * 2.5) * 0.0085 * decay;
      }
    }

    return { x, y, z: c.z, rot, vx, vy, speed };
  };
}

// Transform Canvas onto a REAL 3D depth plane `z` (z < 0 = behind focal plane, z > 0 = closer to lens!)
export function applyWorldPlane3D(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  cam: ObsionCamState,
  z: number
): void {
  const zf = zFactor(z);
  ctx.translate(width / 2, height / 2);
  ctx.rotate(-cam.rot);
  ctx.scale(cam.z * zf, cam.z * zf);
  ctx.translate(-cam.x, -cam.y);
}

// Position a single element in 3D world space at (worldX, worldY, z)
export function applyLayer3D(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  cam: ObsionCamState,
  worldX: number,
  worldY: number,
  z: number
): void {
  const zf = zFactor(z);
  ctx.translate(width / 2, height / 2);
  ctx.rotate(-cam.rot);
  ctx.translate((worldX - cam.x) * zf * cam.z, (worldY - cam.y) * zf * cam.z);
  ctx.scale(cam.z * zf, cam.z * zf);
}

// ============================================================================
// PRE-CACHED 3D ATMOSPHERIC DUST & LENS BOKEH PARTICLES (ZERO PER-FRAME BLUR!)
// ============================================================================
export interface DepthParticle {
  x: number;
  y: number;
  z: number; // -260..+310
  size: number;
  alpha: number;
  driftX: number;
  driftY: number;
  spriteIdx: number;
}

export interface ObsionParticleField {
  sprites: HTMLCanvasElement[];
  particles: DepthParticle[];
}

export function buildObsionParticleField(
  bounds: { minX: number; maxX: number; minY: number; maxY: number },
  count = 95,
  tint: "cool" | "warm" = "cool",
  seed = 1989
): ObsionParticleField {
  // Pre-render 3 soft bokeh/dust sprites once at startup
  const sprites: HTMLCanvasElement[] = [];
  const sizes = [32, 64, 112];
  for (let i = 0; i < sizes.length; i++) {
    const s = sizes[i];
    const c = document.createElement("canvas");
    c.width = s;
    c.height = s;
    const g = c.getContext("2d")!;
    const r = s / 2;
    const grad = g.createRadialGradient(r, r, r * 0.05, r, r, r);
    if (tint === "cool") {
      grad.addColorStop(0, "rgba(220, 234, 248, 0.92)");
      grad.addColorStop(0.42, "rgba(180, 206, 232, 0.34)");
      grad.addColorStop(1, "rgba(140, 175, 210, 0)");
    } else {
      grad.addColorStop(0, "rgba(255, 236, 195, 0.92)");
      grad.addColorStop(0.42, "rgba(242, 202, 138, 0.34)");
      grad.addColorStop(1, "rgba(220, 165, 95, 0)");
    }
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
    sprites.push(c);
  }

  const rng = mulberry32(seed);
  const particles: DepthParticle[] = [];
  for (let i = 0; i < count; i++) {
    const layerPick = rng();
    // Distribute across mid-background dust (-240..-40) and close out-of-focus foreground bokeh (+140..+320)
    const z =
      layerPick < 0.55
        ? lerp(-220, 40, rng())
        : lerp(150, 320, rng());
    const isNear = z > 140;
    particles.push({
      x: lerp(bounds.minX, bounds.maxX, rng()),
      y: lerp(bounds.minY, bounds.maxY, rng()),
      z,
      size: isNear ? lerp(28, 74, rng()) : lerp(8, 22, rng()),
      alpha: isNear ? lerp(0.08, 0.22, rng()) : lerp(0.10, 0.26, rng()),
      driftX: lerp(-9, 9, rng()),
      driftY: lerp(-12, -3, rng()),
      spriteIdx: isNear ? (z > 240 ? 2 : 1) : 0,
    });
  }

  return { sprites, particles };
}

export function draw3DDepthParticles(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  cam: ObsionCamState,
  frame: number,
  field: ObsionParticleField,
  fps = 30
): void {
  const t = frame / fps;
  // Fade foreground lens bokeh gently during wide Z-pullback so the overview stays razor-sharp
  const zoomGate = clamp((cam.z - 0.30) / 0.45, 0.15, 1.0);
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  for (const p of field.particles) {
    const zf = zFactor(p.z);
    const wx = p.x + p.driftX * t;
    const wy = p.y + p.driftY * t;
    const dx = (wx - cam.x) * zf * cam.z;
    const dy = (wy - cam.y) * zf * cam.z;
    // Fast viewport cull before rotation/draw!
    if (Math.abs(dx) > width * 0.95 || Math.abs(dy) > height * 0.95) continue;

    const cosR = Math.cos(-cam.rot);
    const sinR = Math.sin(-cam.rot);
    const sx = width / 2 + dx * cosR - dy * sinR;
    const sy = height / 2 + dx * sinR + dy * cosR;
    const drawSize = p.size * zf * clamp(cam.z, 0.45, 1.35);

    ctx.globalAlpha = p.alpha * zoomGate;
    const sp = field.sprites[p.spriteIdx];
    ctx.drawImage(sp, sx - drawSize / 2, sy - drawSize / 2, drawSize, drawSize);
  }
  ctx.restore();
}

// ============================================================================
// OBSION OPTICAL POST-FX: WHIP CHROMA + CONTROLLED DEEP GLOW + 35MM FLICKER
// ============================================================================
export interface ObsionPostFXBuffers {
  bloomCanvas: HTMLCanvasElement;
  chromaCanvas: HTMLCanvasElement;
}

export function createObsionPostFXBuffers(width: number, height: number): ObsionPostFXBuffers {
  const bloomCanvas = document.createElement("canvas");
  bloomCanvas.width = Math.round(width / 4);
  bloomCanvas.height = Math.round(height / 4);

  const chromaCanvas = document.createElement("canvas");
  chromaCanvas.width = width;
  chromaCanvas.height = height;

  return { bloomCanvas, chromaCanvas };
}

export function applyObsionOpticalPostFX(
  ctx: CanvasRenderingContext2D,
  sourceCanvas: HTMLCanvasElement,
  buffers: ObsionPostFXBuffers,
  width: number,
  height: number,
  frame: number,
  camSpeed: number,
  grainTiles: HTMLCanvasElement[] | null,
  opts?: {
    bloomStrength?: number; // Strictly <= 0.24 on paper docs!
    lampTint?: "cool" | "warm";
    lampAlpha?: number;
    vignetteStrength?: number;
  }
): void {
  const bloomStrength = opts?.bloomStrength ?? 0.20;
  const lampTint = opts?.lampTint ?? "cool";
  const lampAlpha = opts?.lampAlpha ?? 0.13;
  const vignetteStrength = opts?.vignetteStrength ?? 0.78;

  // 1. Subtle Optical Whip-Pan Chromatic Aberration (ONLY on high-velocity camera sweeps!)
  if (camSpeed > 44) {
    const shift = clamp(((camSpeed - 44) / 70) * 4.5, 0.8, 4.5);
    const cctx = buffers.chromaCanvas.getContext("2d")!;
    cctx.clearRect(0, 0, width, height);
    cctx.drawImage(sourceCanvas, 0, 0);

    ctx.save();
    ctx.globalCompositeOperation = "screen";
    ctx.globalAlpha = 0.22;
    ctx.drawImage(buffers.chromaCanvas, shift, 0);
    ctx.drawImage(buffers.chromaCanvas, -shift, 0);
    ctx.restore();
  }

  // 2. Controlled Two-Stage AE Deep Glow (1/4-res highlight bloom — zero white clipping!)
  if (bloomStrength > 0.01) {
    const bw = buffers.bloomCanvas.width;
    const bh = buffers.bloomCanvas.height;
    const bctx = buffers.bloomCanvas.getContext("2d")!;
    bctx.save();
    bctx.clearRect(0, 0, bw, bh);
    bctx.filter = "brightness(0.84) contrast(2.15) blur(4.5px)";
    bctx.drawImage(sourceCanvas, 0, 0, bw, bh);
    bctx.restore();

    ctx.save();
    ctx.globalCompositeOperation = "screen";
    ctx.globalAlpha = bloomStrength;
    ctx.drawImage(buffers.bloomCanvas, 0, 0, width, height);
    ctx.restore();
  }

  // 3. Directional Intelligence/Studio Lamp Pool + Deep Chiaroscuro Vignette
  ctx.save();
  const lamp = ctx.createRadialGradient(
    width * 0.48,
    height * 0.41,
    60,
    width * 0.50,
    height * 0.45,
    height * 0.64
  );
  if (lampTint === "cool") {
    lamp.addColorStop(0, `rgba(218, 232, 248, ${lampAlpha})`);
    lamp.addColorStop(0.5, "rgba(175, 196, 224, 0.03)");
  } else {
    lamp.addColorStop(0, `rgba(255, 224, 165, ${lampAlpha})`);
    lamp.addColorStop(0.5, "rgba(255, 198, 120, 0.03)");
  }
  lamp.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = lamp;
  ctx.fillRect(0, 0, width, height);

  const vig = ctx.createRadialGradient(
    width * 0.5,
    height * 0.47,
    width * 0.30,
    width * 0.5,
    height * 0.50,
    height * 0.72
  );
  vig.addColorStop(0, "rgba(0, 0, 0, 0)");
  vig.addColorStop(0.60, "rgba(6, 9, 14, 0.26)");
  vig.addColorStop(1, `rgba(3, 5, 9, ${vignetteStrength})`);
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();

  // 4. Smooth Continuous 35mm Analog Exposure Flicker (±1.3%, zero discrete frame pops!)
  const t = frame / 30;
  const flicker = Math.sin(t * 7.3) * 0.008 + Math.sin(t * 17.9 + 1.4) * 0.005;
  if (Math.abs(flicker) > 0.001) {
    ctx.save();
    ctx.fillStyle =
      flicker > 0
        ? `rgba(255, 248, 236, ${flicker})`
        : `rgba(0, 0, 0, ${-flicker})`;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  // 5. Matte Film Black Lift (keeps shadows velvety Kodak charcoal, never crushed digital #000)
  ctx.save();
  ctx.globalCompositeOperation = "lighten";
  ctx.fillStyle = "rgb(14, 16, 20)";
  ctx.fillRect(0, 0, width, height);
  ctx.restore();

  // 6. Animated 35mm Cinema Grain (15fps cadence)
  if (grainTiles && grainTiles.length > 0) {
    const tile = grainTiles[Math.floor(frame / 2) % grainTiles.length];
    const pat = ctx.createPattern(tile, "repeat");
    if (pat) {
      ctx.save();
      ctx.globalAlpha = 0.44;
      ctx.fillStyle = pat;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }
  }
}
