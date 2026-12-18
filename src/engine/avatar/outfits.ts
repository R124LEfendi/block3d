import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { AccessoriesState, OutfitId } from '../../types/studio';
import { getFabricMaps, type FabricKind } from '../textures/pbrMaps';
import type { SwayNode } from './hair';

export interface OutfitConfig {
  id: OutfitId;
  primary: string;
  accent: string;
  pants: string;
  skin: string;
  accessories: AccessoriesState;
}

export interface OutfitMaterials {
  torso: THREE.Material;
  upperSleeve: THREE.Material;
  lowerSleeve: THREE.Material;
  thigh: THREE.Material;
  shin: THREE.Material;
  boot: THREE.Material;
  shortSleeve: boolean;
  hasBootCuff: boolean;
  cuffColor: string;
}

export interface OutfitBuildResult {
  materials: OutfitMaterials;
  torsoAttachments: THREE.Group;
  headAttachments: THREE.Group;
  shoulderAttachments: { L: THREE.Group; R: THREE.Group };
  swayNodes: SwayNode[];
}

function makeClothMat(
  kind: FabricKind,
  color: string,
  accent: string,
  opts: { roughness?: number; metalness?: number; sheen?: number; clearcoat?: number; repeat?: number; bump?: number } = {},
): THREE.MeshPhysicalMaterial {
  const maps = getFabricMaps(kind, color, accent, opts.repeat ?? 2);
  const sheenColor = new THREE.Color(color).offsetHSL(0, -0.05, 0.22);
  return new THREE.MeshPhysicalMaterial({
    map: maps.map,
    bumpMap: maps.bumpMap,
    bumpScale: opts.bump ?? 0.02,
    roughness: opts.roughness ?? 0.78,
    metalness: opts.metalness ?? 0,
    sheen: opts.sheen ?? 0.45,
    sheenRoughness: 0.65,
    sheenColor,
    clearcoat: opts.clearcoat ?? 0,
    clearcoatRoughness: 0.22,
  });
}

