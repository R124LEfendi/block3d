import * as THREE from 'three';
import type { HairStyleId } from '../../types/studio';
import { safeComputeTangents } from '../core/renderer';
import { getFabricMaps, getHairStrandMaps } from '../textures/pbrMaps';

export interface SwayNode {
  object: THREE.Object3D;
  baseRotX: number;
  baseRotZ: number;
  phase: number;
  weight: number;
}

export interface HairBuildResult {
  group: THREE.Group;
  swayNodes: SwayNode[];
}

const R = 0.625;

/**
 * Creates a smooth tapered, optionally flattened curved hair lock along a CatmullRomCurve3.
 * UV.x runs 0 (root) -> 1 (tip) so hair strand textures align faithfully along every lock.
 */
function createTaperedLock(
  pts: [number, number, number][],
  rStart: number,
  rMid: number,
  rEnd: number,
  flatness = 0.58,
  tubularSegs = 14,
  radialSegs = 8,
  alignRadial = true,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const frames = curve.computeFrenetFrames(tubularSegs, false);

  const vertCount = (tubularSegs + 1) * (radialSegs + 1);
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices: number[] = [];

  const p = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const out = new THREE.Vector3();
  const n = new THREE.Vector3();
  const b = new THREE.Vector3();

  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    curve.getPointAt(t, p);
    if (alignRadial && flatness < 0.99) {
      tangent.copy(frames.tangents[i]).normalize();
      // C1-smooth outward normal matching the rounded head dome (y >= 0.72) and cylindrical cheek/torso below
      out.set(p.x, p.y >= 0.72 ? p.y - 0.72 : 0, p.z);
      if (out.lengthSq() > 1e-4) {
        out.normalize();
        n.copy(out).addScaledVector(tangent, -out.dot(tangent));
      } else {
        n.set(0, 0, 0);
      }
      if (n.lengthSq() < 1e-4) {
        n.copy(frames.normals[i]);
        b.copy(frames.binormals[i]);
      } else {
        n.normalize();
        b.crossVectors(tangent, n).normalize();
      }
    } else {
      n.copy(frames.normals[i]);
      b.copy(frames.binormals[i]);
    }

    // Smooth quadratic-like taper across root -> mid -> sharp feathered tip
    const radius =
      t < 0.45
        ? THREE.MathUtils.lerp(rStart, rMid, Math.sin((t / 0.45) * Math.PI * 0.5))
        : THREE.MathUtils.lerp(rMid, rEnd, Math.pow((t - 0.45) / 0.55, 1.45));

    // When radially aligned, flatten along N (thin against skull) and keep wide along B (ribbon coverage)
    const rx = alignRadial && flatness < 0.99 ? radius * flatness : radius;
    const ry = alignRadial && flatness < 0.99 ? radius : radius * flatness;

    for (let j = 0; j <= radialSegs; j++) {
      const v = j / radialSegs;
      const theta = v * Math.PI * 2;
      const cos = Math.cos(theta) * rx;
      const sin = Math.sin(theta) * ry;

      const idx = i * (radialSegs + 1) + j;
      positions[idx * 3] = p.x + n.x * cos + b.x * sin;
      positions[idx * 3 + 1] = p.y + n.y * cos + b.y * sin;
      positions[idx * 3 + 2] = p.z + n.z * cos + b.z * sin;

      uvs[idx * 2] = t;
      uvs[idx * 2 + 1] = v;
    }
  }

  for (let i = 0; i < tubularSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * (radialSegs + 1) + j;
      const bIdx = (i + 1) * (radialSegs + 1) + j;
      const c = (i + 1) * (radialSegs + 1) + (j + 1);
      const d = i * (radialSegs + 1) + (j + 1);
      // Outward-facing CCW winding: (d - a) x (bIdx - a) = B x T = +N
      indices.push(a, d, bIdx, bIdx, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return safeComputeTangents(geo);
}

function makeHairMaterial(color: string, axis: 'alongU' | 'alongV'): THREE.MeshPhysicalMaterial {
  const maps = getHairStrandMaps(color, axis);
  const base = new THREE.Color(color);
  // Keep sheen proportional to hair luminance so jet-black hair stays glossy dark instead of silvery grey
  const lum = base.r * 0.2126 + base.g * 0.7152 + base.b * 0.0722;
  const sheen = base.clone().lerp(new THREE.Color('#ffdcb8'), 0.2).multiplyScalar(0.78 + Math.sqrt(lum) * 0.48);
  const isCap = axis === 'alongV';
  return new THREE.MeshPhysicalMaterial({
    map: maps.map,
    normalMap: maps.normalMap,
    normalScale: new THREE.Vector2(isCap ? 0.34 : 0.48, isCap ? 0.34 : 0.48),
    roughnessMap: maps.roughnessMap,
    roughness: isCap ? 0.74 : 0.7,
    metalness: 0.0,
    sheen: (isCap ? 0.28 : 0.38) + Math.min(0.24, lum * 0.42),
    sheenRoughness: 0.5,
    sheenColor: sheen,
    clearcoat: isCap ? 0.07 : 0.14,
    clearcoatRoughness: 0.44,
    anisotropy: isCap ? 0.32 : 0.48,
    anisotropyRotation: axis === 'alongU' ? 0 : Math.PI / 2,
  });
}

function makeScalpCap(radius: number, scaleY: number, thetaLen = Math.PI * 0.56): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(radius, 28, 16, 0, Math.PI * 2, 0, thetaLen);
  geo.scale(1, scaleY / radius, 1);
  return safeComputeTangents(geo);
}

