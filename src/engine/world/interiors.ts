import * as THREE from 'three';
import type { BuildingId, InteriorSetId } from '../../types/studio';
import { disposeObjectTree } from '../core/renderer';
import { makeRng, range, type Rng } from '../core/rng';
import {
  getAwningTexture,
  getCheckerTileMaps,
  getContactShadowTexture,
  getInteriorArtTexture,
  getParticleTextures,
  getRugTexture,
  getSharedTextureSet,
  getStoneCobbleMaps,
  getWallMaps,
  getWoodFloorMaps,
  type InteriorArtKind,
  type PbrTextureSet,
  type WallKind,
} from '../textures/pbrMaps';
import type { FlameHandle, WorldSetController } from './sets';

const ROOM_W = 22;
const HALF_W = ROOM_W / 2; // 11
const BACK_Z = -9.5;
const FRONT_Z = 8.5;
const ROOM_D = FRONT_Z - BACK_Z; // 18
const CENTER_Z = (BACK_Z + FRONT_Z) / 2; // -0.5
const ROOM_H = 11.4;
const WALL_T = 0.56;

interface WindowOpening {
  /** Center offset in local wall U coordinates (meters from wall center) */
  u: number;
  /** Width of opening */
  w: number;
  /** Sill height from floor */
  y0: number;
  /** Header height from floor */
  y1: number;
  style?: 'mullion' | 'barred' | 'arched';
  curtainColor?: string;
  awningColors?: [string, string];
  herbPots?: boolean;
}

interface DynamicLight {
  light: THREE.PointLight;
  dayIntensity: number;
  nightIntensity: number;
  flickerAmp: number;
  flickerSpeed: number;
  phase: number;
}

interface GlowSprite {
  mat: THREE.SpriteMaterial;
  baseDay: number;
  baseNight: number;
  flickerAmp: number;
  phase: number;
}

interface BubbleHandle {
  mesh: THREE.Mesh;
  baseX: number;
  baseZ: number;
  phase: number;
  speed: number;
  maxRise: number;
}

interface RoomContext {
  root: THREE.Group;
  backGroup: THREE.Group;
  leftGroup: THREE.Group;
  rightGroup: THREE.Group;
  ceilingGroup: THREE.Group;
  flames: FlameHandle[];
  lampMats: THREE.MeshStandardMaterial[];
  emberMats: THREE.MeshStandardMaterial[];
  potionMats: { mat: THREE.MeshStandardMaterial; base: number; phase: number }[];
  lights: DynamicLight[];
  glowSprites: GlowSprite[];
  bubbles: BubbleHandle[];
  fountainJet: THREE.Group | null;
  fountainWater: THREE.MeshPhysicalMaterial | null;
  discTex: THREE.CanvasTexture;
  ceilingCutoffY: number;
}

function makeRoomContext(): RoomContext {
  const root = new THREE.Group();
  const backGroup = new THREE.Group();
  const leftGroup = new THREE.Group();
  const rightGroup = new THREE.Group();
  const ceilingGroup = new THREE.Group();
  root.add(backGroup, leftGroup, rightGroup, ceilingGroup);
  return {
    root,
    backGroup,
    leftGroup,
    rightGroup,
    ceilingGroup,
    flames: [],
    lampMats: [],
    emberMats: [],
    potionMats: [],
    lights: [],
    glowSprites: [],
    bubbles: [],
    fountainJet: null,
    fountainWater: null,
    discTex: getParticleTextures().disc,
    ceilingCutoffY: ROOM_H - 0.8,
  };
}

/** Scales BoxGeometry UVs proportionally to world size so wall/stone textures never stretch. */
function makeUvBox(w: number, h: number, d: number, tileU = 4, tileV = tileU): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(w, h, d);
  const pos = geo.attributes.position;
  const nrm = geo.attributes.normal;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const nx = Math.abs(nrm.getX(i));
    const ny = Math.abs(nrm.getY(i));
    const px = pos.getX(i);
    const py = pos.getY(i);
    const pz = pos.getZ(i);
    if (ny > 0.5) {
      uv.setXY(i, px / tileU, pz / tileV);
    } else if (nx > 0.5) {
      uv.setXY(i, pz / tileU, py / tileV);
    } else {
      uv.setXY(i, px / tileU, py / tileV);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

function matFromWall(
  kind: WallKind,
  color: string,
  dark: string,
  roughness: number,
  bumpScale = 0.05,
  mapsOverride?: PbrTextureSet,
): THREE.MeshStandardMaterial {
  const maps = mapsOverride ?? getWallMaps(kind, color, dark, 1, 1);
  return new THREE.MeshStandardMaterial({
    map: maps.map,
    normalMap: maps.normalMap,
    bumpMap: maps.normalMap ? undefined : maps.bumpMap,
    bumpScale,
    roughnessMap: maps.roughnessMap,
    roughness,
    metalness: 0.02,
  });
}

function addContactAo(
  parent: THREE.Object3D,
  x: number,
  z: number,
  w: number,
  d = w,
  opacity = 0.5,
  y = 0.017,
): void {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, d),
    new THREE.MeshBasicMaterial({
      map: getContactShadowTexture(opacity),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, y, z);
  m.renderOrder = 1;
  parent.add(m);
}

function addHaloSprite(
  ctx: RoomContext,
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  scale: number,
  color: string,
  baseDay: number,
  baseNight: number,
  flickerAmp = 0.06,
  phase = 0,
): void {
  const mat = new THREE.SpriteMaterial({
    map: ctx.discTex,
    color,
    transparent: true,
    opacity: (baseDay + baseNight) * 0.5,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.position.set(x, y, z);
  sprite.scale.set(scale, scale, 1);
  parent.add(sprite);
  ctx.glowSprites.push({ mat, baseDay, baseNight, flickerAmp, phase });
}

function addPointLight(
  ctx: RoomContext,
  x: number,
  y: number,
  z: number,
  color: string,
  dayIntensity: number,
  nightIntensity: number,
  distance = 32,
  decay = 1.4,
  flickerAmp = 0.08,
  flickerSpeed = 7.8,
  phase = 0,
): void {
  const light = new THREE.PointLight(color, (dayIntensity + nightIntensity) * 0.5, distance, decay);
  light.position.set(x, y, z);
  ctx.root.add(light);
  ctx.lights.push({ light, dayIntensity, nightIntensity, flickerAmp, flickerSpeed, phase });
}

function addFloorPlinth(ctx: RoomContext, floorMat: THREE.Material, edgeColor = '#1e1917'): void {
  const plinthH = 0.44;
  const edgeMat = new THREE.MeshStandardMaterial({ color: edgeColor, roughness: 0.72, metalness: 0.08 });
  const slab = new THREE.Mesh(new THREE.BoxGeometry(ROOM_W + WALL_T * 2 + 0.16, plinthH, ROOM_D + WALL_T + 0.3), edgeMat);
  slab.position.set(0, -plinthH / 2 - 0.002, CENTER_Z - WALL_T / 2 + 0.12);
  slab.receiveShadow = true;
  ctx.root.add(slab);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_W + 0.08, ROOM_D + 0.08), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, CENTER_Z);
  floor.receiveShadow = true;
  ctx.root.add(floor);

  // Subtle brass/dark inlay threshold along open front diorama edge
  const frontLip = new THREE.Mesh(new THREE.BoxGeometry(ROOM_W + WALL_T * 2 + 0.24, 0.12, 0.18), edgeMat);
  frontLip.position.set(0, -0.06, FRONT_Z + 0.14);
  ctx.root.add(frontLip);
}

/** Sits at y = 0.012 — strictly below avatar contactShadow (0.028) to avoid z-fighting. */
function addRug(
  ctx: RoomContext,
  w: number,
  d: number,
  primary: string,
  border: string,
  accent: string,
  x = 0,
  z = -0.8,
): void {
  const mat = new THREE.MeshStandardMaterial({
    map: getRugTexture(primary, border, accent),
    roughness: 0.92,
    metalness: 0,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, 0.012, z);
  mesh.receiveShadow = true;
  mesh.renderOrder = 0;
  ctx.root.add(mesh);
}

function buildCurtains(w: number, h: number, color: string, rodMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const fabric = new THREE.MeshStandardMaterial({ color, roughness: 0.9, metalness: 0 });
  const darkFabric = new THREE.MeshStandardMaterial({
    color: new THREE.Color(color).multiplyScalar(0.76),
    roughness: 0.92,
  });
  const brass = new THREE.MeshStandardMaterial({ color: '#c49a45', roughness: 0.32, metalness: 0.82 });

  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, w + 1.5, 10), rodMat);
  rod.rotation.z = Math.PI / 2;
  rod.position.set(0, h / 2 + 0.28, 0.16);
  g.add(rod);
  for (const sx of [-1, 1]) {
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), brass);
    finial.position.set(sx * (w / 2 + 0.78), h / 2 + 0.28, 0.16);
    g.add(finial);
    const panelW = Math.min(1.05, w * 0.22 + 0.35);
    const baseX = sx * (w / 2 + panelW * 0.14);
    for (let f = 0; f < 3; f++) {
      const fold = new THREE.Mesh(
        new THREE.CylinderGeometry(panelW * 0.22, panelW * 0.27, h + 0.55, 8),
        f === 1 ? darkFabric : fabric,
      );
      fold.scale.z = 0.45;
      fold.position.set(baseX + (f - 1) * panelW * 0.28, 0.04, 0.16 + (f === 1 ? -0.04 : 0.04));
      g.add(fold);
    }
    const tie = new THREE.Mesh(new THREE.TorusGeometry(panelW * 0.28, 0.04, 6, 12), brass);
    tie.rotation.x = Math.PI / 2;
    tie.scale.set(1.2, 0.55, 1);
    tie.position.set(baseX, -h * 0.16, 0.17);
    g.add(tie);
  }
  return g;
}

function buildPottedPlant(scale = 1, bloomColor?: string, potColor = '#b05b3b'): THREE.Group {
  const g = new THREE.Group();
  const potMat = new THREE.MeshStandardMaterial({ color: potColor, roughness: 0.78, metalness: 0.02 });
  const soilMat = new THREE.MeshStandardMaterial({ color: '#332217', roughness: 0.96 });
  const leafA = new THREE.MeshStandardMaterial({ color: '#3c7a3e', roughness: 0.76, flatShading: true });
  const leafB = new THREE.MeshStandardMaterial({ color: '#589948', roughness: 0.74, flatShading: true });

  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.32, 0.62, 10), potMat);
  pot.position.y = 0.31;
  pot.castShadow = true;
  pot.receiveShadow = true;
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.51, 0.48, 0.11, 10), potMat);
  rim.position.y = 0.6;
  const soil = new THREE.Mesh(new THREE.CircleGeometry(0.44, 10), soilMat);
  soil.rotation.x = -Math.PI / 2;
  soil.position.y = 0.62;
  g.add(pot, rim, soil);

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.25;
    const leaf = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28 + (i % 2) * 0.07, 0), i % 2 === 0 ? leafA : leafB);
    leaf.scale.set(0.95, 1.35, 0.55);
    leaf.position.set(Math.cos(a) * 0.24, 0.86 + (i % 3) * 0.12, Math.sin(a) * 0.24);
    leaf.rotation.set(Math.sin(a) * 0.45, -a, Math.cos(a) * 0.45);
    leaf.castShadow = true;
    g.add(leaf);
  }
  const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), leafB);
  crown.scale.set(0.9, 1.3, 0.9);
  crown.position.y = 1.15;
  crown.castShadow = true;
  g.add(crown);

  if (bloomColor) {
    const bMat = new THREE.MeshStandardMaterial({ color: bloomColor, roughness: 0.58, flatShading: true });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.5;
      const fl = new THREE.Mesh(new THREE.DodecahedronGeometry(0.16, 0), bMat);
      fl.position.set(Math.cos(a) * 0.3, 1.04 + (i % 3) * 0.14, Math.sin(a) * 0.3);
      g.add(fl);
    }
  }
  g.scale.setScalar(scale);
  return g;
}

/**
 * Builds a thick wall with real pierced window openings so the live AtmosphereRig sky shows through.
 * Local coordinates: u in [-length/2, +length/2], y in [0, height], inner wall face at z = 0,
 * slab extends into z in [-WALL_T, 0]. castShadow is false so the key light illuminates the stage.
 */
