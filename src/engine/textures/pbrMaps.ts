import * as THREE from 'three';
import { clamp01, makeRng, tileFbm } from '../core/rng';

export interface PbrTextureSet {
  map: THREE.CanvasTexture;
  bumpMap?: THREE.CanvasTexture;
  normalMap?: THREE.CanvasTexture;
  roughnessMap?: THREE.CanvasTexture;
}

const cache = new Map<string, PbrTextureSet | THREE.CanvasTexture>();
const sharedTextures = new Set<THREE.Texture>();
let maxAnisotropy = 4;

export function configureTextureAnisotropy(renderer: THREE.WebGLRenderer): void {
  maxAnisotropy = Math.min(8, Math.max(1, renderer.capabilities.getMaxAnisotropy()));
}

export function getSharedTextureSet(): Set<unknown> {
  return sharedTextures;
}

function makeCanvas(w: number, h = w): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return { canvas, ctx };
}

function finishTex(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1,
  wrap: THREE.Wrapping = THREE.RepeatWrapping,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = wrap;
  tex.wrapT = wrap;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  sharedTextures.add(tex);
  return tex;
}

/** Convert a scalar grayscale height canvas into a tileable tangent-space normal map. */
function heightToNormalCanvas(heightCanvas: HTMLCanvasElement, strength = 2.4): HTMLCanvasElement {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d')!;
  const src = srcCtx.getImageData(0, 0, w, h).data;
  const { canvas, ctx } = makeCanvas(w, h);
  const out = ctx.createImageData(w, h);
  const dst = out.data;

  const sample = (x: number, y: number) => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1;
      const invLen = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz);

      const i = (y * w + x) * 4;
      dst[i] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      dst[i + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      dst[i + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      dst[i + 3] = 255;
    }
  }
  ctx.putImageData(out, 0, 0);
  return canvas;
}

function shiftHex(hex: string, lightnessDelta: number, satDelta = 0, hueDelta = 0): string {
  const c = new THREE.Color(hex);
  // Convert to sRGB before HSL math so dark hair/wood/stone shifts perceptually instead of washing out to grey
  const srgb = { r: 0, g: 0, b: 0 };
  c.getRGB(srgb, THREE.SRGBColorSpace);
  const { r: sr, g: sg, b: sb } = srgb;
  const max = Math.max(sr, sg, sb);
  const min = Math.min(sr, sg, sb);
  let h = 0;
  let s = 0;
  const l = (max + min) * 0.5;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === sr) h = (sg - sb) / d + (sg < sb ? 6 : 0);
    else if (max === sg) h = (sb - sr) / d + 2;
    else h = (sr - sg) / d + 4;
    h /= 6;
  }
  const nh = (h + hueDelta + 1) % 1;
  const ns = clamp01(s + satDelta);
  const nl = clamp01(l + lightnessDelta * (0.35 + 0.65 * Math.sqrt(Math.max(0.02, l))));
  const hue2rgb = (p: number, q: number, t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  let or = nl;
  let og = nl;
  let ob = nl;
  if (ns !== 0) {
    const q = nl < 0.5 ? nl * (1 + ns) : nl + ns - nl * ns;
    const p = 2 * nl - q;
    or = hue2rgb(p, q, nh + 1 / 3);
    og = hue2rgb(p, q, nh);
    ob = hue2rgb(p, q, nh - 1 / 3);
  }
  const toHex = (v: number) => Math.round(clamp01(v) * 255).toString(16).padStart(2, '0');
  return `#${toHex(or)}${toHex(og)}${toHex(ob)}`;
}

/**
 * Multi-layered procedural hair strand PBR set.
 * - 'alongU': strands run horizontally (root at u=0, tip at u=1) for TubeGeometry locks.
 * - 'alongV': strands run vertically (top at v=1, bottom at v=0) for scalp caps and hats.
 */
