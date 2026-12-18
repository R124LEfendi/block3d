import * as THREE from 'three';
import { isInteriorSet, type BuildingId, type ExteriorSetId, type SetId } from '../../types/studio';
import { disposeObjectTree } from '../core/renderer';
import { makeRng, range } from '../core/rng';
import {
  getAwningTexture,
  getContactShadowTexture,
  getParticleTextures,
  getSharedTextureSet,
  getStoneCobbleMaps,
  getWallMaps,
  type GroundTheme,
} from '../textures/pbrMaps';
import { buildBuilding, type BuildingHandles } from './buildings';
import { createInteriorSet } from './interiors';

export interface FlameHandle {
  mesh: THREE.Mesh;
  baseScaleY: number;
  phase: number;
}

export interface WorldSetController {
  root: THREE.Group;
  isInterior: boolean;
  featuredPosition: THREE.Vector3;
  focalCamera?: { pos: [number, number, number]; target: [number, number, number] };
  updateCutaway?: (cameraPos: THREE.Vector3) => void;
  setFeaturedBuilding: (id: BuildingId) => void;
  setNightFactor: (factor: number) => void; // 0 = bright day, 1 = night/dusk
  setWetness: (wet: number) => void; // 0 = dry, 1 = drenched rain
  setClockTime?: (time: [number, number] | null) => void; // optional exact [hours, minutes] override
  update: (dt: number, elapsed: number, windSpeed: number) => void;
  resetDeterministic: () => void;
  dispose: () => void;
}