function buildPiercedWall(
  length: number,
  height: number,
  wallMat: THREE.Material,
  wainscotMat: THREE.Material | null,
  trimMat: THREE.Material,
  wainscotH: number,
  tileSize: number,
  openings: WindowOpening[],
  pilasterSpacing = 0,
): THREE.Group {
  const g = new THREE.Group();
  const sorted = [...openings].sort((a, b) => a.u - b.u);

  const addWallSeg = (u0: number, u1: number, y0: number, y1: number) => {
    const sw = u1 - u0;
    const sh = y1 - y0;
    if (sw <= 0.02 || sh <= 0.02) return;
    const m = new THREE.Mesh(makeUvBox(sw, sh, WALL_T, tileSize, tileSize), wallMat);
    m.position.set((u0 + u1) / 2, (y0 + y1) / 2, -WALL_T / 2);
    m.receiveShadow = true;
    g.add(m);
  };

  let cursor = -length / 2;
  for (const op of sorted) {
    const left = Math.max(-length / 2, op.u - op.w / 2);
    const right = Math.min(length / 2, op.u + op.w / 2);
    addWallSeg(cursor, left, 0, height);
    addWallSeg(left, right, 0, op.y0);
    addWallSeg(left, right, op.y1, height);

    // Window casing, sill, glass & mullions
    const fw = right - left;
    const fh = op.y1 - op.y0;
    const cx = (left + right) / 2;
    const cy = (op.y0 + op.y1) / 2;
    const frameDepth = WALL_T + 0.14;
    const frameT = 0.16;

    const topBar = new THREE.Mesh(new THREE.BoxGeometry(fw + 0.36, frameT + 0.04, frameDepth), trimMat);
    topBar.position.set(cx, op.y1 + frameT * 0.4, -WALL_T / 2);
    const sill = new THREE.Mesh(new THREE.BoxGeometry(fw + 0.56, 0.16, frameDepth + 0.24), trimMat);
    sill.position.set(cx, op.y0 - 0.05, -WALL_T / 2 + 0.1);
    const lJamb = new THREE.Mesh(new THREE.BoxGeometry(frameT, fh, frameDepth), trimMat);
    lJamb.position.set(left - frameT * 0.4, cy, -WALL_T / 2);
    const rJamb = new THREE.Mesh(new THREE.BoxGeometry(frameT, fh, frameDepth), trimMat);
    rJamb.position.set(right + frameT * 0.4, cy, -WALL_T / 2);
    g.add(topBar, sill, lJamb, rJamb);

    if (op.style === 'barred') {
      const iron = new THREE.MeshStandardMaterial({ color: '#1f2226', roughness: 0.42, metalness: 0.85 });
      const cols = Math.max(4, Math.round(fw / 0.72));
      for (let i = 1; i < cols; i++) {
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, fh, 7), iron);
        bar.position.set(left + (fw * i) / cols, cy, -WALL_T * 0.45);
        g.add(bar);
      }
      for (const fy of [0.33, 0.67]) {
        const hbar = new THREE.Mesh(new THREE.BoxGeometry(fw, 0.08, 0.08), iron);
        hbar.position.set(cx, op.y0 + fh * fy, -WALL_T * 0.45);
        g.add(hbar);
      }
    } else {
      const cols = fw >= 4.8 ? 3 : 2;
      const rows = fh >= 4.4 ? 3 : 2;
      for (let i = 1; i < cols; i++) {
        const mul = new THREE.Mesh(new THREE.BoxGeometry(0.08, fh, 0.1), trimMat);
        mul.position.set(left + (fw * i) / cols, cy, -WALL_T * 0.45);
        g.add(mul);
      }
      for (let j = 1; j < rows; j++) {
        const mul = new THREE.Mesh(new THREE.BoxGeometry(fw, 0.08, 0.1), trimMat);
        mul.position.set(cx, op.y0 + (fh * j) / rows, -WALL_T * 0.45);
        g.add(mul);
      }
      if (op.style === 'arched') {
        // Decorative arched crown trim inside header
        const archR = fw * 0.5;
        const arch = new THREE.Mesh(new THREE.TorusGeometry(archR * 0.94, 0.14, 8, 20, Math.PI), trimMat);
        arch.position.set(cx, op.y1 - 0.18, 0.04);
        arch.scale.y = 0.42;
        g.add(arch);
      }
      const glassMat = new THREE.MeshPhysicalMaterial({
        color: '#d9ecff',
        transparent: true,
        opacity: 0.13,
        roughness: 0.1,
        metalness: 0.05,
        depthWrite: false,
      });
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(fw, fh), glassMat);
      glass.position.set(cx, cy, -WALL_T * 0.46);
      g.add(glass);
    }

    if (op.curtainColor) {
      const cur = buildCurtains(fw, fh, op.curtainColor, trimMat);
      cur.position.set(cx, cy, 0);
      g.add(cur);
    }
    if (op.awningColors) {
      const awnMat = new THREE.MeshStandardMaterial({
        map: getAwningTexture(op.awningColors[0], op.awningColors[1]),
        roughness: 0.82,
      });
      const val = new THREE.Mesh(new THREE.BoxGeometry(fw + 0.5, 0.12, 0.85), awnMat);
      val.position.set(cx, op.y1 + 0.22, 0.36);
      val.rotation.x = 0.52;
      g.add(val);
    }
    if (op.herbPots) {
      for (const frac of [-0.3, 0, 0.3]) {
        const herb = buildPottedPlant(0.46, frac === 0 ? '#f0c94d' : undefined);
        herb.position.set(cx + fw * frac, op.y0 + 0.03, -0.02);
        g.add(herb);
      }
    }

    cursor = right;
  }
  addWallSeg(cursor, length / 2, 0, height);

  // Baseboard, wainscoting & dado rail (always below window sills)
  if (wainscotMat && wainscotH > 0.1) {
    const wain = new THREE.Mesh(makeUvBox(length, wainscotH, 0.09, 2.4, 2.2), wainscotMat);
    wain.position.set(0, wainscotH / 2, 0.045);
    wain.receiveShadow = true;
    const dado = new THREE.Mesh(new THREE.BoxGeometry(length, 0.14, 0.16), trimMat);
    dado.position.set(0, wainscotH + 0.05, 0.08);
    g.add(wain, dado);
  }
  const baseboard = new THREE.Mesh(new THREE.BoxGeometry(length, 0.24, 0.14), trimMat);
  baseboard.position.set(0, 0.12, 0.07);
  const crown = new THREE.Mesh(new THREE.BoxGeometry(length, 0.26, 0.22), trimMat);
  crown.position.set(0, height - 0.13, 0.11);
  g.add(baseboard, crown);

  // Optional vertical half-timber wall pilasters avoiding windows
  if (pilasterSpacing > 0) {
    const count = Math.floor(length / pilasterSpacing);
    for (let i = 0; i <= count; i++) {
      const u = -length / 2 + (length * i) / count;
      const hitsWindow = sorted.some((op) => u > op.u - op.w / 2 - 0.22 && u < op.u + op.w / 2 + 0.22);
      if (hitsWindow) continue;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.28, height, 0.18), trimMat);
      post.position.set(u, height / 2, 0.09);
      g.add(post);
    }
  }
  return g;
}

function addBeamedCeiling(
  ctx: RoomContext,
  ceilingMat: THREE.Material,
  beamMat: THREE.Material,
  edgeColor = '#1e1917',
): void {
  const slab = new THREE.Mesh(new THREE.BoxGeometry(ROOM_W + WALL_T * 2, 0.32, ROOM_D + WALL_T), ceilingMat);
  slab.position.set(0, ROOM_H + 0.16, CENTER_Z - WALL_T / 2);
  ctx.ceilingGroup.add(slab);

  const edgeMat = new THREE.MeshStandardMaterial({ color: edgeColor, roughness: 0.72 });
  const frontCap = new THREE.Mesh(new THREE.BoxGeometry(ROOM_W + WALL_T * 2 + 0.08, 0.36, 0.18), edgeMat);
  frontCap.position.set(0, ROOM_H + 0.16, FRONT_Z + 0.04);
  ctx.ceilingGroup.add(frontCap);

  // Cross rafters along X
  for (let z = BACK_Z + 1.8; z <= FRONT_Z - 1.2; z += 3.6) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(ROOM_W + 0.1, 0.42, 0.34), beamMat);
    beam.position.set(0, ROOM_H - 0.21, z);
    ctx.ceilingGroup.add(beam);
  }
  // Longitudinal ridge beam along Z
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.36, ROOM_D), beamMat);
  ridge.position.set(0, ROOM_H - 0.18, CENTER_Z);
  ctx.ceilingGroup.add(ridge);
}

function addFrontCutCaps(ctx: RoomContext, color = '#1e1917', height = ROOM_H): void {
  const capMat = new THREE.MeshStandardMaterial({ color, roughness: 0.72, metalness: 0.08 });
  const leftCap = new THREE.Mesh(new THREE.BoxGeometry(WALL_T + 0.18, height + 0.06, 0.14), capMat);
  leftCap.position.set(-HALF_W - WALL_T / 2 + 0.04, height / 2, FRONT_Z + 0.04);
  ctx.leftGroup.add(leftCap);

  const rightCap = new THREE.Mesh(new THREE.BoxGeometry(WALL_T + 0.18, height + 0.06, 0.14), capMat);
  rightCap.position.set(HALF_W + WALL_T / 2 - 0.04, height / 2, FRONT_Z + 0.04);
  ctx.rightGroup.add(rightCap);
}

function addFlameCluster(ctx: RoomContext, parent: THREE.Object3D, x: number, y: number, z: number, scale = 1, phase = 0): void {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const coalsMat = new THREE.MeshStandardMaterial({
    color: '#4e1909',
    emissive: '#ff4800',
    emissiveIntensity: 2.3,
    roughness: 0.78,
  });
  ctx.emberMats.push(coalsMat);
  const coals = new THREE.Mesh(new THREE.CylinderGeometry(0.85 * scale, 1.0 * scale, 0.24 * scale, 10), coalsMat);
  coals.position.y = 0.08 * scale;
  g.add(coals);

  const outerMat = new THREE.MeshBasicMaterial({
    color: '#ff4e0a',
    transparent: true,
    opacity: 0.58,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const midMat = new THREE.MeshBasicMaterial({
    color: '#ff9820',
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const coreMat = new THREE.MeshBasicMaterial({
    color: '#fff3ad',
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const tongue = (r: number, h: number, mat: THREE.Material, ox: number, oz: number, p: number) => {
    const geo = new THREE.ConeGeometry(r * scale, h * scale, 8, 1, false);
    geo.translate(0, h * scale * 0.5, 0);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(ox * scale, 0.14 * scale, oz * scale);
    g.add(m);
    ctx.flames.push({ mesh: m, baseScaleY: 1, phase: p });
  };
  tongue(0.58, 1.65, outerMat, 0, 0, phase);
  tongue(0.4, 1.25, midMat, 0.22, 0.06, phase + 1.4);
  tongue(0.38, 1.2, midMat, -0.24, -0.05, phase + 2.9);
  tongue(0.24, 0.84, coreMat, 0.02, 0.08, phase + 4.2);

  addHaloSprite(ctx, g, 0, 0.85 * scale, 0.15 * scale, 4.6 * scale, '#ff8028', 0.52, 0.82, 0.14, phase);
  parent.add(g);
}

function buildCandle(ctx: RoomContext, h = 0.42, r = 0.075, phase = 0, withHalo = true): THREE.Group {
  const g = new THREE.Group();
  const wax = new THREE.MeshStandardMaterial({ color: '#f3ebd6', roughness: 0.72 });
  const flameMat = new THREE.MeshStandardMaterial({
    color: '#fff6c8',
    emissive: '#ffaa30',
    emissiveIntensity: 2.6,
    roughness: 0.2,
  });
  ctx.lampMats.push(flameMat);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.06, h, 8), wax);
  body.position.y = h / 2;
  const tip = new THREE.Mesh(new THREE.ConeGeometry(r * 0.78, 0.16, 6), flameMat);
  tip.position.y = h + 0.09;
  g.add(body, tip);
  ctx.flames.push({ mesh: tip, baseScaleY: 1, phase });
  if (withHalo) {
    addHaloSprite(ctx, g, 0, h + 0.14, 0, 1.05, '#ffc66e', 0.32, 0.58, 0.08, phase);
  }
  return g;
}

function addChandelier(
  ctx: RoomContext,
  x: number,
  y: number,
  z: number,
  radius: number,
  candles: number,
  metalColor = '#212226',
): void {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const metal = new THREE.MeshStandardMaterial({ color: metalColor, roughness: 0.34, metalness: 0.86 });

  const chainLen = Math.max(0.8, ROOM_H - y);
  const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, chainLen, 6), metal);
  chain.position.y = chainLen / 2;
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.38, 10), metal);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.075, 8, 24), metal);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = -0.55;
  g.add(chain, hub, ring);

  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, Math.hypot(radius, 0.98), 6), metal);
    strut.position.set(Math.cos(a) * radius * 0.5, -0.08, Math.sin(a) * radius * 0.5);
    strut.lookAt(0, 0.42, 0);
    strut.rotateX(Math.PI / 2);
    g.add(strut);
  }
  g.position.set(x, y, z);
  for (let i = 0; i < candles; i++) {
    const a = (i / candles) * Math.PI * 2;
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.08, 0.08, 8), metal);
    cup.position.set(Math.cos(a) * radius, -0.45, Math.sin(a) * radius);
    const c = buildCandle(ctx, 0.38, 0.06, i * 1.1, i % 2 === 0);
    c.position.set(Math.cos(a) * radius, -0.41, Math.sin(a) * radius);
    g.add(cup, c);
  }
  addHaloSprite(ctx, g, 0, -0.1, 0, radius * 3.1, '#ffbe66', 0.24, 0.48, 0.05, 0.7);
  ctx.ceilingGroup.add(g);
}

function addPendantLamp(
  ctx: RoomContext,
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  shadeColor: string,
  topY = ROOM_H,
  style: 'dome' | 'lantern' = 'dome',
  phase = 0,
): void {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const metal = new THREE.MeshStandardMaterial({ color: shadeColor, roughness: 0.32, metalness: 0.82 });
  const bulbMat = new THREE.MeshStandardMaterial({
    color: '#fff3cc',
    emissive: '#ffb247',
    emissiveIntensity: 2.2,
    roughness: 0.15,
  });
  ctx.lampMats.push(bulbMat);

  const cordLen = Math.max(0.6, topY - y);
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, cordLen, 6), metal);
  cord.position.y = cordLen / 2;
  g.add(cord);

  if (style === 'dome') {
    const shade = new THREE.Mesh(
      new THREE.SphereGeometry(0.62, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.56),
      metal,
    );
    shade.position.y = -0.05;
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), bulbMat);
    bulb.position.y = -0.22;
    g.add(shade, bulb);
  } else {
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.46, 0.32, 6), metal);
    cap.position.y = 0.26;
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 0.62, 6), bulbMat);
    core.position.y = -0.14;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.2, 0.14, 6), metal);
    base.position.y = -0.5;
    g.add(cap, core, base);
  }
  addHaloSprite(
    ctx,
    g,
    0,
    -0.2,
    0,
    style === 'dome' ? 2.15 : 2.3,
    '#ffc36e',
    style === 'dome' ? 0.13 : 0.08,
    0.42,
    0.05,
    phase,
  );
  parent.add(g);
}

function addFramedArt(
  parent: THREE.Object3D,
  kind: InteriorArtKind,
  w: number,
  h: number,
  frameColor = '#3f2818',
): THREE.Group {
  const g = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: frameColor, roughness: 0.48, metalness: 0.16 });
  const backing = new THREE.Mesh(new THREE.BoxGeometry(w + 0.26, h + 0.26, 0.12), frameMat);
  const artMat = new THREE.MeshStandardMaterial({ map: getInteriorArtTexture(kind), roughness: 0.72, metalness: 0.02 });
  const canvas = new THREE.Mesh(new THREE.PlaneGeometry(w, h), artMat);
  canvas.position.z = 0.068;
  g.add(backing, canvas);
  parent.add(g);
  return g;
}

function buildHearthFireplace(
  ctx: RoomContext,
  stoneMat: THREE.Material,
  mantelMat: THREE.Material,
  width = 5.0,
  height = 4.3,
): THREE.Group {
  const g = new THREE.Group();
  const depth = 1.75;
  const darkMat = new THREE.MeshStandardMaterial({ color: '#141110', roughness: 0.96 });
  const logMat = new THREE.MeshStandardMaterial({ color: '#3b2415', roughness: 0.92 });

  // Raised hearth stone slab
  const hearth = new THREE.Mesh(makeUvBox(width + 0.8, 0.34, depth + 0.85, 2.5, 1), stoneMat);
  hearth.position.set(0, 0.17, 0.35);
  hearth.receiveShadow = true;
  g.add(hearth);

  // Flanking piers
  const openW = width * 0.52;
  const openH = height * 0.58;
  const pierW = (width - openW) / 2;
  for (const sx of [-1, 1]) {
    const pier = new THREE.Mesh(makeUvBox(pierW, height, depth, 2.4, 2.4), stoneMat);
    pier.position.set(sx * (openW / 2 + pierW / 2), height / 2, 0);
    pier.receiveShadow = true;
    g.add(pier);
  }
  // Lintel header
  const lintel = new THREE.Mesh(makeUvBox(openW, height - openH, depth, 2.4, 2.4), stoneMat);
  lintel.position.set(0, openH + (height - openH) / 2, 0);
  g.add(lintel);

  // Dark soot firebox interior
  const back = new THREE.Mesh(new THREE.BoxGeometry(openW + 0.04, openH, 0.2), darkMat);
  back.position.set(0, openH / 2 + 0.2, -depth / 2 + 0.24);
  g.add(back);

  // Heavy timber mantel shelf
  const mantel = new THREE.Mesh(new THREE.BoxGeometry(width + 0.9, 0.32, depth + 0.52), mantelMat);
  mantel.position.set(0, height + 0.12, 0.18);
  mantel.castShadow = true;
  mantel.receiveShadow = true;
  g.add(mantel);

  // Tapered chimney breast reaching ceiling
  const chimH = Math.max(2, ROOM_H - height);
  const chim = new THREE.Mesh(makeUvBox(width * 0.72, chimH, depth * 0.86, 2.4, 2.4), stoneMat);
  chim.position.set(0, height + chimH / 2, -0.06);
  g.add(chim);

  // Crossed logs + flames
  for (const a of [-0.45, 0.48]) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, openW * 0.65, 8), logMat);
    log.rotation.z = Math.PI / 2;
    log.rotation.y = a;
    log.position.set(0, 0.56, 0.08);
    g.add(log);
  }
  addFlameCluster(ctx, g, 0, 0.36, 0.1, width / 4.2, 0.5);
  return g;
}

