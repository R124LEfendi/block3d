import * as THREE from 'three';
import type { ExpressionId } from '../../types/studio';

type Eyes = 'open' | 'closedWavy' | 'arcs' | 'hollow' | 'halfLid' | 'lines';
type Brows = 'none' | 'angry' | 'worried' | 'oneArch' | 'soft';
type Mouth = 'smallD' | 'bigD' | 'frown' | 'smirk' | 'grit' | 'zigzag' | 'smileU' | 'scream' | 'wavy';

interface FaceSpec {
  eyes: Eyes;
  brows?: Brows;
  mouth: Mouth;
  look?: [number, number];
}

export interface FaceOpts {
  blink?: boolean;
  look?: [number, number];
}

const EXPRESSIONS: Record<ExpressionId, FaceSpec> = {
  neutralTalk: { eyes: 'open', brows: 'soft', mouth: 'smallD' },
  bigHappy: { eyes: 'open', brows: 'soft', mouth: 'bigD' },
  laugh: { eyes: 'closedWavy', brows: 'soft', mouth: 'bigD' },
  happyArcs: { eyes: 'arcs', brows: 'soft', mouth: 'smileU' },
  smug: { eyes: 'halfLid', brows: 'oneArch', mouth: 'smirk' },
  worried: { eyes: 'open', brows: 'worried', mouth: 'frown', look: [0.025, 0] },
  angryTalk: { eyes: 'open', brows: 'angry', mouth: 'smallD' },
  angryFrown: { eyes: 'open', brows: 'angry', mouth: 'frown' },
  hollowShock: { eyes: 'hollow', brows: 'worried', mouth: 'grit' },
  nervous: { eyes: 'open', brows: 'worried', mouth: 'zigzag' },
  deadpan: { eyes: 'lines', brows: 'none', mouth: 'wavy' },
  scream: { eyes: 'open', brows: 'worried', mouth: 'scream' },
};

const BLINKABLE = new Set<Eyes>(['open', 'halfLid', 'hollow']);
const INK = '#1c1518';

const faceTexCache = new Map<string, THREE.CanvasTexture>();