function createTerrainHills(theme: ExteriorSetId): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(340, 340, 56, 56);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const dist = Math.hypot(x, z);
    // Keep inner town plaza completely flat below the cobble pad
    const ring = THREE.MathUtils.smoothstep(dist, 36, 120);
    const h1 = Math.sin(x * 0.028 + 0.6) * Math.cos(z * 0.026 - 0.3) * 14;
    const h2 = Math.sin(x * 0.065 - z * 0.05) * 5.5;
    const ridge = theme === 'fireQuarter' ? Math.abs(h1) * 1.45 : h1 + 8;
    const y = -0.18 + ring * Math.max(0, ridge + h2);
    pos.setY(i, y);
  }
  geo.computeVertexNormals();

  const colors: Record<ExteriorSetId, string> = {
    townSquare: '#4b633c',
    fireQuarter: '#322625',
    harborWindmill: '#567540',
    citadelCourtyard: '#525954',
  };
  const mat = new THREE.MeshStandardMaterial({
    color: colors[theme],
    roughness: 0.96,
    metalness: 0,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}

function createInstancedTrees(theme: ExteriorSetId, excludeZones: [number, number, number][]): { group: THREE.Group; canopyMat: THREE.MeshStandardMaterial } {
  const group = new THREE.Group();
  const rng = makeRng(theme === 'harborWindmill' ? 991 : 404);
  const count = theme === 'fireQuarter' ? 28 : 64;

  const trunkGeo = new THREE.CylinderGeometry(0.24, 0.58, 3.9, 7);
  trunkGeo.translate(0, 1.95, 0);
  // Subtle organic low-poly sculpted crowns (flatShading gives painterly facet highlights)
  const canopyGeoA = new THREE.DodecahedronGeometry(2.25, 0);
  const canopyGeoB = new THREE.DodecahedronGeometry(1.68, 0);
  const canopyGeoC = new THREE.DodecahedronGeometry(1.42, 0);

  const trunkMat = new THREE.MeshStandardMaterial({ color: '#3b2618', roughness: 0.94 });
  const canopyMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.86, flatShading: true });

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
  const canopyA = new THREE.InstancedMesh(canopyGeoA, canopyMat, count);
  const canopyB = new THREE.InstancedMesh(canopyGeoB, canopyMat, count);
  const canopyC = new THREE.InstancedMesh(canopyGeoC, canopyMat, count);
  trunks.castShadow = true;
  canopyA.castShadow = true;
  canopyA.receiveShadow = true;
  canopyB.castShadow = true;
  canopyC.castShadow = true;

  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  const palettes: Record<ExteriorSetId, string[]> = {
    townSquare: ['#2d562c', '#3d6b34', '#527834', '#7a5828'],
    fireQuarter: ['#2d201e', '#45281e', '#221b1b'],
    harborWindmill: ['#32632e', '#487a36', '#678c3e', '#c97b91'],
    citadelCourtyard: ['#23402e', '#30503a', '#405a40'],
  };
  const pal = palettes[theme];

  let placed = 0;
  let attempts = 0;
  while (placed < count && attempts < 900) {
    attempts++;
    const a = rng() * Math.PI * 2;
    const r = range(rng, 24, 66);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    // Keep camera sightline and plaza buildings clear
    if (z > 4 && Math.abs(x) < 12) continue;
    let blocked = false;
    for (const [ex, ez, er] of excludeZones) {
      if (Math.hypot(x - ex, z - ez) < er) {
        blocked = true;
        break;
      }
    }
    if (blocked) continue;

    const s = range(rng, 0.78, 1.38);
    const distLift = THREE.MathUtils.smoothstep(r, 36, 120) * 6;
    const baseY = distLift > 0.2 ? 0.4 * distLift : 0;

    dummy.position.set(x, baseY, z);
    dummy.rotation.set(0, rng() * Math.PI * 2, range(rng, -0.05, 0.05));
    dummy.scale.set(s, s * range(rng, 0.85, 1.2), s);
    dummy.updateMatrix();
    trunks.setMatrixAt(placed, dummy.matrix);

    dummy.position.set(x, baseY + 4.15 * s, z);
    dummy.rotation.set(rng() * 0.5, rng() * Math.PI, rng() * 0.5);
    dummy.scale.set(s * 1.08, s * 0.86, s * 1.08);
    dummy.updateMatrix();
    canopyA.setMatrixAt(placed, dummy.matrix);

    dummy.position.set(x + range(rng, -1.0, 1.0) * s, baseY + 5.6 * s, z + range(rng, -0.8, 0.8) * s);
    dummy.rotation.set(rng() * 0.6, rng() * Math.PI, rng() * 0.6);
    dummy.scale.setScalar(s * range(rng, 0.82, 1.06));
    dummy.updateMatrix();
    canopyB.setMatrixAt(placed, dummy.matrix);

    dummy.position.set(x + range(rng, -1.25, 1.25) * s, baseY + 4.7 * s, z + range(rng, -1.1, 1.1) * s);
    dummy.rotation.set(rng() * 0.6, rng() * Math.PI, rng() * 0.6);
    dummy.scale.setScalar(s * range(rng, 0.78, 1.02));
    dummy.updateMatrix();
    canopyC.setMatrixAt(placed, dummy.matrix);

    col.set(pal[Math.floor(rng() * pal.length)]);
    col.offsetHSL(range(rng, -0.02, 0.02), range(rng, -0.05, 0.05), range(rng, -0.05, 0.04));
    canopyA.setColorAt(placed, col);
    const colTop = col.clone().offsetHSL(0.015, 0.02, 0.09);
    canopyB.setColorAt(placed, colTop);
    const colSide = col.clone().offsetHSL(-0.008, 0, -0.03);
    canopyC.setColorAt(placed, colSide);
    placed++;
  }

  trunks.count = placed;
  canopyA.count = placed;
  canopyB.count = placed;
  canopyC.count = placed;
  trunks.instanceMatrix.needsUpdate = true;
  canopyA.instanceMatrix.needsUpdate = true;
  canopyB.instanceMatrix.needsUpdate = true;
  canopyC.instanceMatrix.needsUpdate = true;
  if (canopyA.instanceColor) canopyA.instanceColor.needsUpdate = true;
  if (canopyB.instanceColor) canopyB.instanceColor.needsUpdate = true;
  if (canopyC.instanceColor) canopyC.instanceColor.needsUpdate = true;
  trunks.computeBoundingSphere();
  canopyA.computeBoundingSphere();
  canopyB.computeBoundingSphere();
  canopyC.computeBoundingSphere();

  group.add(trunks, canopyA, canopyB, canopyC);
  return { group, canopyMat };
}

function addContactAo(parent: THREE.Object3D, x: number, z: number, w: number, d = w, opacity = 0.56): THREE.Mesh {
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
  m.position.set(x, 0.016, z);
  m.renderOrder = 1;
  parent.add(m);
  return m;
}