function buildBarrel(woodMat: THREE.Material, ironMat: THREE.Material, scale = 1): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 1.5, 12), woodMat);
  body.position.y = 0.75;
  body.castShadow = true;
  body.receiveShadow = true;
  const bulge = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.92, 12), woodMat);
  bulge.position.y = 0.75;
  g.add(body, bulge);
  for (const y of [0.22, 0.75, 1.28]) {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(y === 0.75 ? 0.7 : 0.64, 0.04, 6, 16), ironMat);
    hoop.rotation.x = Math.PI / 2;
    hoop.position.y = y;
    g.add(hoop);
  }
  g.scale.setScalar(scale);
  return g;
}

function buildCrate(woodMat: THREE.Material, size = 1.25): THREE.Group {
  const g = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), woodMat);
  box.position.y = size / 2;
  box.castShadow = true;
  box.receiveShadow = true;
  const darkTrim = new THREE.MeshStandardMaterial({ color: '#3b2414', roughness: 0.84 });
  for (const sy of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(size + 0.08, 0.12, size + 0.08), darkTrim);
    rail.position.y = size / 2 + sy * (size * 0.42);
    g.add(rail);
  }
  g.add(box);
  return g;
}

function buildArchDoor(woodMat: THREE.Material, ironMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const w = 2.6;
  const h = 5.4;
  const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.48, h + 0.3, 0.24), ironMat);
  frame.position.y = (h + 0.3) / 2;
  const leaf = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.16), woodMat);
  leaf.position.set(0, h / 2, 0.08);
  leaf.receiveShadow = true;
  g.add(frame, leaf);
  for (const y of [1.2, 4.1]) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, 0.16, 0.08), ironMat);
    strap.position.set(-w * 0.14, y, 0.18);
    g.add(strap);
  }
  const brass = new THREE.MeshStandardMaterial({ color: '#c49840', roughness: 0.32, metalness: 0.85 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.04, 6, 12), brass);
  ring.position.set(w * 0.34, 2.35, 0.22);
  g.add(ring);
  return g;
}

function buildChair(woodMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.12, 1.15), woodMat);
  seat.position.y = 1.05;
  seat.castShadow = true;
  const back = new THREE.Mesh(new THREE.BoxGeometry(1.12, 1.15, 0.12), woodMat);
  back.position.set(0, 1.68, -0.5);
  back.castShadow = true;
  g.add(seat, back);
  for (const sx of [-0.46, 0.46]) {
    for (const sz of [-0.46, 0.46]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.05, 0.12), woodMat);
      leg.position.set(sx, 0.525, sz);
      leg.castShadow = true;
      g.add(leg);
    }
  }
  return g;
}

function buildStool(woodMat: THREE.Material, h = 1.38): THREE.Group {
  const g = new THREE.Group();
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.42, 0.12, 12), woodMat);
  top.position.y = h;
  top.castShadow = true;
  g.add(top);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.78;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.05, h, 6), woodMat);
    leg.position.set(Math.cos(a) * 0.28, h / 2, Math.sin(a) * 0.28);
    leg.rotation.set(Math.sin(a) * 0.08, 0, -Math.cos(a) * 0.08);
    leg.castShadow = true;
    g.add(leg);
  }
  return g;
}

function buildBottle(color: string, glowing: boolean, ctx: RoomContext, phase: number, scale = 1): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color,
    emissive: glowing ? color : '#000000',
    emissiveIntensity: glowing ? 0.58 : 0,
    roughness: 0.16,
    metalness: 0.08,
  });
  if (glowing) {
    ctx.potionMats.push({ mat, base: 0.58, phase });
  }
  const cork = new THREE.MeshStandardMaterial({ color: '#a87d4e', roughness: 0.9 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.44, 8), mat);
  body.position.y = 0.22;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 0.18, 8), mat);
  neck.position.y = 0.51;
  const stop = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.09, 6), cork);
  stop.position.y = 0.62;
  g.add(body, neck, stop);
  g.scale.setScalar(scale);
  return g;
}

function buildLoaf(scale = 1, kind: 'boule' | 'baguette' | 'croissant' = 'boule'): THREE.Mesh {
  const col = kind === 'baguette' ? '#d49546' : kind === 'croissant' ? '#df9b3c' : '#c27b35';
  const mat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.72 });
  if (kind === 'baguette') {
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.14 * scale, 0.78 * scale, 4, 8), mat);
    m.rotation.z = Math.PI / 2;
    m.position.y = 0.14 * scale;
    return m;
  }
  if (kind === 'croissant') {
    const m = new THREE.Mesh(new THREE.TorusGeometry(0.18 * scale, 0.085 * scale, 6, 10, Math.PI * 1.15), mat);
    m.rotation.x = Math.PI / 2;
    m.position.y = 0.085 * scale;
    return m;
  }
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.32 * scale, 10, 8), mat);
  m.scale.set(1.15, 0.62, 0.95);
  m.position.y = 0.18 * scale;
  return m;
}

function buildFlourSack(scale = 1): THREE.Group {
  const g = new THREE.Group();
  const cloth = new THREE.MeshStandardMaterial({ color: '#e6dcc5', roughness: 0.92 });
  const twine = new THREE.MeshStandardMaterial({ color: '#8a5a32', roughness: 0.88 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.56, 10, 8), cloth);
  body.scale.set(0.95, 1.25, 0.85);
  body.position.y = 0.62;
  body.castShadow = true;
  const neck = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.045, 6, 12), twine);
  neck.rotation.x = Math.PI / 2;
  neck.position.y = 1.24;
  const top = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.34, 8), cloth);
  top.rotation.x = Math.PI;
  top.position.y = 1.4;
  g.add(body, neck, top);
  g.scale.setScalar(scale);
  return g;
}

function buildShelfUnit(
  ctx: RoomContext,
  w: number,
  h: number,
  d: number,
  woodMat: THREE.Material,
  mode: 'books' | 'potions' | 'bakery' | 'bottles',
  rng: Rng,
): THREE.Group {
  const g = new THREE.Group();
  const backMat = new THREE.MeshStandardMaterial({ color: '#24160d', roughness: 0.88 });
  const back = new THREE.Mesh(new THREE.BoxGeometry(w - 0.1, h - 0.1, 0.08), backMat);
  back.position.set(0, h / 2, -d / 2 + 0.04);
  g.add(back);

  for (const sx of [-1, 1]) {
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.18, h, d), woodMat);
    side.position.set(sx * (w / 2 - 0.09), h / 2, 0);
    g.add(side);
  }
  const levels = Math.max(3, Math.floor(h / 1.45));
  const topCrown = new THREE.Mesh(new THREE.BoxGeometry(w + 0.24, 0.22, d + 0.16), woodMat);
  topCrown.position.set(0, h, 0.04);
  g.add(topCrown);

  const bookCols = ['#7f2b2b', '#2b4c6f', '#2f5e42', '#9e7226', '#563464', '#4d3629', '#b55632', '#2f555c'];
  const potionCols = ['#12b874', '#1a8fd1', '#e07b18', '#8434cc', '#cc2444', '#2eb845'];

  // Lower solid drawer base for potions/books
  const startLevel = mode === 'potions' ? 1 : 0;
  if (mode === 'potions') {
    const drawerBase = new THREE.Mesh(new THREE.BoxGeometry(w - 0.2, h / levels, d - 0.08), woodMat);
    drawerBase.position.set(0, (h / levels) / 2, 0.02);
    g.add(drawerBase);
  }

  for (let l = startLevel; l < levels; l++) {
    const sy = 0.24 + (l * (h - 0.45)) / levels;
    const plank = new THREE.Mesh(new THREE.BoxGeometry(w - 0.16, 0.12, d), woodMat);
    plank.position.set(0, sy, 0);
    g.add(plank);

    let cx = -w / 2 + 0.34;
    const maxX = w / 2 - 0.34;
    while (cx < maxX) {
      if (mode === 'books') {
        const bw = range(rng, 0.16, 0.3);
        if (cx + bw > maxX) break;
        if (rng() > 0.12) {
          const bh = range(rng, 0.62, 0.96);
          const bm = new THREE.MeshStandardMaterial({
            color: bookCols[Math.floor(rng() * bookCols.length)],
            roughness: 0.72,
          });
          const book = new THREE.Mesh(new THREE.BoxGeometry(bw - 0.02, bh, d * 0.68), bm);
          book.position.set(cx + bw / 2, sy + 0.06 + bh / 2, 0.04);
          if (rng() < 0.08) book.rotation.z = range(rng, -0.14, 0.14);
          g.add(book);
        }
        cx += bw;
      } else if (mode === 'potions') {
        const step = range(rng, 0.42, 0.6);
        if (cx + step > maxX) break;
        if (rng() > 0.14) {
          const col = potionCols[Math.floor(rng() * potionCols.length)];
          const glowing = rng() < 0.78;
          const b = buildBottle(col, glowing, ctx, rng() * 6.28, range(rng, 0.85, 1.32));
          b.position.set(cx + step * 0.45, sy + 0.06, range(rng, -0.14, 0.18));
          g.add(b);
        }
        cx += step;
      } else if (mode === 'bottles') {
        const step = range(rng, 0.4, 0.56);
        if (cx + step > maxX) break;
        if (rng() > 0.18) {
          const cols = ['#8c3b1c', '#2e6b3e', '#c97e24', '#5c2428', '#b89632'];
          const b = buildBottle(cols[Math.floor(rng() * cols.length)], false, ctx, 0, range(rng, 0.95, 1.35));
          b.position.set(cx + step * 0.45, sy + 0.06, range(rng, -0.1, 0.16));
          g.add(b);
        }
        cx += step;
      } else {
        // Bakery shelf
        const step = range(rng, 0.76, 1.02);
        if (cx + step > maxX) break;
        const pick = rng();
        if (pick < 0.55) {
          const loaf = buildLoaf(range(rng, 0.9, 1.2), 'boule');
          loaf.position.set(cx + step * 0.45, sy + 0.24, 0.06);
          g.add(loaf);
        } else if (pick < 0.8) {
          const jarMat = new THREE.MeshStandardMaterial({
            color: rng() < 0.5 ? '#c44536' : '#e0a938',
            roughness: 0.26,
          });
          const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.46, 8), jarMat);
          jar.position.set(cx + step * 0.45, sy + 0.29, 0.06);
          g.add(jar);
        } else {
          const bag = buildLoaf(0.85, 'baguette');
          bag.position.set(cx + step * 0.45, sy + 0.2, 0.08);
          g.add(bag);
        }
        cx += step;
      }
    }
  }
  return g;
}

function buildInteriorFountain(ctx: RoomContext): THREE.Group {
  const g = new THREE.Group();
  const stoneMaps = getWallMaps('stone', '#a69f92', '#686258', 1, 1);
  const stone = new THREE.MeshStandardMaterial({
    map: stoneMaps.map,
    bumpMap: stoneMaps.bumpMap,
    bumpScale: 0.04,
    roughness: 0.82,
  });

  const basin = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.65, 0.88, 12), stone);
  basin.position.y = 0.44;
  basin.castShadow = true;
  basin.receiveShadow = true;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(2.32, 0.2, 8, 20), stone);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.88;

  const waterMat = new THREE.MeshPhysicalMaterial({
    color: '#2e8ca3',
    roughness: 0.08,
    metalness: 0.1,
    clearcoat: 1,
    transparent: true,
    opacity: 0.88,
  });
  ctx.fountainWater = waterMat;

  const water = new THREE.Mesh(new THREE.CircleGeometry(2.2, 20), waterMat);
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0.91;
  const upperWater = new THREE.Mesh(new THREE.CircleGeometry(1.04, 16), waterMat);
  upperWater.rotation.x = -Math.PI / 2;
  upperWater.position.y = 2.54;

  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.56, 1.9, 10), stone);
  pillar.position.y = 1.4;
  pillar.castShadow = true;
  const upperBowl = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 0.42, 0.48, 12), stone);
  upperBowl.position.y = 2.28;
  upperBowl.castShadow = true;
  const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.24, 0.6, 8), stone);
  finial.position.y = 2.78;

  const jet = new THREE.Group();
  jet.position.y = 3.04;
  const streamMat = new THREE.MeshBasicMaterial({
    color: '#d8f7ff',
    transparent: true,
    opacity: 0.55,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.08, 0),
      new THREE.Vector3(Math.cos(a) * 0.22, 0.72, Math.sin(a) * 0.22),
      new THREE.Vector3(Math.cos(a) * 0.54, 0.34, Math.sin(a) * 0.54),
      new THREE.Vector3(Math.cos(a) * 0.7, -0.52, Math.sin(a) * 0.7),
    ]);
    jet.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.028, 5, false), streamMat));
  }
  ctx.fountainJet = jet;
  addHaloSprite(ctx, jet, 0, 0.68, 0, 0.9, '#e8fbff', 0.42, 0.52, 0.05, 0.4);

  g.add(basin, rim, water, upperWater, pillar, upperBowl, finial, jet);
  addContactAo(g, 0, 0, 6.4, 6.4, 0.52);
  return g;
}

function buildDwarfTree(rng: Rng, hasCitrus = false): THREE.Group {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#5b3c24', roughness: 0.92 });
  const leafA = new THREE.MeshStandardMaterial({ color: '#336b32', roughness: 0.78, flatShading: true });
  const leafB = new THREE.MeshStandardMaterial({ color: '#528f3d', roughness: 0.74, flatShading: true });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.28, 3.0, 7), trunkMat);
  trunk.position.y = 1.5;
  trunk.castShadow = true;
  g.add(trunk);

  const offsets: [number, number, number, number][] = [
    [0, 3.25, 0, 1.15],
    [0.62, 2.95, 0.36, 0.78],
    [-0.58, 3.05, -0.28, 0.82],
    [0.12, 3.95, -0.18, 0.76],
  ];
  offsets.forEach(([ox, oy, oz, r], idx) => {
    const c = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), idx % 2 === 0 ? leafA : leafB);
    c.position.set(ox, oy, oz);
    c.rotation.set(rng() * 2, rng() * 2, rng() * 2);
    c.castShadow = true;
    g.add(c);
  });
  if (hasCitrus) {
    const fruitMat = new THREE.MeshStandardMaterial({ color: '#f2871d', roughness: 0.38 });
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + 0.3;
      const f = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), fruitMat);
      f.position.set(Math.cos(a) * 1.05, 2.75 + (i % 3) * 0.42, Math.sin(a) * 0.98);
      g.add(f);
    }
  }
  return g;
}