function addMesh(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  pos: [number, number, number] = [0, 0, 0],
  rot: [number, number, number] = [0, 0, 0],
  scale: [number, number, number] = [1, 1, 1],
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(pos[0], pos[1], pos[2]);
  m.rotation.set(rot[0], rot[1], rot[2]);
  m.scale.set(scale[0], scale[1], scale[2]);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

/**
 * Adds a full radial curtain of tapered locks hugging the back & sides of the head.
 * Head faces +Z, top is y = 1.2, base is y = 0.
 */
function addHairCurtain(
  parent: THREE.Object3D,
  mat: THREE.Material,
  opts: {
    count: number;
    angleStart: number; // radians from +Z going around back (Math.PI = straight back)
    angleEnd: number;
    crownY: number;
    dropY: number;
    flare: number;
    tuckIn: number;
    waveAmp: number;
    thickness: number;
    swayNodes?: SwayNode[];
    swayWeight?: number;
    seed?: number;
  },
) {
  const {
    count,
    angleStart,
    angleEnd,
    crownY,
    dropY,
    flare,
    tuckIn,
    waveAmp,
    thickness,
    swayNodes,
    swayWeight = 0,
    seed = 0,
  } = opts;

  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0.5 : i / (count - 1);
    const ang = THREE.MathUtils.lerp(angleStart, angleEnd, t);
    const sx = Math.sin(ang);
    const sz = Math.cos(ang);
    const jitter = Math.sin(i * 2.7 + seed) * 0.08;
    const tx = -sz;
    const tz = sx;

    const r0 = R * 0.68;
    const r1 = R + 0.08 + Math.abs(jitter) * 0.25;
    const r2 = R + 0.1 + flare + jitter * 0.18;
    const r3 = R + 0.04 + flare * 0.65 - tuckIn;

    const y1 = THREE.MathUtils.lerp(crownY, dropY, 0.32);
    const y2 = THREE.MathUtils.lerp(crownY, dropY, 0.68);
    const y3 = dropY + jitter * 0.45;
    const w1 = Math.sin(i * 1.9 + seed) * waveAmp;
    const w2 = -w1 * 0.85;

    const lockGeo = createTaperedLock(
      [
        [sx * r0 * 0.4, crownY + 0.05, sz * r0 * 0.4],
        [sx * r1 + tx * w1 * 0.3, y1, sz * r1 + tz * w1 * 0.3],
        [sx * r2 + tx * w1, y2, sz * r2 + tz * w1],
        [sx * r3 + tx * w2, y3, sz * r3 + tz * w2],
      ],
      thickness * 0.9,
      thickness * (1.05 + jitter * 0.4),
      thickness * 0.12,
      0.56,
      12,
      7,
    );

    if (swayNodes && swayWeight > 0) {
      const pivot = new THREE.Group();
      pivot.position.set(sx * r0 * 0.5, crownY - 0.04, sz * r0 * 0.5);
      lockGeo.translate(-pivot.position.x, -pivot.position.y, -pivot.position.z);
      addMesh(pivot, lockGeo, mat);
      parent.add(pivot);
      swayNodes.push({
        object: pivot,
        baseRotX: 0,
        baseRotZ: 0,
        phase: i * 0.85 + seed,
        weight: swayWeight,
      });
    } else {
      addMesh(parent, lockGeo, mat);
    }
  }
}