function buildStreetLamp(lanternMats: THREE.MeshStandardMaterial[], glowMats: THREE.Material[]): THREE.Group {
  const g = new THREE.Group();
  const discTex = getParticleTextures().disc;
  const iron = new THREE.MeshStandardMaterial({ color: '#1b1e23', roughness: 0.4, metalness: 0.85 });
  const glow = new THREE.MeshStandardMaterial({
    color: '#ffefc2',
    emissive: '#ffad3b',
    emissiveIntensity: 2.1,
    roughness: 0.15,
  });
  lanternMats.push(glow);

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 0.7, 8), iron);
  base.position.y = 0.35;
  base.castShadow = true;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 5.2, 8), iron);
  pole.position.y = 3.2;
  pole.castShadow = true;
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.1, 0.1), iron);
  arm.position.set(0.38, 5.55, 0);
  const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.18, 0.56, 6), glow);
  bulb.position.set(0.75, 5.2, 0);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.28, 6), iron);
  cap.position.set(0.75, 5.58, 0);

  // Soft additive lantern halo & warm ground light pool (visible even without bloom)
  const haloMat = new THREE.SpriteMaterial({
    map: discTex,
    color: '#ffbe66',
    transparent: true,
    opacity: 0.55,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const halo = new THREE.Sprite(haloMat);
  halo.position.set(0.75, 5.2, 0);
  halo.scale.set(2.8, 2.8, 1);
  glowMats.push(haloMat);

  const poolMat = new THREE.MeshBasicMaterial({
    map: discTex,
    color: '#ff9d3b',
    transparent: true,
    opacity: 0.22,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(7.5, 7.5), poolMat);
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(0.75, 0.022, 0);
  glowMats.push(poolMat);

  addContactAo(g, 0, 0, 1.9, 1.9, 0.6);
  g.add(base, pole, arm, bulb, cap, halo, pool);
  return g;
}

function buildBrazier(flames: FlameHandle[], phase: number, glowMats: THREE.Material[]): THREE.Group {
  const g = new THREE.Group();
  const discTex = getParticleTextures().disc;
  const stone = new THREE.MeshStandardMaterial({ color: '#3b3635', roughness: 0.92 });
  const iron = new THREE.MeshStandardMaterial({ color: '#1b191b', roughness: 0.42, metalness: 0.82 });
  const coalsMat = new THREE.MeshStandardMaterial({
    color: '#521a0a',
    emissive: '#ff4800',
    emissiveIntensity: 2.2,
    roughness: 0.8,
  });

  const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.92, 1.35, 7), stone);
  ped.position.y = 0.68;
  ped.castShadow = true;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.02, 0.09, 6, 16), iron);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 1.98;
  const bowl = new THREE.Mesh(new THREE.SphereGeometry(1.05, 10, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), iron);
  bowl.scale.y = 0.58;
  bowl.position.y = 1.98;
  bowl.castShadow = true;
  const coals = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.68, 0.24, 10), coalsMat);
  coals.position.y = 1.92;
  g.add(ped, bowl, rim, coals);

  // Multi-layered additive flickering flame tongues
  const outerMat = new THREE.MeshBasicMaterial({
    color: '#ff4d0a',
    transparent: true,
    opacity: 0.55,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const midMat = new THREE.MeshBasicMaterial({
    color: '#ff961f',
    transparent: true,
    opacity: 0.68,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const coreMat = new THREE.MeshBasicMaterial({
    color: '#fff2a6',
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const makeTongue = (r: number, h: number, mat: THREE.Material) => {
    const geo = new THREE.ConeGeometry(r, h, 8, 1, false);
    geo.translate(0, h * 0.5, 0);
    return new THREE.Mesh(geo, mat);
  };
  const f1 = makeTongue(0.62, 1.85, outerMat);
  f1.position.y = 1.96;
  const f2 = makeTongue(0.42, 1.38, midMat);
  f2.position.set(0.14, 1.96, 0.08);
  const f3 = makeTongue(0.38, 1.25, midMat);
  f3.position.set(-0.16, 1.96, -0.06);
  const f4 = makeTongue(0.24, 0.88, coreMat);
  f4.position.y = 1.98;
  g.add(f1, f2, f3, f4);

  // Warm additive fire glow halo & ground bounce pool
  const haloMat = new THREE.SpriteMaterial({
    map: discTex,
    color: '#ff7d24',
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const halo = new THREE.Sprite(haloMat);
  halo.position.y = 2.65;
  halo.scale.set(4.2, 4.2, 1);
  g.add(halo);
  glowMats.push(haloMat);

  const poolMat = new THREE.MeshBasicMaterial({
    map: discTex,
    color: '#ff6e1a',
    transparent: true,
    opacity: 0.28,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(6.8, 6.8), poolMat);
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = 0.022;
  g.add(pool);

  addContactAo(g, 0, 0, 2.8, 2.8, 0.65);

  flames.push({ mesh: f1, baseScaleY: 1, phase });
  flames.push({ mesh: f2, baseScaleY: 1, phase: phase + 1.5 });
  flames.push({ mesh: f3, baseScaleY: 1, phase: phase + 3.1 });
  flames.push({ mesh: f4, baseScaleY: 1, phase: phase + 4.4 });
  return g;
}

function buildFountain(): { group: THREE.Group; waterMat: THREE.MeshPhysicalMaterial; jetMesh: THREE.Group } {
  const g = new THREE.Group();
  const tex = getParticleTextures();
  const stoneMaps = getWallMaps('stone', '#8f8980', '#58534c', 2, 1);
  const stone = new THREE.MeshStandardMaterial({ map: stoneMaps.map, bumpMap: stoneMaps.bumpMap, bumpScale: 0.05, roughness: 0.82 });

  const basin = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.55, 0.95, 16), stone);
  basin.position.y = 0.48;
  basin.castShadow = true;
  basin.receiveShadow = true;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(3.15, 0.22, 8, 24), stone);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.95;

  const waterMat = new THREE.MeshPhysicalMaterial({
    color: '#2c7e96',
    roughness: 0.08,
    metalness: 0.12,
    clearcoat: 1,
    transparent: true,
    opacity: 0.86,
  });
  const water = new THREE.Mesh(new THREE.CircleGeometry(3.0, 24), waterMat);
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0.88;

  const upperWater = new THREE.Mesh(new THREE.CircleGeometry(1.22, 18), waterMat);
  upperWater.rotation.x = -Math.PI / 2;
  upperWater.position.y = 2.86;

  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.72, 2.2, 10), stone);
  pillar.position.y = 1.6;
  pillar.castShadow = true;
  const upperBowl = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 0.55, 0.55, 14), stone);
  upperBowl.position.y = 2.65;
  upperBowl.castShadow = true;
  const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.3, 0.72, 8), stone);
  finial.position.y = 3.2;

  // Sparkling layered arched water streams + soft mist crown (replaces harsh inverted cone)
  const jetMesh = new THREE.Group();
  jetMesh.position.y = 3.52;
  const streamMat = new THREE.MeshBasicMaterial({
    color: '#d8f6ff',
    transparent: true,
    opacity: 0.52,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.11, 1.05, 8), streamMat);
  core.position.y = 0.5;
  jetMesh.add(core);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.1, 0),
      new THREE.Vector3(Math.cos(a) * 0.28, 0.92, Math.sin(a) * 0.28),
      new THREE.Vector3(Math.cos(a) * 0.68, 0.42, Math.sin(a) * 0.68),
      new THREE.Vector3(Math.cos(a) * 0.88, -0.64, Math.sin(a) * 0.88),
    ]);
    jetMesh.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.032, 5, false), streamMat));
  }
  const crown = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: tex.disc,
      color: '#e8fbff',
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  crown.position.y = 0.98;
  crown.scale.set(0.85, 0.65, 1);
  jetMesh.add(crown);

  addContactAo(g, 0, 0, 8.6, 8.6, 0.6);
  g.add(basin, rim, water, upperWater, pillar, upperBowl, finial, jetMesh);
  return { group: g, waterMat, jetMesh };
}