/* -------------------------------------------------------------------------- */
/*  1. PENGINAPAN (Warm Medieval Timber & Stone Tavern)                       */
/* -------------------------------------------------------------------------- */
function populateTavern(ctx: RoomContext): { pos: [number, number, number]; target: [number, number, number] } {
  const rng = makeRng(101);
  const floorMaps = getWoodFloorMaps('#6b4426', '#2a160a', 5, 4);
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorMaps.map,
    normalMap: floorMaps.normalMap,
    roughnessMap: floorMaps.roughnessMap,
    roughness: 0.62,
    metalness: 0.04,
  });
  addFloorPlinth(ctx, floorMat, '#211610');
  addRug(ctx, 8.8, 6.8, '#7a2224', '#c9973b', '#efe2c6', 0, -0.8);

  const plasterMat = matFromWall('plaster', '#d8c3a0', '#9f8662', 0.9, 0.04);
  const wainMat = matFromWall('timber', '#4c2f1b', '#221309', 0.74, 0.06);
  const timberMat = new THREE.MeshStandardMaterial({ color: '#382112', roughness: 0.66, metalness: 0.04 });
  const oakMat = new THREE.MeshStandardMaterial({ color: '#6c4427', roughness: 0.54, metalness: 0.04 });
  const topOakMat = new THREE.MeshStandardMaterial({ color: '#54321a', roughness: 0.32, metalness: 0.06 });
  const stoneMat = matFromWall('stone', '#6e685f', '#35312c', 0.88, 0.07);
  const ironMat = new THREE.MeshStandardMaterial({ color: '#212327', roughness: 0.4, metalness: 0.84 });
  const brassMat = new THREE.MeshStandardMaterial({ color: '#c4963e', roughness: 0.3, metalness: 0.85 });

  const backWall = buildPiercedWall(
    ROOM_W + WALL_T * 2,
    ROOM_H,
    plasterMat,
    wainMat,
    timberMat,
    2.4,
    3.6,
    [{ u: 4.8, w: 5.4, y0: 3.1, y1: 7.5, style: 'mullion' }],
    5.5,
  );
  backWall.position.set(0, 0, BACK_Z);
  ctx.backGroup.add(backWall);

  const leftWall = buildPiercedWall(
    ROOM_D,
    ROOM_H,
    plasterMat,
    wainMat,
    timberMat,
    2.4,
    3.6,
    [{ u: 3.4, w: 3.8, y0: 3.3, y1: 7.2, style: 'mullion' }],
    4.5,
  );
  leftWall.position.set(-HALF_W, 0, CENTER_Z);
  leftWall.rotation.y = Math.PI / 2;
  ctx.leftGroup.add(leftWall);

  const rightWall = buildPiercedWall(ROOM_D, ROOM_H, plasterMat, wainMat, timberMat, 2.4, 3.6, [], 4.5);
  rightWall.position.set(HALF_W, 0, CENTER_Z);
  rightWall.rotation.y = -Math.PI / 2;
  ctx.rightGroup.add(rightWall);

  addFrontCutCaps(ctx, '#211610');
  const ceilMat = new THREE.MeshStandardMaterial({ color: '#472d1b', roughness: 0.88 });
  addBeamedCeiling(ctx, ceilMat, timberMat, '#211610');

  // Stone hearth fireplace (back-left)
  const hearth = buildHearthFireplace(ctx, stoneMat, timberMat, 5.2, 4.4);
  hearth.position.set(-4.2, 0, BACK_Z + 0.9);
  ctx.backGroup.add(hearth);
  for (const ox of [-1.75, 1.55]) {
    const c = buildCandle(ctx, 0.45, 0.08, ox);
    c.position.set(-4.2 + ox, 4.7, BACK_Z + 1.45);
    ctx.backGroup.add(c);
  }
  const mantelArt = addFramedArt(ctx.backGroup, 'landscape', 2.4, 1.75, '#3b2414');
  mantelArt.position.set(-4.2, 6.25, BACK_Z + 1.75);

  // Crimson & gold hanging wall banner (mounted cleanly in front of the center timber pilaster)
  const bannerMat = new THREE.MeshStandardMaterial({ color: '#8c2224', roughness: 0.85 });
  const bannerRod = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 2.15, 8), timberMat);
  bannerRod.rotation.z = Math.PI / 2;
  bannerRod.position.set(0, 8.2, BACK_Z + 0.25);
  const banner = new THREE.Mesh(new THREE.BoxGeometry(1.75, 4.0, 0.08), bannerMat);
  banner.position.set(0, 6.15, BACK_Z + 0.25);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.65, 0.1), brassMat);
  stripe.position.set(0, 6.15, BACK_Z + 0.27);
  ctx.backGroup.add(bannerRod, banner, stripe);

  // Wooden bar counter + paneled trim + stools + back-bar shelf (right side)
  const barGroup = new THREE.Group();
  const barBody = new THREE.Mesh(new THREE.BoxGeometry(1.85, 2.05, 8.8), oakMat);
  barBody.position.set(7.35, 1.025, -1.6);
  barBody.castShadow = true;
  barBody.receiveShadow = true;
  for (let i = 0; i < 4; i++) {
    const pz = -4.8 + i * 2.12;
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.32, 1.65), timberMat);
    panel.position.set(6.41, 1.08, pz);
    barGroup.add(panel);
  }
  const barTop = new THREE.Mesh(new THREE.BoxGeometry(2.28, 0.18, 9.2), topOakMat);
  barTop.position.set(7.35, 2.12, -1.6);
  barTop.castShadow = true;
  barTop.receiveShadow = true;
  const footRail = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 8.6, 8), brassMat);
  footRail.rotation.x = Math.PI / 2;
  footRail.position.set(6.22, 0.36, -1.6);
  barGroup.add(barBody, barTop, footRail);
  // Bottles & tankards on bar
  const tankardMat = new THREE.MeshStandardMaterial({ color: '#7d4f28', roughness: 0.62 });
  for (const bz of [-4.4, -2.5, -0.4, 1.5]) {
    const b = buildBottle(bz < -1 ? '#2e6b3e' : '#b8681f', false, ctx, 0, 1.15);
    b.position.set(7.55, 2.21, bz);
    barGroup.add(b);
  }
  for (const tz of [-3.4, 0.4]) {
    const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 0.34, 8), tankardMat);
    mug.position.set(6.85, 2.38, tz);
    barGroup.add(mug);
  }
  const barCandle = buildCandle(ctx, 0.42, 0.08, 2.2);
  barCandle.position.set(7.1, 2.21, -1.5);
  barGroup.add(barCandle);
  addContactAo(ctx.rightGroup, 7.35, -1.6, 3.0, 9.8, 0.5);
  ctx.rightGroup.add(barGroup);

  for (const sz of [-3.8, -1.6, 0.6]) {
    const stool = buildStool(oakMat, 1.38);
    stool.position.set(5.55, 0, sz);
    ctx.root.add(stool);
    addContactAo(ctx.root, 5.55, sz, 1.3, 1.3, 0.42);
  }

  const backShelf = buildShelfUnit(ctx, 7.6, 6.2, 0.9, timberMat, 'bottles', rng);
  backShelf.position.set(HALF_W - 0.52, 2.15, -1.6);
  backShelf.rotation.y = -Math.PI / 2;
  ctx.rightGroup.add(backShelf);

  for (const [bx, bz] of [[8.8, -7.2], [7.2, -7.6], [9.1, 4.6]] as [number, number][]) {
    const br = buildBarrel(oakMat, ironMat, 1.12);
    br.position.set(bx, 0, bz);
    ctx.rightGroup.add(br);
    addContactAo(ctx.rightGroup, bx, bz, 2.0, 2.0, 0.48);
  }

  // Round dining table & 2 chairs (left freestanding)
  const table = new THREE.Group();
  table.position.set(-7.2, 0, -1.0);
  const tTop = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.5, 0.16, 16), topOakMat);
  tTop.position.y = 1.68;
  tTop.castShadow = true;
  tTop.receiveShadow = true;
  const tPed = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.52, 1.65, 10), timberMat);
  tPed.position.y = 0.825;
  tPed.castShadow = true;
  const tCandle = buildCandle(ctx, 0.44, 0.08, 3.8);
  tCandle.position.set(0, 1.76, 0);
  table.add(tTop, tPed, tCandle);
  ctx.root.add(table);
  addContactAo(ctx.root, -7.2, -1.0, 3.6, 3.6, 0.48);

  const chA = buildChair(oakMat);
  chA.position.set(-9.15, 0, -1.1);
  chA.rotation.y = Math.PI / 2;
  const chB = buildChair(oakMat);
  chB.position.set(-5.25, 0, -0.8);
  chB.rotation.y = -Math.PI / 2 - 0.25;
  ctx.root.add(chA, chB);

  const door = buildArchDoor(timberMat, ironMat);
  door.position.set(-HALF_W + 0.04, 0, 4.2);
  door.rotation.y = Math.PI / 2;
  ctx.leftGroup.add(door);

  const cornerBarrel = buildBarrel(oakMat, ironMat, 1.05);
  cornerBarrel.position.set(-9.0, 0, -7.4);
  ctx.backGroup.add(cornerBarrel);

  // Chandelier & lighting (max 3 point lights)
  addChandelier(ctx, 0, 7.65, -1.2, 2.05, 8, '#1f2125');
  addPointLight(ctx, -4.0, 2.6, BACK_Z + 3.0, '#ff8630', 30, 56, 30, 1.38, 0.14, 9.2, 0.2);
  addPointLight(ctx, 0, 6.9, -0.8, '#ffc074', 24, 48, 36, 1.32, 0.05, 6.0, 1.8);
  addPointLight(ctx, 6.2, 4.2, -1.2, '#ffae54', 10, 24, 22, 1.45, 0.06, 7.1, 3.1);

  return { pos: [3.2, 3.8, -1.6], target: [-4.2, 2.8, -8.4] };
}