function addPart(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  pos: [number, number, number] = [0, 0, 0],
  rot: [number, number, number] = [0, 0, 0],
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(pos[0], pos[1], pos[2]);
  m.rotation.set(rot[0], rot[1], rot[2]);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function makeFrontDecal(width: number, height: number, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void): THREE.Mesh {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = Math.round(256 * (height / width));
  const ctx = c.getContext('2d')!;
  draw(ctx, c.width, c.height);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    transparent: true,
    roughness: 0.68,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
  mesh.position.set(0, 0, 0.515);
  return mesh;
}

export function buildOutfit(cfg: OutfitConfig): OutfitBuildResult {
  const { id, primary, accent, pants, skin, accessories } = cfg;
  const torsoAttachments = new THREE.Group();
  const headAttachments = new THREE.Group();
  const shoulderAttachments = { L: new THREE.Group(), R: new THREE.Group() };
  const swayNodes: SwayNode[] = [];

  const leatherDark = makeClothMat('leather', '#3e2618', '#22140c', { roughness: 0.52, sheen: 0.1, bump: 0.025 });
  const leatherWarm = makeClothMat('leather', '#744324', '#402210', { roughness: 0.48, sheen: 0.12, bump: 0.025 });
  const brass = new THREE.MeshStandardMaterial({ color: '#d8a848', roughness: 0.26, metalness: 0.88 });
  const steel = makeClothMat('metal', '#b6bec8', '#ffffff', { roughness: 0.24, metalness: 0.9, sheen: 0, bump: 0.015 });
  const creamCloth = makeClothMat('weave', '#ede6d8', '#d5ccb8', { roughness: 0.82, sheen: 0.35 });
  const accentCloth = makeClothMat('wool', accent, primary, { roughness: 0.78, sheen: 0.55 });
  const skinMat = new THREE.MeshStandardMaterial({ color: skin, roughness: 0.74 });

  let torso: THREE.Material = makeClothMat('weave', primary, accent);
  let upperSleeve: THREE.Material = torso;
  let lowerSleeve: THREE.Material = torso;
  let thigh: THREE.Material = makeClothMat('denim', pants, '#111318', { roughness: 0.84, sheen: 0.25 });
  let shin: THREE.Material = thigh;
  let boot: THREE.Material = leatherDark;
  let shortSleeve = false;
  let hasBootCuff = false;
  let cuffColor = accent;

  // Helper: 3D belt + buckle centered at y inside torso local frame (torso center is 0, spans y -1..+1, x -1..+1, z -0.5..+0.5)
  const addBelt = (y: number, beltMat: THREE.Material = leatherDark, buckleMat: THREE.Material = brass) => {
    addPart(torsoAttachments, new RoundedBoxGeometry(2.08, 0.2, 1.08, 2, 0.03), beltMat, [0, y, 0]);
    addPart(torsoAttachments, new RoundedBoxGeometry(0.32, 0.25, 0.1, 2, 0.02), buckleMat, [0, y, 0.53]);
    addPart(torsoAttachments, new THREE.BoxGeometry(0.14, 0.11, 0.12), beltMat, [0, y, 0.53]);
  };

  // Helper: 3D buttons along front placket
  const addButtons = (ys: number[], xs: number[], mat: THREE.Material = brass, r = 0.048) => {
    const geo = new THREE.CylinderGeometry(r, r, 0.045, 10);
    geo.rotateX(Math.PI / 2);
    for (const y of ys) {
      for (const x of xs) addPart(torsoAttachments, geo, mat, [x, y, 0.515]);
    }
  };

  switch (id) {
    case 'explorer': {
      torso = makeClothMat('weave', primary, accent, { roughness: 0.78, sheen: 0.45 });
      upperSleeve = makeClothMat('weave', primary, accent, { roughness: 0.8 });
      lowerSleeve = makeClothMat('weave', '#e6ded0', primary, { roughness: 0.82 });
      boot = leatherWarm;
      hasBootCuff = true;
      cuffColor = '#4a2b18';

      // Inner V-neck tunic placket decal
      torsoAttachments.add(
        makeFrontDecal(1.82, 1.82, (g, w, h) => {
          g.fillStyle = '#ede6d8';
          g.beginPath();
          g.moveTo(w * 0.36, 0);
          g.lineTo(w * 0.64, 0);
          g.lineTo(w * 0.5, h * 0.28);
          g.closePath();
          g.fill();
          // Vertical stitched seams
          g.strokeStyle = 'rgba(0,0,0,0.28)';
          g.lineWidth = 3;
          g.setLineDash([7, 5]);
          g.beginPath();
          g.moveTo(w * 0.28, 0);
          g.lineTo(w * 0.28, h);
          g.moveTo(w * 0.72, 0);
          g.lineTo(w * 0.72, h);
          g.stroke();
        }),
      );
      // 3D rolled collar & lapels
      for (const sx of [-1, 1]) {
        addPart(torsoAttachments, new RoundedBoxGeometry(0.42, 0.36, 0.14, 2, 0.03), accentCloth, [sx * 0.28, 0.82, 0.48], [0, 0, sx * 0.42]);
        // Chest pockets
        addPart(torsoAttachments, new RoundedBoxGeometry(0.38, 0.34, 0.08, 2, 0.02), makeClothMat('weave', primary, accent, { roughness: 0.72 }), [sx * 0.52, 0.18, 0.5]);
      }
      // Diagonal cross-body leather satchel strap
      addPart(torsoAttachments, new RoundedBoxGeometry(0.18, 2.35, 1.12, 2, 0.03), leatherWarm, [0, 0, 0], [0, 0, 0.58]);
      addPart(torsoAttachments, new RoundedBoxGeometry(0.24, 0.14, 0.08, 2, 0.02), brass, [-0.28, 0.44, 0.55], [0, 0, 0.58]);
      addBelt(-0.56);
      // Small leather waist pouch
      addPart(torsoAttachments, new RoundedBoxGeometry(0.34, 0.38, 0.22, 2, 0.04), leatherWarm, [0.72, -0.68, 0.52]);
      break;
    }

    case 'knight': {
      torso = steel;
      upperSleeve = makeClothMat('wool', primary, accent, { roughness: 0.76 });
      lowerSleeve = steel;
      thigh = makeClothMat('wool', pants, '#111', { roughness: 0.85 });
      shin = steel;
      boot = steel;
      cuffColor = accent;
      // Sculpted armored breastplate crest & gold trim
      addPart(torsoAttachments, new RoundedBoxGeometry(1.76, 1.38, 0.22, 3, 0.06), steel, [0, 0.22, 0.48]);
      addPart(torsoAttachments, new RoundedBoxGeometry(0.16, 1.32, 0.08, 2, 0.02), brass, [0, 0.22, 0.58]);
      addPart(torsoAttachments, new RoundedBoxGeometry(1.82, 0.14, 0.26, 2, 0.02), brass, [0, 0.84, 0.48]);
      addPart(torsoAttachments, new RoundedBoxGeometry(2.08, 0.22, 1.12, 2, 0.04), brass, [0, -0.46, 0]);
      // Tabard cloth banner hanging down front
      addPart(torsoAttachments, new RoundedBoxGeometry(0.76, 1.18, 0.08, 2, 0.02), makeClothMat('wool', primary, accent), [0, -0.96, 0.54]);
      addPart(torsoAttachments, new THREE.BoxGeometry(0.16, 0.9, 0.1), brass, [0, -0.92, 0.545]);
      addBelt(-0.56, leatherDark, brass);
      // Curved shoulder pauldrons mounted on shoulder pivots
      for (const s of ['L', 'R'] as const) {
        const sx = s === 'L' ? 1 : -1;
        const pauldron = new THREE.SphereGeometry(0.66, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.52);
        pauldron.scale(1.05, 0.72, 1.0);
        addPart(shoulderAttachments[s], pauldron, steel, [sx * 0.48, -0.1, 0], [0, 0, -sx * 0.22]);
        addPart(shoulderAttachments[s], new THREE.TorusGeometry(0.63, 0.045, 8, 20), brass, [sx * 0.48, -0.1, 0], [Math.PI / 2, sx * 0.22, 0]);
      }
      break;
    }

    case 'batik': {
      torso = makeClothMat('batik', primary, accent, { roughness: 0.74, sheen: 0.35, repeat: 1 });
      upperSleeve = makeClothMat('batik', primary, accent, { roughness: 0.74, repeat: 1 });
      lowerSleeve = skinMat;
      shortSleeve = true;
      thigh = makeClothMat('wool', pants, '#111', { roughness: 0.8 });
      shin = thigh;
      boot = leatherDark;
      // Crisp tailored collar & center placket
      addPart(torsoAttachments, new RoundedBoxGeometry(1.18, 0.18, 0.88, 2, 0.04), makeClothMat('weave', primary, accent), [0, 0.98, 0.04]);
      for (const sx of [-1, 1]) {
        addPart(torsoAttachments, new RoundedBoxGeometry(0.36, 0.24, 0.09, 2, 0.02), makeClothMat('weave', primary, accent), [sx * 0.22, 0.86, 0.5], [0, 0, sx * 0.25]);
      }
      addPart(torsoAttachments, new RoundedBoxGeometry(0.2, 1.88, 0.05, 2, 0.01), makeClothMat('weave', primary, accent), [0, -0.02, 0.5]);
      addButtons([0.62, 0.26, -0.1, -0.46, -0.78], [0], new THREE.MeshStandardMaterial({ color: '#e6dcc8', roughness: 0.38 }), 0.038);
      break;
    }

    case 'trenchCoat': {
      torso = makeClothMat('wool', primary, accent, { roughness: 0.82, sheen: 0.55 });
      upperSleeve = torso;
      lowerSleeve = torso;
      boot = leatherDark;
      hasBootCuff = true;
      cuffColor = '#22150d';
      // Wide dramatic double-breasted lapels
      for (const sx of [-1, 1]) {
        addPart(torsoAttachments, new RoundedBoxGeometry(0.56, 0.78, 0.14, 2, 0.03), torso, [sx * 0.34, 0.62, 0.49], [0, 0, sx * 0.34]);
        // Epaulettes
        addPart(torsoAttachments, new RoundedBoxGeometry(0.46, 0.08, 0.22, 2, 0.02), torso, [sx * 0.74, 1.02, 0]);
        // Lower flared coat tail panels
        addPart(torsoAttachments, new RoundedBoxGeometry(0.92, 0.86, 1.08, 2, 0.04), torso, [sx * 0.56, -1.26, -0.02], [0, 0, -sx * 0.05]);
      }
      // Inner shirt triangle
      torsoAttachments.add(
        makeFrontDecal(1.6, 1.2, (g, w, h) => {
          g.fillStyle = accent;
          g.beginPath();
          g.moveTo(w * 0.32, 0);
          g.lineTo(w * 0.68, 0);
          g.lineTo(w * 0.5, h * 0.56);
          g.closePath();
          g.fill();
        }),
      );
      addButtons([0.14, -0.18, -0.62], [-0.28, 0.28], new THREE.MeshStandardMaterial({ color: '#2b1e16', roughness: 0.45 }));
      addBelt(-0.38, torso, brass);
      break;
    }

    case 'varsity': {
      torso = makeClothMat('wool', primary, accent, { roughness: 0.84, sheen: 0.5 });
      upperSleeve = makeClothMat('leather', '#f0e9dc', '#d5ccb8', { roughness: 0.58 });
      lowerSleeve = upperSleeve;
      boot = new THREE.MeshStandardMaterial({ color: '#f0ece4', roughness: 0.6 });
      hasBootCuff = true;
      cuffColor = accent;
      // Striped ribbed collar, waist hem & snap buttons
      addPart(torsoAttachments, new RoundedBoxGeometry(1.16, 0.22, 0.96, 2, 0.06), accentCloth, [0, 0.98, 0]);
      addPart(torsoAttachments, new RoundedBoxGeometry(2.08, 0.24, 1.08, 2, 0.04), accentCloth, [0, -0.88, 0]);
      addPart(torsoAttachments, new RoundedBoxGeometry(2.1, 0.06, 1.1, 2, 0.01), creamCloth, [0, -0.88, 0]);
      addButtons([0.64, 0.28, -0.08, -0.44], [0], creamCloth, 0.05);
      // Bold athletic chest emblem
      torsoAttachments.add(
        makeFrontDecal(1.8, 1.6, (g, w, h) => {
          g.fillStyle = accent;
          g.beginPath();
          g.roundRect(w * 0.6, h * 0.16, w * 0.24, h * 0.28, 8);
          g.fill();
          g.fillStyle = '#f5efe2';
          g.font = 'bold 44px sans-serif';
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillText('B', w * 0.72, h * 0.31);
        }),
      );
      break;
    }

    case 'hoodie': {
      torso = makeClothMat('knit', primary, accent, { roughness: 0.9, sheen: 0.6, repeat: 3, bump: 0.03 });
      upperSleeve = torso;
      lowerSleeve = torso;
      boot = new THREE.MeshStandardMaterial({ color: '#e8e4dc', roughness: 0.65 });
      hasBootCuff = true;
      cuffColor = primary;
      // Sculpted folded hood resting behind neck
      addPart(torsoAttachments, new THREE.TorusGeometry(0.62, 0.2, 10, 22, Math.PI * 1.4), torso, [0, 0.98, -0.14], [Math.PI * 0.56, 0, Math.PI * 0.8]);
      // Drawstrings
      for (const sx of [-1, 1]) {
        addPart(torsoAttachments, new THREE.CylinderGeometry(0.025, 0.025, 0.58, 6), creamCloth, [sx * 0.18, 0.62, 0.52], [0, 0, sx * 0.06]);
        addPart(torsoAttachments, new THREE.SphereGeometry(0.038, 8, 6), accentCloth, [sx * 0.16, 0.33, 0.52]);
      }
      // Kangaroo front pocket
      addPart(torsoAttachments, new RoundedBoxGeometry(1.28, 0.54, 0.14, 2, 0.05), torso, [0, -0.5, 0.5]);
      // Ribbed bottom hem
      addPart(torsoAttachments, new RoundedBoxGeometry(2.06, 0.22, 1.06, 2, 0.04), accentCloth, [0, -0.89, 0]);
      break;
    }

    case 'kimono': {
      torso = makeClothMat('brocade', primary, accent, { roughness: 0.54, sheen: 0.85, repeat: 2 });
      upperSleeve = torso;
      lowerSleeve = torso;
      thigh = makeClothMat('silk', primary, accent, { roughness: 0.6, sheen: 0.7 });
      shin = thigh;
      boot = leatherWarm;
      // Layered crisp V-collar (left over right)
      addPart(torsoAttachments, new RoundedBoxGeometry(0.24, 1.02, 0.14, 2, 0.02), creamCloth, [-0.18, 0.54, 0.49], [0, 0, -0.44]);
      addPart(torsoAttachments, new RoundedBoxGeometry(0.24, 1.02, 0.14, 2, 0.02), creamCloth, [0.18, 0.54, 0.5], [0, 0, 0.44]);
      // Wide woven obi sash + braided cord + 3D back bow knot
      const obiMat = makeClothMat('brocade', accent, '#f5e8c8', { roughness: 0.48, sheen: 0.8 });
      addPart(torsoAttachments, new RoundedBoxGeometry(2.12, 0.56, 1.14, 2, 0.04), obiMat, [0, -0.34, 0]);
      addPart(torsoAttachments, new RoundedBoxGeometry(2.15, 0.08, 1.17, 2, 0.02), creamCloth, [0, -0.34, 0]);
      addPart(torsoAttachments, new RoundedBoxGeometry(0.24, 0.18, 0.12, 2, 0.03), brass, [0, -0.34, 0.58]);
      addPart(torsoAttachments, new RoundedBoxGeometry(0.96, 0.52, 0.28, 3, 0.07), obiMat, [0, -0.32, -0.66]);
      // Draped robe skirt panels
      addPart(torsoAttachments, new RoundedBoxGeometry(1.98, 0.92, 1.04, 2, 0.04), torso, [0, -1.24, 0]);
      break;
    }

    case 'mage': {
      torso = makeClothMat('wool', primary, accent, { roughness: 0.72, sheen: 0.92 });
      upperSleeve = torso;
      lowerSleeve = torso;
      thigh = makeClothMat('wool', primary, accent, { roughness: 0.76, sheen: 0.8 });
      boot = leatherDark;
      // Layered velvet shoulder mantle trimmed in gold
      addPart(torsoAttachments, new THREE.CylinderGeometry(0.56, 1.38, 0.66, 20, 1, false), torso, [0, 0.72, 0]);
      addPart(torsoAttachments, new THREE.TorusGeometry(1.32, 0.055, 8, 24), brass, [0, 0.42, 0], [Math.PI / 2, 0, 0]);
      addPart(torsoAttachments, new THREE.SphereGeometry(0.11, 12, 10), brass, [0, 0.86, 0.58]);
      // Glowing arcane gem brooch
      addPart(
        torsoAttachments,
        new THREE.OctahedronGeometry(0.08, 0),
        new THREE.MeshStandardMaterial({ color: '#4fd1ff', emissive: '#1fa2e8', emissiveIntensity: 1.4, roughness: 0.15 }),
        [0, 0.86, 0.64],
      );
      addBelt(-0.42, accentCloth, brass);
      // Hanging embroidered stole & swaying cord
      addPart(torsoAttachments, new RoundedBoxGeometry(0.54, 1.24, 0.07, 2, 0.02), accentCloth, [0, -1.04, 0.53]);
      break;
    }

    case 'chef': {
      torso = makeClothMat('weave', primary, '#ffffff', { roughness: 0.76, sheen: 0.35 });
      upperSleeve = torso;
      lowerSleeve = skinMat;
      shortSleeve = true;
      thigh = makeClothMat('plaid', pants, '#23201e', { roughness: 0.82, repeat: 2 });
      shin = thigh;
      boot = new THREE.MeshStandardMaterial({ color: '#1f1d1c', roughness: 0.55 });
      // Mandarin collar & neckerchief
      addPart(torsoAttachments, new RoundedBoxGeometry(1.02, 0.2, 0.9, 2, 0.04), torso, [0, 0.98, 0]);
      addPart(torsoAttachments, new THREE.TorusGeometry(0.52, 0.11, 8, 20), accentCloth, [0, 0.96, 0], [Math.PI / 2, 0, 0]);
      // Double-breasted buttons
      addButtons([0.62, 0.32, 0.02], [-0.26, 0.26], new THREE.MeshStandardMaterial({ color: '#242220', roughness: 0.4 }), 0.042);
      // Tied waist apron + front pocket
      const apronMat = makeClothMat('weave', '#f6f2ea', '#dcd4c4', { roughness: 0.8 });
      addPart(torsoAttachments, new RoundedBoxGeometry(2.08, 0.16, 1.08, 2, 0.02), accentCloth, [0, -0.32, 0]);
      addPart(torsoAttachments, new RoundedBoxGeometry(1.66, 1.18, 0.08, 2, 0.02), apronMat, [0, -0.92, 0.53]);
      addPart(torsoAttachments, new RoundedBoxGeometry(0.68, 0.34, 0.08, 2, 0.02), accentCloth, [0, -0.82, 0.57]);
      break;
    }

    case 'raincoat': {
      torso = makeClothMat('vinyl', primary, accent, { roughness: 0.26, clearcoat: 0.9, sheen: 0 });
      upperSleeve = torso;
      lowerSleeve = torso;
      boot = makeClothMat('vinyl', '#e2a31e', '#b57b10', { roughness: 0.24, clearcoat: 0.9, sheen: 0 });
      hasBootCuff = true;
      cuffColor = '#222428';
      // Popped storm collar & center storm flap
      addPart(torsoAttachments, new RoundedBoxGeometry(1.26, 0.3, 1.04, 2, 0.06), torso, [0, 0.98, 0]);
      addPart(torsoAttachments, new RoundedBoxGeometry(0.28, 1.88, 0.1, 2, 0.03), torso, [0, -0.02, 0.5]);
      // Brass toggle fasteners
      for (const y of [0.56, 0.14, -0.28, -0.7]) {
        addPart(torsoAttachments, new RoundedBoxGeometry(0.32, 0.07, 0.08, 2, 0.02), leatherDark, [0, y, 0.55]);
        addPart(torsoAttachments, new THREE.CylinderGeometry(0.03, 0.03, 0.14, 8), brass, [0.16, y, 0.56]);
      }
      for (const sx of [-1, 1]) {
        addPart(torsoAttachments, new RoundedBoxGeometry(0.48, 0.42, 0.1, 2, 0.03), torso, [sx * 0.56, -0.56, 0.51]);
      }
      break;
    }
  }

  // Optional 3D accessories
  if (accessories.glasses) {
    const frameMat = new THREE.MeshStandardMaterial({ color: '#1f1b18', roughness: 0.32, metalness: 0.65 });
    const lensMat = new THREE.MeshPhysicalMaterial({
      color: '#d8eefc',
      roughness: 0.08,
      metalness: 0.1,
      transparent: true,
      opacity: 0.28,
      clearcoat: 1,
    });
    for (const sx of [-1, 1]) {
      addPart(headAttachments, new THREE.TorusGeometry(0.185, 0.022, 8, 22), frameMat, [sx * 0.21, 0.65, 0.585], [0, sx * 0.24, 0]);
      addPart(headAttachments, new THREE.CircleGeometry(0.17, 18), lensMat, [sx * 0.21, 0.65, 0.585], [0, sx * 0.24, 0]);
    }
    addPart(headAttachments, new THREE.BoxGeometry(0.12, 0.024, 0.024), frameMat, [0, 0.67, 0.61]);
  }

  if (accessories.scarf) {
    const scarfMat = makeClothMat('knit', accent, primary, { roughness: 0.88, sheen: 0.6, repeat: 2, bump: 0.038 });
    addPart(torsoAttachments, new THREE.TorusGeometry(0.58, 0.17, 10, 24), scarfMat, [0, 1.0, 0.02], [Math.PI / 2, 0, 0]);
    // Flowing scarf tail swaying in wind
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0.32, 0.92, -0.44);
    addPart(tailPivot, new RoundedBoxGeometry(0.34, 1.08, 0.12, 2, 0.03), scarfMat, [0, -0.52, -0.14], [0.24, 0, 0.14]);
    addPart(tailPivot, new RoundedBoxGeometry(0.32, 0.18, 0.1, 2, 0.02), creamCloth, [0.06, -1.04, -0.26], [0.24, 0, 0.14]);
    torsoAttachments.add(tailPivot);
    swayNodes.push({ object: tailPivot, baseRotX: 0.1, baseRotZ: 0.08, phase: 2.1, weight: 1.5 });
  }

  if (accessories.backpack) {
    const packMat = makeClothMat('leather', '#7c4a2a', '#4a2914', { roughness: 0.58, bump: 0.025 });
    const flapMat = makeClothMat('leather', '#5c341c', '#30190c', { roughness: 0.52 });
    const bedrollMat = makeClothMat('wool', accent, primary, { roughness: 0.86, sheen: 0.5 });
    addPart(torsoAttachments, new RoundedBoxGeometry(1.24, 1.38, 0.56, 3, 0.1), packMat, [0, 0.12, -0.78]);
    addPart(torsoAttachments, new RoundedBoxGeometry(1.28, 0.5, 0.6, 3, 0.08), flapMat, [0, 0.56, -0.78]);
    addPart(torsoAttachments, new RoundedBoxGeometry(0.84, 0.42, 0.18, 2, 0.05), flapMat, [0, -0.18, -1.08]);
    addPart(torsoAttachments, new RoundedBoxGeometry(0.14, 0.16, 0.06, 2, 0.02), brass, [0, 0.34, -1.09]);
    // Rolled canvas bedroll strapped on top
    addPart(torsoAttachments, new THREE.CylinderGeometry(0.2, 0.2, 1.36, 14), bedrollMat, [0, 0.94, -0.78], [0, 0, Math.PI / 2]);
    for (const sx of [-0.36, 0.36]) {
      addPart(torsoAttachments, new THREE.TorusGeometry(0.21, 0.03, 6, 14), leatherDark, [sx, 0.94, -0.78], [0, Math.PI / 2, 0]);
    }
  }

  if (accessories.cape) {
    const capeMat = makeClothMat('wool', accent, primary, { roughness: 0.78, sheen: 0.78 });
    capeMat.side = THREE.DoubleSide;
    const capePivot = new THREE.Group();
    capePivot.position.set(0, 0.94, -0.52);
    // Gently flared curved draped cape
    const capeGeo = new THREE.PlaneGeometry(1.88, 2.75, 10, 10);
    const pos = capeGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const t = (1.375 - y) / 2.75; // 0 at shoulders, 1 at hem
      const flare = 1 + t * 0.42;
      const arch = Math.cos((x / 0.94) * Math.PI * 0.5) * -0.16;
      const billow = Math.sin(t * Math.PI) * -0.22 - t * 0.34;
      const pleat = Math.sin(x * 7.5) * 0.045 * t;
      pos.setXYZ(i, x * flare, y - 1.375, arch + billow + pleat);
    }
    capeGeo.computeVertexNormals();
    addPart(capePivot, capeGeo, capeMat);
    // Shoulder clasp pins
    for (const sx of [-0.62, 0.62]) {
      addPart(torsoAttachments, new THREE.SphereGeometry(0.085, 10, 8), brass, [sx, 0.94, 0.5]);
    }
    torsoAttachments.add(capePivot);
    swayNodes.push({ object: capePivot, baseRotX: 0.14, baseRotZ: 0, phase: 0.8, weight: 1.65 });
  }

  return {
    materials: {
      torso,
      upperSleeve,
      lowerSleeve,
      thigh,
      shin,
      boot,
      shortSleeve,
      hasBootCuff,
      cuffColor,
    },
    torsoAttachments,
    headAttachments,
    shoulderAttachments,
    swayNodes,
  };
}
