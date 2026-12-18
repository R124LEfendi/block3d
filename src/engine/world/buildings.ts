import * as THREE from 'three';
import type { BuildingId } from '../../types/studio';
import {
  getAwningTexture,
  getClockDialTexture,
  getRoofMaps,
  getWallMaps,
} from '../textures/pbrMaps';

export interface BuildingHandles {
  group: THREE.Group;
  windowMats: THREE.MeshStandardMaterial[];
  lanternMats: THREE.MeshStandardMaterial[];
  clockHour?: THREE.Object3D;
  clockMinute?: THREE.Object3D;
  windmillSails?: THREE.Object3D;
  flags: THREE.Mesh[];
  forgeMat?: THREE.MeshStandardMaterial;
}

function add(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  pos: [number, number, number] = [0, 0, 0],
  rot: [number, number, number] = [0, 0, 0],
  castShadow = true,
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(pos[0], pos[1], pos[2]);
  m.rotation.set(rot[0], rot[1], rot[2]);
  m.castShadow = castShadow;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function makeGableGeo(width: number, height: number, depth: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-width / 2, 0);
  shape.lineTo(width / 2, 0);
  shape.lineTo(0, height);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  geo.translate(0, 0, -depth / 2);
  geo.computeVertexNormals();
  return geo;
}

function makeRoofSlopes(
  parent: THREE.Object3D,
  width: number,
  height: number,
  depth: number,
  mat: THREE.Material,
  yBase: number,
  overhang = 0.65,
) {
  const halfW = width / 2 + overhang;
  const slopeLen = Math.hypot(halfW, height + overhang * (height / (width / 2)));
  const ang = Math.atan2(height, width / 2);
  const thick = 0.28;
  const geo = new THREE.BoxGeometry(slopeLen, thick, depth + overhang * 2);
  for (const sx of [-1, 1]) {
    const midX = sx * (halfW * 0.5);
    const midY = yBase + height - (halfW * 0.5) * Math.tan(ang) + thick * 0.35;
    add(parent, geo, mat, [midX, midY, 0], [0, 0, -sx * ang]);
  }
  // Ridge beam
  add(
    parent,
    new THREE.BoxGeometry(0.36, 0.34, depth + overhang * 2 + 0.16),
    new THREE.MeshStandardMaterial({ color: '#3b2b20', roughness: 0.85 }),
    [0, yBase + height + 0.18, 0],
  );
}

function addFramedWindow(
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  frameMat: THREE.Material,
  glassMat: THREE.Material,
  shutterMat?: THREE.Material,
  rotY = 0,
  flowerBox = false,
) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  // Recessed glowing glass pane
  add(g, new THREE.BoxGeometry(w, h, 0.12), glassMat, [0, 0, 0.04], [0, 0, 0], false);
  // Outer timber/stone frame
  const t = 0.14;
  add(g, new THREE.BoxGeometry(w + t * 2, t, 0.24), frameMat, [0, h / 2 + t / 2, 0.08]);
  add(g, new THREE.BoxGeometry(w + t * 2.8, t * 1.25, 0.34), frameMat, [0, -h / 2 - t / 2, 0.12]);
  for (const sx of [-1, 1]) {
    add(g, new THREE.BoxGeometry(t, h, 0.24), frameMat, [sx * (w / 2 + t / 2), 0, 0.08]);
  }
  // Muntin crossbars
  add(g, new THREE.BoxGeometry(0.08, h, 0.18), frameMat, [0, 0, 0.08]);
  add(g, new THREE.BoxGeometry(w, 0.08, 0.18), frameMat, [0, 0.04, 0.08]);

  if (shutterMat) {
    for (const sx of [-1, 1]) {
      add(g, new THREE.BoxGeometry(w * 0.42, h + 0.06, 0.09), shutterMat, [sx * (w * 0.72 + t), 0, 0.1], [0, -sx * 0.18, 0]);
    }
  }
  if (flowerBox) {
    const boxMat = new THREE.MeshStandardMaterial({ color: '#5c3c24', roughness: 0.88 });
    const leafMat = new THREE.MeshStandardMaterial({ color: '#3b6b35', roughness: 0.82 });
    const bloomMat = new THREE.MeshStandardMaterial({ color: '#e26a5a', roughness: 0.65 });
    add(g, new THREE.BoxGeometry(w + 0.35, 0.28, 0.36), boxMat, [0, -h / 2 - 0.22, 0.26]);
    for (let i = -1; i <= 1; i++) {
      add(g, new THREE.DodecahedronGeometry(0.18, 0), leafMat, [i * (w * 0.3), -h / 2 - 0.06, 0.28], [0, i, 0], false);
      add(g, new THREE.SphereGeometry(0.08, 6, 5), bloomMat, [i * (w * 0.28) + 0.06, -h / 2 + 0.04, 0.34], [0, 0, 0], false);
    }
  }
  parent.add(g);
}