/* -------------------------------------------------------------------------- */
/*  2. TOKO ROTI (Bright Warm Artisan Bakery)                                 */
/* -------------------------------------------------------------------------- */
function populateBakery(ctx: RoomContext): { pos: [number, number, number]; target: [number, number, number] } {
  const rng = makeRng(202);
  const tileMaps = getCheckerTileMaps('#f0e4cc', '#c77752', '#7d5f49', 6, 5);
  const floorMat = new THREE.MeshStandardMaterial({
    map: tileMaps.map,
    bumpMap: tileMaps.bumpMap,
    bumpScale: 0.03,
    roughness: 0.42,
    metalness: 0.04,
  });
  addFloorPlinth(ctx, floorMat, '#2b1e16');
  addRug(ctx, 8.2, 6.0, '#b8683c', '#f0e2c4', '#4d6b52', 0, -0.8);

  const plasterMat = matFromWall('plaster', '#f2e5cb', '#c9b692', 0.88, 0.03);
  const sageMat = matFromWall('timber', '#5c785f', '#384c3a', 0.72, 0.04);
  const honeyWood = new THREE.MeshStandardMaterial({ color: '#9c6a3b', roughness: 0.56, metalness: 0.02 });
  const darkWood = new THREE.MeshStandardMaterial({ color: '#613c1f', roughness: 0.52 });
  const brickMat = matFromWall('brick', '#b04e36', '#5e281b', 0.88, 0.08);
  const ironMat = new THREE.MeshStandardMaterial({ color: '#262423', roughness: 0.42, metalness: 0.82 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#e8f6ff',
    transparent: true,
    opacity: 0.22,
    roughness: 0.08,
    depthWrite: false,
  });

  const backWall = buildPiercedWall(
    ROOM_W + WALL_T * 2,
    ROOM_H,
    plasterMat,
    sageMat,
    honeyWood,
    2.3,
    3.6,
    [{ u: 5.8, w: 5.4, y0: 3.0, y1: 7.4, style: 'mullion', awningColors: ['#c44d34', '#f4ead6'], herbPots: true }],
    0,
  );
  backWall.position.set(0, 0, BACK_Z);
  ctx.backGroup.add(backWall);

  const leftWall = buildPiercedWall(
    ROOM_D,
    ROOM_H,
    plasterMat,
    sageMat,
    honeyWood,
    2.3,
    3.6,
    [{ u: 2.2, w: 3.8, y0: 3.2, y1: 7.0, style: 'mullion', herbPots: true }],
    0,
  );
  leftWall.position.set(-HALF_W, 0, CENTER_Z);
  leftWall.rotation.y = Math.PI / 2;
  ctx.leftGroup.add(leftWall);

  const rightWall = buildPiercedWall(ROOM_D, ROOM_H, plasterMat, sageMat, honeyWood, 2.3, 3.6, [], 0);
  rightWall.position.set(HALF_W, 0, CENTER_Z);
  rightWall.rotation.y = -Math.PI / 2;
  ctx.rightGroup.add(rightWall);

  addFrontCutCaps(ctx, '#2b1e16');
  const ceilMat = new THREE.MeshStandardMaterial({ color: '#e6d8be', roughness: 0.9 });
  addBeamedCeiling(ctx, ceilMat, honeyWood, '#2b1e16');

  // Arched brick baking oven (back-left)
  const oven = new THREE.Group();
  oven.position.set(-5.2, 0, BACK_Z + 1.45);
  const base = new THREE.Mesh(makeUvBox(5.2, 2.1, 2.8, 2.2, 2.2), brickMat);
  base.position.y = 1.05;
  base.receiveShadow = true;
  const niche = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 1.35, 0.3),
    new THREE.MeshStandardMaterial({ color: '#1b120d', roughness: 0.96 }),
  );
  niche.position.set(0, 0.72, 1.32);
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(2.45, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.54),
    brickMat,
  );
  dome.position.y = 2.05;
  dome.scale.set(1.04, 1.15, 0.52);
  const mouthFrame = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.28, 8, 18, Math.PI), brickMat);
  mouthFrame.position.set(0, 2.15, 1.38);
  const mouthHole = new THREE.Mesh(
    new THREE.CircleGeometry(1.14, 16, 0, Math.PI),
    new THREE.MeshStandardMaterial({ color: '#1b0702', emissive: '#ff4800', emissiveIntensity: 0.72, roughness: 0.85 }),
  );
  mouthHole.position.set(0, 2.15, 1.36);
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(3.35, 0.22, 0.92), brickMat);
  shelf.position.set(0, 2.08, 1.72);
  const flue = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.92, ROOM_H - 4.2, 12), brickMat);
  flue.position.set(0, 4.2 + (ROOM_H - 4.2) / 2, -0.1);
  // Wooden bread peel leaning beside oven
  const peelHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 3.9, 6), honeyWood);
  peelHandle.position.set(3.05, 2.05, 0.95);
  peelHandle.rotation.z = 0.18;
  const peelBlade = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.09, 1.08), honeyWood);
  peelBlade.position.set(2.72, 3.88, 0.95);
  peelBlade.rotation.z = -1.35;
  oven.add(base, niche, dome, mouthFrame, mouthHole, shelf, flue, peelHandle, peelBlade);
  addFlameCluster(ctx, oven, 0, 2.18, 1.48, 0.82, 1.1);
  ctx.backGroup.add(oven);

  // Framed chalkboard menu (center-back, mounted above Aria's head)
  const menu = addFramedArt(ctx.backGroup, 'bakeryMenu', 3.4, 2.45, '#59361b');
  menu.position.set(0.2, 6.45, BACK_Z + 0.14);

  // Glass-front pastry display counter (right)
  const counter = new THREE.Group();
  const cBase = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.75, 8.2), sageMat);
  cBase.position.set(6.8, 0.875, -1.5);
  cBase.castShadow = true;
  cBase.receiveShadow = true;
  const cTop = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.14, 8.45), honeyWood);
  cTop.position.set(6.8, 1.82, -1.5);
  const vitrine = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.15, 6.2), glassMat);
  vitrine.position.set(6.68, 2.46, -1.8);
  const vFrameTop = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.08, 6.28), honeyWood);
  vFrameTop.position.set(6.68, 3.04, -1.8);
  counter.add(cBase, cTop, vitrine, vFrameTop);

  // Stocked breads & pastries inside display
  for (let i = 0; i < 6; i++) {
    const z = -4.2 + i * 0.98;
    const loaf = buildLoaf(1.1, i % 3 === 0 ? 'boule' : i % 3 === 1 ? 'baguette' : 'croissant');
    loaf.position.set(6.68, 2.08, z);
    loaf.rotation.y = Math.PI / 2;
    counter.add(loaf);
  }
  // 2-tier frosted cake on end of counter
  const frost = new THREE.MeshStandardMaterial({ color: '#fff7e8', roughness: 0.45 });
  const berry = new THREE.MeshStandardMaterial({ color: '#d63e4f', roughness: 0.32 });
  const tier1 = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.48, 0.36, 14), frost);
  tier1.position.set(6.75, 2.08, 1.95);
  const tier2 = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.32, 0.28, 14), frost);
  tier2.position.set(6.75, 2.38, 1.95);
  const cherry = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), berry);
  cherry.position.set(6.75, 2.58, 1.95);
  counter.add(tier1, tier2, cherry);
  ctx.rightGroup.add(counter);
  addContactAo(ctx.rightGroup, 6.8, -1.5, 2.9, 9.2, 0.44);

  const bShelf = buildShelfUnit(ctx, 7.8, 6.4, 0.95, honeyWood, 'bakery', rng);
  bShelf.position.set(HALF_W - 0.52, 2.1, -1.5);
  bShelf.rotation.y = -Math.PI / 2;
  ctx.rightGroup.add(bShelf);

  for (const [fx, fz, sc] of [[8.4, 3.8, 1.12], [7.2, 4.2, 0.9], [-8.6, 3.0, 1.05]] as [number, number, number][]) {
    const sack = buildFlourSack(sc);
    sack.position.set(fx, 0, fz);
    (fx > 0 ? ctx.rightGroup : ctx.leftGroup).add(sack);
  }

  // Baker's prep table (left freestanding)
  const prep = new THREE.Group();
  prep.position.set(-7.3, 0, -0.8);
  const pTop = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.16, 4.6), honeyWood);
  pTop.position.y = 1.72;
  pTop.castShadow = true;
  pTop.receiveShadow = true;
  prep.add(pTop);
  for (const sx of [-1.05, 1.05]) {
    for (const sz of [-2.0, 2.0]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.7, 0.18), darkWood);
      leg.position.set(sx, 0.85, sz);
      leg.castShadow = true;
      prep.add(leg);
    }
  }
  const flourDust = new THREE.Mesh(
    new THREE.CircleGeometry(0.85, 12),
    new THREE.MeshStandardMaterial({ color: '#faf6ec', roughness: 0.96, polygonOffset: true, polygonOffsetFactor: -1 }),
  );
  flourDust.rotation.x = -Math.PI / 2;
  flourDust.position.set(0.1, 1.81, -0.2);
  const dough = buildLoaf(1.15, 'boule');
  dough.material = new THREE.MeshStandardMaterial({ color: '#f3dfb8', roughness: 0.78 });
  dough.position.set(0.05, 1.98, -0.2);
  const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.95, 8), darkWood);
  pin.rotation.z = Math.PI / 2;
  pin.rotation.y = 0.45;
  pin.position.set(0.25, 1.88, 0.85);
  prep.add(flourDust, dough, pin);
  ctx.root.add(prep);
  addContactAo(ctx.root, -7.3, -0.8, 3.4, 5.4, 0.42);

  const door = buildArchDoor(honeyWood, ironMat);
  door.position.set(-HALF_W + 0.04, 0, 4.4);
  door.rotation.y = Math.PI / 2;
  ctx.leftGroup.add(door);

  // 3 brass pendant lamps + lighting
  addPendantLamp(ctx, ctx.ceilingGroup, -5.0, 7.65, -1.0, '#c7963e', ROOM_H, 'dome', 0.3);
  addPendantLamp(ctx, ctx.ceilingGroup, 0, 7.9, -1.2, '#c7963e', ROOM_H, 'dome', 1.4);
  addPendantLamp(ctx, ctx.ceilingGroup, 5.6, 7.65, -1.5, '#c7963e', ROOM_H, 'dome', 2.6);

  addPointLight(ctx, -5.0, 3.4, BACK_Z + 3.8, '#ff8833', 28, 52, 28, 1.4, 0.12, 8.6, 0.4);
  addPointLight(ctx, 0.5, 6.8, -0.8, '#ffd499', 26, 52, 38, 1.3, 0.03, 5.2, 1.5);
  addPointLight(ctx, 6.0, 5.4, -1.5, '#ffdfad', 16, 30, 24, 1.4, 0.03, 5.8, 2.9);

  return { pos: [2.6, 3.9, -1.4], target: [-5.0, 3.0, -8.0] };
}

/* -------------------------------------------------------------------------- */
/*  3. RUMAH KAYU (Cozy Timber Cottage Bedroom & Study)                       */
/* -------------------------------------------------------------------------- */
function populateCottage(ctx: RoomContext): { pos: [number, number, number]; target: [number, number, number] } {
  const rng = makeRng(303);
  const floorMaps = getWoodFloorMaps('#825836', '#3d2514', 5, 4);
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorMaps.map,
    normalMap: floorMaps.normalMap,
    roughnessMap: floorMaps.roughnessMap,
    roughness: 0.6,
    metalness: 0.03,
  });
  addFloorPlinth(ctx, floorMat, '#231811');
  addRug(ctx, 8.6, 6.4, '#2f5941', '#e8d8b5', '#c9933b', 0, -0.8);

  const plasterMat = matFromWall('plaster', '#e8dcc8', '#b5a387', 0.9, 0.03);
  const cedarMat = matFromWall('timber', '#6b4528', '#331f10', 0.72, 0.05);
  const trimMat = new THREE.MeshStandardMaterial({ color: '#4d2f1a', roughness: 0.64 });
  const oakMat = new THREE.MeshStandardMaterial({ color: '#784e2e', roughness: 0.56 });
  const stoneMat = matFromWall('stone', '#7c766d', '#403c36', 0.88, 0.06);

  const backWall = buildPiercedWall(
    ROOM_W + WALL_T * 2,
    ROOM_H,
    plasterMat,
    cedarMat,
    trimMat,
    2.2,
    3.6,
    [{ u: 0, w: 5.4, y0: 2.9, y1: 7.7, style: 'mullion', curtainColor: '#3a6659' }],
    5.5,
  );
  backWall.position.set(0, 0, BACK_Z);
  ctx.backGroup.add(backWall);

  const leftWall = buildPiercedWall(ROOM_D, ROOM_H, plasterMat, cedarMat, trimMat, 2.2, 3.6, [], 4.5);
  leftWall.position.set(-HALF_W, 0, CENTER_Z);
  leftWall.rotation.y = Math.PI / 2;
  ctx.leftGroup.add(leftWall);

  const rightWall = buildPiercedWall(ROOM_D, ROOM_H, plasterMat, cedarMat, trimMat, 2.2, 3.6, [], 4.5);
  rightWall.position.set(HALF_W, 0, CENTER_Z);
  rightWall.rotation.y = -Math.PI / 2;
  ctx.rightGroup.add(rightWall);

  addFrontCutCaps(ctx, '#231811');
  const ceilMat = new THREE.MeshStandardMaterial({ color: '#5c3c24', roughness: 0.86 });
  addBeamedCeiling(ctx, ceilMat, trimMat, '#231811');

  // Cushioned window seat below center window
  const wSeat = new THREE.Mesh(new THREE.BoxGeometry(5.8, 1.05, 1.65), oakMat);
  wSeat.position.set(0, 0.525, BACK_Z + 0.88);
  const wCush = new THREE.Mesh(
    new THREE.BoxGeometry(5.55, 0.28, 1.48),
    new THREE.MeshStandardMaterial({ color: '#c87246', roughness: 0.9 }),
  );
  wCush.position.set(0, 1.18, BACK_Z + 0.88);
  ctx.backGroup.add(wSeat, wCush);
  for (const [px, col] of [[-1.9, '#e8d7b0'], [0, '#3e6e5c'], [1.9, '#d6a442']] as [number, string][]) {
    const pil = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.72, 0.34),
      new THREE.MeshStandardMaterial({ color: col, roughness: 0.92 }),
    );
    pil.position.set(px, 1.62, BACK_Z + 0.38);
    pil.rotation.x = -0.22;
    ctx.backGroup.add(pil);
  }

  // Cozy four-poster bed (left-back, headboard against left wall)
  const bed = new THREE.Group();
  bed.position.set(-8.1, 0, -4.8);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(4.9, 0.72, 3.8), trimMat);
  frame.position.y = 0.56;
  frame.castShadow = true;
  const mattress = new THREE.Mesh(
    new THREE.BoxGeometry(4.65, 0.52, 3.55),
    new THREE.MeshStandardMaterial({ color: '#f2ead8', roughness: 0.92 }),
  );
  mattress.position.y = 1.12;
  const quilt = new THREE.Mesh(
    new THREE.BoxGeometry(3.55, 0.42, 3.68),
    new THREE.MeshStandardMaterial({ color: '#b85037', roughness: 0.92 }),
  );
  quilt.position.set(0.55, 1.24, 0);
  const throwBlanket = new THREE.Mesh(
    new THREE.BoxGeometry(1.15, 0.46, 3.74),
    new THREE.MeshStandardMaterial({ color: '#d49d3b', roughness: 0.92 }),
  );
  throwBlanket.position.set(1.75, 1.26, 0);
  const headboard = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.55, 3.8), trimMat);
  headboard.position.set(-2.38, 1.55, 0);
  bed.add(frame, mattress, quilt, throwBlanket, headboard);
  for (const sx of [-2.4, 2.4]) {
    for (const sz of [-1.82, 1.82]) {
      const ph = sx < 0 ? 3.15 : 2.15;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, ph, 0.22), trimMat);
      post.position.set(sx, ph / 2, sz);
      bed.add(post);
    }
  }
  const pillowMat = new THREE.MeshStandardMaterial({ color: '#faf4e6', roughness: 0.94 });
  for (const pz of [-0.85, 0.85]) {
    const pil = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.36, 1.32), pillowMat);
    pil.position.set(-1.68, 1.52, pz);
    pil.rotation.z = -0.18;
    bed.add(pil);
  }
  ctx.leftGroup.add(bed);
  addContactAo(ctx.leftGroup, -8.1, -4.8, 5.8, 4.6, 0.5);

  // Nightstand + candle
  const ns = new THREE.Mesh(new THREE.BoxGeometry(1.25, 1.35, 1.25), oakMat);
  ns.position.set(-9.9, 0.675, -1.8);
  const nsCandle = buildCandle(ctx, 0.38, 0.075, 1.6);
  nsCandle.position.set(-9.8, 1.36, -1.8);
  ctx.leftGroup.add(ns, nsCandle);

  // Compact stone hearth fireplace (back-right)
  const hearth = buildHearthFireplace(ctx, stoneMat, trimMat, 4.2, 3.9);
  hearth.position.set(6.4, 0, BACK_Z + 0.9);
  ctx.backGroup.add(hearth);
  const hPlant = buildPottedPlant(0.68, '#e87a90');
  hPlant.position.set(7.75, 4.2, BACK_Z + 1.65);
  const hCandle = buildCandle(ctx, 0.4, 0.07, 4.1);
  hCandle.position.set(5.15, 4.2, BACK_Z + 1.65);
  ctx.backGroup.add(hPlant, hCandle);

  // Tall loaded bookshelf + armchair (right side)
  const shelf = buildShelfUnit(ctx, 5.6, 6.8, 1.0, oakMat, 'books', rng);
  shelf.position.set(HALF_W - 0.56, 0, -1.2);
  shelf.rotation.y = -Math.PI / 2;
  ctx.rightGroup.add(shelf);

  const armChair = new THREE.Group();
  armChair.position.set(6.8, 0, -2.0);
  armChair.rotation.y = -0.58;
  const uph = new THREE.MeshStandardMaterial({ color: '#335943', roughness: 0.9 });
  const acSeat = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.72, 1.85), uph);
  acSeat.position.y = 0.62;
  acSeat.castShadow = true;
  const acBack = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.55, 0.42), uph);
  acBack.position.set(0, 1.52, -0.72);
  acBack.castShadow = true;
  for (const sx of [-0.88, 0.88]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.95, 1.85), uph);
    arm.position.set(sx, 0.98, 0);
    armChair.add(arm);
  }
  armChair.add(acSeat, acBack);
  ctx.root.add(armChair);
  addContactAo(ctx.root, 6.8, -2.0, 2.8, 2.8, 0.46);

  // Study desk & chair (left-front)
  const desk = new THREE.Group();
  desk.position.set(-9.1, 0, 2.4);
  const dTop = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.14, 3.8), oakMat);
  dTop.position.y = 1.65;
  dTop.castShadow = true;
  desk.add(dTop);
  for (const sz of [-1.45, 1.45]) {
    const ped = new THREE.Mesh(new THREE.BoxGeometry(1.85, 1.6, 0.72), trimMat);
    ped.position.set(0, 0.8, sz);
    desk.add(ped);
  }
  const openBook = new THREE.Mesh(
    new THREE.BoxGeometry(0.75, 0.08, 1.05),
    new THREE.MeshStandardMaterial({ color: '#f7f0dc', roughness: 0.88 }),
  );
  openBook.position.set(-0.08, 1.76, -0.1);
  const dCandle = buildCandle(ctx, 0.4, 0.075, 2.9);
  dCandle.position.set(-0.45, 1.72, -1.1);
  desk.add(openBook, dCandle);
  ctx.leftGroup.add(desk);

  const dChair = buildChair(oakMat);
  dChair.position.set(-7.3, 0, 2.4);
  dChair.rotation.y = -Math.PI / 2;
  ctx.root.add(dChair);

  const artL = addFramedArt(ctx.leftGroup, 'landscape', 3.0, 2.1, '#4a2e19');
  artL.position.set(-HALF_W + 0.16, 5.2, 2.4);
  artL.rotation.y = Math.PI / 2;

  const artB = addFramedArt(ctx.backGroup, 'botanical', 2.2, 2.6, '#4a2e19');
  artB.position.set(-5.8, 5.4, BACK_Z + 0.16);

  const plantR = buildPottedPlant(1.35, '#f2c14e');
  plantR.position.set(8.6, 0, 4.2);
  ctx.rightGroup.add(plantR);

  // Brass chandelier & lighting
  addChandelier(ctx, 0, 7.8, -1.2, 1.65, 6, '#b88b3b');
  addPointLight(ctx, 6.2, 2.6, BACK_Z + 3.0, '#ff8832', 26, 52, 28, 1.38, 0.12, 8.4, 0.6);
  addPointLight(ctx, 0, 7.0, -0.8, '#ffc882', 24, 48, 36, 1.32, 0.04, 5.5, 2.0);
  addPointLight(ctx, -7.2, 4.2, -1.0, '#ffba66', 10, 24, 22, 1.45, 0.06, 6.8, 3.6);

  return { pos: [4.2, 3.8, -1.6], target: [-5.2, 2.4, -5.8] };
}