function buildMarketStall(c1: string, c2: string): THREE.Group {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: '#6b472b', roughness: 0.84 });
  const awning = new THREE.MeshStandardMaterial({ map: getAwningTexture(c1, c2), roughness: 0.78 });

  const counter = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.15, 1.8), wood);
  counter.position.y = 0.58;
  counter.castShadow = true;
  counter.receiveShadow = true;
  g.add(counter);

  for (const sx of [-1.75, 1.75]) {
    for (const sz of [-0.75, 0.75]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.1, 0.16), wood);
      post.position.set(sx, 1.55, sz);
      post.castShadow = true;
      g.add(post);
    }
  }
  const roof = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.14, 2.6), awning);
  roof.position.set(0, 3.15, 0.05);
  roof.rotation.x = 0.22;
  roof.castShadow = true;
  g.add(roof);

  const produceCols = ['#d94a38', '#e5a32a', '#64993c'];
  produceCols.forEach((col, i) => {
    const p = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 0), new THREE.MeshStandardMaterial({ color: col, roughness: 0.68 }));
    p.scale.set(1.2, 0.55, 1);
    p.position.set((i - 1) * 1.15, 1.32, 0.1);
    g.add(p);
  });
  return g;
}

function buildBench(): THREE.Group {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: '#6b4528', roughness: 0.82 });
  const iron = new THREE.MeshStandardMaterial({ color: '#222428', roughness: 0.5, metalness: 0.75 });
  const seat = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.16, 0.78), wood);
  seat.position.y = 0.68;
  seat.castShadow = true;
  const back = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.62, 0.14), wood);
  back.position.set(0, 1.16, -0.34);
  back.rotation.x = -0.15;
  back.castShadow = true;
  for (const sx of [-1.15, 1.15]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.68, 0.72), iron);
    leg.position.set(sx, 0.34, 0);
    leg.castShadow = true;
    g.add(leg);
  }
  g.add(seat, back);
  return g;
}