export function getHairStrandMaps(baseHex: string, axis: 'alongU' | 'alongV'): PbrTextureSet {
  const key = `hair:${baseHex}:${axis}`;
  const hit = cache.get(key) as PbrTextureSet | undefined;
  if (hit) return hit;

  const S = 512;
  const rng = makeRng(4207 + (axis === 'alongU' ? 0 : 91));
  const albedo = makeCanvas(S);
  const height = makeCanvas(S);
  const rough = makeCanvas(S);

  const rootCol = shiftHex(baseHex, -0.22, 0.06, -0.01);
  const midCol = baseHex;
  const sheenCol = shiftHex(baseHex, 0.14, 0.02, 0.015);
  const tipCol = shiftHex(baseHex, -0.08, 0.03, 0.005);

  const drawVertical = (ctx: CanvasRenderingContext2D, hCtx: CanvasRenderingContext2D, rCtx: CanvasRenderingContext2D) => {
    // Base root-to-tip tonal gradient with deeper roots for volumetric scalp grounding
    const bg = ctx.createLinearGradient(0, 0, 0, S);
    bg.addColorStop(0, rootCol);
    bg.addColorStop(0.24, midCol);
    bg.addColorStop(0.5, sheenCol);
    bg.addColorStop(0.8, midCol);
    bg.addColorStop(1, tipCol);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, S, S);

    hCtx.fillStyle = '#747474';
    hCtx.fillRect(0, 0, S, S);

    // Base roughness with silky lower-roughness anisotropic band
    const rg = rCtx.createLinearGradient(0, 0, 0, S);
    rg.addColorStop(0, '#c0c0c0');
    rg.addColorStop(0.42, '#7c7c7c');
    rg.addColorStop(0.62, '#a4a4a4');
    rg.addColorStop(1, '#b8b8b8');
    rCtx.fillStyle = rg;
    rCtx.fillRect(0, 0, S, S);

    // Soft clumped shadow grooves separating natural sub-locks
    for (let i = 0; i < 42; i++) {
      const x = (i / 42) * S + (rng() - 0.5) * 9;
      const w = 4 + rng() * 8;
      const dark = rng() < 0.58;
      ctx.fillStyle = dark ? 'rgba(6,3,2,0.13)' : 'rgba(255,240,218,0.04)';
      ctx.fillRect(x, 0, w, S);
      hCtx.fillStyle = dark ? 'rgba(68,68,68,0.26)' : 'rgba(182,182,182,0.22)';
      hCtx.fillRect(x, 0, w, S);
    }

    // Fine individual hair fibers with smooth organic wave
    const strandCount = 520;
    for (let i = 0; i < strandCount; i++) {
      const x0 = rng() * S;
      const amp = (rng() - 0.5) * 7;
      const freq = 0.9 + rng() * 1.3;
      const phase = rng() * Math.PI * 2;
      const width = 0.65 + rng() * 1.65;
      const tone = rng();

      let strokeCol: string;
      let hVal: number;
      let rVal: number;
      if (tone < 0.36) {
        strokeCol = shiftHex(baseHex, -0.22 - rng() * 0.1, 0.04, -0.008);
        hVal = 42 + rng() * 44;
        rVal = 175 + rng() * 35;
      } else if (tone < 0.78) {
        strokeCol = shiftHex(baseHex, (rng() - 0.45) * 0.14, 0.01, (rng() - 0.5) * 0.012);
        hVal = 118 + rng() * 62;
        rVal = 120 + rng() * 42;
      } else {
        strokeCol = shiftHex(baseHex, 0.16 + rng() * 0.14, -0.02, 0.018);
        hVal = 192 + rng() * 52;
        rVal = 84 + rng() * 32;
      }

      const drawCurve = (target: CanvasRenderingContext2D, color: string, alpha: number, lw: number) => {
        target.strokeStyle = color;
        target.globalAlpha = alpha;
        target.lineWidth = lw;
        target.beginPath();
        for (let step = 0; step <= 8; step++) {
          const t = step / 8;
          const px = x0 + Math.sin(t * Math.PI * 2 * freq + phase) * amp;
          const py = t * S;
          if (step === 0) target.moveTo(px, py);
          else target.lineTo(px, py);
        }
        target.stroke();
      };

      drawCurve(ctx, strokeCol, 0.32 + rng() * 0.42, width);
      const hv = Math.round(hVal);
      drawCurve(hCtx, `rgb(${hv},${hv},${hv})`, 0.5 + rng() * 0.32, width * 1.1);
      const rv = Math.round(rVal);
      drawCurve(rCtx, `rgb(${rv},${rv},${rv})`, 0.42, width);
    }

    ctx.globalAlpha = 1;
    hCtx.globalAlpha = 1;
    rCtx.globalAlpha = 1;

    // Gentle glossy angel-ring highlight shimmer positioned smoothly over upper crown
    const band = ctx.createLinearGradient(0, S * 0.14, 0, S * 0.44);
    band.addColorStop(0, 'rgba(255,244,226,0)');
    band.addColorStop(0.5, 'rgba(255,244,226,0.06)');
    band.addColorStop(1, 'rgba(255,244,226,0)');
    ctx.fillStyle = band;
    ctx.fillRect(0, S * 0.14, S, S * 0.3);

    // Subtle root AO & tip darkening
    const ao = ctx.createLinearGradient(0, 0, 0, S);
    ao.addColorStop(0, 'rgba(0,0,0,0.32)');
    ao.addColorStop(0.18, 'rgba(0,0,0,0)');
    ao.addColorStop(0.84, 'rgba(0,0,0,0)');
    ao.addColorStop(1, 'rgba(0,0,0,0.18)');
    ctx.fillStyle = ao;
    ctx.fillRect(0, 0, S, S);
  };

  if (axis === 'alongU') {
    for (const c of [albedo.ctx, height.ctx, rough.ctx]) {
      c.save();
      c.translate(S, 0);
      c.rotate(Math.PI / 2);
    }
    drawVertical(albedo.ctx, height.ctx, rough.ctx);
    for (const c of [albedo.ctx, height.ctx, rough.ctx]) c.restore();
  } else {
    drawVertical(albedo.ctx, height.ctx, rough.ctx);
  }

  const normalCanvas = heightToNormalCanvas(height.canvas, 1.25);
  const res: PbrTextureSet = {
    map: finishTex(albedo.canvas, true, axis === 'alongU' ? 1 : 2, axis === 'alongU' ? 2 : 1),
    normalMap: finishTex(normalCanvas, false, axis === 'alongU' ? 1 : 2, axis === 'alongU' ? 2 : 1),
    roughnessMap: finishTex(rough.canvas, false, axis === 'alongU' ? 1 : 2, axis === 'alongU' ? 2 : 1),
  };
  cache.set(key, res);
  return res;
}

export type FabricKind =
  | 'weave'
  | 'knit'
  | 'leather'
  | 'wool'
  | 'denim'
  | 'silk'
  | 'metal'
  | 'batik'
  | 'brocade'
  | 'vinyl'
  | 'plaid';