/* -------------------------------------------------------------------------- */
/*  4. PANDAI BESI (Rugged Dramatic Stone Blacksmith Forge)                   */
/* -------------------------------------------------------------------------- */
function populateBlacksmith(ctx: RoomContext): { pos: [number, number, number]; target: [number, number, number] } {
  const cobMaps = getStoneCobbleMaps('basalt', 7);
  const floorMat = new THREE.MeshStandardMaterial({
    map: cobMaps.map,
    normalMap: cobMaps.normalMap,
    roughnessMap: cobMaps.roughnessMap,
    roughness: 0.86,
    metalness: 0.06,
  });
  addFloorPlinth(ctx, floorMat, '#18181a');

  // Subtle dark slate hearth inlay ring under Aria (authentic non-flammable smithy pad)
  const padMat = new THREE.MeshStandardMaterial({
    color: '#343235',
    roughness: 0.72,
    metalness: 0.22,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const pad = new THREE.Mesh(new THREE.RingGeometry(2.7, 3.35, 32), padMat);
  pad.rotation.x = -Math.PI / 2;
  pad.position.y = 0.012;
  ctx.root.add(pad);

  const stoneMat = matFromWall('stone', '#635f59', '#252321', 0.88, 0.08);
  const darkStone = matFromWall('stone', '#423f3c', '#1a1817', 0.9, 0.08);
  const charredWood = new THREE.MeshStandardMaterial({ color: '#291d16', roughness: 0.78 });
  const oakMat = new THREE.MeshStandardMaterial({ color: '#5c3c24', roughness: 0.72 });
  const ironMat = new THREE.MeshStandardMaterial({ color: '#202226', roughness: 0.36, metalness: 0.88 });
  const steelMat = new THREE.MeshStandardMaterial({ color: '#a5abb4', roughness: 0.22, metalness: 0.94 });
  const brassMat = new THREE.MeshStandardMaterial({ color: '#c4943a', roughness: 0.3, metalness: 0.86 });

  const backWall = buildPiercedWall(
    ROOM_W + WALL_T * 2,
    ROOM_H,
    stoneMat,
    darkStone,
    charredWood,
    1.5,
    3.6,
    [{ u: 5.0, w: 4.8, y0: 3.1, y1: 7.6, style: 'barred' }],
    5.5,
  );
  backWall.position.set(0, 0, BACK_Z);
  ctx.backGroup.add(backWall);

  const leftWall = buildPiercedWall(ROOM_D, ROOM_H, stoneMat, darkStone, charredWood, 1.5, 3.6, [], 6);
  leftWall.position.set(-HALF_W, 0, CENTER_Z);
  leftWall.rotation.y = Math.PI / 2;
  ctx.leftGroup.add(leftWall);

  const rightWall = buildPiercedWall(ROOM_D, ROOM_H, stoneMat, darkStone, charredWood, 1.5, 3.6, [], 6);
  rightWall.position.set(HALF_W, 0, CENTER_Z);
  rightWall.rotation.y = -Math.PI / 2;
  ctx.rightGroup.add(rightWall);

  addFrontCutCaps(ctx, '#18181a');
  const ceilMat = new THREE.MeshStandardMaterial({ color: '#272422', roughness: 0.92 });
  addBeamedCeiling(ctx, ceilMat, charredWood, '#18181a');

  // Roaring stone forge (back-left)
  const forge = new THREE.Group();
  forge.position.set(-4.4, 0, BACK_Z + 1.5);
  const fBase = new THREE.Mesh(makeUvBox(6.0, 1.95, 2.8, 2.4, 2.4), darkStone);
  fBase.position.y = 0.975;
  const fRim = new THREE.Mesh(new THREE.BoxGeometry(6.3, 0.24, 3.05), stoneMat);
  fRim.position.y = 2.02;
  const hoodMat = new THREE.MeshStandardMaterial({ color: '#2f333a', roughness: 0.42, metalness: 0.84 });
  const hood = new THREE.Mesh(new THREE.CylinderGeometry(1.22, 3.05, 3.1, 4), hoodMat);
  hood.rotation.y = Math.PI / 4;
  hood.scale.set(1.25, 1, 0.78);
  hood.position.set(0, 5.65, 0.25);
  const stack = new THREE.Mesh(new THREE.BoxGeometry(2.1, ROOM_H - 7.1, 1.65), darkStone);
  stack.position.set(0, 7.1 + (ROOM_H - 7.1) / 2, -0.1);
  // Bellows tucked beside forge
  const bellows = new THREE.Mesh(
    new THREE.ConeGeometry(0.68, 1.55, 4),
    new THREE.MeshStandardMaterial({ color: '#5c3322', roughness: 0.85 }),
  );
  bellows.rotation.z = Math.PI / 2;
  bellows.position.set(3.45, 2.25, -0.35);
  forge.add(fBase, fRim, hood, stack, bellows);
  addFlameCluster(ctx, forge, 0, 2.14, 0.18, 1.48, 0.3);
  ctx.backGroup.add(forge);

  // Sculpted iron anvil on timber stump (freestanding left-center)
  const anvil = new THREE.Group();
  anvil.position.set(-5.4, 0, -2.4);
  anvil.rotation.y = 0.42;
  const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 1.04, 1.45, 12), oakMat);
  stump.position.y = 0.725;
  stump.castShadow = true;
  const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.05, 6, 16), ironMat);
  hoop.rotation.x = Math.PI / 2;
  hoop.position.y = 1.18;
  const aFoot = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.24, 0.88), ironMat);
  aFoot.position.y = 1.56;
  const aWaist = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.46, 0.56), ironMat);
  aWaist.position.y = 1.88;
  const aFace = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.36, 0.76), steelMat);
  aFace.position.set(-0.1, 2.24, 0);
  aFace.castShadow = true;
  const aHorn = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.05, 8), steelMat);
  aHorn.rotation.z = -Math.PI / 2;
  aHorn.position.set(1.32, 2.24, 0);
  // Glowing hot iron bar + hammer resting on anvil
  const hotBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 0.12, 0.2),
    new THREE.MeshStandardMaterial({ color: '#ffae42', emissive: '#ff4800', emissiveIntensity: 2.6, roughness: 0.4 }),
  );
  hotBar.position.set(-0.15, 2.48, 0.12);
  hotBar.rotation.y = 0.32;
  ctx.emberMats.push(hotBar.material);
  anvil.add(stump, hoop, aFoot, aWaist, aFace, aHorn, hotBar);
  ctx.root.add(anvil);
  addContactAo(ctx.root, -5.4, -2.4, 2.8, 2.8, 0.58);

  // Quenching water barrel beside anvil
  const qBarrel = buildBarrel(oakMat, ironMat, 1.05);
  qBarrel.position.set(-3.9, 0, -4.6);
  const qWater = new THREE.Mesh(
    new THREE.CircleGeometry(0.58, 12),
    new THREE.MeshPhysicalMaterial({ color: '#1f5966', roughness: 0.08, clearcoat: 1 }),
  );
  qWater.rotation.x = -Math.PI / 2;
  qWater.position.y = 1.52;
  qBarrel.add(qWater);
  ctx.root.add(qBarrel);
  addContactAo(ctx.root, -3.9, -4.6, 1.9, 1.9, 0.5);

  // Left workbench (4 legs + lower shelf) + stacked crates
  const benchShelf = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.12, 4.2), oakMat);
  benchShelf.position.set(-9.5, 0.52, 1.8);
  const bTop = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.18, 4.65), charredWood);
  bTop.position.set(-9.5, 1.72, 1.8);
  ctx.leftGroup.add(benchShelf, bTop);
  for (const sx of [-10.35, -8.65]) {
    for (const sz of [-0.25, 3.85]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.7, 0.18), oakMat);
      leg.position.set(sx, 0.85, sz);
      ctx.leftGroup.add(leg);
    }
  }
  for (let i = 0; i < 4; i++) {
    const ingot = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.16, 0.28), i < 2 ? steelMat : brassMat);
    ingot.position.set(-9.3 + (i % 2) * 0.25, 1.88, 0.9 + i * 0.42);
    ctx.leftGroup.add(ingot);
  }
  const crateA = buildCrate(oakMat, 1.45);
  crateA.position.set(-9.2, 0, -6.2);
  const crateB = buildCrate(oakMat, 1.15);
  crateB.position.set(-9.2, 1.45, -6.1);
  crateB.rotation.y = 0.28;
  const crateC = buildCrate(oakMat, 1.45);
  crateC.position.set(8.6, 0, -7.2);
  ctx.leftGroup.add(crateA, crateB);
  ctx.rightGroup.add(crateC);

  // Tall weapon rack + round shield (right wall)
  const rack = new THREE.Group();
  rack.position.set(HALF_W - 0.85, 0, -1.6);
  for (const sz of [-2.4, 2.4]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, 5.2, 0.24), charredWood);
    post.position.set(0, 2.6, sz);
    rack.add(post);
  }
  for (const sy of [1.2, 3.8]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.2, 5.0), charredWood);
    bar.position.set(0, sy, 0);
    rack.add(bar);
  }
  for (let i = 0; i < 4; i++) {
    const sz = -1.65 + i * 1.1;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.08, 3.1, 0.26), steelMat);
    blade.position.set(-0.22, 2.75, sz);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.72), brassMat);
    guard.position.set(-0.22, 1.35, sz);
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.62, 6), charredWood);
    hilt.position.set(-0.22, 1.0, sz);
    rack.add(blade, guard, hilt);
  }
  ctx.rightGroup.add(rack);

  // Mounted round shield above rack
  const shield = new THREE.Mesh(
    new THREE.CylinderGeometry(1.15, 1.15, 0.14, 16),
    new THREE.MeshStandardMaterial({ color: '#7a2520', roughness: 0.72 }),
  );
  shield.rotation.z = Math.PI / 2;
  shield.position.set(HALF_W - 0.2, 7.1, -1.6);
  const sRim = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.09, 8, 20), ironMat);
  sRim.rotation.y = Math.PI / 2;
  sRim.position.set(HALF_W - 0.24, 7.1, -1.6);
  const sBoss = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), steelMat);
  sBoss.position.set(HALF_W - 0.3, 7.1, -1.6);
  ctx.rightGroup.add(shield, sRim, sBoss);

  const door = buildArchDoor(charredWood, ironMat);
  door.position.set(HALF_W - 0.04, 0, 4.4);
  door.rotation.y = -Math.PI / 2;
  ctx.rightGroup.add(door);

  // Chain lanterns + dramatic warm-forge vs cool-window lighting
  addPendantLamp(ctx, ctx.ceilingGroup, -2.6, 7.65, -1.6, '#202226', ROOM_H, 'lantern', 0.5);
  addPendantLamp(ctx, ctx.ceilingGroup, 4.2, 7.75, -1.4, '#202226', ROOM_H, 'lantern', 2.1);

  addPointLight(ctx, -4.2, 3.8, BACK_Z + 4.0, '#ff6d1c', 42, 74, 34, 1.35, 0.16, 10.4, 0.1);
  addPointLight(ctx, 2.2, 6.8, -0.6, '#ffba6a', 20, 40, 34, 1.35, 0.06, 6.4, 1.7);
  addPointLight(ctx, 4.8, 5.4, BACK_Z + 2.8, '#8db8e8', 22, 18, 26, 1.45, 0.02, 4.0, 2.8);

  return { pos: [3.4, 3.8, -1.4], target: [-4.6, 2.6, -6.2] };
}