function addWallLantern(
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  ironMat: THREE.Material,
  lanternMat: THREE.Material,
) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  add(g, new THREE.BoxGeometry(0.1, 0.1, 0.55), ironMat, [0, 0.18, 0.26], [0, 0, 0], false);
  add(g, new THREE.CylinderGeometry(0.16, 0.12, 0.34, 6), lanternMat, [0, -0.02, 0.48], [0, 0, 0], false);
  add(g, new THREE.ConeGeometry(0.24, 0.18, 6), ironMat, [0, 0.2, 0.48], [0, 0, 0], false);
  add(g, new THREE.ConeGeometry(0.14, 0.12, 6), ironMat, [0, -0.22, 0.48], [Math.PI, 0, 0], false);
  parent.add(g);
}

function addDoor(
  parent: THREE.Object3D,
  x: number,
  z: number,
  w: number,
  h: number,
  doorMat: THREE.Material,
  frameMat: THREE.Material,
  brassMat: THREE.Material,
) {
  add(parent, new THREE.BoxGeometry(w + 0.45, h + 0.35, 0.32), frameMat, [x, (h + 0.35) / 2, z + 0.06]);
  add(parent, new THREE.BoxGeometry(w, h, 0.22), doorMat, [x, h / 2, z + 0.16]);
  add(parent, new THREE.BoxGeometry(w + 0.9, 0.22, 0.8), frameMat, [x, 0.11, z + 0.35]);
  add(parent, new THREE.SphereGeometry(0.08, 8, 6), brassMat, [x + w * 0.34, h * 0.46, z + 0.3], [0, 0, 0], false);
}

function addChimney(parent: THREE.Object3D, x: number, y: number, z: number, stoneMat: THREE.Material, h = 2.6) {
  add(parent, new THREE.BoxGeometry(1.15, h, 1.15), stoneMat, [x, y + h / 2, z]);
  add(parent, new THREE.BoxGeometry(1.48, 0.28, 1.48), stoneMat, [x, y + h + 0.1, z]);
  add(
    parent,
    new THREE.CylinderGeometry(0.28, 0.34, 0.45, 8),
    new THREE.MeshStandardMaterial({ color: '#8a4a32', roughness: 0.88 }),
    [x, y + h + 0.4, z],
  );
}

function addHalfTimberBeams(parent: THREE.Object3D, w: number, h: number, d: number, yBase: number, timberMat: THREE.Material) {
  const t = 0.24;
  // Corner posts
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      add(parent, new THREE.BoxGeometry(t, h, t), timberMat, [sx * (w / 2 + 0.02), yBase + h / 2, sz * (d / 2 + 0.02)]);
    }
  }
  // Horizontal belts
  for (const yy of [yBase + 0.1, yBase + h - 0.1]) {
    add(parent, new THREE.BoxGeometry(w + 0.14, t, d + 0.14), timberMat, [0, yy, 0]);
  }
  // Diagonal braces on front & back upper corners
  for (const sz of [-1, 1]) {
    for (const sx of [-1, 1]) {
      add(parent, new THREE.BoxGeometry(0.16, 1.7, 0.16), timberMat, [sx * (w / 2 - 0.65), yBase + h - 0.72, sz * (d / 2 + 0.04)], [0, 0, sx * 0.72]);
    }
  }
}

function makeFlagMesh(color: string, w: number, h: number): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(w, h, 8, 2);
  geo.translate(w / 2, 0, 0);
  // Taper right edge into pennant point
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const t = x / w;
    pos.setY(i, pos.getY(i) * (1 - t * 0.65));
  }
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.78, side: THREE.DoubleSide });
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  return m;
}

/**
 * Builds one of 10 rich multi-part architectural assets with bottom-center pivot at y = 0,
 * primary facade oriented toward +Z.
 */