export function getFabricMaps(
  kind: FabricKind,
  primary: string,
  accent = '#e6dfd3',
  repeat = 2,
): PbrTextureSet {
  const key = `fab:${kind}:${primary}:${accent}:${repeat}`;
  const hit = cache.get(key) as PbrTextureSet | undefined;
  if (hit) return hit;

  const S = 256;
  const rng = makeRng(1103 + kind.length * 37);
  const a = makeCanvas(S);
  const h = makeCanvas(S);
  const ctx = a.ctx;
  const hCtx = h.ctx;

  ctx.fillStyle = primary;
  ctx.fillRect(0, 0, S, S);
  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, S, S);

  if (kind === 'knit') {
    const step = 8;
    for (let x = 0; x < S; x += step) {
      const dark = shiftHex(primary, -0.11);
      const light = shiftHex(primary, 0.08);
      const g = ctx.createLinearGradient(x, 0, x + step, 0);
      g.addColorStop(0, dark);
      g.addColorStop(0.5, light);
      g.addColorStop(1, dark);
      ctx.fillStyle = g;
      ctx.fillRect(x, 0, step, S);

      const hg = hCtx.createLinearGradient(x, 0, x + step, 0);
      hg.addColorStop(0, '#303030');
      hg.addColorStop(0.5, '#e8e8e8');
      hg.addColorStop(1, '#303030');
      hCtx.fillStyle = hg;
      hCtx.fillRect(x, 0, step, S);

      // Knit V-stitches
      ctx.strokeStyle = 'rgba(0,0,0,0.16)';
      ctx.lineWidth = 1;
      for (let y = 0; y < S; y += 6) {
        ctx.beginPath();
        ctx.moveTo(x + 1, y);
        ctx.lineTo(x + step / 2, y + 4);
        ctx.lineTo(x + step - 1, y);
        ctx.stroke();
      }
    }
  } else if (kind === 'leather') {
    const img = ctx.getImageData(0, 0, S, S);
    const himg = hCtx.createImageData(S, S);
    const c = new THREE.Color(primary);
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const n = tileFbm(x / S, y / S, 16, 4, 71);
        const grain = 0.86 + n * 0.28;
        const i = (y * S + x) * 4;
        img.data[i] = Math.min(255, c.r * 255 * grain);
        img.data[i + 1] = Math.min(255, c.g * 255 * grain);
        img.data[i + 2] = Math.min(255, c.b * 255 * grain);
        img.data[i + 3] = 255;
        const hv = Math.round(n * 255);
        himg.data[i] = himg.data[i + 1] = himg.data[i + 2] = hv;
        himg.data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    hCtx.putImageData(himg, 0, 0);
  } else if (kind === 'denim') {
    ctx.strokeStyle = shiftHex(primary, 0.14, -0.1);
    hCtx.strokeStyle = '#c8c8c8';
    ctx.lineWidth = 1.4;
    hCtx.lineWidth = 1.2;
    ctx.globalAlpha = 0.24;
    hCtx.globalAlpha = 0.5;
    for (let i = -S; i < S * 2; i += 4) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + S, S);
      ctx.stroke();
      hCtx.beginPath();
      hCtx.moveTo(i, 0);
      hCtx.lineTo(i + S, S);
      hCtx.stroke();
    }
    ctx.globalAlpha = 1;
    hCtx.globalAlpha = 1;
  } else if (kind === 'metal') {
    const c = new THREE.Color(primary);
    for (let y = 0; y < S; y++) {
      const n = 0.88 + rng() * 0.22;
      ctx.fillStyle = `rgb(${Math.min(255, c.r * 255 * n)},${Math.min(255, c.g * 255 * n)},${Math.min(255, c.b * 255 * n)})`;
      ctx.fillRect(0, y, S, 1);
      const hv = Math.round(100 + rng() * 70);
      hCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
      hCtx.fillRect(0, y, S, 1);
    }
  } else if (kind === 'batik') {
    // Refined kawung & parang-inspired geometric Indonesian textile motif
    ctx.fillStyle = primary;
    ctx.fillRect(0, 0, S, S);
    const cell = 64;
    const warmGold = accent;
    const cream = shiftHex(accent, 0.26, -0.2);
    const deep = shiftHex(primary, -0.18);

    // Subtle woven base
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    for (let i = 0; i < S; i += 4) ctx.fillRect(i, 0, 1, S);

    // Diagonal decorative bands
    ctx.strokeStyle = deep;
    ctx.lineWidth = 4;
    for (let y = 0; y < S; y += cell) {
      for (let x = 0; x < S; x += cell) {
        const cx = x + cell / 2;
        const cy = y + cell / 2;
        // Outer diamond lattice
        ctx.strokeStyle = warmGold;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(cx, y + 3);
        ctx.lineTo(x + cell - 3, cy);
        ctx.lineTo(cx, y + cell - 3);
        ctx.lineTo(x + 3, cy);
        ctx.closePath();
        ctx.stroke();

        // Four kawung petals
        for (let k = 0; k < 4; k++) {
          const ang = (k * Math.PI) / 2 + Math.PI / 4;
          const px = cx + Math.cos(ang) * 14;
          const py = cy + Math.sin(ang) * 14;
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(ang);
          ctx.fillStyle = deep;
          ctx.beginPath();
          ctx.ellipse(0, 0, 12, 7.5, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = cream;
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.fillStyle = warmGold;
          ctx.beginPath();
          ctx.arc(4, 0, 2.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        // Center rosette & cecek dots
        ctx.fillStyle = cream;
        ctx.beginPath();
        ctx.arc(cx, cy, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = warmGold;
        ctx.beginPath();
        ctx.arc(cx, cy, 1.8, 0, Math.PI * 2);
        ctx.fill();

        for (let k = 0; k < 4; k++) {
          const ang = (k * Math.PI) / 2;
          ctx.fillStyle = warmGold;
          ctx.beginPath();
          ctx.arc(cx + Math.cos(ang) * 20, cy + Math.sin(ang) * 20, 2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    // Fine cotton bump
    for (let i = 0; i < S; i += 4) {
      hCtx.fillStyle = i % 8 === 0 ? '#989898' : '#6c6c6c';
      hCtx.fillRect(0, i, S, 2);
      hCtx.fillRect(i, 0, 2, S);
    }
  } else if (kind === 'silk') {
    // Pure smooth satin-chiffon weave with ultra-subtle diagonal luster (no circle pattern)
    const light = shiftHex(primary, 0.08, -0.02);
    const dark = shiftHex(primary, -0.07, 0.02);
    const grad = ctx.createLinearGradient(0, 0, S, S);
    grad.addColorStop(0, primary);
    grad.addColorStop(0.35, light);
    grad.addColorStop(0.7, dark);
    grad.addColorStop(1, primary);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, S, S);
    ctx.strokeStyle = 'rgba(255,255,255,0.04)';
    ctx.lineWidth = 1;
    for (let i = -S; i < S * 2; i += 4) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + S, S);
      ctx.stroke();
    }
    hCtx.fillStyle = '#808080';
    hCtx.fillRect(0, 0, S, S);
    for (let y = 0; y < S; y += 2) {
      hCtx.fillStyle = y % 4 === 0 ? '#8a8a8a' : '#767676';
      hCtx.fillRect(0, y, S, 1);
    }
  } else if (kind === 'brocade') {
    const sheen = shiftHex(primary, 0.14);
    ctx.strokeStyle = sheen;
    ctx.lineWidth = 1.5;
    for (let y = 0; y < S; y += 32) {
      for (let x = 0; x < S; x += 32) {
        ctx.beginPath();
        ctx.arc(x + 16, y + 16, 12, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = accent;
        ctx.globalAlpha = 0.28;
        ctx.beginPath();
        ctx.arc(x + 16, y + 16, 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
  } else if (kind === 'plaid') {
    ctx.fillStyle = accent;
    ctx.globalAlpha = 0.55;
    for (let i = 0; i < S; i += 48) {
      ctx.fillRect(i, 0, 14, S);
      ctx.fillRect(0, i, S, 14);
    }
    ctx.fillStyle = shiftHex(primary, -0.2);
    ctx.globalAlpha = 0.5;
    for (let i = 24; i < S; i += 48) {
      ctx.fillRect(i, 0, 4, S);
      ctx.fillRect(0, i, S, 4);
    }
    ctx.globalAlpha = 1;
  } else if (kind === 'wool' || kind === 'weave') {
    const step = kind === 'wool' ? 6 : 4;
    for (let y = 0; y < S; y += step) {
      for (let x = 0; x < S; x += step) {
        const alt = ((x + y) / step) % 2 === 0;
        const jitter = (rng() - 0.5) * 0.06;
        ctx.fillStyle = shiftHex(primary, (alt ? 0.035 : -0.04) + jitter);
        ctx.fillRect(x, y, step, step);
        const hv = alt ? 155 : 98;
        hCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
        hCtx.fillRect(x, y, step, step);
      }
    }
  }

  // Soft thread micro-noise
  if (kind !== 'vinyl' && kind !== 'metal') {
    ctx.fillStyle = 'rgba(255,255,255,0.03)';
    for (let i = 0; i < 600; i++) {
      ctx.fillRect(rng() * S, rng() * S, 2, 2);
    }
  }

  const res: PbrTextureSet = {
    map: finishTex(a.canvas, true, repeat, repeat),
    bumpMap: finishTex(h.canvas, false, repeat, repeat),
  };
  cache.set(key, res);
  return res;
}

export function getSkinGrainBump(): THREE.CanvasTexture {
  const key = 'skin:grain';
  const hit = cache.get(key) as THREE.CanvasTexture | undefined;
  if (hit) return hit;
  const S = 128;
  const { canvas, ctx } = makeCanvas(S);
  const img = ctx.createImageData(S, S);
  const rng = makeRng(881);
  for (let i = 0; i < S * S; i++) {
    const v = Math.round(118 + rng() * 24);
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = finishTex(canvas, false, 4, 4);
  cache.set(key, tex);
  return tex;
}

export type GroundTheme = 'town' | 'basalt' | 'flagstone' | 'meadow';

export function getStoneCobbleMaps(theme: GroundTheme, repeat = 18): PbrTextureSet {
  const key = `cobble:${theme}:${repeat}`;
  const hit = cache.get(key) as PbrTextureSet | undefined;
  if (hit) return hit;

  const S = 512;
  const rng = makeRng(theme === 'town' ? 301 : theme === 'basalt' ? 507 : theme === 'flagstone' ? 709 : 911);
  const a = makeCanvas(S);
  const h = makeCanvas(S);
  const r = makeCanvas(S);

  const palettes: Record<GroundTheme, { gap: string; dark: string; light: string; rows: number; radius: number }> = {
    town: { gap: '#1c1816', dark: '#4a433d', light: '#7b7064', rows: 10, radius: 0.24 },
    basalt: { gap: '#0e0c0d', dark: '#231f21', light: '#433a39', rows: 11, radius: 0.2 },
    flagstone: { gap: '#212326', dark: '#54575a', light: '#82807a', rows: 6, radius: 0.1 },
    meadow: { gap: '#2b3620', dark: '#595348', light: '#857c6c', rows: 8, radius: 0.28 },
  };
  const pal = palettes[theme];

  a.ctx.fillStyle = pal.gap;
  a.ctx.fillRect(0, 0, S, S);
  h.ctx.fillStyle = '#141414';
  h.ctx.fillRect(0, 0, S, S);
  r.ctx.fillStyle = '#f0f0f0';
  r.ctx.fillRect(0, 0, S, S);

  const cDark = new THREE.Color(pal.dark);
  const cLight = new THREE.Color(pal.light);
  const cTmp = new THREE.Color();
  const rh = S / pal.rows;

  const drawSett = (x: number, y: number, w: number, hh: number, col: THREE.Color, bevelH: number) => {
    const pad = 3.5;
    const rad = Math.min(w, hh) * pal.radius;
    const grd = a.ctx.createLinearGradient(x, y, x, y + hh);
    grd.addColorStop(0, '#' + col.clone().multiplyScalar(1.14).getHexString());
    grd.addColorStop(1, '#' + col.clone().multiplyScalar(0.84).getHexString());
    a.ctx.fillStyle = grd;
    a.ctx.beginPath();
    a.ctx.roundRect(x + pad, y + pad, w - pad * 2, hh - pad * 2, rad);
    a.ctx.fill();

    // Subtle stone speckle
    a.ctx.fillStyle = 'rgba(0,0,0,0.08)';
    for (let k = 0; k < 5; k++) {
      a.ctx.fillRect(x + pad + rng() * (w - pad * 2), y + pad + rng() * (hh - pad * 2), 3, 2);
    }

    const hGrd = h.ctx.createLinearGradient(x, y, x, y + hh);
    const topV = Math.round(bevelH * 235);
    const botV = Math.round(bevelH * 165);
    hGrd.addColorStop(0, `rgb(${topV},${topV},${topV})`);
    hGrd.addColorStop(1, `rgb(${botV},${botV},${botV})`);
    h.ctx.fillStyle = hGrd;
    h.ctx.beginPath();
    h.ctx.roundRect(x + pad, y + pad, w - pad * 2, hh - pad * 2, rad);
    h.ctx.fill();

    const rv = Math.round(135 + rng() * 65);
    r.ctx.fillStyle = `rgb(${rv},${rv},${rv})`;
    r.ctx.beginPath();
    r.ctx.roundRect(x + pad, y + pad, w - pad * 2, hh - pad * 2, rad);
    r.ctx.fill();
  };

  for (let row = 0; row < pal.rows; row++) {
    let x = -rng() * rh * 1.1;
    while (x < S) {
      const w = rh * (theme === 'flagstone' ? 1.15 + rng() * 0.95 : 0.95 + rng() * 0.85);
      cTmp.copy(cDark).lerp(cLight, rng());
      // Occasional warm/cool mineral tint
      cTmp.offsetHSL((rng() - 0.5) * 0.03, (rng() - 0.5) * 0.05, (rng() - 0.5) * 0.04);
      const bh = 0.72 + rng() * 0.28;
      drawSett(x, row * rh, w, rh, cTmp, bh);
      if (x + w > S) drawSett(x - S, row * rh, w, rh, cTmp, bh);
      if (x < 0) drawSett(x + S, row * rh, w, rh, cTmp, bh);
      x += w;
    }
  }

  const normalCanvas = heightToNormalCanvas(h.canvas, 2.8);
  const res: PbrTextureSet = {
    map: finishTex(a.canvas, true, repeat, repeat),
    normalMap: finishTex(normalCanvas, false, repeat, repeat),
    roughnessMap: finishTex(r.canvas, false, repeat, repeat),
  };
  cache.set(key, res);
  return res;
}

export type WallKind = 'plaster' | 'stone' | 'brick' | 'timber';

export function getWallMaps(kind: WallKind, color: string, dark: string, rx = 1, ry = 1): PbrTextureSet {
  const key = `wall:${kind}:${color}:${dark}:${rx}:${ry}`;
  const hit = cache.get(key) as PbrTextureSet | undefined;
  if (hit) return hit;

  const S = 256;
  const rng = makeRng(kind.charCodeAt(0) * 97 + color.charCodeAt(1) * 13);
  const a = makeCanvas(S);
  const h = makeCanvas(S);

  if (kind === 'plaster') {
    const c1 = new THREE.Color(dark);
    const c2 = new THREE.Color(color);
    const img = a.ctx.createImageData(S, S);
    const himg = h.ctx.createImageData(S, S);
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const n = tileFbm(x / S, y / S, 8, 4, 29);
        // Subtle vertical weathering near bottom
        const wear = clamp01(1 - (y / S) * 0.22);
        const t = clamp01(n * 0.85 + 0.1) * wear;
        const i = (y * S + x) * 4;
        img.data[i] = Math.round((c1.r + (c2.r - c1.r) * t) * 255);
        img.data[i + 1] = Math.round((c1.g + (c2.g - c1.g) * t) * 255);
        img.data[i + 2] = Math.round((c1.b + (c2.b - c1.b) * t) * 255);
        img.data[i + 3] = 255;
        const hv = Math.round(n * 200 + 30);
        himg.data[i] = himg.data[i + 1] = himg.data[i + 2] = hv;
        himg.data[i + 3] = 255;
      }
    }
    a.ctx.putImageData(img, 0, 0);
    h.ctx.putImageData(himg, 0, 0);
  } else if (kind === 'brick' || kind === 'stone') {
    const rows = kind === 'brick' ? 12 : 8;
    const rh = S / rows;
    a.ctx.fillStyle = shiftHex(dark, -0.14);
    a.ctx.fillRect(0, 0, S, S);
    h.ctx.fillStyle = '#202020';
    h.ctx.fillRect(0, 0, S, S);
    const cA = new THREE.Color(dark);
    const cB = new THREE.Color(color);
    for (let row = 0; row < rows; row++) {
      let x = row % 2 === 0 ? 0 : -rh * (kind === 'brick' ? 1.1 : 0.8);
      while (x < S) {
        const w = kind === 'brick' ? rh * 2.2 : rh * (1.2 + rng() * 1.1);
        const col = cA.clone().lerp(cB, rng());
        const draw = (ox: number) => {
          a.ctx.fillStyle = '#' + col.getHexString();
          a.ctx.beginPath();
          a.ctx.roundRect(ox + 2, row * rh + 2, w - 4, rh - 4, kind === 'brick' ? 2 : 5);
          a.ctx.fill();
          const hv = Math.round(155 + rng() * 85);
          h.ctx.fillStyle = `rgb(${hv},${hv},${hv})`;
          h.ctx.beginPath();
          h.ctx.roundRect(ox + 2, row * rh + 2, w - 4, rh - 4, kind === 'brick' ? 2 : 5);
          h.ctx.fill();
        };
        draw(x);
        if (x + w > S) draw(x - S);
        if (x < 0) draw(x + S);
        x += w;
      }
    }
  } else {
    // Timber wood grain
    const c = new THREE.Color(color);
    const planks = 6;
    const ph = S / planks;
    for (let p = 0; p < planks; p++) {
      const tint = 0.88 + rng() * 0.24;
      a.ctx.fillStyle = `rgb(${Math.min(255, c.r * 255 * tint)},${Math.min(255, c.g * 255 * tint)},${Math.min(255, c.b * 255 * tint)})`;
      a.ctx.fillRect(0, p * ph, S, ph - 2);
      a.ctx.fillStyle = dark;
      a.ctx.fillRect(0, (p + 1) * ph - 2, S, 2);
      h.ctx.fillStyle = '#c8c8c8';
      h.ctx.fillRect(0, p * ph, S, ph - 2);
      h.ctx.fillStyle = '#242424';
      h.ctx.fillRect(0, (p + 1) * ph - 2, S, 2);
      a.ctx.strokeStyle = 'rgba(0,0,0,0.12)';
      for (let g = 0; g < 8; g++) {
        const gy = p * ph + rng() * (ph - 4);
        a.ctx.beginPath();
        a.ctx.moveTo(0, gy);
        a.ctx.lineTo(S, gy + (rng() - 0.5) * 4);
        a.ctx.stroke();
      }
    }
  }

  const res: PbrTextureSet = {
    map: finishTex(a.canvas, true, rx, ry),
    bumpMap: finishTex(h.canvas, false, rx, ry),
  };
  cache.set(key, res);
  return res;
}

export function getRoofMaps(color: string, dark: string, rx = 3, ry = 3): PbrTextureSet {
  const key = `roof:${color}:${dark}:${rx}:${ry}`;
  const hit = cache.get(key) as PbrTextureSet | undefined;
  if (hit) return hit;

  const S = 256;
  const rng = makeRng(613);
  const a = makeCanvas(S);
  const h = makeCanvas(S);
  const rows = 10;
  const cols = 12;
  const rh = S / rows;
  const cw = S / cols;
  const cA = new THREE.Color(dark);
  const cB = new THREE.Color(color);

  a.ctx.fillStyle = dark;
  a.ctx.fillRect(0, 0, S, S);
  h.ctx.fillStyle = '#282828';
  h.ctx.fillRect(0, 0, S, S);

  for (let row = 0; row < rows; row++) {
    const off = (row % 2) * (cw * 0.5);
    for (let col = -1; col <= cols; col++) {
      const x = col * cw + off;
      const y = row * rh;
      const c = cA.clone().lerp(cB, rng());
      const grd = a.ctx.createLinearGradient(x, y, x, y + rh);
      grd.addColorStop(0, '#' + c.clone().multiplyScalar(0.82).getHexString());
      grd.addColorStop(0.75, '#' + c.clone().multiplyScalar(1.12).getHexString());
      grd.addColorStop(1, '#' + c.clone().multiplyScalar(0.65).getHexString());
      a.ctx.fillStyle = grd;
      a.ctx.beginPath();
      a.ctx.roundRect(x + 1, y + 1, cw - 2, rh - 1, [0, 0, cw * 0.32, cw * 0.32]);
      a.ctx.fill();

      const hv = Math.round(135 + rng() * 90);
      h.ctx.fillStyle = `rgb(${hv},${hv},${hv})`;
      h.ctx.beginPath();
      h.ctx.roundRect(x + 1, y + 1, cw - 2, rh - 3, [0, 0, cw * 0.3, cw * 0.3]);
      h.ctx.fill();
    }
  }

  const res: PbrTextureSet = {
    map: finishTex(a.canvas, true, rx, ry),
    bumpMap: finishTex(h.canvas, false, rx, ry),
  };
  cache.set(key, res);
  return res;
}

export function getAwningTexture(c1: string, c2: string): THREE.CanvasTexture {
  const key = `awning:${c1}:${c2}`;
  const hit = cache.get(key) as THREE.CanvasTexture | undefined;
  if (hit) return hit;
  const S = 256;
  const { canvas, ctx } = makeCanvas(S);
  const stripes = 8;
  const sw = S / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? c1 : c2;
    ctx.fillRect(i * sw, 0, sw, S);
  }
  const shade = ctx.createLinearGradient(0, 0, 0, S);
  shade.addColorStop(0, 'rgba(0,0,0,0.22)');
  shade.addColorStop(0.5, 'rgba(255,255,255,0.06)');
  shade.addColorStop(1, 'rgba(0,0,0,0.28)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, S, S);
  const tex = finishTex(canvas, true, 1, 1);
  cache.set(key, tex);
  return tex;
}

export function getClockDialTexture(): THREE.CanvasTexture {
  const key = 'clock:dial';
  const hit = cache.get(key) as THREE.CanvasTexture | undefined;
  if (hit) return hit;
  const S = 512;
  const { canvas, ctx } = makeCanvas(S);
  const cx = S / 2;
  const cy = S / 2;
  const r = S * 0.46;

  const grd = ctx.createRadialGradient(cx, cy, r * 0.08, cx, cy, r);
  grd.addColorStop(0, '#fff7dc');
  grd.addColorStop(0.75, '#f2dfa8');
  grd.addColorStop(1, '#c8a662');
  ctx.fillStyle = grd;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#2c2216';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 8, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.72, 0, Math.PI * 2);
  ctx.stroke();

  // Minute ticks
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2;
    const major = i % 5 === 0;
    const r0 = major ? r * 0.88 : r * 0.91;
    const r1 = r * 0.96;
    ctx.lineWidth = major ? 5 : 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.stroke();
  }

  // Roman numerals
  const numerals = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  ctx.fillStyle = '#22180e';
  ctx.font = 'bold 34px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  numerals.forEach((txt, i) => {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    ctx.save();
    ctx.translate(cx + Math.cos(a) * r * 0.8, cy + Math.sin(a) * r * 0.8);
    ctx.rotate(a + Math.PI / 2);
    ctx.fillText(txt, 0, 0);
    ctx.restore();
  });

  const tex = finishTex(canvas, true, 1, 1, THREE.ClampToEdgeWrapping);
  cache.set(key, tex);
  return tex;
}

export function getContactShadowTexture(opacity = 0.65): THREE.CanvasTexture {
  const key = `shadow:${opacity.toFixed(2)}`;
  const hit = cache.get(key) as THREE.CanvasTexture | undefined;
  if (hit) return hit;
  const S = 128;
  const { canvas, ctx } = makeCanvas(S);
  const g = ctx.createRadialGradient(S / 2, S / 2, 6, S / 2, S / 2, S / 2);
  g.addColorStop(0, `rgba(0,0,0,${opacity})`);
  g.addColorStop(0.5, `rgba(0,0,0,${opacity * 0.45})`);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  const tex = finishTex(canvas, false, 1, 1, THREE.ClampToEdgeWrapping);
  cache.set(key, tex);
  return tex;
}

export interface ParticleTextures {
  disc: THREE.CanvasTexture;
  snowflake: THREE.CanvasTexture;
  petal: THREE.CanvasTexture;
  ring: THREE.CanvasTexture;
  mist: THREE.CanvasTexture;
}

let cachedParticles: ParticleTextures | null = null;

export function getParticleTextures(): ParticleTextures {
  if (cachedParticles) return cachedParticles;

  // Soft glowing disc
  const discC = makeCanvas(64);
  const dg = discC.ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  dg.addColorStop(0, 'rgba(255,255,255,1)');
  dg.addColorStop(0.4, 'rgba(255,255,255,0.65)');
  dg.addColorStop(1, 'rgba(255,255,255,0)');
  discC.ctx.fillStyle = dg;
  discC.ctx.fillRect(0, 0, 64, 64);

  // Soft crystalline snowflake
  const snowC = makeCanvas(64);
  const sg = snowC.ctx.createRadialGradient(32, 32, 2, 32, 32, 28);
  sg.addColorStop(0, 'rgba(255,255,255,0.95)');
  sg.addColorStop(0.55, 'rgba(235,245,255,0.55)');
  sg.addColorStop(1, 'rgba(255,255,255,0)');
  snowC.ctx.fillStyle = sg;
  snowC.ctx.fillRect(0, 0, 64, 64);
  snowC.ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  snowC.ctx.lineWidth = 2;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    snowC.ctx.beginPath();
    snowC.ctx.moveTo(32, 32);
    snowC.ctx.lineTo(32 + Math.cos(a) * 20, 32 + Math.sin(a) * 20);
    snowC.ctx.stroke();
  }

  // Cherry blossom petal
  const petC = makeCanvas(64);
  petC.ctx.fillStyle = '#ffffff';
  petC.ctx.beginPath();
  petC.ctx.moveTo(32, 54);
  petC.ctx.bezierCurveTo(10, 40, 12, 14, 28, 12);
  petC.ctx.lineTo(32, 18);
  petC.ctx.lineTo(36, 12);
  petC.ctx.bezierCurveTo(52, 14, 54, 40, 32, 54);
  petC.ctx.fill();

  // Rain ripple ring
  const ringC = makeCanvas(64);
  ringC.ctx.strokeStyle = 'rgba(220,238,255,0.85)';
  ringC.ctx.lineWidth = 3;
  ringC.ctx.beginPath();
  ringC.ctx.arc(32, 32, 24, 0, Math.PI * 2);
  ringC.ctx.stroke();

  // Cloud mist puff
  const mistC = makeCanvas(128);
  const mg = mistC.ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  mg.addColorStop(0, 'rgba(255,255,255,0.38)');
  mg.addColorStop(0.6, 'rgba(255,255,255,0.14)');
  mg.addColorStop(1, 'rgba(255,255,255,0)');
  mistC.ctx.fillStyle = mg;
  mistC.ctx.fillRect(0, 0, 128, 128);

  cachedParticles = {
    disc: finishTex(discC.canvas, true, 1, 1, THREE.ClampToEdgeWrapping),
    snowflake: finishTex(snowC.canvas, true, 1, 1, THREE.ClampToEdgeWrapping),
    petal: finishTex(petC.canvas, true, 1, 1, THREE.ClampToEdgeWrapping),
    ring: finishTex(ringC.canvas, true, 1, 1, THREE.ClampToEdgeWrapping),
    mist: finishTex(mistC.canvas, true, 1, 1, THREE.ClampToEdgeWrapping),
  };
  return cachedParticles;
}

/** Staggered hardwood plank floor PBR set with grain fibers, seams, normal & roughness variation. */
export function getWoodFloorMaps(baseHex: string, darkHex: string, rx = 4, ry = 4): PbrTextureSet {
  const key = `woodfloor:${baseHex}:${darkHex}:${rx}:${ry}`;
  const hit = cache.get(key) as PbrTextureSet | undefined;
  if (hit) return hit;

  const S = 512;
  const rng = makeRng(baseHex.charCodeAt(1) * 131 + darkHex.charCodeAt(2) * 29);
  const a = makeCanvas(S);
  const h = makeCanvas(S);
  const r = makeCanvas(S);

  const rows = 8;
  const ph = S / rows;
  const base = new THREE.Color(baseHex);
  const tmp = new THREE.Color();

  a.ctx.fillStyle = darkHex;
  a.ctx.fillRect(0, 0, S, S);
  h.ctx.fillStyle = '#181818';
  h.ctx.fillRect(0, 0, S, S);
  r.ctx.fillStyle = '#e0e0e0';
  r.ctx.fillRect(0, 0, S, S);

  const drawPlank = (x: number, y: number, w: number, hh: number) => {
    tmp.copy(base);
    tmp.offsetHSL((rng() - 0.5) * 0.025, (rng() - 0.5) * 0.06, (rng() - 0.5) * 0.08);
    const pad = 2;
    const grd = a.ctx.createLinearGradient(x, y, x, y + hh);
    grd.addColorStop(0, '#' + tmp.clone().multiplyScalar(1.06).getHexString());
    grd.addColorStop(0.5, '#' + tmp.getHexString());
    grd.addColorStop(1, '#' + tmp.clone().multiplyScalar(0.9).getHexString());
    a.ctx.fillStyle = grd;
    a.ctx.fillRect(x + pad, y + pad, w - pad * 2, hh - pad * 2);

    const hvBase = Math.round(160 + rng() * 48);
    h.ctx.fillStyle = `rgb(${hvBase},${hvBase},${hvBase})`;
    h.ctx.fillRect(x + pad, y + pad, w - pad * 2, hh - pad * 2);

    const rv = Math.round(118 + rng() * 58);
    r.ctx.fillStyle = `rgb(${rv},${rv},${rv})`;
    r.ctx.fillRect(x + pad, y + pad, w - pad * 2, hh - pad * 2);

    // Subtle organic wood grain streaks
    a.ctx.save();
    a.ctx.beginPath();
    a.ctx.rect(x + pad, y + pad, w - pad * 2, hh - pad * 2);
    a.ctx.clip();
    for (let g = 0; g < 14; g++) {
      const gy = y + pad + rng() * (hh - pad * 2);
      const amp = (rng() - 0.5) * 6;
      const dark = rng() < 0.7;
      a.ctx.strokeStyle = dark ? 'rgba(18,10,5,0.16)' : 'rgba(255,232,200,0.06)';
      a.ctx.lineWidth = 0.8 + rng() * 1.4;
      a.ctx.beginPath();
      a.ctx.moveTo(x, gy);
      a.ctx.bezierCurveTo(x + w * 0.33, gy + amp, x + w * 0.66, gy - amp, x + w, gy);
      a.ctx.stroke();

      h.ctx.strokeStyle = dark ? 'rgba(90,90,90,0.35)' : 'rgba(215,215,215,0.22)';
      h.ctx.lineWidth = 1;
      h.ctx.beginPath();
      h.ctx.moveTo(x, gy);
      h.ctx.lineTo(x + w, gy);
      h.ctx.stroke();
    }
    a.ctx.restore();

    // Subtle iron peg/nail heads near plank ends
    a.ctx.fillStyle = 'rgba(20,12,8,0.45)';
    for (const nx of [x + 10, x + w - 10]) {
      a.ctx.beginPath();
      a.ctx.arc(nx, y + hh * 0.32, 1.8, 0, Math.PI * 2);
      a.ctx.arc(nx, y + hh * 0.68, 1.8, 0, Math.PI * 2);
      a.ctx.fill();
    }
  };

  for (let row = 0; row < rows; row++) {
    const offset = ((row * 173) % S) - S;
    let x = offset;
    while (x < S) {
      const w = 180 + Math.floor(rng() * 180);
      drawPlank(x, row * ph, w, ph);
      x += w;
    }
  }

  const normalCanvas = heightToNormalCanvas(h.canvas, 2.2);
  const res: PbrTextureSet = {
    map: finishTex(a.canvas, true, rx, ry),
    normalMap: finishTex(normalCanvas, false, rx, ry),
    roughnessMap: finishTex(r.canvas, false, rx, ry),
  };
  cache.set(key, res);
  return res;
}

/** Glazed ceramic or terracotta checkered floor tile PBR set. */
export function getCheckerTileMaps(
  colorA: string,
  colorB: string,
  grout: string,
  rx = 5,
  ry = 5,
): PbrTextureSet {
  const key = `tile:${colorA}:${colorB}:${grout}:${rx}:${ry}`;
  const hit = cache.get(key) as PbrTextureSet | undefined;
  if (hit) return hit;

  const S = 256;
  const cells = 4;
  const cs = S / cells;
  const rng = makeRng(colorA.charCodeAt(1) * 71 + colorB.charCodeAt(3) * 19);
  const a = makeCanvas(S);
  const h = makeCanvas(S);

  a.ctx.fillStyle = grout;
  a.ctx.fillRect(0, 0, S, S);
  h.ctx.fillStyle = '#242424';
  h.ctx.fillRect(0, 0, S, S);

  const cA = new THREE.Color(colorA);
  const cB = new THREE.Color(colorB);
  const tmp = new THREE.Color();

  for (let cy = 0; cy < cells; cy++) {
    for (let cx = 0; cx < cells; cx++) {
      tmp.copy((cx + cy) % 2 === 0 ? cA : cB);
      tmp.offsetHSL((rng() - 0.5) * 0.015, (rng() - 0.5) * 0.03, (rng() - 0.5) * 0.035);
      const x = cx * cs;
      const y = cy * cs;
      const pad = 3;
      const grd = a.ctx.createLinearGradient(x, y, x + cs, y + cs);
      grd.addColorStop(0, '#' + tmp.clone().multiplyScalar(1.06).getHexString());
      grd.addColorStop(1, '#' + tmp.clone().multiplyScalar(0.92).getHexString());
      a.ctx.fillStyle = grd;
      a.ctx.beginPath();
      a.ctx.roundRect(x + pad, y + pad, cs - pad * 2, cs - pad * 2, 4);
      a.ctx.fill();

      // Subtle mineral speckle
      a.ctx.fillStyle = 'rgba(0,0,0,0.05)';
      for (let k = 0; k < 14; k++) {
        a.ctx.fillRect(x + pad + rng() * (cs - pad * 2), y + pad + rng() * (cs - pad * 2), 2, 2);
      }

      h.ctx.fillStyle = '#d4d4d4';
      h.ctx.beginPath();
      h.ctx.roundRect(x + pad, y + pad, cs - pad * 2, cs - pad * 2, 4);
      h.ctx.fill();
    }
  }

  const res: PbrTextureSet = {
    map: finishTex(a.canvas, true, rx, ry),
    bumpMap: finishTex(h.canvas, false, rx, ry),
  };
  cache.set(key, res);
  return res;
}

/** Ornate woven floor rug texture with geometric border & diamond medallion. */
export function getRugTexture(primary: string, border: string, accent: string): THREE.CanvasTexture {
  const key = `rug:${primary}:${border}:${accent}`;
  const hit = cache.get(key) as THREE.CanvasTexture | undefined;
  if (hit) return hit;

  const W = 512;
  const H = 384;
  const rng = makeRng(primary.charCodeAt(1) * 53 + accent.charCodeAt(2) * 17);
  const { canvas, ctx } = makeCanvas(W, H);

  // Outer trim
  ctx.fillStyle = border;
  ctx.fillRect(0, 0, W, H);
  // Inner main field
  ctx.fillStyle = primary;
  ctx.fillRect(28, 24, W - 56, H - 48);

  // Double accent frame lines
  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.strokeRect(18, 16, W - 36, H - 32);
  ctx.lineWidth = 2.5;
  ctx.strokeRect(42, 36, W - 84, H - 72);

  // Geometric diamonds along inner border
  ctx.fillStyle = accent;
  for (let x = 56; x <= W - 56; x += 32) {
    for (const y of [26, H - 26]) {
      ctx.beginPath();
      ctx.moveTo(x, y - 5);
      ctx.lineTo(x + 6, y);
      ctx.lineTo(x, y + 5);
      ctx.lineTo(x - 6, y);
      ctx.closePath();
      ctx.fill();
    }
  }
  for (let y = 52; y <= H - 52; y += 30) {
    for (const x of [30, W - 30]) {
      ctx.beginPath();
      ctx.moveTo(x, y - 5);
      ctx.lineTo(x + 6, y);
      ctx.lineTo(x, y + 5);
      ctx.lineTo(x - 6, y);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Central medallion motif
  const cx = W / 2;
  const cy = H / 2;
  ctx.fillStyle = border;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 86);
  ctx.lineTo(cx + 122, cy);
  ctx.lineTo(cx, cy + 86);
  ctx.lineTo(cx - 122, cy);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.fillStyle = shiftHex(primary, 0.12);
  ctx.beginPath();
  ctx.moveTo(cx, cy - 48);
  ctx.lineTo(cx + 68, cy);
  ctx.lineTo(cx, cy + 48);
  ctx.lineTo(cx - 68, cy);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(cx, cy, 12, 0, Math.PI * 2);
  ctx.fill();

  // Woven fiber grain overlay
  for (let y = 0; y < H; y += 3) {
    ctx.fillStyle = y % 6 === 0 ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.03)';
    ctx.fillRect(0, y, W, 1);
  }
  for (let i = 0; i < 1200; i++) {
    ctx.fillStyle = rng() < 0.5 ? 'rgba(0,0,0,0.08)' : 'rgba(255,245,220,0.05)';
    ctx.fillRect(rng() * W, rng() * H, 2, 2);
  }

  const tex = finishTex(canvas, true, 1, 1, THREE.ClampToEdgeWrapping);
  cache.set(key, tex);
  return tex;
}

export type InteriorArtKind = 'bakeryMenu' | 'landscape' | 'starChart' | 'botanical';

/** Framed wall art, chalkboard menus, and decorative parchment maps for interior sets. */
export function getInteriorArtTexture(kind: InteriorArtKind): THREE.CanvasTexture {
  const key = `art:${kind}`;
  const hit = cache.get(key) as THREE.CanvasTexture | undefined;
  if (hit) return hit;

  const W = 512;
  const H = 384;
  const { canvas, ctx } = makeCanvas(W, H);

  if (kind === 'bakeryMenu') {
    ctx.fillStyle = '#1e2421';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(244,234,210,0.55)';
    ctx.lineWidth = 3;
    ctx.strokeRect(18, 18, W - 36, H - 36);
    ctx.fillStyle = '#f6ebd2';
    ctx.textAlign = 'center';
    ctx.font = 'bold 34px Georgia, serif';
    ctx.fillText('TODAY’S MENU', W / 2, 74);
    ctx.strokeStyle = 'rgba(235,180,95,0.65)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(96, 94);
    ctx.lineTo(W - 96, 94);
    ctx.stroke();

    const items = [
      ['Whole Wheat Bread', '4 coins'],
      ['Butter Croissant', '5 coins'],
      ['Warm Baguette', '3 coins'],
      ['Honey Cake', '8 coins'],
      ['Apple Pie', '6 coins'],
    ];
    ctx.font = '24px Georgia, serif';
    items.forEach(([name, price], i) => {
      const y = 148 + i * 44;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#efe5cc';
      ctx.fillText(name, 58, y);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#f2c16b';
      ctx.fillText(price, W - 58, y);
    });
  } else if (kind === 'landscape') {
    const sky = ctx.createLinearGradient(0, 0, 0, H * 0.65);
    sky.addColorStop(0, '#2a4673');
    sky.addColorStop(0.55, '#c97a4b');
    sky.addColorStop(1, '#f4c77b');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#fff0b8';
    ctx.beginPath();
    ctx.arc(348, 148, 36, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#4a435a';
    ctx.beginPath();
    ctx.moveTo(0, 240);
    ctx.lineTo(120, 146);
    ctx.lineTo(240, 224);
    ctx.lineTo(360, 168);
    ctx.lineTo(W, 232);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#3f5b38';
    ctx.beginPath();
    ctx.moveTo(0, 260);
    ctx.quadraticCurveTo(160, 215, 310, 268);
    ctx.quadraticCurveTo(430, 305, W, 246);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#2a3d26';
    ctx.fillRect(0, 312, W, H - 312);
  } else if (kind === 'starChart') {
    ctx.fillStyle = '#151b32';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(218,176,92,0.55)';
    ctx.lineWidth = 2;
    ctx.strokeRect(16, 16, W - 32, H - 32);
    const cx = W / 2;
    const cy = H / 2;
    for (const r of [48, 96, 144]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#f2d388';
    const stars = [
      [140, 110], [204, 88], [268, 126], [312, 92], [364, 144],
      [172, 244], [242, 214], [298, 258], [358, 224], [256, 192],
    ];
    ctx.strokeStyle = 'rgba(242,211,136,0.45)';
    ctx.beginPath();
    stars.slice(0, 5).forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();
    ctx.beginPath();
    stars.slice(5, 9).forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();
    for (const [x, y] of stars) {
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(cx, cy, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#151b32';
    ctx.beginPath();
    ctx.arc(cx + 6, cy - 2, 12, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = '#efe4cc';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#6c5a3e';
    ctx.lineWidth = 3;
    ctx.strokeRect(20, 20, W - 40, H - 40);
    ctx.strokeStyle = '#3d6334';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(W / 2, H - 58);
    ctx.quadraticCurveTo(W / 2 - 24, H / 2, W / 2 + 8, 86);
    ctx.stroke();
    ctx.fillStyle = '#4c7c40';
    for (let i = 0; i < 6; i++) {
      const y = 278 - i * 32;
      const sx = i % 2 === 0 ? -1 : 1;
      ctx.save();
      ctx.translate(W / 2 + sx * 4, y);
      ctx.rotate(sx * 0.65);
      ctx.beginPath();
      ctx.ellipse(sx * 36, 0, 38, 15, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = '#d98c3b';
    ctx.beginPath();
    ctx.arc(W / 2 + 8, 84, 18, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = finishTex(canvas, true, 1, 1, THREE.ClampToEdgeWrapping);
  cache.set(key, tex);
  return tex;
}