/* -------------------------------------------------------------------------- */
/*  5. TOKO RAMUAN (Enchanted Apothecary & Alchemy Study)                     */
/* -------------------------------------------------------------------------- */
function populateApothecary(ctx: RoomContext): { pos: [number, number, number]; target: [number, number, number] } {
  const rng = makeRng(505);
  const floorMaps = getWoodFloorMaps('#432d22', '#170d08', 5, 4);
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorMaps.map,
    normalMap: floorMaps.normalMap,
    roughnessMap: floorMaps.roughnessMap,
    roughness: 0.58,
    metalness: 0.04,
  });
  addFloorPlinth(ctx, floorMat, '#17111a');
  addRug(ctx, 8.8, 6.8, '#28234a', '#cfa244', '#6d4c94', 0, -0.8);

  const plasterMat = matFromWall('plaster', '#615173', '#2c2338', 0.88, 0.04);
  const walnutWain = matFromWall('timber', '#3a2419', '#190e09', 0.72, 0.05);
  const walnutMat = new THREE.MeshStandardMaterial({ color: '#3b2418', roughness: 0.56 });
  const ironMat = new THREE.MeshStandardMaterial({ color: '#1f2024', roughness: 0.38, metalness: 0.86 });
  const brassMat = new THREE.MeshStandardMaterial({ color: '#cfa042', roughness: 0.28, metalness: 0.88 });

  const backWall = buildPiercedWall(
    ROOM_W + WALL_T * 2,
    ROOM_H,
    plasterMat,
    walnutWain,
    walnutMat,
    2.3,
    3.6,
    [{ u: 0, w: 4.4, y0: 2.8, y1: 8.1, style: 'arched' }],
    0,
  );
  backWall.position.set(0, 0, BACK_Z);
  ctx.backGroup.add(backWall);

  const leftWall = buildPiercedWall(ROOM_D, ROOM_H, plasterMat, walnutWain, walnutMat, 2.3, 3.6, [], 6);
  leftWall.position.set(-HALF_W, 0, CENTER_Z);
  leftWall.rotation.y = Math.PI / 2;
  ctx.leftGroup.add(leftWall);

  const rightWall = buildPiercedWall(ROOM_D, ROOM_H, plasterMat, walnutWain, walnutMat, 2.3, 3.6, [], 6);
  rightWall.position.set(HALF_W, 0, CENTER_Z);
  rightWall.rotation.y = -Math.PI / 2;
  ctx.rightGroup.add(rightWall);

  addFrontCutCaps(ctx, '#17111a');
  const ceilMat = new THREE.MeshStandardMaterial({ color: '#2b202e', roughness: 0.9 });
  addBeamedCeiling(ctx, ceilMat, walnutMat, '#17111a');

  // Twin towering apothecary potion shelves flanking the back arched window
  const shelfL = buildShelfUnit(ctx, 6.4, 8.8, 1.1, walnutMat, 'potions', rng);
  shelfL.position.set(-6.6, 0, BACK_Z + 0.62);
  const shelfR = buildShelfUnit(ctx, 6.4, 8.8, 1.1, walnutMat, 'potions', rng);
  shelfR.position.set(6.6, 0, BACK_Z + 0.62);
  ctx.backGroup.add(shelfL, shelfR);

  // Bubbling glowing cauldron (freestanding left-center)
  const cauldron = new THREE.Group();
  cauldron.position.set(-5.6, 0, -2.4);
  const bowl = new THREE.Mesh(
    new THREE.SphereGeometry(1.42, 16, 12, 0, Math.PI * 2, Math.PI * 0.25, Math.PI * 0.75),
    ironMat,
  );
  bowl.position.y = 1.48;
  bowl.castShadow = true;
  const cRim = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.14, 8, 20), ironMat);
  cRim.rotation.x = Math.PI / 2;
  cRim.position.y = 2.42;
  const brewMat = new THREE.MeshStandardMaterial({
    color: '#34f2a3',
    emissive: '#18db82',
    emissiveIntensity: 2.1,
    roughness: 0.18,
  });
  ctx.potionMats.push({ mat: brewMat, base: 2.1, phase: 0.4 });
  const brew = new THREE.Mesh(new THREE.CircleGeometry(1.06, 18), brewMat);
  brew.rotation.x = -Math.PI / 2;
  brew.position.y = 2.32;
  const ladle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.2, 6), walnutMat);
  ladle.position.set(0.42, 2.85, 0);
  ladle.rotation.z = -0.42;
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.08, 0.85, 6), ironMat);
    leg.position.set(Math.cos(a) * 0.88, 0.42, Math.sin(a) * 0.88);
    cauldron.add(leg);
  }
  const emberMat = new THREE.MeshStandardMaterial({
    color: '#4d190a',
    emissive: '#ff4e00',
    emissiveIntensity: 2.0,
    roughness: 0.8,
  });
  ctx.emberMats.push(emberMat);
  const embers = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 1.05, 0.22, 10), emberMat);
  embers.position.y = 0.11;
  cauldron.add(bowl, cRim, brew, ladle, embers);

  // Animated rising glowing bubbles
  const bubMat = new THREE.MeshStandardMaterial({
    color: '#9affd6',
    emissive: '#2ef09e',
    emissiveIntensity: 1.6,
    transparent: true,
    opacity: 0.78,
    roughness: 0.15,
  });
  for (let i = 0; i < 7; i++) {
    const r = range(rng, 0.08, 0.18);
    const bm = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), bubMat);
    const bx = -5.6 + range(rng, -0.68, 0.68);
    const bz = -2.4 + range(rng, -0.68, 0.68);
    bm.position.set(bx, 2.42, bz);
    ctx.root.add(bm);
    ctx.bubbles.push({
      mesh: bm,
      baseX: bx,
      baseZ: bz,
      phase: rng() * 6.28,
      speed: range(rng, 0.48, 0.88),
      maxRise: range(rng, 1.35, 2.45),
    });
  }
  addHaloSprite(ctx, cauldron, 0, 2.75, 0, 4.4, '#38f5a8', 0.36, 0.68, 0.09, 0.9);
  ctx.root.add(cauldron);
  addContactAo(ctx.root, -5.6, -2.4, 3.6, 3.6, 0.56);

  // Alchemy desk + brass alembic + open glowing grimoire (right side)
  const desk = new THREE.Group();
  desk.position.set(6.9, 0, -1.6);
  const dBody = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.85, 6.4), walnutMat);
  dBody.position.y = 0.925;
  dBody.castShadow = true;
  const dTop = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.18, 6.8), walnutMat);
  dTop.position.y = 1.94;
  for (let i = 0; i < 3; i++) {
    const dz = -1.9 + i * 1.9;
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), brassMat);
    knob.position.set(-1.02, 1.38, dz);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.56, 1.45), ironMat);
    panel.position.set(-1.0, 1.38, dz);
    desk.add(panel, knob);
  }
  // Brass alembic still
  const aPot = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), brassMat);
  aPot.position.set(0.15, 2.42, -1.4);
  const aNeckCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.15, 2.82, -1.4),
    new THREE.Vector3(0.15, 3.45, -1.1),
    new THREE.Vector3(0.05, 3.12, -0.55),
    new THREE.Vector3(0.0, 2.46, -0.25),
  ]);
  const aNeck = new THREE.Mesh(new THREE.TubeGeometry(aNeckCurve, 12, 0.055, 6, false), brassMat);
  const recFlask = buildBottle('#38d2ff', true, ctx, 2.1, 1.25);
  recFlask.position.set(0.0, 2.03, -0.2);
  // Open glowing grimoire
  const pageMat = new THREE.MeshStandardMaterial({
    color: '#d9b77e',
    emissive: '#ffbe4d',
    emissiveIntensity: 0.16,
    roughness: 0.6,
  });
  const grimoire = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.12, 1.28), pageMat);
  grimoire.position.set(-0.22, 2.16, 1.15);
  grimoire.rotation.z = 0.24;
  // Ink and ruled columns on the sloping upper face of the ledger.
  const page = document.createElement('canvas');
  page.width = 512;
  page.height = 384;
  const ink = page.getContext('2d')!;
  ink.fillStyle = '#ecd6a6';
  ink.fillRect(0, 0, 512, 384);
  ink.strokeStyle = '#98734a';
  ink.lineWidth = 3;
  ink.strokeRect(14, 14, 484, 356);
  ink.fillStyle = '#422716';
  ink.font = 'bold 32px Georgia, serif';
  ink.fillText(import.meta.env.VITE_LEDGER_TITLE || 'REGISTRY', 36, 59);
  ink.fillRect(28, 75, 456, 3);
  ink.fillRect(311, 75, 2, 279);
  ink.font = 'bold 35px Georgia, serif';
  for (let row = 0; row < 5; row++) {
    const y = 118 + row * 54;
    ink.fillStyle = '#805e3f';
    ink.fillRect(40, y - 16, 74 + (row * 37) % 73, 5);
    ink.fillRect(191, y - 16, 50 + (row * 11) % 48, 5);
    ink.fillStyle = '#762e21';
    ink.fillText(import.meta.env.VITE_LEDGER_ENTRY || '—', 342, y);
    ink.fillStyle = '#ba996d';
    ink.fillRect(28, y + 11, 456, 2);
  }
  const ledgerMap = new THREE.CanvasTexture(page);
  ledgerMap.colorSpace = THREE.SRGBColorSpace;
  const ledger = new THREE.Mesh(
    new THREE.PlaneGeometry(1.26, 0.93),
    new THREE.MeshStandardMaterial({ map: ledgerMap, roughness: 0.95 }),
  );
  ledger.rotation.order = 'YXZ';
  ledger.rotation.y = -Math.PI / 2;
  ledger.rotation.x = -Math.PI / 2;
  ledger.position.y = 0.061;
  grimoire.add(ledger);
  const dCandle = buildCandle(ctx, 0.48, 0.08, 3.2);
  dCandle.position.set(-0.25, 2.03, 2.35);
  desk.add(dBody, dTop, aPot, aNeck, recFlask, grimoire, dCandle);
  ctx.rightGroup.add(desk);
  addContactAo(ctx.rightGroup, 6.9, -1.6, 3.1, 7.4, 0.5);

  const sideShelf = buildShelfUnit(ctx, 6.8, 6.6, 0.95, walnutMat, 'potions', rng);
  sideShelf.position.set(HALF_W - 0.52, 2.0, -1.6);
  sideShelf.rotation.y = -Math.PI / 2;
  ctx.rightGroup.add(sideShelf);

  // Left wall: framed star chart + crystal cluster side cabinet + door
  const chart = addFramedArt(ctx.leftGroup, 'starChart', 3.4, 2.55, '#c29238');
  chart.position.set(-HALF_W + 0.16, 5.45, -1.6);
  chart.rotation.y = Math.PI / 2;

  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.2, 3.4), walnutMat);
  cab.position.set(-HALF_W + 0.9, 1.1, -1.6);
  ctx.leftGroup.add(cab);
  for (const cz of [-2.4, -0.8]) {
    const cKnob = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), brassMat);
    cKnob.position.set(-HALF_W + 1.72, 1.45, cz);
    const cTrim = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.45, 1.18), ironMat);
    cTrim.position.set(-HALF_W + 1.69, 1.15, cz);
    ctx.leftGroup.add(cTrim, cKnob);
  }
  const crysCols = ['#b35cff', '#48e0ff', '#d482ff'];
  for (let i = 0; i < 6; i++) {
    const col = crysCols[i % crysCols.length];
    const cm = new THREE.MeshStandardMaterial({
      color: col,
      emissive: col,
      emissiveIntensity: 1.25,
      roughness: 0.16,
      flatShading: true,
    });
    const sh = range(rng, 0.55, 1.18);
    const crystal = new THREE.Mesh(new THREE.ConeGeometry(0.16, sh, 5), cm);
    crystal.position.set(-HALF_W + 0.9 + range(rng, -0.32, 0.32), 2.2 + sh * 0.45, -1.6 + (i - 2.5) * 0.38);
    crystal.rotation.set(range(rng, -0.24, 0.24), 0, range(rng, -0.24, 0.24));
    ctx.leftGroup.add(crystal);
  }

  const door = buildArchDoor(walnutMat, brassMat);
  door.position.set(-HALF_W + 0.04, 0, 4.4);
  door.rotation.y = Math.PI / 2;
  ctx.leftGroup.add(door);

  // Clustered hanging bundles of dried herbs & lavender from ceiling rafters
  const herbCols = ['#4f6b3e', '#7b549e', '#857038'];
  for (const [hx, hz, idx] of [[-4.4, -5.6, 0], [-3.2, -5.8, 1], [3.2, -5.8, 2], [4.4, -5.6, 1], [-4.8, 1.2, 0], [4.2, 1.2, 2]] as [number, number, number][]) {
    const bundle = new THREE.Group();
    bundle.position.set(hx, ROOM_H - 2.1, hz);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.6, 4), walnutMat);
    cord.position.y = 1.05;
    const tie = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.025, 5, 10), brassMat);
    tie.rotation.x = Math.PI / 2;
    tie.position.y = 0.22;
    const hMat = new THREE.MeshStandardMaterial({ color: herbCols[idx], roughness: 0.92, flatShading: true });
    bundle.add(cord, tie);
    for (let s = 0; s < 4; s++) {
      const a = (s / 4) * Math.PI * 2 + hx;
      const sprig = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.14, 0.78 + (s % 2) * 0.18, 5), hMat);
      sprig.position.set(Math.cos(a) * 0.08, -0.22, Math.sin(a) * 0.08);
      sprig.rotation.set(Math.sin(a) * 0.22, a, -Math.cos(a) * 0.22);
      bundle.add(sprig);
    }
    ctx.ceilingGroup.add(bundle);
  }

  // Brass chandelier + moody emerald/amber lighting
  addChandelier(ctx, 0, 7.8, -1.2, 1.85, 6, '#cfa042');
  addPointLight(ctx, -5.4, 3.6, -2.0, '#2ef09e', 26, 48, 26, 1.4, 0.1, 6.2, 0.3);
  addPointLight(ctx, 0, 6.9, -0.8, '#ffc378', 22, 46, 36, 1.32, 0.05, 5.4, 1.9);
  addPointLight(ctx, 6.0, 4.2, -1.4, '#ffae48', 16, 32, 24, 1.4, 0.06, 7.2, 3.4);

  return { pos: [2.6, 3.9, -3.4], target: [-5.8, 2.5, -4.0] };
}