export function buildBuilding(id: BuildingId, variant = 0): BuildingHandles {
  const group = new THREE.Group();
  const windowMats: THREE.MeshStandardMaterial[] = [];
  const lanternMats: THREE.MeshStandardMaterial[] = [];
  const flags: THREE.Mesh[] = [];
  let clockHour: THREE.Object3D | undefined;
  let clockMinute: THREE.Object3D | undefined;
  let windmillSails: THREE.Object3D | undefined;
  let forgeMat: THREE.MeshStandardMaterial | undefined;

  const makeWindowMat = (color = '#ffca7a', emissive = '#ff9d3b') => {
    const m = new THREE.MeshStandardMaterial({
      color,
      emissive,
      emissiveIntensity: 0.9,
      roughness: 0.16,
      metalness: 0.25,
    });
    windowMats.push(m);
    return m;
  };
  const makeLanternMat = () => {
    const m = new THREE.MeshStandardMaterial({
      color: '#ffe8b0',
      emissive: '#ffaa38',
      emissiveIntensity: 1.8,
      roughness: 0.2,
    });
    lanternMats.push(m);
    return m;
  };

  const makeMat = (kind: 'plaster' | 'stone' | 'brick' | 'timber', col: string, dark: string, rx = 1, ry = 1, rough = 0.88) => {
    const maps = getWallMaps(kind, col, dark, rx, ry);
    return new THREE.MeshStandardMaterial({ map: maps.map, bumpMap: maps.bumpMap, bumpScale: 0.06, roughness: rough });
  };
  const makeRoof = (col: string, dark: string, rx = 3, ry = 3, rough = 0.82) => {
    const maps = getRoofMaps(col, dark, rx, ry);
    return new THREE.MeshStandardMaterial({ map: maps.map, bumpMap: maps.bumpMap, bumpScale: 0.08, roughness: rough });
  };

  const timberDark = makeMat('timber', '#4c3525', '#2a1b12', 1, 1, 0.84);
  const timberWarm = makeMat('timber', '#734b2e', '#3e2514', 1, 1, 0.8);
  const stoneBase = makeMat('stone', '#7e7b76', '#4a4845', 2, 1, 0.92);
  const stoneTrim = new THREE.MeshStandardMaterial({ color: '#9c968b', roughness: 0.86 });
  const iron = new THREE.MeshStandardMaterial({ color: '#26292e', roughness: 0.42, metalness: 0.82 });
  const brass = new THREE.MeshStandardMaterial({ color: '#d4a64a', roughness: 0.28, metalness: 0.86 });
  const copper = new THREE.MeshStandardMaterial({ color: '#3f766d', roughness: 0.44, metalness: 0.62 });
  const winWarm = makeWindowMat('#ffd48a', '#ff9e36');
  const winCool = makeWindowMat('#9be6d8', '#3ac7b0');
  const lanternMat = makeLanternMat();

  switch (id) {
    case 'clockTower': {
      const stone = makeMat('stone', '#b7a994', '#7a6e5e', 2, 4, 0.88);
      const roof = makeRoof('#2e4054', '#1a2533', 3, 4, 0.72);
      // Stepped grand base plinth
      add(group, new THREE.BoxGeometry(7.2, 1.0, 7.2), stoneBase, [0, 0.5, 0]);
      add(group, new THREE.BoxGeometry(6.0, 12.6, 6.0), stone, [0, 7.3, 0]);
      // Corner stone quoins
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          for (let y = 1.6; y < 13.4; y += 1.6) {
            add(group, new THREE.BoxGeometry(0.62, 0.72, 0.62), stoneTrim, [sx * 2.95, y, sz * 2.95]);
          }
        }
      }
      // Cornice balcony ledge
      add(group, new THREE.BoxGeometry(6.9, 0.55, 6.9), stoneTrim, [0, 10.6, 0]);
      add(group, new THREE.BoxGeometry(6.9, 0.65, 6.9), stoneTrim, [0, 13.7, 0]);
      // Upper belfry & steep octagonal copper-trimmed spire
      add(group, new THREE.BoxGeometry(5.0, 3.2, 5.0), stone, [0, 15.6, 0]);
      add(group, new THREE.BoxGeometry(5.8, 0.45, 5.8), stoneTrim, [0, 17.3, 0]);
      add(group, new THREE.ConeGeometry(4.1, 7.2, 4), roof, [0, 21.1, 0], [0, Math.PI / 4, 0]);
      add(group, new THREE.CylinderGeometry(0.12, 0.24, 1.8, 10), copper, [0, 25.4, 0]);
      add(group, new THREE.SphereGeometry(0.32, 12, 10), brass, [0, 26.3, 0]);

      // Glowing antique clock dials on front & back (+Z / -Z)
      const dialTex = getClockDialTexture();
      const dialMat = new THREE.MeshStandardMaterial({
        map: dialTex,
        emissive: '#ffcf78',
        emissiveMap: dialTex,
        emissiveIntensity: 0.75,
        roughness: 0.3,
      });
      windowMats.push(dialMat);
      for (const [sz, ry] of [[1, 0], [-1, Math.PI]] as const) {
        const dialGrp = new THREE.Group();
        dialGrp.position.set(0, 12.15, sz * 3.08);
        dialGrp.rotation.y = ry;
        add(dialGrp, new THREE.TorusGeometry(1.62, 0.16, 10, 28), brass, [0, 0, 0]);
        add(dialGrp, new THREE.CircleGeometry(1.56, 28), dialMat, [0, 0, -0.02], [0, 0, 0], false);
        const hHand = new THREE.Group();
        add(hHand, new THREE.BoxGeometry(0.14, 0.92, 0.06), iron, [0, 0.38, 0.08], [0, 0, 0], false);
        const mHand = new THREE.Group();
        add(mHand, new THREE.BoxGeometry(0.09, 1.28, 0.06), iron, [0, 0.56, 0.12], [0, 0, 0], false);
        dialGrp.add(hHand, mHand);
        if (sz === 1) {
          clockHour = hHand;
          clockMinute = mHand;
        }
        group.add(dialGrp);
      }

      // Grand front doorway & glowing windows
      addDoor(group, 0, 3.0, 2.0, 3.2, timberWarm, stoneTrim, brass);
      addFramedWindow(group, 0, 6.8, 3.02, 1.2, 2.2, stoneTrim, winWarm);
      addFramedWindow(group, 0, 15.6, 2.52, 1.5, 2.0, stoneTrim, winWarm);
      for (const sx of [-1, 1]) {
        addFramedWindow(group, sx * 3.02, 6.8, 0, 1.1, 2.0, stoneTrim, winWarm, undefined, sx * Math.PI / 2);
        addWallLantern(group, sx * 1.55, 3.4, 3.0, iron, lanternMat);
      }
      break;
    }

    case 'bakery': {
      const plaster = makeMat('plaster', '#efe0c6', '#cbb694', 2, 2, 0.88);
      const roof = makeRoof('#b45434', '#74301a', 3, 2, 0.82);
      const awningMat = new THREE.MeshStandardMaterial({ map: getAwningTexture('#c24634', '#f6efe2'), roughness: 0.78 });
      const shutterMat = new THREE.MeshStandardMaterial({ color: '#3b6b64', roughness: 0.76 });

      add(group, new THREE.BoxGeometry(7.8, 0.7, 6.2), stoneBase, [0, 0.35, 0]);
      add(group, new THREE.BoxGeometry(7.2, 4.2, 5.6), makeMat('brick', '#b26e52', '#7a4530', 2, 1), [0, 2.8, 0]);
      add(group, new THREE.BoxGeometry(7.6, 3.4, 6.0), plaster, [0, 6.6, 0]);
      addHalfTimberBeams(group, 7.6, 3.4, 6.0, 4.9, timberDark);
      add(group, makeGableGeo(7.6, 3.6, 6.0), plaster, [0, 8.3, 0]);
      makeRoofSlopes(group, 7.6, 3.6, 6.0, roof, 8.3, 0.65);
      addChimney(group, 2.1, 9.8, -1.2, stoneBase, 2.6);

      // Wide glowing bakery shopfront + striped awning
      addFramedWindow(group, -1.45, 2.55, 2.82, 2.7, 1.9, timberWarm, winWarm);
      add(group, new THREE.BoxGeometry(3.5, 0.16, 1.75), awningMat, [-1.45, 3.92, 3.55], [0.42, 0, 0]);
      addDoor(group, 1.85, 2.8, 1.55, 2.8, timberWarm, stoneTrim, brass);
      // Upper windows with flower boxes
      addFramedWindow(group, -1.85, 6.55, 3.02, 1.15, 1.35, timberDark, winWarm, shutterMat, 0, true);
      addFramedWindow(group, 1.85, 6.55, 3.02, 1.15, 1.35, timberDark, winWarm, shutterMat, 0, true);
      addFramedWindow(group, 0, 9.65, 3.02, 0.9, 1.0, timberDark, winWarm);
      // Hanging wooden bakery sign
      add(group, new THREE.BoxGeometry(1.4, 0.1, 0.1), iron, [3.1, 4.5, 3.0]);
      add(group, new THREE.BoxGeometry(1.05, 0.72, 0.1), timberWarm, [3.45, 4.02, 3.0]);
      addWallLantern(group, 0.7, 3.25, 2.8, iron, lanternMat);
      break;
    }

    case 'tavern': {
      const plaster = makeMat('plaster', '#e3d0b3', '#b8a07e', 2, 2);
      const roof = makeRoof('#593b32', '#34201a', 4, 3);
      const shutter = new THREE.MeshStandardMaterial({ color: '#6e2e2a', roughness: 0.8 });

      add(group, new THREE.BoxGeometry(9.2, 4.6, 7.0), stoneBase, [0, 2.3, 0]);
      // Overhanging jetty second story
      add(group, new THREE.BoxGeometry(10.0, 4.2, 7.8), plaster, [0, 6.7, 0]);
      addHalfTimberBeams(group, 10.0, 4.2, 7.8, 4.6, timberDark);
      // Support corbels under jetty
      for (let x = -4.2; x <= 4.2; x += 2.1) {
        add(group, new THREE.BoxGeometry(0.32, 0.65, 0.6), timberDark, [x, 4.35, 3.65], [0.45, 0, 0]);
      }
      add(group, makeGableGeo(10.0, 4.4, 7.8), plaster, [0, 8.8, 0]);
      makeRoofSlopes(group, 10.0, 4.4, 7.8, roof, 8.8, 0.75);
      addChimney(group, -2.8, 10.6, -1.8, stoneBase, 3.2);

      // Door + warm glowing mullioned tavern windows
      addDoor(group, 0, 3.5, 1.95, 3.0, timberDark, stoneTrim, brass);
      for (const sx of [-2.85, 2.85]) {
        addFramedWindow(group, sx, 2.4, 3.52, 1.85, 1.5, timberDark, winWarm);
        addWallLantern(group, sx * 0.55, 3.2, 3.5, iron, lanternMat);
      }
      for (const x of [-3.1, 0, 3.1]) {
        addFramedWindow(group, x, 6.75, 3.92, 1.25, 1.5, timberDark, winWarm, shutter);
      }
      // Stacked oak barrels beside door
      const barrelGeo = new THREE.CylinderGeometry(0.48, 0.52, 1.15, 10);
      add(group, barrelGeo, timberWarm, [-4.0, 0.58, 4.05]);
      add(group, barrelGeo, timberWarm, [-2.95, 0.58, 4.1]);
      add(group, barrelGeo, timberWarm, [3.85, 0.58, 4.05]);
      break;
    }

    case 'cottage': {
      const tones = [
        { wall: '#e8dcc7', dark: '#c4b397', roof: '#9f4e32', roofD: '#662d1a', shut: '#3f6348' },
        { wall: '#dde2e6', dark: '#b3bcc4', roof: '#44596e', roofD: '#283644', shut: '#9a4f34' },
        { wall: '#e7d2c4', dark: '#bfa492', roof: '#765038', roofD: '#4a2f1f', shut: '#3b5769' },
      ];
      const pal = tones[Math.abs(variant) % tones.length];
      const plaster = makeMat('plaster', pal.wall, pal.dark, 2, 1);
      const roof = makeRoof(pal.roof, pal.roofD, 3, 2);
      const shutter = new THREE.MeshStandardMaterial({ color: pal.shut, roughness: 0.78 });

      add(group, new THREE.BoxGeometry(7.0, 0.9, 5.8), stoneBase, [0, 0.45, 0]);
      add(group, new THREE.BoxGeometry(6.6, 4.2, 5.4), plaster, [0, 3.0, 0]);
      addHalfTimberBeams(group, 6.6, 4.2, 5.4, 0.9, timberDark);
      add(group, makeGableGeo(6.6, 3.6, 5.4), plaster, [0, 5.1, 0]);
      makeRoofSlopes(group, 6.6, 3.6, 5.4, roof, 5.1, 0.65);
      addChimney(group, 1.9, 6.8, -0.8, stoneBase, 2.2);

      // Cute wooden porch overhang & door
      addDoor(group, -1.2, 2.7, 1.45, 2.6, timberWarm, timberDark, brass);
      add(group, new THREE.BoxGeometry(2.3, 0.16, 1.45), roof, [-1.2, 3.45, 3.4], [0.32, 0, 0]);
      addFramedWindow(group, 1.55, 2.85, 2.72, 1.3, 1.4, timberDark, winWarm, shutter, 0, true);
      addFramedWindow(group, 0, 6.5, 2.72, 0.95, 1.1, timberDark, winWarm);
      addWallLantern(group, -0.05, 3.1, 2.7, iron, lanternMat);
      break;
    }

    case 'blacksmith': {
      const stone = makeMat('stone', '#625e5c', '#353232', 2, 2);
      const roof = makeRoof('#3a3638', '#1e1b1d', 3, 2);
      forgeMat = new THREE.MeshStandardMaterial({
        color: '#ff9642',
        emissive: '#ff5514',
        emissiveIntensity: 2.6,
        roughness: 0.35,
      });
      lanternMats.push(forgeMat);

      // Main sturdy masonry forge house
      add(group, new THREE.BoxGeometry(6.8, 5.4, 6.0), stone, [-1.2, 2.7, 0]);
      add(group, makeGableGeo(6.8, 3.2, 6.0), stone, [-1.2, 5.4, 0]);
      const mainRoof = new THREE.Group();
      mainRoof.position.x = -1.2;
      makeRoofSlopes(mainRoof, 6.8, 3.2, 6.0, roof, 5.4, 0.6);
      group.add(mainRoof);
      // Heavy stone smokestack
      addChimney(group, -2.8, 6.6, -0.6, stone, 4.4);

      // Open timber lean-to forge shelter on the right
      add(group, new THREE.BoxGeometry(4.4, 0.25, 5.2), roof, [4.2, 4.15, 0], [0, 0, -0.26]);
      for (const sz of [-2.2, 2.2]) {
        add(group, new THREE.BoxGeometry(0.36, 3.8, 0.36), timberDark, [6.0, 1.9, sz]);
      }
      // Glowing hearth furnace & anvil
      add(group, new THREE.BoxGeometry(2.1, 2.2, 2.1), stone, [3.2, 1.1, -1.0]);
      add(group, new THREE.ConeGeometry(1.4, 2.0, 4), iron, [3.2, 3.3, -1.0], [0, Math.PI / 4, 0]);
      add(group, new THREE.BoxGeometry(1.2, 0.85, 0.9), forgeMat, [3.2, 1.15, 0.05], [0, 0, 0], false);
      // Anvil on oak stump
      add(group, new THREE.CylinderGeometry(0.55, 0.65, 1.0, 10), timberWarm, [4.5, 0.5, 1.25]);
      add(group, new THREE.BoxGeometry(1.15, 0.42, 0.52), iron, [4.5, 1.25, 1.25]);
      add(group, new THREE.ConeGeometry(0.24, 0.58, 6), iron, [5.28, 1.26, 1.25], [0, 0, -Math.PI / 2]);

      addDoor(group, -1.6, 3.0, 1.65, 2.9, timberDark, stoneTrim, iron);
      addFramedWindow(group, 0.6, 2.8, 3.02, 1.15, 1.25, iron, winWarm);
      addWallLantern(group, -0.35, 3.3, 3.0, iron, lanternMat);
      break;
    }

    case 'apothecary': {
      const plaster = makeMat('plaster', '#d4e2dc', '#9fb6ad', 2, 2);
      const tealWood = makeMat('timber', '#245250', '#132e2d', 1, 1);
      const roof = makeRoof('#354f5e', '#1c2d38', 3, 2);
      const awningMat = new THREE.MeshStandardMaterial({ map: getAwningTexture('#28645e', '#f0e7d4'), roughness: 0.78 });

      add(group, new THREE.BoxGeometry(6.8, 4.4, 5.8), tealWood, [0, 2.2, 0]);
      add(group, new THREE.BoxGeometry(7.2, 3.8, 6.2), plaster, [0, 6.3, 0]);
      addHalfTimberBeams(group, 7.2, 3.8, 6.2, 4.4, timberDark);
      add(group, makeGableGeo(7.2, 3.8, 6.2), plaster, [0, 8.2, 0]);
      makeRoofSlopes(group, 7.2, 3.8, 6.2, roof, 8.2, 0.65);
      addChimney(group, -1.8, 9.8, -1.0, stoneBase, 2.4);

      // Curved glowing potion bay window
      add(group, new THREE.CylinderGeometry(1.45, 1.35, 2.2, 8, 1, false, -Math.PI * 0.5, Math.PI), winCool, [1.25, 2.45, 2.75]);
      add(group, new THREE.CylinderGeometry(1.62, 1.62, 0.25, 8, 1, false, -Math.PI * 0.5, Math.PI), tealWood, [1.25, 3.62, 2.75]);
      add(group, new THREE.BoxGeometry(3.2, 0.14, 1.4), awningMat, [1.25, 3.92, 3.6], [0.38, 0, 0]);
      addDoor(group, -1.55, 2.9, 1.5, 2.8, timberWarm, brass, brass);
      addFramedWindow(group, -1.65, 6.3, 3.12, 1.15, 1.45, tealWood, winCool, undefined, 0, true);
      addFramedWindow(group, 1.65, 6.3, 3.12, 1.15, 1.45, tealWood, winWarm, undefined, 0, true);
      addWallLantern(group, -0.45, 3.25, 2.9, iron, lanternMat);
      break;
    }

    case 'bellShrine': {
      const roof = makeRoof('#2e5252', '#172e2e', 4, 3);
      const redPillar = new THREE.MeshStandardMaterial({ color: '#9c362c', roughness: 0.68 });
      // Terraced octagonal stone pavilion base
      add(group, new THREE.CylinderGeometry(5.6, 6.1, 0.6, 8), stoneBase, [0, 0.3, 0]);
      add(group, new THREE.CylinderGeometry(4.6, 4.9, 0.6, 8), stoneTrim, [0, 0.9, 0]);
      // 8 sculpted colonnade pillars
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        add(group, new THREE.CylinderGeometry(0.28, 0.34, 4.6, 10), redPillar, [Math.cos(a) * 3.8, 3.5, Math.sin(a) * 3.8]);
      }
      // Tiered sweeping hipped roofs
      add(group, new THREE.ConeGeometry(6.2, 2.8, 8), roof, [0, 7.1, 0]);
      add(group, new THREE.CylinderGeometry(2.6, 2.8, 2.0, 8), makeMat('plaster', '#ebe2d0', '#c4b89f'), [0, 8.8, 0]);
      add(group, new THREE.ConeGeometry(4.2, 2.9, 8), roof, [0, 11.1, 0]);
      add(group, new THREE.SphereGeometry(0.36, 10, 8), brass, [0, 12.7, 0]);
      // Hanging bronze bell & glowing hanging lantern inside
      add(group, new THREE.CylinderGeometry(0.35, 0.92, 1.5, 14), brass, [0, 4.2, 0]);
      add(group, new THREE.SphereGeometry(0.28, 10, 8), lanternMat, [0, 3.1, 0], [0, 0, 0], false);
      break;
    }

    case 'watchtower': {
      const stone = makeMat('stone', '#787778', '#48484c', 2, 4, 0.9);
      const roof = makeRoof('#2e3848', '#171d28', 3, 3);
      // Rotate 8-sided drum by PI/8 so a flat face points directly toward +Z (apothem = R * cos(PI/8))
      const octRot = Math.PI / 8;
      add(group, new THREE.CylinderGeometry(3.5, 4.2, 12.0, 8), stone, [0, 6.0, 0], [0, octRot, 0]);
      add(group, new THREE.CylinderGeometry(4.3, 4.0, 0.9, 8), stoneTrim, [0, 12.2, 0], [0, octRot, 0]);
      // Crenellated battlements centered on each flat octagonal face
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        add(group, new THREE.BoxGeometry(1.4, 1.3, 0.75), stoneTrim, [Math.cos(a) * 3.75, 13.2, Math.sin(a) * 3.75], [0, -a + Math.PI / 2, 0]);
      }
      add(group, new THREE.ConeGeometry(3.2, 4.6, 8), roof, [0, 15.6, 0], [0, octRot, 0]);
      // Flagpole + fluttering pennant
      add(group, new THREE.CylinderGeometry(0.08, 0.1, 3.6, 8), iron, [0, 19.2, 0]);
      const flag = makeFlagMesh('#c23b2c', 2.6, 1.05);
      flag.position.set(0.05, 20.3, 0);
      group.add(flag);
      flags.push(flag);

      // R(y) = 4.2 - 0.7*(y/12); flat facade apothem = R(y)*0.9239
      addDoor(group, 0, 3.9, 1.65, 2.9, timberDark, iron, iron);
      addFramedWindow(group, 0, 6.4, 3.58, 0.7, 1.8, stoneTrim, winWarm);
      addFramedWindow(group, 0, 9.8, 3.4, 0.7, 1.8, stoneTrim, winWarm);
      for (const sx of [-1.25, 1.25]) addWallLantern(group, sx, 3.2, 3.82, iron, lanternMat);
      break;
    }

    case 'windmill': {
      const plaster = makeMat('plaster', '#ece2ce', '#c3b59b', 2, 3);
      const roof = makeRoof('#5a4234', '#33241b', 3, 2);
      const sailMat = new THREE.MeshStandardMaterial({ color: '#f3ebd8', roughness: 0.84, side: THREE.DoubleSide });

      const decRot = Math.PI / 10;
      add(group, new THREE.CylinderGeometry(3.8, 4.5, 4.0, 10), stoneBase, [0, 2.0, 0], [0, decRot, 0]);
      add(group, new THREE.CylinderGeometry(2.7, 3.75, 9.0, 10), plaster, [0, 8.5, 0], [0, decRot, 0]);
      add(group, new THREE.SphereGeometry(2.9, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), roof, [0, 12.8, 0]);
      add(group, new THREE.TorusGeometry(3.7, 0.24, 8, 20), timberDark, [0, 4.1, 0], [Math.PI / 2, 0, 0]);

      // Rotating 4-blade timber & canvas windmill sails
      const hub = new THREE.Group();
      hub.position.set(0, 13.6, 3.05);
      add(hub, new THREE.CylinderGeometry(0.45, 0.55, 1.2, 10), timberDark, [0, 0, -0.35], [Math.PI / 2, 0, 0]);
      for (let i = 0; i < 4; i++) {
        const blade = new THREE.Group();
        blade.rotation.z = (i * Math.PI) / 2 + 0.35;
        add(blade, new THREE.BoxGeometry(0.24, 7.6, 0.22), timberDark, [0, 3.8, 0.1]);
        add(blade, new THREE.PlaneGeometry(1.45, 6.2), sailMat, [0.82, 4.2, 0.12], [0, 0.18, 0]);
        for (let r = 1.6; r <= 7.0; r += 1.35) {
          add(blade, new THREE.BoxGeometry(1.6, 0.1, 0.12), timberWarm, [0.78, r, 0.14], [0, 0, 0], false);
        }
        hub.add(blade);
      }
      group.add(hub);
      windmillSails = hub;

      addDoor(group, 0, 4.24, 1.55, 2.75, timberWarm, stoneTrim, brass);
      addFramedWindow(group, 0, 7.8, 3.22, 1.15, 1.4, timberDark, winWarm);
      addWallLantern(group, 1.2, 3.1, 4.16, iron, lanternMat);
      break;
    }

    case 'greenhouse': {
      const glassMat = new THREE.MeshPhysicalMaterial({
        color: '#ccebe8',
        roughness: 0.12,
        metalness: 0.15,
        transparent: true,
        opacity: 0.44,
        clearcoat: 1,
      });
      const frame = new THREE.MeshStandardMaterial({ color: '#2b4a42', roughness: 0.48, metalness: 0.65 });
      const leafA = new THREE.MeshStandardMaterial({ color: '#396f3a', roughness: 0.82 });
      const leafB = new THREE.MeshStandardMaterial({ color: '#5c9446', roughness: 0.8 });

      // Low stone dwarf wall
      add(group, new THREE.BoxGeometry(8.2, 1.5, 6.0), stoneBase, [0, 0.75, 0]);
      // Glass walls & arched glass roof
      add(group, new THREE.BoxGeometry(7.8, 3.4, 5.6), glassMat, [0, 3.2, 0], [0, 0, 0], false);
      add(group, new THREE.CylinderGeometry(2.8, 2.8, 7.8, 14, 1, false, 0, Math.PI), glassMat, [0, 4.9, 0], [0, 0, Math.PI / 2], false);
      // Wrought-iron structural ribs
      for (const x of [-3.9, -1.95, 0, 1.95, 3.9]) {
        add(group, new THREE.BoxGeometry(0.18, 3.4, 5.8), frame, [x, 3.2, 0]);
        add(group, new THREE.TorusGeometry(2.85, 0.11, 6, 18, Math.PI), frame, [x, 4.9, 0], [0, Math.PI / 2, 0]);
      }
      add(group, new THREE.BoxGeometry(8.1, 0.2, 0.2), frame, [0, 7.75, 0]);
      // Lush interior botanical trees & shrubs glowing softly
      add(group, new THREE.CylinderGeometry(0.32, 0.45, 2.2, 8), timberWarm, [-1.4, 2.6, 0]);
      add(group, new THREE.DodecahedronGeometry(1.45, 1), leafA, [-1.4, 4.3, 0], [0, 0, 0], false);
      add(group, new THREE.DodecahedronGeometry(1.2, 1), leafB, [1.6, 3.2, -0.4], [0, 0, 0], false);
      add(group, new THREE.DodecahedronGeometry(0.9, 0), leafA, [0.4, 2.4, 1.2], [0, 0, 0], false);
      addDoor(group, 0, 2.9, 1.65, 3.1, frame, stoneTrim, brass);
      addWallLantern(group, 1.35, 3.3, 2.9, frame, lanternMat);
      break;
    }
  }

  return {
    group,
    windowMats,
    lanternMats,
    clockHour,
    clockMinute,
    windmillSails,
    flags,
    forgeMat,
  };
}