interface BuildingPlacement {
  id: BuildingId;
  pos: [number, number, number];
  rotY: number;
  variant?: number;
}

const SET_LAYOUTS: Record<
  ExteriorSetId,
  { ground: GroundTheme; buildings: BuildingPlacement[]; featuredPos: [number, number, number]; featuredRot: number; hasFountain: boolean; hasBraziers: boolean }
> = {
  townSquare: {
    ground: 'town',
    featuredPos: [5.4, 0, -18.5],
    featuredRot: -0.3,
    hasFountain: true,
    hasBraziers: false,
    buildings: [
      { id: 'bakery', pos: [-13.5, 0, -11.5], rotY: 0.55 },
      { id: 'tavern', pos: [16.5, 0, -8.5], rotY: -0.92 },
      { id: 'apothecary', pos: [-16.2, 0, 2.5], rotY: 1.38 },
      { id: 'cottage', pos: [16.5, 0, 6.2], rotY: -1.65, variant: 1 },
      { id: 'cottage', pos: [-5.8, 0, -23.5], rotY: 0.12, variant: 0 },
      { id: 'greenhouse', pos: [-14.0, 0, 16.0], rotY: 2.35 },
      { id: 'cottage', pos: [12.5, 0, 18.5], rotY: -2.4, variant: 2 },
    ],
  },
  fireQuarter: {
    ground: 'basalt',
    featuredPos: [5.2, 0, -17.5],
    featuredRot: -0.28,
    hasFountain: false,
    hasBraziers: true,
    buildings: [
      { id: 'blacksmith', pos: [-13.0, 0, -10.5], rotY: 0.62 },
      { id: 'watchtower', pos: [15.5, 0, -9.5], rotY: -0.85 },
      { id: 'tavern', pos: [-16.5, 0, 4.0], rotY: 1.42 },
      { id: 'watchtower', pos: [-6.5, 0, -23.0], rotY: 0.18 },
      { id: 'cottage', pos: [16.0, 0, 6.0], rotY: -1.55, variant: 2 },
    ],
  },
  harborWindmill: {
    ground: 'meadow',
    featuredPos: [5.6, 0, -18.5],
    featuredRot: -0.32,
    hasFountain: true,
    hasBraziers: false,
    buildings: [
      { id: 'windmill', pos: [-13.5, 0, -14.5], rotY: 0.45 },
      { id: 'greenhouse', pos: [16.0, 0, -7.0], rotY: -1.0 },
      { id: 'cottage', pos: [-15.8, 0, 2.5], rotY: 1.32, variant: 1 },
      { id: 'bakery', pos: [15.8, 0, 7.5], rotY: -1.72 },
      { id: 'bellShrine', pos: [-6.0, 0, -24.0], rotY: 0.15 },
    ],
  },
  citadelCourtyard: {
    ground: 'flagstone',
    featuredPos: [5.4, 0, -18.5],
    featuredRot: -0.28,
    hasFountain: true,
    hasBraziers: true,
    buildings: [
      { id: 'bellShrine', pos: [-13.5, 0, -12.0], rotY: 0.55 },
      { id: 'watchtower', pos: [16.0, 0, -9.0], rotY: -0.9 },
      { id: 'watchtower', pos: [-16.5, 0, 3.5], rotY: 1.45 },
      { id: 'clockTower', pos: [-6.2, 0, -24.5], rotY: 0.16 },
      { id: 'apothecary', pos: [16.2, 0, 6.5], rotY: -1.62 },
    ],
  },
};