function drawFace(g: CanvasRenderingContext2D, S: number, base: FaceSpec, opts: FaceOpts) {
  const spec: FaceSpec = { ...base };
  if (opts.blink && BLINKABLE.has(spec.eyes)) spec.eyes = 'lines';
  if (opts.look) spec.look = opts.look;

  const P = (u: number) => u * S;

  // Warm soft cheek blush & subtle nose bridge shading
  for (const cx of [0.22, 0.78]) {
    const bl = g.createRadialGradient(P(cx), P(0.65), 0, P(cx), P(0.65), P(0.13));
    bl.addColorStop(0, 'rgba(224,96,86,0.28)');
    bl.addColorStop(1, 'rgba(224,96,86,0)');
    g.fillStyle = bl;
    g.fillRect(P(cx - 0.14), P(0.51), P(0.28), P(0.28));
  }

  // Subtle sculpted nose shadow & highlight
  g.fillStyle = 'rgba(255,244,230,0.16)';
  g.beginPath();
  g.ellipse(P(0.5), P(0.56), P(0.022), P(0.055), 0, 0, Math.PI * 2);
  g.fill();

  g.strokeStyle = 'rgba(90,46,30,0.42)';
  g.lineWidth = 0.018 * S;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(P(0.47), P(0.635));
  g.quadraticCurveTo(P(0.5), P(0.66), P(0.53), P(0.635));
  g.stroke();

  const lw = 0.026 * S;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.lineWidth = lw;
  g.strokeStyle = INK;
  g.fillStyle = INK;

  const ex = [0.325, 0.675];
  const ey = 0.48;
  const er = 0.106;
  const [lx, ly] = spec.look ?? [0, 0];

  const line = (pts: [number, number][]) => {
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(P(x), P(y)) : g.moveTo(P(x), P(y))));
    g.stroke();
  };

  ex.forEach((cx, i) => {
    const side = i === 0 ? -1 : 1;
    switch (spec.eyes) {
      case 'open': {
        const erx = er * 1.02;
        const ery = er * 0.96;
        // Soft eye socket AO
        const ao = g.createRadialGradient(P(cx), P(ey), P(er * 0.65), P(cx), P(ey), P(er * 1.38));
        ao.addColorStop(0, 'rgba(72,36,24,0.16)');
        ao.addColorStop(1, 'rgba(72,36,24,0)');
        g.fillStyle = ao;
        g.beginPath();
        g.ellipse(P(cx), P(ey), P(erx * 1.35), P(ery * 1.35), 0, 0, Math.PI * 2);
        g.fill();

        // Warm oval sclera with gentle upper-lid shadow
        const sg = g.createLinearGradient(0, P(ey - ery), 0, P(ey + ery));
        sg.addColorStop(0, '#bcc3d4');
        sg.addColorStop(0.36, '#ffffff');
        sg.addColorStop(1, '#f7f3ee');
        g.fillStyle = sg;
        g.beginPath();
        g.ellipse(P(cx), P(ey), P(erx), P(ery), 0, 0, Math.PI * 2);
        g.fill();

        // Clip iris cleanly inside sclera
        g.save();
        g.clip();
        const ix = cx + lx;
        const iy = ey + ly + 0.005;
        const irisR = 0.08;
        const ig = g.createRadialGradient(P(ix), P(iy + 0.022), P(0.012), P(ix), P(iy), P(irisR));
        ig.addColorStop(0, '#6b442a');
        ig.addColorStop(0.55, '#331f16');
        ig.addColorStop(1, '#140d0e');
        g.fillStyle = ig;
        g.beginPath();
        g.ellipse(P(ix), P(iy), P(irisR * 0.94), P(irisR * 1.04), 0, 0, Math.PI * 2);
        g.fill();

        // Pupil
        g.fillStyle = '#09070a';
        g.beginPath();
        g.arc(P(ix), P(iy - 0.002), P(0.036), 0, Math.PI * 2);
        g.fill();

        // Dual crisp catchlights
        g.fillStyle = '#ffffff';
        g.beginPath();
        g.arc(P(ix - 0.024), P(iy - 0.026), P(0.021), 0, Math.PI * 2);
        g.fill();
        g.beginPath();
        g.arc(P(ix + 0.022), P(iy + 0.02), P(0.01), 0, Math.PI * 2);
        g.fill();
        g.restore();

        // Soft lower rim + heavier expressive upper eyelid arc
        g.strokeStyle = 'rgba(28,21,24,0.45)';
        g.lineWidth = lw * 0.62;
        g.beginPath();
        g.ellipse(P(cx), P(ey), P(erx), P(ery), 0, 0.1 * Math.PI, 0.9 * Math.PI);
        g.stroke();

        g.strokeStyle = INK;
        g.lineWidth = lw * 1.28;
        g.beginPath();
        g.ellipse(P(cx), P(ey), P(erx), P(ery), 0, Math.PI * 1.02, Math.PI * 1.98);
        g.stroke();
        g.lineWidth = lw;
        g.fillStyle = INK;
        break;
      }
      case 'hollow':
        g.fillStyle = INK;
        g.beginPath();
        g.arc(P(cx), P(ey), P(0.145), 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#ffffff';
        g.beginPath();
        g.arc(P(cx - 0.025), P(ey - 0.028), P(0.026), 0, Math.PI * 2);
        g.fill();
        g.fillStyle = INK;
        break;
      case 'halfLid':
        g.fillStyle = '#ffffff';
        g.beginPath();
        g.arc(P(cx), P(ey), P(er), -0.05 * Math.PI, 1.05 * Math.PI);
        g.closePath();
        g.fill();
        g.stroke();
        g.fillStyle = '#1b1414';
        g.beginPath();
        g.arc(P(cx + lx), P(ey + 0.035), P(0.048), 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#ffffff';
        g.beginPath();
        g.arc(P(cx + lx - 0.016), P(ey + 0.02), P(0.013), 0, Math.PI * 2);
        g.fill();
        g.fillStyle = INK;
        break;
      case 'closedWavy':
        g.lineWidth = lw * 1.1;
        g.beginPath();
        g.moveTo(P(cx - 0.095), P(ey + 0.005));
        g.quadraticCurveTo(P(cx - 0.035), P(ey - 0.055), P(cx), P(ey - 0.015));
        g.quadraticCurveTo(P(cx + 0.045), P(ey + 0.025), P(cx + 0.095), P(ey + 0.018 * -side));
        g.stroke();
        break;
      case 'lines':
        g.lineWidth = lw * 1.05;
        g.beginPath();
        g.moveTo(P(cx - 0.085), P(ey + 0.01));
        g.quadraticCurveTo(P(cx), P(ey + 0.028), P(cx + 0.085), P(ey + 0.008));
        g.stroke();
        break;
      case 'arcs':
        g.lineWidth = lw * 1.15;
        g.beginPath();
        g.moveTo(P(cx - 0.095), P(ey + 0.03));
        g.quadraticCurveTo(P(cx), P(ey - 0.09), P(cx + 0.095), P(ey + 0.03));
        g.stroke();
        break;
    }

    // Expressive brows
    g.lineWidth = lw * 1.2;
    g.strokeStyle = '#1f1512';
    switch (spec.brows) {
      case 'soft':
        g.beginPath();
        g.moveTo(P(cx - 0.082), P(ey - er - 0.04));
        g.quadraticCurveTo(P(cx), P(ey - er - 0.068), P(cx + 0.082), P(ey - er - 0.04));
        g.stroke();
        break;
      case 'angry':
        line([
          [cx + side * 0.11, ey - er - 0.07],
          [cx - side * 0.085, ey - er + 0.025],
        ]);
        break;
      case 'worried':
        line([
          [cx + side * 0.1, ey - er - 0.005],
          [cx - side * 0.07, ey - er - 0.075],
        ]);
        break;
      case 'oneArch':
        g.beginPath();
        if (i === 1) {
          g.moveTo(P(cx - 0.085), P(ey - er - 0.05));
          g.quadraticCurveTo(P(cx), P(ey - er - 0.125), P(cx + 0.085), P(ey - er - 0.06));
        } else {
          g.moveTo(P(cx - 0.08), P(ey - er - 0.045));
          g.lineTo(P(cx + 0.08), P(ey - er - 0.04));
        }
        g.stroke();
        break;
    }
    g.lineWidth = lw;
    g.strokeStyle = INK;
  });

  const mx = 0.5;
  const my = 0.8;
  const openD = (w: number, h: number) => {
    g.fillStyle = '#471a24';
    g.beginPath();
    g.moveTo(P(mx - w / 2), P(my - h * 0.44));
    g.quadraticCurveTo(P(mx), P(my - h * 0.22), P(mx + w / 2), P(my - h * 0.44));
    g.quadraticCurveTo(P(mx + w * 0.46), P(my + h * 0.7), P(mx), P(my + h * 0.68));
    g.quadraticCurveTo(P(mx - w * 0.46), P(my + h * 0.7), P(mx - w / 2), P(my - h * 0.44));
    g.closePath();
    g.fill();
    g.save();
    g.clip();
    g.fillStyle = '#fffdf9';
    g.fillRect(P(mx - w / 2), P(my - h * 0.5), P(w), P(h * 0.34));
    g.fillStyle = '#e87d92';
    g.beginPath();
    g.ellipse(P(mx), P(my + h * 0.62), P(w * 0.3), P(h * 0.32), 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
    g.lineWidth = lw * 0.82;
    g.strokeStyle = INK;
    g.stroke();
    g.lineWidth = lw;
  };

  switch (spec.mouth) {
    case 'smallD':
      openD(0.19, 0.11);
      break;
    case 'bigD':
      openD(0.26, 0.145);
      break;
    case 'frown':
      g.beginPath();
      g.moveTo(P(mx - 0.075), P(my + 0.028));
      g.quadraticCurveTo(P(mx), P(my - 0.045), P(mx + 0.075), P(my + 0.028));
      g.stroke();
      break;
    case 'wavy':
      g.beginPath();
      g.moveTo(P(mx - 0.06), P(my));
      g.quadraticCurveTo(P(mx - 0.02), P(my - 0.02), P(mx + 0.01), P(my));
      g.quadraticCurveTo(P(mx + 0.04), P(my + 0.02), P(mx + 0.07), P(my));
      g.stroke();
      break;
    case 'smirk':
      g.beginPath();
      g.moveTo(P(mx - 0.065), P(my + 0.012));
      g.quadraticCurveTo(P(mx + 0.02), P(my + 0.036), P(mx + 0.085), P(my - 0.032));
      g.stroke();
      break;
    case 'grit':
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.roundRect(P(mx - 0.07), P(my - 0.034), P(0.14), P(0.068), P(0.02));
      g.fill();
      g.stroke();
      line([
        [mx - 0.06, my],
        [mx + 0.06, my],
      ]);
      break;
    case 'zigzag':
      line([
        [mx - 0.06, my],
        [mx - 0.03, my - 0.022],
        [mx, my + 0.014],
        [mx + 0.03, my - 0.022],
        [mx + 0.06, my],
      ]);
      break;
    case 'smileU':
      g.beginPath();
      g.moveTo(P(mx - 0.075), P(my - 0.02));
      g.quadraticCurveTo(P(mx), P(my + 0.065), P(mx + 0.075), P(my - 0.02));
      g.stroke();
      break;
    case 'scream': {
      const w = 0.42;
      const h = 0.32;
      const y0 = my - 0.16;
      g.fillStyle = '#2d141a';
      g.beginPath();
      g.moveTo(P(mx - w * 0.36), P(y0));
      g.lineTo(P(mx + w * 0.36), P(y0));
      g.quadraticCurveTo(P(mx + w * 0.54), P(y0 + h * 0.5), P(mx + w / 2), P(y0 + h));
      g.lineTo(P(mx - w / 2), P(y0 + h));
      g.quadraticCurveTo(P(mx - w * 0.54), P(y0 + h * 0.5), P(mx - w * 0.36), P(y0));
      g.closePath();
      g.fill();
      g.fillStyle = '#e07d92';
      g.beginPath();
      g.ellipse(P(mx), P(y0 + h * 0.85), P(w * 0.24), P(h * 0.16), 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#ffffff';
      for (let k = -2; k <= 2; k++) {
        g.fillRect(P(mx + k * 0.052 - 0.022), P(y0 + 0.012), P(0.044), P(0.048));
      }
      g.strokeStyle = INK;
      g.stroke();
      break;
    }
  }
}

/**
 * Generates and caches a 360-degree wrapped head texture with warm ambient
 * shading and the front face projected onto u = 0.5 (+Z on the LatheGeometry head).
 */
export function getHeadTexture(
  skin: string,
  expression: ExpressionId,
  opts: FaceOpts = {},
): THREE.CanvasTexture {
  const lx = opts.look ? opts.look[0].toFixed(2) : '0';
  const ly = opts.look ? opts.look[1].toFixed(2) : '0';
  const key = `${skin}|${expression}|${opts.blink ? 'b' : 'o'}|${lx},${ly}`;
  const hit = faceTexCache.get(key);
  if (hit) return hit;

  const W = 512;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d')!;

  g.fillStyle = skin;
  g.fillRect(0, 0, W, H);

  // Subtle side wrap shading for sculptural volume
  for (let x = 0; x < W; x += 4) {
    const ang = Math.abs((x / W - 0.5) * Math.PI * 2);
    const k = Math.min(1, Math.max(0, (ang - 0.72) / 1.35));
    g.fillStyle = `rgba(68,28,20,${(0.24 * k * k).toFixed(3)})`;
    g.fillRect(x, 0, 4, H);
  }

  // Soft hairline & chin contact AO
  const top = g.createLinearGradient(0, 0, 0, H * 0.34);
  top.addColorStop(0, 'rgba(54,22,16,0.34)');
  top.addColorStop(1, 'rgba(54,22,16,0)');
  g.fillStyle = top;
  g.fillRect(0, 0, W, H * 0.34);

  const chin = g.createLinearGradient(0, H * 0.84, 0, H);
  chin.addColorStop(0, 'rgba(54,22,16,0)');
  chin.addColorStop(1, 'rgba(54,22,16,0.32)');
  g.fillStyle = chin;
  g.fillRect(0, H * 0.84, W, H * 0.16);

  // Render square face decal
  const F = 256;
  const face = document.createElement('canvas');
  face.width = F;
  face.height = F;
  drawFace(face.getContext('2d')!, F, EXPRESSIONS[expression], opts);

  // Project onto front arc (-76..76 deg) centered at u = 0.5
  for (let x = 0; x < W; x++) {
    const ang = (x / W - 0.5) * Math.PI * 2;
    if (Math.abs(ang) > 1.32) continue;
    const sx = (0.5 + Math.sin(ang) / 2) * F;
    g.drawImage(face, sx, 0, 1, F, x, 0, 1, H);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;

  // Cap cache size to avoid memory bloat across many blink/color changes
  if (faceTexCache.size > 48) {
    const firstKey = faceTexCache.keys().next().value;
    if (firstKey) {
      faceTexCache.get(firstKey)?.dispose();
      faceTexCache.delete(firstKey);
    }
  }
  faceTexCache.set(key, tex);
  return tex;
}