export function buildHair(style: HairStyleId, color: string): HairBuildResult {
  const grp = new THREE.Group();
  const swayNodes: SwayNode[] = [];
  const matStrand = makeHairMaterial(color, 'alongU');
  const matCap = makeHairMaterial(color, 'alongV');

  const tieMat = new THREE.MeshStandardMaterial({ color: '#d9822b', roughness: 0.42, metalness: 0.15 });
  const pinMat = new THREE.MeshStandardMaterial({ color: '#c89b4b', roughness: 0.28, metalness: 0.82 });

  switch (style) {
    case 'long': {
      // Soft recessed inner scalp cap tucked above the curtain bangs
      addMesh(grp, makeScalpCap(R + 0.01, 0.38, Math.PI * 0.52), matCap, [0, 0.96, -0.03], [-0.08, 0, 0]);
      // Inner dense curtain hugging temples & back
      addHairCurtain(grp, matStrand, {
        count: 15,
        angleStart: Math.PI * 0.27,
        angleEnd: Math.PI * 1.73,
        crownY: 1.12,
        dropY: -0.95,
        flare: 0.2,
        tuckIn: 0.05,
        waveAmp: 0.13,
        thickness: 0.2,
        swayNodes,
        swayWeight: 0.68,
        seed: 1,
      });
      // Outer feathered layered strands for rich depth
      addHairCurtain(grp, matStrand, {
        count: 10,
        angleStart: Math.PI * 0.34,
        angleEnd: Math.PI * 1.66,
        crownY: 1.18,
        dropY: -0.45,
        flare: 0.28,
        tuckIn: 0.02,
        waveAmp: 0.16,
        thickness: 0.17,
        swayNodes,
        swayWeight: 0.85,
        seed: 7,
      });
      // Two front-shoulder cascading framing locks anchoring smoothly across both temples
      for (const sx of [-1, 1]) {
        const len = sx > 0 ? -0.82 : -0.38;
        const lock = createTaperedLock(
          [
            [sx * 0.18, 1.24, 0.2],
            [sx * 0.54, 1.0, 0.4],
            [sx * 0.67, 0.52, 0.28],
            [sx * 0.7, 0.02, 0.24],
            [sx * 0.6, len, 0.3],
          ],
          0.18,
          0.2,
          0.025,
          0.42,
          14,
          7,
        );
        const pivot = new THREE.Group();
        pivot.position.set(sx * 0.36, 0.98, 0.3);
        lock.translate(-pivot.position.x, -pivot.position.y, -pivot.position.z);
        addMesh(pivot, lock, matStrand);
        grp.add(pivot);
        swayNodes.push({ object: pivot, baseRotX: 0, baseRotZ: 0, phase: sx * 1.2, weight: 0.8 });
      }
      // Full-coverage layered side-parted curtain bangs (completely hide cap rim, clear eyes)
      const longBangs: [number, number, number][][] = [
        // Broad right sweep covering temple
        [[-0.12, 1.28, 0.14], [0.22, 1.2, 0.52], [0.54, 0.96, 0.48], [0.68, 0.54, 0.26]],
        // Right inner curtain ribbon
        [[-0.1, 1.27, 0.2], [0.16, 1.15, 0.6], [0.42, 0.94, 0.56], [0.56, 0.68, 0.4]],
        // Right feathery bang
        [[-0.08, 1.26, 0.24], [0.08, 1.1, 0.64], [0.26, 0.92, 0.6], [0.36, 0.8, 0.55]],
        // Center soft wisp
        [[-0.04, 1.26, 0.26], [-0.04, 1.1, 0.65], [-0.08, 0.94, 0.63], [-0.14, 0.86, 0.61]],
        // Left feathery bang
        [[-0.12, 1.26, 0.24], [-0.26, 1.1, 0.62], [-0.42, 0.92, 0.52], [-0.52, 0.76, 0.4]],
        // Left broad temple sweep
        [[-0.14, 1.27, 0.16], [-0.42, 1.16, 0.5], [-0.62, 0.9, 0.4], [-0.68, 0.5, 0.2]],
        // Right & left upper crown bridge ribbons to round out silhouette
        [[-0.1, 1.3, 0.04], [0.34, 1.22, 0.3], [0.62, 0.96, 0.26], [0.7, 0.62, 0.1]],
        [[-0.12, 1.29, 0.06], [-0.44, 1.18, 0.28], [-0.64, 0.92, 0.22], [-0.7, 0.6, 0.08]],
      ];
      longBangs.forEach((pts, i) => {
        const w = i === 0 || i === 5 || i >= 6 ? 0.2 : i === 3 ? 0.125 : 0.165;
        addMesh(grp, createTaperedLock(pts, w, w * 1.05, 0.018, 0.38, 12, 7), matStrand);
      });
      break;
    }

    case 'wolfCut': {
      addMesh(grp, makeScalpCap(R + 0.012, 0.38, Math.PI * 0.52), matCap, [0, 0.96, -0.03], [-0.08, 0, 0]);
      // Shaggy flipped-out bottom tier
      addHairCurtain(grp, matStrand, {
        count: 15,
        angleStart: Math.PI * 0.26,
        angleEnd: Math.PI * 1.74,
        crownY: 1.04,
        dropY: -0.32,
        flare: 0.3,
        tuckIn: -0.18,
        waveAmp: 0.11,
        thickness: 0.18,
        swayNodes,
        swayWeight: 0.6,
        seed: 13,
      });
      // Mid feathered collar tier hugging both temples
      addHairCurtain(grp, matStrand, {
        count: 12,
        angleStart: Math.PI * 0.22,
        angleEnd: Math.PI * 1.78,
        crownY: 1.18,
        dropY: 0.28,
        flare: 0.24,
        tuckIn: -0.12,
        waveAmp: 0.09,
        thickness: 0.17,
        seed: 21,
      });
      // Voluminous crown flips smoothly radiating over the entire cap rim
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        addMesh(
          grp,
          createTaperedLock(
            [
              [Math.sin(a) * 0.06, 1.29, Math.cos(a) * 0.06],
              [Math.sin(a) * 0.38, 1.33, Math.cos(a) * 0.38],
              [Math.sin(a) * 0.62, 1.04, Math.cos(a) * 0.62],
              [Math.sin(a) * 0.72, 0.86, Math.cos(a) * 0.72],
            ],
            0.16,
            0.17,
            0.022,
            0.4,
            10,
            6,
          ),
          matStrand,
        );
      }
      // Full-coverage staggered wispy wolf-cut curtain bangs + temple sweeps
      for (const sx of [-1, 1]) {
        for (let k = 0; k < 4; k++) {
          const spread = 0.12 + k * 0.14;
          addMesh(
            grp,
            createTaperedLock(
              [
                [sx * 0.02, 1.28, 0.18],
                [sx * spread, 1.16 - k * 0.02, 0.64 - k * 0.05],
                [sx * (spread + 0.16), 0.94 - k * 0.07, 0.56 - k * 0.08],
                [sx * (spread + 0.2), 0.78 - k * 0.12, 0.44 - k * 0.1],
              ],
              0.155 - k * 0.006,
              0.16 - k * 0.006,
              0.016,
              0.38,
              12,
              7,
            ),
            matStrand,
          );
        }
      }
      // Center feathered wisp
      addMesh(
        grp,
        createTaperedLock(
          [[0, 1.28, 0.2], [0.02, 1.12, 0.66], [0.04, 0.94, 0.64], [0.01, 0.85, 0.61]],
          0.12,
          0.11,
          0.014,
          0.36,
          10,
          6,
        ),
        matStrand,
      );
      break;
    }

    case 'ponytail': {
      addMesh(grp, makeScalpCap(R + 0.03, 0.42, Math.PI * 0.58), matCap, [0, 0.95, -0.03], [-0.14, 0, 0]);
      // Sleek pulled-back crown strands converging toward the tie
      for (let i = 0; i < 10; i++) {
        const a = THREE.MathUtils.lerp(-Math.PI * 0.75, Math.PI * 0.75, i / 9);
        addMesh(
          grp,
          createTaperedLock(
            [
              [Math.sin(a) * 0.56, 0.86, Math.cos(a) * 0.56],
              [Math.sin(a) * 0.46, 1.14, Math.cos(a) * 0.25 - 0.18],
              [0, 1.04, -0.66],
            ],
            0.13,
            0.15,
            0.09,
            0.46,
            10,
            6,
          ),
          matStrand,
        );
      }
      // Woven hair tie
      addMesh(grp, new THREE.TorusGeometry(0.18, 0.065, 10, 20), tieMat, [0, 1.04, -0.68], [0.55, 0, 0]);
      // Dynamic multi-strand swaying ponytail
      const tailPivot = new THREE.Group();
      tailPivot.position.set(0, 1.04, -0.68);
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        const spread = i === 0 ? 0 : 0.16;
        const lock = createTaperedLock(
          [
            [Math.cos(a) * 0.06, 0, Math.sin(a) * 0.06],
            [Math.cos(a) * spread * 1.1, 0.16 + Math.sin(i) * 0.04, -0.34],
            [Math.cos(a) * spread * 1.4, -0.58, -0.56 + Math.cos(i) * 0.06],
            [Math.cos(a) * spread * 0.65, -1.55 - (i % 3) * 0.18, -0.44 + Math.sin(i) * 0.08],
          ],
          0.14,
          0.19,
          0.025,
          0.62,
          14,
          7,
          false,
        );
        addMesh(tailPivot, lock, matStrand);
      }
      grp.add(tailPivot);
      swayNodes.push({ object: tailPivot, baseRotX: 0, baseRotZ: 0, phase: 0, weight: 1.35 });
      // Loose face-framing bangs
      for (const sx of [-1, 1]) {
        addMesh(
          grp,
          createTaperedLock(
            [
              [sx * 0.1, 1.14, 0.38],
              [sx * 0.42, 0.98, 0.56],
              [sx * 0.62, 0.66, 0.38],
              [sx * 0.64, 0.36, 0.3],
            ],
            0.12,
            0.11,
            0.015,
            0.46,
          ),
          matStrand,
        );
      }
      break;
    }

    case 'sidePart': {
      addMesh(grp, makeScalpCap(R + 0.025, 0.4, Math.PI * 0.58), matCap, [0, 0.9, -0.02]);
      // Tapered back & side locks
      addHairCurtain(grp, matStrand, {
        count: 11,
        angleStart: Math.PI * 0.42,
        angleEnd: Math.PI * 1.58,
        crownY: 1.02,
        dropY: 0.34,
        flare: 0.04,
        tuckIn: 0.1,
        waveAmp: 0.04,
        thickness: 0.17,
        seed: 5,
      });
      // Sculpted side-swept top & fringe locks (part on viewer's left)
      for (let i = 0; i < 6; i++) {
        const z = THREE.MathUtils.lerp(0.38, -0.32, i / 5);
        const lift = 1.24 + (1 - Math.abs(i - 1.5) / 4) * 0.12;
        addMesh(
          grp,
          createTaperedLock(
            [
              [-0.26, 1.16, z],
              [0.08, lift, z + 0.14],
              [0.44, 1.12 - i * 0.02, z + 0.16],
              [0.64, 0.86 - i * 0.03, z + 0.04],
            ],
            0.17,
            0.2,
            0.04,
            0.52,
            12,
            7,
          ),
          matStrand,
        );
      }
      // Shorter left-side swept temple
      for (let i = 0; i < 3; i++) {
        const z = THREE.MathUtils.lerp(0.26, -0.18, i / 2);
        addMesh(
          grp,
          createTaperedLock(
            [
              [-0.26, 1.12, z],
              [-0.56, 0.98, z - 0.02],
              [-0.64, 0.68, z - 0.06],
            ],
            0.15,
            0.14,
            0.04,
            0.48,
            10,
            6,
          ),
          matStrand,
        );
      }
      break;
    }

    case 'bob': {
      addMesh(grp, makeScalpCap(R + 0.03, 0.42, Math.PI * 0.58), matCap, [0, 0.9, -0.02]);
      // Curved tucked-in chin-length bob
      addHairCurtain(grp, matStrand, {
        count: 14,
        angleStart: Math.PI * 0.3,
        angleEnd: Math.PI * 1.7,
        crownY: 1.08,
        dropY: 0.04,
        flare: 0.18,
        tuckIn: 0.16,
        waveAmp: 0.03,
        thickness: 0.2,
        swayNodes,
        swayWeight: 0.28,
        seed: 9,
      });
      // Soft straight wispy layered bangs
      for (let i = 0; i < 5; i++) {
        const x = THREE.MathUtils.lerp(-0.38, 0.38, i / 4);
        const zArch = Math.sqrt(Math.max(0.05, 1 - (x / 0.55) ** 2)) * 0.14;
        addMesh(
          grp,
          createTaperedLock(
            [
              [x * 0.6, 1.16, 0.32 + zArch * 0.5],
              [x * 0.92, 1.02, 0.56 + zArch],
              [x, 0.84, 0.56 + zArch * 0.7],
            ],
            0.14,
            0.14,
            0.035,
            0.44,
            10,
            6,
          ),
          matStrand,
        );
      }
      break;
    }

    case 'undercut': {
      // Matte dark closely-faded undercut wrap hugging sides & back seamlessly up into the pompadour root
      const fadeColor = new THREE.Color(color).multiplyScalar(0.62);
      const fadeMat = new THREE.MeshStandardMaterial({
        color: fadeColor,
        roughness: 0.92,
        metalness: 0.0,
      });
      addMesh(
        grp,
        new THREE.CylinderGeometry(R - 0.006, R - 0.012, 0.64, 32, 1, true, Math.PI * 0.35, Math.PI * 1.3),
        fadeMat,
        [0, 0.8, 0],
      );
      addMesh(grp, makeScalpCap(R + 0.006, 0.36, Math.PI * 0.54), matCap, [0, 0.93, -0.03], [-0.08, 0, 0]);
      // Rich sculpted swept-up pompadour crest covering full hairline & temples cleanly
      for (let i = 0; i < 11; i++) {
        const u = i / 10;
        const x = THREE.MathUtils.lerp(-0.5, 0.5, u);
        const peak = 1.48 - Math.abs(x - 0.04) * 0.5;
        const frontY = 0.94 + Math.abs(x) * 0.1;
        const frontZ = Math.sqrt(Math.max(0.06, 0.6 * 0.6 - x * x * 0.72));
        addMesh(
          grp,
          createTaperedLock(
            [
              [x * 0.94, frontY, frontZ],
              [x * 0.98 + 0.04, peak, frontZ * 0.52],
              [x * 0.9 + 0.02, peak - 0.08, -0.18],
              [x * 0.66, 0.96, -0.6],
            ],
            0.15,
            0.19,
            0.05,
            0.52,
            14,
            7,
          ),
          matStrand,
        );
      }
      break;
    }

    case 'twinTails': {
      addMesh(grp, makeScalpCap(R + 0.03, 0.44, Math.PI * 0.62), matCap, [0, 0.9, -0.02]);
      addHairCurtain(grp, matStrand, {
        count: 9,
        angleStart: Math.PI * 0.55,
        angleEnd: Math.PI * 1.45,
        crownY: 1.02,
        dropY: 0.42,
        flare: 0.06,
        tuckIn: 0.1,
        waveAmp: 0.03,
        thickness: 0.18,
      });
      // Two symmetrical braided swaying tails
      for (const sx of [-1, 1]) {
        const pivot = new THREE.Group();
        pivot.position.set(sx * 0.64, 0.94, -0.16);
        addMesh(pivot, new THREE.TorusGeometry(0.14, 0.055, 8, 16), tieMat, [0, 0, 0], [0, Math.PI / 2, sx * 0.35]);
        // Interlocking sculpted braid beads
        const segs = 7;
        for (let k = 0; k < segs; k++) {
          const t = k / (segs - 1);
          const r = THREE.MathUtils.lerp(0.16, 0.07, t);
          const y = -0.12 - k * 0.21;
          const x = sx * (0.14 + Math.sin(t * 2.2) * 0.08 + (k % 2 === 0 ? 0.035 : -0.035));
          const z = -0.04 + (k % 2 === 0 ? 0.03 : -0.03);
          const bead = new THREE.SphereGeometry(r, 12, 10);
          bead.scale(1.05, 1.25, 0.9);
          addMesh(pivot, bead, matCap, [x, y, z], [0, 0, sx * (k % 2 === 0 ? 0.4 : -0.4)]);
        }
        // Bottom tassel lock
        addMesh(
          pivot,
          createTaperedLock(
            [
              [sx * 0.16, -1.5, -0.04],
              [sx * 0.18, -1.78, -0.02],
              [sx * 0.12, -1.96, 0.02],
            ],
            0.09,
            0.12,
            0.015,
            0.7,
            8,
            6,
            false,
          ),
          matStrand,
        );
        grp.add(pivot);
        swayNodes.push({ object: pivot, baseRotX: 0, baseRotZ: 0, phase: sx * 1.4, weight: 1.25 });
      }
      // Parted front bangs
      for (const sx of [-1, 1]) {
        addMesh(
          grp,
          createTaperedLock(
            [
              [0, 1.16, 0.34],
              [sx * 0.34, 1.0, 0.58],
              [sx * 0.58, 0.74, 0.42],
            ],
            0.15,
            0.14,
            0.025,
            0.46,
          ),
          matStrand,
        );
      }
      break;
    }

    case 'bun': {
      addMesh(grp, makeScalpCap(R + 0.03, 0.42, Math.PI * 0.58), matCap, [0, 0.95, -0.03], [-0.14, 0, 0]);
      // Twisted high bun made of helical coiled locks
      const bunGroup = new THREE.Group();
      bunGroup.position.set(0, 1.4, -0.14);
      addMesh(bunGroup, new THREE.SphereGeometry(0.28, 18, 14), matCap, [0, 0, 0], [0, 0, 0], [1.08, 0.88, 1.08]);
      for (let i = 0; i < 4; i++) {
        const a0 = (i / 4) * Math.PI * 2;
        const pts: [number, number, number][] = [];
        for (let k = 0; k <= 6; k++) {
          const t = k / 6;
          const a = a0 + t * Math.PI * 1.6;
          const rad = 0.24 * (1 - t * 0.35);
          pts.push([Math.cos(a) * rad, -0.12 + t * 0.3, Math.sin(a) * rad]);
        }
        addMesh(bunGroup, createTaperedLock(pts, 0.1, 0.12, 0.05, 0.72, 12, 6, false), matStrand);
      }
      // Hair tie & brass kanzashi hairpin
      addMesh(bunGroup, new THREE.TorusGeometry(0.26, 0.045, 8, 20), tieMat, [0, -0.16, 0], [Math.PI / 2, 0, 0]);
      addMesh(bunGroup, new THREE.CylinderGeometry(0.018, 0.012, 0.92, 8), pinMat, [0, 0.02, 0], [0.2, 0.25, 1.18]);
      addMesh(bunGroup, new THREE.SphereGeometry(0.055, 10, 8), tieMat, [0.42, 0.18, -0.08]);
      grp.add(bunGroup);

      // Soft framing wisps
      for (const sx of [-1, 1]) {
        addMesh(
          grp,
          createTaperedLock(
            [
              [sx * 0.44, 0.92, 0.38],
              [sx * 0.62, 0.62, 0.36],
              [sx * 0.58, 0.36, 0.3],
            ],
            0.09,
            0.075,
            0.012,
            0.5,
          ),
          matStrand,
        );
      }
      break;
    }

    case 'curly': {
      addMesh(grp, makeScalpCap(R + 0.04, 0.44, Math.PI * 0.65), matCap, [0, 0.88, -0.04]);
      // Lush overlapping volumetric curl cluster ringlets (smooth shaded, rich strand normal)
      const curlCoords: [number, number, number, number][] = [
        [0, 1.38, -0.05, 0.3],
        [-0.36, 1.3, 0.12, 0.27],
        [0.36, 1.3, 0.12, 0.27],
        [-0.22, 1.32, -0.34, 0.28],
        [0.22, 1.32, -0.34, 0.28],
        [-0.56, 1.04, 0.24, 0.25],
        [0.56, 1.04, 0.24, 0.25],
        [-0.64, 0.96, -0.14, 0.26],
        [0.64, 0.96, -0.14, 0.26],
        [-0.46, 0.98, -0.5, 0.27],
        [0.46, 0.98, -0.5, 0.27],
        [0, 1.02, -0.62, 0.29],
        [-0.64, 0.6, 0.08, 0.24],
        [0.64, 0.6, 0.08, 0.24],
        [-0.54, 0.56, -0.36, 0.25],
        [0.54, 0.56, -0.36, 0.25],
        [0, 0.58, -0.6, 0.27],
        [0, 1.18, 0.46, 0.2],
        [-0.32, 1.14, 0.46, 0.19],
        [0.32, 1.14, 0.46, 0.19],
      ];
      curlCoords.forEach(([x, y, z, r], i) => {
        const geo = new THREE.SphereGeometry(r, 14, 12);
        const pos = geo.attributes.position;
        for (let k = 0; k < pos.count; k++) {
          const vx = pos.getX(k);
          const vy = pos.getY(k);
          const vz = pos.getZ(k);
          const bump = 1 + Math.sin(vx * 18 + i) * Math.cos(vy * 18 - vz * 14) * 0.12;
          pos.setXYZ(k, vx * bump, vy * bump, vz * bump);
        }
        geo.computeVertexNormals();
        addMesh(grp, safeComputeTangents(geo), matCap, [x, y, z], [i * 0.4, i * 0.9, 0]);
      });
      break;
    }

    case 'spikyTop': {
      // Contour-fitted scalp dome wrapping strictly outside HEAD_PROFILE so no skin ring pokes through
      const spikyCapPts = [
        new THREE.Vector2(0.628, 0.90 - 0.92),
        new THREE.Vector2(0.646, 0.97 - 0.92),
        new THREE.Vector2(0.628, 1.07 - 0.92),
        new THREE.Vector2(0.558, 1.18 - 0.92),
        new THREE.Vector2(0.39, 1.255 - 0.92),
        new THREE.Vector2(0, 1.28 - 0.92),
      ];
      const spikyCapGeo = new THREE.LatheGeometry(spikyCapPts, 36);
      const capUv = spikyCapGeo.getAttribute('uv');
      for (let i = 0; i < capUv.count; i++) {
        capUv.setX(i, capUv.getX(i) * 2);
        capUv.setY(i, 1 - capUv.getY(i));
      }
      spikyCapGeo.computeVertexNormals();
      addMesh(grp, safeComputeTangents(spikyCapGeo), matCap, [0, 0.92, -0.005], [-0.07, 0, 0]);

      // Strand-textured upper-nape wrap tucked behind the layered curtain locks (no flat horizontal edge)
      const napeGeo = new THREE.CylinderGeometry(0.622, 0.606, 0.36, 32, 1, true, Math.PI * 0.34, Math.PI * 1.32);
      const napeUv = napeGeo.getAttribute('uv');
      for (let i = 0; i < napeUv.count; i++) {
        napeUv.setX(i, napeUv.getX(i) * 3);
      }
      addMesh(grp, safeComputeTangents(napeGeo), matCap, [0, 0.76, -0.004]);

      // Dense tapered side & back locks anchored high on the crown for feathered pointed tips
      addHairCurtain(grp, matStrand, {
        count: 16,
        angleStart: Math.PI * 0.33,
        angleEnd: Math.PI * 1.67,
        crownY: 1.15,
        dropY: 0.44,
        flare: 0.055,
        tuckIn: 0.085,
        waveAmp: 0.024,
        thickness: 0.195,
        seed: 31,
      });

      // Textured choppy front fringe sweeping slightly right & overlapping cleanly over the forehead rim
      const fringeCount = 9;
      for (let i = 0; i < fringeCount; i++) {
        const u = i / (fringeCount - 1);
        const x = THREE.MathUtils.lerp(-0.54, 0.54, u);
        const edge = Math.abs(u - 0.5) * 2; // 0 center -> 1 temple
        const sweep = 0.055 * (1 - edge * 0.45);
        const tipX = x * (1.04 + edge * 0.07) + sweep + (i % 2 === 0 ? 0.025 : -0.02);
        const tipY = 0.855 + edge * 0.055 + (i % 2 === 0 ? 0.042 : -0.005);
        const midZ = Math.sqrt(Math.max(0.12, 0.668 * 0.668 - x * x * 0.78));
        const tipZ = midZ + (1 - edge) * 0.045;
        addMesh(
          grp,
          createTaperedLock(
            [
              [x * 0.42, 1.26, 0.18],
              [x * 0.86 + sweep * 0.3, 1.13, midZ * 0.92],
              [tipX * 0.98, (1.08 + tipY) * 0.5, midZ + 0.025],
              [tipX, tipY, tipZ],
            ],
            0.16,
            0.168,
            0.015,
            0.42,
            10,
            6,
          ),
          matStrand,
        );
      }

      // Full 360-degree mid-crown ring of upward-angled textured spikes bridging crest & sides
      const midCount = 14;
      for (let i = 0; i < midCount; i++) {
        const a = (i / midCount) * Math.PI * 2 + 0.22;
        const sx = Math.sin(a);
        const sz = Math.cos(a);
        const isFront = sz > 0.35;
        const reach = isFront ? 0.68 + (i % 2) * 0.04 : 0.74 + (i % 2) * 0.05;
        const tipY = isFront ? 1.32 + (i % 2) * 0.08 : 1.26 + (i % 3) * 0.08;
        const tiltX = -sz * 0.045 * (i % 2 === 0 ? 1 : -1) + 0.04;
        const tiltZ = sx * 0.045 * (i % 2 === 0 ? 1 : -1);
        addMesh(
          grp,
          createTaperedLock(
            [
              [sx * 0.22, 1.2, sz * 0.22],
              [sx * 0.5 + tiltX * 0.5, (1.22 + tipY) * 0.5 + 0.03, sz * 0.5 + tiltZ * 0.5],
              [sx * reach + tiltX, tipY, sz * reach + tiltZ],
            ],
            0.165,
            0.145,
            0.016,
            0.62,
            10,
            6,
            false,
          ),
          matStrand,
        );
      }

      // Bold sculpted upper-crown spikes swept sleekly upward & slightly right (no tip aimed straight at lens)
      const crownSpikes: [number, number, number, number, number][] = [
        [0.08, 1.72, 0.16, 0.205, 0.05],
        [-0.22, 1.66, 0.28, 0.18, 0.0],
        [0.34, 1.65, 0.24, 0.18, 0.06],
        [-0.46, 1.52, 0.14, 0.17, -0.01],
        [0.5, 1.52, 0.12, 0.17, 0.05],
        [-0.24, 1.64, -0.18, 0.185, 0.0],
        [0.28, 1.63, -0.2, 0.185, 0.04],
        [-0.46, 1.46, -0.26, 0.165, -0.02],
        [0.48, 1.46, -0.26, 0.165, 0.04],
        [0.04, 1.58, -0.46, 0.18, 0.03],
        [0.14, 1.58, 0.44, 0.165, 0.04],
      ];
      crownSpikes.forEach(([tx, ty, tz, r, lean]) => {
        const lock = createTaperedLock(
          [
            [tx * 0.18, 1.2, tz * 0.18],
            [tx * 0.52 + lean * 0.5, (1.22 + ty) * 0.52 + 0.06, tz * 0.52],
            [tx + lean, ty, tz],
          ],
          r,
          r * 0.8,
          0.015,
          0.7,
          10,
          7,
          false,
        );
        addMesh(grp, lock, matStrand);
      });
      break;
    }

    case 'hijab': {
      const fabric = getFabricMaps('silk', color, '#ffffff', 2);
      const baseCol = new THREE.Color(color);
      const sheenCol = baseCol.clone().lerp(new THREE.Color('#fff2e0'), 0.25);
      const clothMat = new THREE.MeshPhysicalMaterial({
        map: fabric.map,
        bumpMap: fabric.bumpMap,
        bumpScale: 0.008,
        roughness: 0.62,
        sheen: 0.65,
        sheenRoughness: 0.45,
        sheenColor: sheenCol,
        side: THREE.DoubleSide,
      });
      const innerMat = new THREE.MeshStandardMaterial({
        color: baseCol.clone().multiplyScalar(0.68),
        roughness: 0.82,
      });
      // Thin open-ended inner underscarf ciput peeking gracefully along the forehead rim
      addMesh(grp, new THREE.CylinderGeometry(R - 0.012, R - 0.002, 0.11, 32, 1, true), innerMat, [0, 0.93, -0.01]);
      // Seamless closed satin crown dome covering the entire top of the head cleanly
      addMesh(
        grp,
        new THREE.SphereGeometry(R + 0.1, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.54),
        clothMat,
        [0, 0.84, -0.04],
        [-0.08, 0, 0],
        [1.04, 0.72, 1.08],
      );
      // Side & back full wrap smoothly continuing from dome cap down to shoulders (Cylinder theta=0 is +Z front)
      addMesh(
        grp,
        new THREE.CylinderGeometry(R + 0.085, R + 0.15, 1.02, 32, 1, true, Math.PI * 0.25, Math.PI * 1.5),
        clothMat,
        [0, 0.4, -0.04],
      );
      // Soft folded front arc framing forehead & cheeks cleanly without blocking the face
      addMesh(
        grp,
        new THREE.TorusGeometry(R + 0.03, 0.056, 12, 32, Math.PI * 1.24),
        clothMat,
        [0, 0.54, 0.26],
        [0.16, 0, -Math.PI * 0.12],
      );
      // Snug chin & neck fold tucked cleanly below the jawline (mouth sits around y=0.24)
      addMesh(
        grp,
        new THREE.TorusGeometry(0.58, 0.105, 12, 28),
        clothMat,
        [0, 0.04, 0.02],
        [Math.PI / 2 + 0.08, 0, 0],
        [1.08, 1.04, 0.88],
      );
      // Graceful flowing chest & shoulder shawl drape
      const drapeProfile = [
        new THREE.Vector2(0.56, 0.1),
        new THREE.Vector2(0.84, -0.1),
        new THREE.Vector2(1.02, -0.44),
        new THREE.Vector2(0.86, -0.78),
        new THREE.Vector2(0.32, -0.9),
      ];
      addMesh(grp, new THREE.LatheGeometry(drapeProfile, 30), clothMat, [0, 0.0, -0.02], [0.06, 0, 0], [1.02, 1, 0.72]);
      // Subtle flat diagonal layered lapel pleat resting flush across chest shawl
      addMesh(
        grp,
        createTaperedLock(
          [
            [-0.46, 0.04, 0.36],
            [-0.08, -0.2, 0.62],
            [0.34, -0.4, 0.58],
            [0.64, -0.26, 0.2],
          ],
          0.14,
          0.19,
          0.08,
          0.26,
          14,
          8,
        ),
        clothMat,
      );
      // Subtle gold brooch pin tucked on lapel
      addMesh(grp, new THREE.SphereGeometry(0.048, 10, 8), pinMat, [0.22, -0.12, 0.63]);
      break;
    }

    case 'beanie': {
      const knit = getFabricMaps('knit', '#c84b31', '#f3ead8', 3);
      const knitMat = new THREE.MeshPhysicalMaterial({
        map: knit.map,
        bumpMap: knit.bumpMap,
        bumpScale: 0.045,
        roughness: 0.88,
        sheen: 0.5,
        sheenRoughness: 0.65,
      });
      const cuffKnit = getFabricMaps('knit', '#a73c25', '#f3ead8', 4);
      const cuffMat = new THREE.MeshPhysicalMaterial({
        map: cuffKnit.map,
        bumpMap: cuffKnit.bumpMap,
        bumpScale: 0.055,
        roughness: 0.9,
        sheen: 0.45,
      });
      addMesh(grp, new THREE.SphereGeometry(R + 0.045, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.56), knitMat, [0, 0.84, -0.03], [-0.14, 0, 0], [1, 1.08, 1.06]);
      addMesh(grp, new THREE.TorusGeometry(R + 0.02, 0.11, 12, 28), cuffMat, [0, 0.84, -0.02], [Math.PI / 2 - 0.14, 0, 0]);
      addMesh(grp, new THREE.SphereGeometry(0.16, 14, 12), cuffMat, [0, 1.48, -0.14]);
      // Peeking natural hair strands underneath
      addHairCurtain(grp, matStrand, {
        count: 9,
        angleStart: Math.PI * 0.4,
        angleEnd: Math.PI * 1.6,
        crownY: 0.84,
        dropY: 0.36,
        flare: 0.08,
        tuckIn: 0.04,
        waveAmp: 0.04,
        thickness: 0.14,
      });
      for (const sx of [-1, 1]) {
        addMesh(
          grp,
          createTaperedLock(
            [
              [sx * 0.2, 0.88, 0.48],
              [sx * 0.46, 0.78, 0.54],
              [sx * 0.62, 0.56, 0.36],
            ],
            0.12,
            0.11,
            0.02,
            0.46,
          ),
          matStrand,
        );
      }
      break;
    }

    case 'rainHat': {
      const vinylMat = new THREE.MeshPhysicalMaterial({
        color: '#e5a922',
        roughness: 0.28,
        clearcoat: 0.85,
        clearcoatRoughness: 0.18,
      });
      const strapMat = new THREE.MeshStandardMaterial({ color: '#2b241d', roughness: 0.75 });
      addMesh(grp, new THREE.SphereGeometry(R + 0.05, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.52), vinylMat, [0, 0.82, 0]);
      // Curved sou'wester wide brim
      const brimPts = [
        new THREE.Vector2(R + 0.02, 0.08),
        new THREE.Vector2(R + 0.26, 0.04),
        new THREE.Vector2(R + 0.5, -0.1),
      ];
      const brimGeo = new THREE.LatheGeometry(brimPts, 32);
      const brim = addMesh(grp, brimGeo, vinylMat, [0, 0.82, -0.06], [-0.16, 0, 0], [0.96, 1, 1.15]);
      (brim.material as THREE.MeshPhysicalMaterial).side = THREE.DoubleSide;
      // Band & subtle chin strap
      addMesh(grp, new THREE.TorusGeometry(R + 0.05, 0.03, 8, 24), strapMat, [0, 0.85, 0], [Math.PI / 2, 0, 0]);
      // Peeking hair tufts
      for (const sx of [-1, 1]) {
        addMesh(
          grp,
          createTaperedLock(
            [
              [sx * 0.28, 0.82, 0.42],
              [sx * 0.56, 0.62, 0.36],
              [sx * 0.6, 0.38, 0.24],
            ],
            0.12,
            0.1,
            0.02,
            0.46,
          ),
          matStrand,
        );
      }
      break;
    }

    case 'wizardHat': {
      const felt = getFabricMaps('wool', '#2b2442', '#1a1529', 3);
      const feltMat = new THREE.MeshPhysicalMaterial({
        map: felt.map,
        bumpMap: felt.bumpMap,
        bumpScale: 0.03,
        roughness: 0.86,
        sheen: 0.55,
        sheenColor: new THREE.Color('#6f5fa8'),
      });
      const bandMat = new THREE.MeshStandardMaterial({ color: '#b47c2b', roughness: 0.42, metalness: 0.35 });
      // Wide gently wavy brim
      const brim = new THREE.CylinderGeometry(R + 0.62, R + 0.66, 0.07, 28, 1);
      const bpos = brim.attributes.position;
      for (let i = 0; i < bpos.count; i++) {
        const x = bpos.getX(i);
        const z = bpos.getZ(i);
        const dist = Math.hypot(x, z);
        if (dist > R + 0.1) {
          bpos.setY(i, bpos.getY(i) + Math.sin(Math.atan2(z, x) * 3) * 0.055 * (dist - R));
        }
      }
      brim.computeVertexNormals();
      addMesh(grp, brim, feltMat, [0, 0.9, -0.02], [-0.08, 0, 0]);
      // Crooked tapered spire using tapered lock
      addMesh(
        grp,
        createTaperedLock(
          [
            [0, 0.86, -0.02],
            [0.06, 1.48, -0.08],
            [0.24, 2.02, -0.28],
            [0.44, 2.34, -0.52],
          ],
          0.62,
          0.34,
          0.025,
          1.0,
          14,
          14,
        ),
        feltMat,
      );
      addMesh(grp, new THREE.CylinderGeometry(R + 0.01, R + 0.05, 0.18, 24), bandMat, [0, 1.0, -0.02], [-0.08, 0, 0]);
      addMesh(grp, new THREE.BoxGeometry(0.18, 0.18, 0.06), pinMat, [0, 1.01, R + 0.02]);
      // Peeking flowing hair
      addHairCurtain(grp, matStrand, {
        count: 9,
        angleStart: Math.PI * 0.42,
        angleEnd: Math.PI * 1.58,
        crownY: 0.9,
        dropY: 0.08,
        flare: 0.16,
        tuckIn: 0.02,
        waveAmp: 0.08,
        thickness: 0.16,
        swayNodes,
        swayWeight: 0.45,
      });
      break;
    }
  }

  return { group: grp, swayNodes };
}