/* -------------------------------------------------------------------------- */
/*  6. RUMAH KACA (Airy Wrought-Iron & Glass Botanical Conservatory)          */
/* -------------------------------------------------------------------------- */
function populateGreenhouse(ctx: RoomContext): { pos: [number, number, number]; target: [number, number, number] } {
  const rng = makeRng(606);
  ctx.ceilingCutoffY = ROOM_H + 1.2;

  const tileMaps = getCheckerTileMaps('#c9774d', '#e6d1ab', '#755c47', 6, 5);
  const floorMat = new THREE.MeshStandardMaterial({
    map: tileMaps.map,
    bumpMap: tileMaps.bumpMap,
    bumpScale: 0.03,
    roughness: 0.48,
    metalness: 0.03,
  });
  addFloorPlinth(ctx, floorMat, '#232a27');

  const brickMat = matFromWall('brick', '#b06447', '#693725', 0.88, 0.07);
  const stoneMat = matFromWall('stone', '#c4b89e', '#807664', 0.82, 0.05);
  const ironMat = new THREE.MeshStandardMaterial({ color: '#1f2b27', roughness: 0.38, metalness: 0.82 });
  const cedarMat = new THREE.MeshStandardMaterial({ color: '#7c5230', roughness: 0.66 });
  const soilMat = new THREE.MeshStandardMaterial({ color: '#332216', roughness: 0.96 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#d8f3ec',
    transparent: true,
    opacity: 0.14,
    roughness: 0.1,
    metalness: 0.06,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // Helper to build a wrought-iron arched glass bay wall on top of a brick dwarf knee wall
  const buildGlassWall = (length: number): THREE.Group => {
    const g = new THREE.Group();
    const kneeH = 2.05;
    const knee = new THREE.Mesh(makeUvBox(length, kneeH, WALL_T, 2.6, 2.2), brickMat);
    knee.position.set(0, kneeH / 2, -WALL_T / 2);
    knee.receiveShadow = true;
    const coping = new THREE.Mesh(new THREE.BoxGeometry(length + 0.12, 0.24, WALL_T + 0.22), stoneMat);
    coping.position.set(0, kneeH + 0.12, -WALL_T / 2);
    g.add(knee, coping);

    const glassH = ROOM_H - kneeH - 0.24;
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(length, glassH), glassMat);
    glass.position.set(0, kneeH + 0.24 + glassH / 2, -WALL_T * 0.45);
    g.add(glass);

    const bays = Math.max(4, Math.round(length / 3.0));
    const bayW = length / bays;
    for (let i = 0; i <= bays; i++) {
      const u = -length / 2 + i * bayW;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, glassH, 0.18), ironMat);
      post.position.set(u, kneeH + 0.24 + glassH / 2, -WALL_T * 0.45);
      g.add(post);
      if (i < bays) {
        const arch = new THREE.Mesh(new THREE.TorusGeometry(bayW * 0.46, 0.055, 6, 16, Math.PI), ironMat);
        arch.position.set(u + bayW / 2, ROOM_H - 1.55, -WALL_T * 0.45);
        g.add(arch);
      }
    }
    for (const ty of [5.8, 9.85, ROOM_H - 0.08]) {
      const transom = new THREE.Mesh(new THREE.BoxGeometry(length, 0.14, 0.2), ironMat);
      transom.position.set(0, ty, -WALL_T * 0.45);
      g.add(transom);
    }
    return g;
  };

  const backGlass = buildGlassWall(ROOM_W + WALL_T * 2);
  backGlass.position.set(0, 0, BACK_Z);
  ctx.backGroup.add(backGlass);

  const leftGlass = buildGlassWall(ROOM_D);
  leftGlass.position.set(-HALF_W, 0, CENTER_Z);
  leftGlass.rotation.y = Math.PI / 2;
  ctx.leftGroup.add(leftGlass);

  const rightGlass = buildGlassWall(ROOM_D);
  rightGlass.position.set(HALF_W, 0, CENTER_Z);
  rightGlass.rotation.y = -Math.PI / 2;
  ctx.rightGroup.add(rightGlass);

  // Pitched wrought-iron glass skylight roof
  const ridgeH = 2.6;
  const slopeLen = Math.hypot(HALF_W, ridgeH);
  const slopeAngle = Math.atan2(ridgeH, HALF_W);
  const roofGlassMat = new THREE.MeshPhysicalMaterial({
    color: '#dff7f0',
    transparent: true,
    opacity: 0.1,
    roughness: 0.1,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  for (const sx of [-1, 1]) {
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(slopeLen, ROOM_D), roofGlassMat);
    pane.position.set(sx * HALF_W * 0.5, ROOM_H + ridgeH * 0.5, CENTER_Z);
    pane.rotation.set(-Math.PI / 2, 0, -sx * slopeAngle);
    ctx.ceilingGroup.add(pane);
  }
  const ridgeBeam = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, ROOM_D), ironMat);
  ridgeBeam.position.set(0, ROOM_H + ridgeH, CENTER_Z);
  ctx.ceilingGroup.add(ridgeBeam);
  for (let z = BACK_Z; z <= FRONT_Z; z += 3.6) {
    for (const sx of [-1, 1]) {
      const rafter = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.14, 0.14), ironMat);
      rafter.position.set(sx * HALF_W * 0.5, ROOM_H + ridgeH * 0.5, z);
      rafter.rotation.z = -sx * slopeAngle;
      ctx.ceilingGroup.add(rafter);
    }
    const tie = new THREE.Mesh(new THREE.BoxGeometry(ROOM_W, 0.1, 0.1), ironMat);
    tie.position.set(0, ROOM_H, z);
    ctx.ceilingGroup.add(tie);
  }

  // Tiered stone botanical fountain offset slightly right so it frames cleanly beside Aria
  const fountain = buildInteriorFountain(ctx);
  fountain.position.set(3.4, 0, -6.4);
  ctx.root.add(fountain);

  // Raised garden beds along left & right walls filled with trees, ferns & blooms
  const bloomCols = ['#f06c8e', '#f5c644', '#a87ce8', '#f4864b', '#fff6e0'];
  const buildGardenBed = (parent: THREE.Group, x: number) => {
    const bed = new THREE.Group();
    bed.position.set(x, 0, -3.2);
    const walls = new THREE.Mesh(makeUvBox(2.9, 1.15, 9.8, 2.4, 1.2), stoneMat);
    walls.position.y = 0.575;
    walls.receiveShadow = true;
    const soil = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 9.4), soilMat);
    soil.rotation.x = -Math.PI / 2;
    soil.position.y = 1.16;
    bed.add(walls, soil);

    for (const [tz, citrus] of [[-3.4, true], [0.4, false], [3.5, true]] as [number, boolean][]) {
      const tree = buildDwarfTree(rng, citrus);
      tree.position.set(0, 1.14, tz);
      tree.scale.setScalar(range(rng, 0.92, 1.22));
      bed.add(tree);
    }
    for (let i = 0; i < 8; i++) {
      const fl = buildPottedPlant(range(rng, 0.78, 1.12), bloomCols[Math.floor(rng() * bloomCols.length)]);
      fl.position.set(range(rng, -0.78, 0.78), 0.72, -4.1 + i * 1.18);
      bed.add(fl);
    }
    parent.add(bed);
    addContactAo(parent, x, -3.2, 3.8, 10.6, 0.44);
  };
  buildGardenBed(ctx.leftGroup, -8.8);
  buildGardenBed(ctx.rightGroup, 8.8);

  // Flanking potted plants framing back-center & fountain
  for (const [px, pz, sc, col] of [
    [-4.2, -7.8, 1.38, '#f06c8e'],
    [-2.0, -8.1, 1.08, '#f5c644'],
    [0.2, -8.0, 1.15, '#a87ce8'],
    [6.1, -7.6, 1.25, '#f4864b'],
  ] as [number, number, number, string][]) {
    const p = buildPottedPlant(sc, col);
    p.position.set(px, 0, pz);
    ctx.backGroup.add(p);
  }

  // Wooden potting bench + copper watering can (right-front)
  const pBench = new THREE.Group();
  pBench.position.set(8.6, 0, 4.2);
  const pbTop = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.14, 3.8), cedarMat);
  pbTop.position.y = 1.68;
  pbTop.castShadow = true;
  const pbShelf = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.1, 3.5), cedarMat);
  pbShelf.position.y = 0.62;
  pBench.add(pbTop, pbShelf);
  for (const sx of [-0.78, 0.78]) {
    for (const sz of [-1.65, 1.65]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.65, 0.14), cedarMat);
      leg.position.set(sx, 0.825, sz);
      pBench.add(leg);
    }
  }
  const copper = new THREE.MeshStandardMaterial({ color: '#c86f42', roughness: 0.28, metalness: 0.86 });
  const can = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.56, 10), copper);
  can.position.set(-0.15, 2.04, 0.85);
  const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.08, 0.65, 6), copper);
  spout.position.set(-0.48, 2.18, 0.85);
  spout.rotation.z = 0.9;
  const tinyPot = buildPottedPlant(0.75, '#f06c8e');
  tinyPot.position.set(0.05, 1.75, -0.75);
  pBench.add(can, spout, tinyPot);
  ctx.rightGroup.add(pBench);

  // Garden bench (left-front) + botanical easel (back-left)
  const gBench = new THREE.Group();
  gBench.position.set(-8.2, 0, 4.2);
  gBench.rotation.y = Math.PI / 2;
  const seat = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.14, 0.88), cedarMat);
  seat.position.y = 0.92;
  seat.castShadow = true;
  const back = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.82, 0.12), cedarMat);
  back.position.set(0, 1.52, -0.38);
  back.rotation.x = -0.15;
  for (const sx of [-1.32, 1.32]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.92, 0.82), ironMat);
    leg.position.set(sx, 0.46, 0);
    gBench.add(leg);
  }
  gBench.add(seat, back);
  ctx.root.add(gBench);
  addContactAo(ctx.root, -8.2, 4.2, 1.8, 3.8, 0.42);

  const easel = new THREE.Group();
  easel.position.set(-5.8, 0, -5.8);
  easel.rotation.y = 0.55;
  for (const sx of [-0.55, 0.55]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.4, 6), cedarMat);
    leg.position.set(sx, 1.65, 0.15);
    leg.rotation.set(-0.14, 0, -sx * 0.16);
    easel.add(leg);
  }
  const backLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.3, 6), cedarMat);
  backLeg.position.set(0, 1.6, -0.58);
  backLeg.rotation.x = 0.34;
  easel.add(backLeg);
  const botArt = addFramedArt(easel, 'botanical', 1.7, 2.1, '#5e3d22');
  botArt.position.set(0, 2.45, 0.16);
  botArt.rotation.x = -0.16;
  ctx.root.add(easel);

  // 4 hanging blooming flower baskets + 4 warm iron lanterns
  for (const [bx, bz, col] of [
    [-4.8, -2.0, '#f06c8e'],
    [4.8, -2.0, '#f5c644'],
    [-4.6, -6.0, '#a87ce8'],
    [4.6, -6.0, '#f4864b'],
  ] as [number, number, string][]) {
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 3.2, 5), ironMat);
    chain.position.set(bx, ROOM_H - 1.6, bz);
    const basket = buildPottedPlant(1.1, col, '#8c5a34');
    basket.position.set(bx, ROOM_H - 3.65, bz);
    ctx.ceilingGroup.add(chain, basket);
  }
  addPendantLamp(ctx, ctx.ceilingGroup, -3.2, 7.6, -0.4, '#1f2b27', ROOM_H, 'lantern', 0.2);
  addPendantLamp(ctx, ctx.ceilingGroup, 3.2, 7.6, -0.4, '#1f2b27', ROOM_H, 'lantern', 1.5);
  addPendantLamp(ctx, ctx.ceilingGroup, -3.4, 7.9, -5.6, '#1f2b27', ROOM_H, 'lantern', 2.8);
  addPendantLamp(ctx, ctx.ceilingGroup, 3.4, 7.9, -5.6, '#1f2b27', ROOM_H, 'lantern', 4.1);

  // Bright airy daylight + enchanting warm lantern glow at night
  addPointLight(ctx, -3.0, 6.8, -1.6, '#ffc87a', 14, 48, 34, 1.32, 0.04, 5.2, 0.5);
  addPointLight(ctx, 3.0, 6.8, -1.6, '#ffc87a', 14, 48, 34, 1.32, 0.04, 5.6, 2.2);
  addPointLight(ctx, 0, 10.2, -3.2, '#d2f0ff', 22, 16, 36, 1.35, 0.01, 3.0, 3.0);

  return { pos: [-3.4, 4.0, -1.6], target: [3.2, 2.3, -6.4] };
}

/* -------------------------------------------------------------------------- */
/*  Factory                                                                   */
/* -------------------------------------------------------------------------- */
export function createInteriorSet(setId: InteriorSetId): WorldSetController {
  const ctx = makeRoomContext();
  let focalCamera: { pos: [number, number, number]; target: [number, number, number] };

  switch (setId) {
    case 'interiorTavern':
      focalCamera = populateTavern(ctx);
      break;
    case 'interiorBakery':
      focalCamera = populateBakery(ctx);
      break;
    case 'interiorCottage':
      focalCamera = populateCottage(ctx);
      break;
    case 'interiorBlacksmith':
      focalCamera = populateBlacksmith(ctx);
      break;
    case 'interiorApothecary':
      focalCamera = populateApothecary(ctx);
      break;
    case 'interiorGreenhouse':
      focalCamera = populateGreenhouse(ctx);
      break;
  }

  let nightFactor = 0.45;
  const featuredPosition = new THREE.Vector3(...focalCamera.target);

  const setFeaturedBuilding = (_id: BuildingId) => {
    // Interiors are bespoke single-room sets; switching buildings exits to an exterior district in the dock.
  };

  const setNightFactor = (factor: number) => {
    nightFactor = THREE.MathUtils.clamp(factor, 0, 1);
  };

  const setWetness = (_wet: number) => {
    // Interior floors remain sheltered and dry during outdoor rain/storms.
  };

  const updateCutaway = (cameraPos: THREE.Vector3) => {
    ctx.leftGroup.visible = cameraPos.x > -HALF_W + 0.9;
    ctx.rightGroup.visible = cameraPos.x < HALF_W - 0.9;
    ctx.backGroup.visible = cameraPos.z > BACK_Z + 0.9;
    ctx.ceilingGroup.visible = cameraPos.y < ctx.ceilingCutoffY;
  };

  const update = (_dt: number, elapsed: number, _windSpeed: number) => {
    const lampEmissive = THREE.MathUtils.lerp(0.75, 1.55, nightFactor);
    for (const lm of ctx.lampMats) {
      lm.emissiveIntensity = lampEmissive;
    }
    for (let i = 0; i < ctx.emberMats.length; i++) {
      ctx.emberMats[i].emissiveIntensity = 1.9 + Math.sin(elapsed * 8.5 + i * 1.9) * 0.45;
    }
    for (const p of ctx.potionMats) {
      p.mat.emissiveIntensity = p.base * (0.82 + Math.sin(elapsed * 2.8 + p.phase) * 0.22);
    }
    for (const dl of ctx.lights) {
      const base = THREE.MathUtils.lerp(dl.dayIntensity, dl.nightIntensity, nightFactor);
      const flick = 1 + Math.sin(elapsed * dl.flickerSpeed + dl.phase) * dl.flickerAmp;
      dl.light.intensity = base * flick * 0.46;
    }
    for (const gs of ctx.glowSprites) {
      const base = THREE.MathUtils.lerp(gs.baseDay, gs.baseNight, nightFactor);
      gs.mat.opacity = base * (1 + Math.sin(elapsed * 7.4 + gs.phase) * gs.flickerAmp);
    }
    for (const f of ctx.flames) {
      f.mesh.scale.y = f.baseScaleY * (0.84 + Math.sin(elapsed * 10.8 + f.phase) * 0.22);
      f.mesh.scale.x = 0.9 + Math.cos(elapsed * 8.6 + f.phase) * 0.12;
      f.mesh.scale.z = 0.9 + Math.sin(elapsed * 9.4 + f.phase * 1.3) * 0.12;
      f.mesh.rotation.z = Math.sin(elapsed * 6.2 + f.phase) * 0.08;
    }
    for (const b of ctx.bubbles) {
      const t = (elapsed * b.speed + b.phase) % 1;
      b.mesh.position.set(
        b.baseX + Math.sin(elapsed * 2.4 + b.phase) * 0.12,
        2.36 + t * b.maxRise,
        b.baseZ + Math.cos(elapsed * 2.1 + b.phase) * 0.12,
      );
      const pop = t < 0.85 ? 0.65 + t * 0.55 : Math.max(0.01, (1 - t) * 7.5);
      b.mesh.scale.setScalar(pop);
    }
    if (ctx.fountainJet) {
      ctx.fountainJet.scale.y = 0.92 + Math.sin(elapsed * 8.8) * 0.08;
      ctx.fountainJet.rotation.y = elapsed * 0.6;
    }
    if (ctx.fountainWater) {
      ctx.fountainWater.roughness = 0.06 + Math.sin(elapsed * 3.1) * 0.02;
    }
  };

  const resetDeterministic = () => {
    // All interior animations are pure functions of elapsed time.
  };

  const dispose = () => {
    disposeObjectTree(ctx.root, getSharedTextureSet());
  };

  return {
    root: ctx.root,
    isInterior: true,
    featuredPosition,
    focalCamera,
    updateCutaway,
    setFeaturedBuilding,
    setNightFactor,
    setWetness,
    update,
    resetDeterministic,
    dispose,
  };
}