export function createWorldSet(setId: SetId, initialFeatured: BuildingId): WorldSetController {
  if (isInteriorSet(setId)) {
    return createInteriorSet(setId);
  }
  const root = new THREE.Group();
  const layout = SET_LAYOUTS[setId];
  const featuredPosition = new THREE.Vector3(...layout.featuredPos);

  const buildings: BuildingHandles[] = [];
  const lanternMats: THREE.MeshStandardMaterial[] = [];
  const lampGlowMats: THREE.Material[] = [];
  const fireGlowMats: THREE.Material[] = [];
  const flames: FlameHandle[] = [];
  const warmLights: THREE.PointLight[] = [];

  // Rolling horizon terrain + flat cobblestone plaza disc
  root.add(createTerrainHills(layout.ground === 'meadow' ? 'harborWindmill' : setId));

  const cobMaps = getStoneCobbleMaps(layout.ground, 16);
  const plazaMat = new THREE.MeshPhysicalMaterial({
    map: cobMaps.map,
    normalMap: cobMaps.normalMap,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: cobMaps.roughnessMap,
    roughness: 0.86,
    metalness: 0.02,
    clearcoat: 0,
    clearcoatRoughness: 0.12,
  });
  const plaza = new THREE.Mesh(new THREE.CircleGeometry(42, 48), plazaMat);
  plaza.rotation.x = -Math.PI / 2;
  plaza.receiveShadow = true;
  root.add(plaza);

  // Subtle inlaid dark-slate & brushed-brass medallion framing the hero showcase spot
  const ringMat = new THREE.MeshStandardMaterial({
    color: setId === 'fireQuarter' ? '#3a2d28' : '#3d3934',
    roughness: 0.72,
    metalness: 0.15,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const brassInlay = new THREE.MeshStandardMaterial({
    color: '#9c7838',
    roughness: 0.36,
    metalness: 0.78,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const medallion = new THREE.Mesh(new THREE.RingGeometry(2.55, 3.08, 40), ringMat);
  medallion.rotation.x = -Math.PI / 2;
  medallion.position.y = 0.012;
  medallion.receiveShadow = true;
  const innerTrim = new THREE.Mesh(new THREE.RingGeometry(2.47, 2.56, 40), brassInlay);
  innerTrim.rotation.x = -Math.PI / 2;
  innerTrim.position.y = 0.014;
  root.add(medallion, innerTrim);

  const excludeZones: [number, number, number][] = [
    [0, 0, 12],
    [layout.featuredPos[0], layout.featuredPos[2], 10.5],
  ];

  // Static surrounding buildings with soft ground contact AO
  for (const b of layout.buildings) {
    const built = buildBuilding(b.id, b.variant ?? 0);
    built.group.position.set(b.pos[0], b.pos[1], b.pos[2]);
    built.group.rotation.y = b.rotY;
    root.add(built.group);
    addContactAo(root, b.pos[0], b.pos[2], 12.5, 11.5, 0.58);
    buildings.push(built);
    excludeZones.push([b.pos[0], b.pos[2], 9.8]);
  }

  // Swappable featured landmark slot
  const featuredSlot = new THREE.Group();
  featuredSlot.position.copy(featuredPosition);
  featuredSlot.rotation.y = layout.featuredRot;
  root.add(featuredSlot);
  addContactAo(root, featuredPosition.x, featuredPosition.z, 13.5, 12.5, 0.62);
  let featuredHandle: BuildingHandles | null = null;
  let currentFeaturedId: BuildingId | null = null;

  const setFeaturedBuilding = (id: BuildingId) => {
    if (currentFeaturedId === id && featuredHandle) return;
    currentFeaturedId = id;
    if (featuredHandle) {
      featuredSlot.remove(featuredHandle.group);
      disposeObjectTree(featuredHandle.group, getSharedTextureSet());
      const idx = buildings.indexOf(featuredHandle);
      if (idx >= 0) buildings.splice(idx, 1);
    }
    featuredHandle = buildBuilding(id, 0);
    featuredSlot.add(featuredHandle.group);
    buildings.push(featuredHandle);
  };
  setFeaturedBuilding(initialFeatured);

  // Fountain (left-rear plaza focal accent)
  let fountain: ReturnType<typeof buildFountain> | null = null;
  if (layout.hasFountain) {
    fountain = buildFountain();
    fountain.group.position.set(-6.4, 0, -9.8);
    root.add(fountain.group);
    excludeZones.push([-6.4, -9.8, 5]);
  }

  // Wrought-iron streetlamps with max 2 subtle warm point lights (no extra shadows)
  const lampSpots: [number, number, number][] = [
    [-7.5, -2.5, 0.3],
    [7.8, -3.2, Math.PI - 0.3],
    [-2.5, -14.8, 0.2],
    [9.2, -12.0, Math.PI],
  ];
  lampSpots.forEach(([x, z, ry], i) => {
    const lamp = buildStreetLamp(lanternMats, lampGlowMats);
    lamp.position.set(x, 0, z);
    lamp.rotation.y = ry;
    root.add(lamp);
    if (i < 2) {
      const pt = new THREE.PointLight('#ff9f43', 0, 22, 1.75);
      pt.position.set(x + Math.cos(ry) * 0.7, 5.1, z - Math.sin(ry) * 0.7);
      root.add(pt);
      warmLights.push(pt);
    }
  });

  // Fire braziers for dramatic warm bounce on fire/citadel sets
  if (layout.hasBraziers) {
    const brazierSpots: [number, number][] = [
      [-5.6, -4.6],
      [5.8, -4.8],
      [-5.2, -12.5],
      [1.2, -14.5],
    ];
    brazierSpots.forEach(([x, z], i) => {
      const br = buildBrazier(flames, i * 1.7, fireGlowMats);
      br.position.set(x, 0, z);
      root.add(br);
    });
    const firePt = new THREE.PointLight('#ff7726', 24, 24, 1.65);
    firePt.position.set(-5.6, 3.0, -4.6);
    root.add(firePt);
    warmLights.push(firePt);
  }

  // Market stalls & benches for lived-in scale
  if (setId === 'townSquare' || setId === 'harborWindmill') {
    const stall = buildMarketStall('#c44d34', '#f4ead6');
    stall.position.set(10.5, 0, 1.2);
    stall.rotation.y = -1.35;
    root.add(stall);
    addContactAo(root, 10.5, 1.2, 5.4, 3.6, 0.52);
  }
  const benchA = buildBench();
  benchA.position.set(-9.5, 0, -5.8);
  benchA.rotation.y = 1.0;
  const benchB = buildBench();
  benchB.position.set(10.2, 0, -6.2);
  benchB.rotation.y = -1.1;
  root.add(benchA, benchB);
  addContactAo(root, -9.5, -5.8, 3.8, 2.2, 0.5);
  addContactAo(root, 10.2, -6.2, 3.8, 2.2, 0.5);

  // Outer instanced stylized tree groves
  const trees = createInstancedTrees(setId, excludeZones);
  root.add(trees.group);

  let nightFactor = 0.45;
  let clockOverride: [number, number] | null = null;

  const applyClockHands = (elapsed: number) => {
    for (const b of buildings) {
      if (clockOverride) {
        const [hours, minutes] = clockOverride;
        const minuteAngle = -(minutes / 60) * Math.PI * 2;
        const hourAngle = -(((hours % 12) + minutes / 60) / 12) * Math.PI * 2;
        if (b.clockMinute) b.clockMinute.rotation.z = minuteAngle;
        if (b.clockHour) b.clockHour.rotation.z = hourAngle;
      } else {
        if (b.clockMinute) b.clockMinute.rotation.z = -elapsed * 0.14;
        if (b.clockHour) b.clockHour.rotation.z = -elapsed * 0.012 - 1.1;
      }
    }
  };

  const setClockTime = (time: [number, number] | null) => {
    clockOverride = time ? [time[0], time[1]] : null;
    if (clockOverride) {
      applyClockHands(0);
    }
  };

  const setNightFactor = (f: number) => {
    nightFactor = THREE.MathUtils.clamp(f, 0, 1);
  };

  const setWetness = (wet: number) => {
    const w = THREE.MathUtils.clamp(wet, 0, 1);
    plazaMat.roughness = THREE.MathUtils.lerp(0.86, 0.2, w);
    plazaMat.clearcoat = w * 0.85;
    plazaMat.clearcoatRoughness = THREE.MathUtils.lerp(0.32, 0.08, w);
  };

  const update = (_dt: number, elapsed: number, windSpeed: number) => {
    const winEmissive = THREE.MathUtils.lerp(0.09, 0.82, nightFactor);
    const lanEmissive = THREE.MathUtils.lerp(0.22, 1.35, nightFactor);

    for (const b of buildings) {
      for (const wm of b.windowMats) wm.emissiveIntensity = winEmissive;
      for (const lm of b.lanternMats) lm.emissiveIntensity = lanEmissive;
      if (b.windmillSails) b.windmillSails.rotation.z -= _dt * (0.28 + windSpeed * 0.85);
      if (b.forgeMat) b.forgeMat.emissiveIntensity = 2.0 + Math.sin(elapsed * 9.5) * 0.55 + Math.cos(elapsed * 16) * 0.25;
      for (const flag of b.flags) {
        flag.rotation.y = Math.sin(elapsed * (3.2 + windSpeed * 3.5)) * (0.18 + windSpeed * 0.18);
      }
    }
    for (const lm of lanternMats) lm.emissiveIntensity = lanEmissive;
    for (let i = 0; i < lampGlowMats.length; i++) {
      const isPool = i % 2 === 1;
      const mat = lampGlowMats[i] as THREE.MeshBasicMaterial | THREE.SpriteMaterial;
      mat.opacity = (isPool ? 0.24 : 0.62) * Math.max(0.12, nightFactor);
    }
    for (let i = 0; i < fireGlowMats.length; i++) {
      const mat = fireGlowMats[i] as THREE.SpriteMaterial;
      mat.opacity = 0.65 + Math.sin(elapsed * 9.8 + i * 1.7) * 0.14;
    }
    for (let i = 0; i < warmLights.length; i++) {
      const flicker = 0.92 + Math.sin(elapsed * 8.3 + i * 2.1) * 0.08;
      const base = i === 2 ? 28 : 30 * nightFactor;
      warmLights[i].intensity = base * flicker;
    }
    for (const f of flames) {
      f.mesh.scale.y = f.baseScaleY * (0.82 + Math.sin(elapsed * 11 + f.phase) * 0.26);
      f.mesh.scale.x = 0.88 + Math.cos(elapsed * 9 + f.phase) * 0.16;
      f.mesh.scale.z = 0.88 + Math.sin(elapsed * 10 + f.phase * 1.3) * 0.16;
      f.mesh.rotation.z = windSpeed * 0.18 + Math.sin(elapsed * 7 + f.phase) * 0.1;
    }
    if (fountain) {
      fountain.jetMesh.scale.y = 0.92 + Math.sin(elapsed * 9.2) * 0.09;
      fountain.jetMesh.rotation.y = elapsed * 0.65;
      fountain.waterMat.roughness = 0.06 + Math.sin(elapsed * 3.4) * 0.025;
    }
    applyClockHands(elapsed);
  };

  const resetDeterministic = () => {
    for (const b of buildings) {
      if (b.windmillSails) b.windmillSails.rotation.z = 0;
    }
    if (clockOverride) {
      applyClockHands(0);
    }
  };

  const dispose = () => {
    disposeObjectTree(root, getSharedTextureSet());
  };

  return {
    root,
    isInterior: false,
    featuredPosition,
    setFeaturedBuilding,
    setNightFactor,
    setWetness,
    setClockTime,
    update,
    resetDeterministic,
    dispose,
  };
}
