import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { AccessoriesState, ClipId, ExpressionId, HairStyleId, OutfitId } from '../../types/studio';
import { createZeroPose, evaluateClip, POSE_KEYS, type ArticulatedPose } from '../anim/clips';
import { disposeObjectTree } from '../core/renderer';
import { getContactShadowTexture, getSharedTextureSet, getSkinGrainBump } from '../textures/pbrMaps';
import { getHeadTexture } from './faces';
import { buildHair, type SwayNode } from './hair';
import { buildOutfit } from './outfits';

export interface AvatarAppearance {
  skin: string;
  hairStyle: HairStyleId;
  hairColor: string;
  expression: ExpressionId;
  outfit: OutfitId;
  outfitPrimary: string;
  outfitAccent: string;
  outfitPants: string;
  accessories: AccessoriesState;
}

const D2R = Math.PI / 180;

const HEAD_PROFILE: [number, number][] = [
  [0, 0],
  [0.36, 0],
  [0.52, 0.06],
  [0.59, 0.18],
  [0.6, 0.3],
  [0.6, 0.92],
  [0.57, 1.06],
  [0.48, 1.16],
  [0.32, 1.2],
  [0, 1.2],
];

let sharedHeadGeo: THREE.BufferGeometry | null = null;
function getHeadGeometry(): THREE.BufferGeometry {
  if (sharedHeadGeo) return sharedHeadGeo;
  // phiStart = -PI places u = 0.5 at the +Z front face; linear V = y / 1.2
  const geo = new THREE.LatheGeometry(
    HEAD_PROFILE.map(([r, y]) => new THREE.Vector2(r, y)),
    40,
    -Math.PI,
    Math.PI * 2,
  );
  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) {
    uv.setY(i, pos.getY(i) / 1.2);
  }
  geo.computeVertexNormals();
  sharedHeadGeo = geo;
  return geo;
}

/**
 * Articulated blocky avatar preserving the iconic block3d silhouette while adding
 * beveled RoundedBox edges, two-segment elbow/knee limbs, sculpted layered hair,
 * 3D clothing attachments, smooth crossfade animation blending, blinking, and wind sway.
 * Pivot is at bottom-center (feet at y = 0, facing +Z).
 */
export class ArticulatedAvatar {
  readonly root = new THREE.Group();
  private readonly bodyScale = new THREE.Group();
  private readonly pelvis = new THREE.Group();
  private readonly torso = new THREE.Group();
  private readonly head = new THREE.Group();

  private readonly shoulder = { L: new THREE.Group(), R: new THREE.Group() };
  private readonly elbow = { L: new THREE.Group(), R: new THREE.Group() };
  private readonly hip = { L: new THREE.Group(), R: new THREE.Group() };
  private readonly knee = { L: new THREE.Group(), R: new THREE.Group() };

  private readonly dynamicContainer = new Set<THREE.Object3D>();
  private readonly hairSlot = new THREE.Group();
  private readonly headAccSlot = new THREE.Group();
  private readonly torsoAccSlot = new THREE.Group();
  private readonly shoulderAccSlot = { L: new THREE.Group(), R: new THREE.Group() };
  private readonly contactShadow: THREE.Mesh;

  private readonly handOrbs: THREE.Mesh[] = [];
  private readonly headMat: THREE.MeshStandardMaterial;

  private torsoMesh: THREE.Mesh | null = null;
  private upperArmMeshes: THREE.Mesh[] = [];
  private lowerArmMeshes: THREE.Mesh[] = [];
  private handMeshes: THREE.Mesh[] = [];
  private cuffMeshes: THREE.Mesh[] = [];
  private thighMeshes: THREE.Mesh[] = [];
  private shinMeshes: THREE.Mesh[] = [];
  private bootMeshes: THREE.Mesh[] = [];

  private swayNodes: SwayNode[] = [];
  private hairSwayNodes: SwayNode[] = [];
  private clothSwayNodes: SwayNode[] = [];

  private appearance: AvatarAppearance;
  private currentPose = createZeroPose();
  private targetPose = createZeroPose();
  private animTime = 0;
  private blinkTimer = 2.6;
  private isBlinking = false;
  private faceKey = '';
  private prevPelvisY = 0;
  private prevTorsoYaw = 0;

  constructor(initial: AvatarAppearance) {
    this.appearance = { ...initial, accessories: { ...initial.accessories } };

    // Grounded radial contact shadow right beneath feet
    this.contactShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(3.8, 2.5),
      new THREE.MeshBasicMaterial({
        map: getContactShadowTexture(0.78),
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      }),
    );
    this.contactShadow.rotation.x = -Math.PI / 2;
    this.contactShadow.position.y = 0.028;
    this.contactShadow.renderOrder = 2;
    this.root.add(this.contactShadow);

    // Hierarchy: root -> bodyScale -> pelvis (y=2) -> torso / hips
    this.root.add(this.bodyScale);
    this.pelvis.position.set(0, 2.0, 0);
    this.bodyScale.add(this.pelvis);

    this.torso.position.set(0, 0, 0);
    this.torso.rotation.order = 'YXZ';
    this.pelvis.add(this.torso);

    // Beveled torso block (2 x 2 x 1 centered at y = +1 above pelvis)
    const torsoGeo = new RoundedBoxGeometry(2.0, 2.0, 1.0, 3, 0.085);
    this.torsoMesh = this.makeMesh(torsoGeo, new THREE.MeshStandardMaterial({ color: '#444' }));
    this.torsoMesh.position.set(0, 1.0, 0);
    this.torso.add(this.torsoMesh);

    this.torsoAccSlot.position.set(0, 1.0, 0);
    this.torso.add(this.torsoAccSlot);

    // Subtle neck collar cylinder bridging torso & head cleanly during head tilt
    const neck = this.makeMesh(
      new THREE.CylinderGeometry(0.32, 0.36, 0.24, 16),
      new THREE.MeshStandardMaterial({ color: initial.skin, roughness: 0.74 }),
    );
    neck.name = 'neck';
    neck.position.set(0, 2.0, 0);
    this.torso.add(neck);

    // Head sitting at top of torso (y = 1.98 relative to pelvis -> world y = 3.98)
    this.head.position.set(0, 1.98, 0);
    this.head.rotation.order = 'YXZ';
    this.torso.add(this.head);

    this.headMat = new THREE.MeshStandardMaterial({
      roughness: 0.68,
      metalness: 0,
      bumpMap: getSkinGrainBump(),
      bumpScale: 0.006,
    });
    const headMesh = this.makeMesh(getHeadGeometry(), this.headMat);
    this.head.add(headMesh);
    this.head.add(this.hairSlot);
    this.head.add(this.headAccSlot);

    // Articulated limbs (two beveled segments each for organic bends)
    const upperArmGeo = new RoundedBoxGeometry(0.96, 1.06, 0.96, 3, 0.09);
    const lowerArmGeo = new RoundedBoxGeometry(0.94, 0.86, 0.94, 3, 0.085);
    const handGeo = new RoundedBoxGeometry(0.84, 0.36, 0.84, 3, 0.12);
    const cuffGeo = new RoundedBoxGeometry(1.02, 0.18, 1.02, 2, 0.04);

    const thighGeo = new RoundedBoxGeometry(0.96, 1.06, 0.98, 3, 0.085);
    const shinGeo = new RoundedBoxGeometry(0.94, 0.72, 0.96, 3, 0.08);
    const bootGeo = new RoundedBoxGeometry(0.99, 0.42, 1.12, 3, 0.085);
    const bootCuffGeo = new RoundedBoxGeometry(1.04, 0.16, 1.04, 2, 0.04);

    const orbGeo = new THREE.SphereGeometry(0.28, 12, 10);

    for (const s of ['L', 'R'] as const) {
      const sx = s === 'L' ? 1 : -1;

      // Shoulder pivot at top corner of torso
      this.shoulder[s].position.set(sx * 1.0, 1.92, 0);
      this.shoulder[s].rotation.order = 'ZXY';
      this.torso.add(this.shoulder[s]);
      this.shoulder[s].add(this.shoulderAccSlot[s]);

      const upperArm = this.makeMesh(upperArmGeo, new THREE.MeshStandardMaterial());
      upperArm.position.set(sx * 0.49, -0.46, 0);
      this.shoulder[s].add(upperArm);
      this.upperArmMeshes.push(upperArm);

      // Elbow pivot
      this.elbow[s].position.set(sx * 0.49, -0.94, 0);
      this.shoulder[s].add(this.elbow[s]);

      const lowerArm = this.makeMesh(lowerArmGeo, new THREE.MeshStandardMaterial());
      lowerArm.position.set(0, -0.38, 0);
      this.elbow[s].add(lowerArm);
      this.lowerArmMeshes.push(lowerArm);

      const cuff = this.makeMesh(cuffGeo, new THREE.MeshStandardMaterial());
      cuff.position.set(0, -0.76, 0);
      this.elbow[s].add(cuff);
      this.cuffMeshes.push(cuff);

      const hand = this.makeMesh(handGeo, new THREE.MeshStandardMaterial({ color: initial.skin, roughness: 0.72 }));
      hand.position.set(0, -0.88, 0);
      this.elbow[s].add(hand);
      this.handMeshes.push(hand);

      // Magic cast hand orb (hidden unless clip === 'cast')
      const orbMat = new THREE.MeshStandardMaterial({
        color: '#8be9ff',
        emissive: '#38bdf8',
        emissiveIntensity: 0,
        transparent: true,
        opacity: 0,
        roughness: 0.1,
      });
      const orb = new THREE.Mesh(orbGeo, orbMat);
      orb.position.set(0, -1.24, 0);
      orb.visible = false;
      this.elbow[s].add(orb);
      this.handOrbs.push(orb);

      // Hip pivot
      this.hip[s].position.set(sx * 0.5, 0, 0);
      this.hip[s].rotation.order = 'ZXY';
      this.pelvis.add(this.hip[s]);

      const thigh = this.makeMesh(thighGeo, new THREE.MeshStandardMaterial());
      thigh.position.set(0, -0.49, 0);
      this.hip[s].add(thigh);
      this.thighMeshes.push(thigh);

      // Knee pivot
      this.knee[s].position.set(0, -0.98, 0);
      this.hip[s].add(this.knee[s]);

      const shin = this.makeMesh(shinGeo, new THREE.MeshStandardMaterial());
      shin.position.set(0, -0.34, 0);
      this.knee[s].add(shin);
      this.shinMeshes.push(shin);

      const bootCuff = this.makeMesh(bootCuffGeo, new THREE.MeshStandardMaterial());
      bootCuff.position.set(0, -0.64, 0);
      bootCuff.name = 'bootCuff';
      this.knee[s].add(bootCuff);
      this.cuffMeshes.push(bootCuff);

      const boot = this.makeMesh(bootGeo, new THREE.MeshStandardMaterial());
      boot.position.set(0, -0.81, 0.06);
      this.knee[s].add(boot);
      this.bootMeshes.push(boot);
    }

    this.dynamicContainer.add(this.hairSlot);
    this.dynamicContainer.add(this.headAccSlot);
    this.dynamicContainer.add(this.torsoAccSlot);
    this.dynamicContainer.add(this.shoulderAccSlot.L);
    this.dynamicContainer.add(this.shoulderAccSlot.R);

    this.rebuildHair();
    this.rebuildOutfit();
    this.updateFace(false);
    // Initialize pose immediately so frame 0 has no snap
    evaluateClip('idle', 0, this.currentPose);
    this.applyPose(this.currentPose);
  }

  private makeMesh(geo: THREE.BufferGeometry, mat: THREE.Material): THREE.Mesh {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }

  private clearSlot(slot: THREE.Group) {
    const skip = getSharedTextureSet();
    while (slot.children.length > 0) {
      const child = slot.children[0];
      slot.remove(child);
      disposeObjectTree(child, skip);
    }
  }

  private rebuildHair() {
    this.clearSlot(this.hairSlot);
    const built = buildHair(this.appearance.hairStyle, this.appearance.hairColor);
    this.hairSlot.add(built.group);
    this.hairSwayNodes = built.swayNodes;
    this.swayNodes = [...this.hairSwayNodes, ...this.clothSwayNodes];
  }

  private rebuildOutfit() {
    this.clearSlot(this.torsoAccSlot);
    this.clearSlot(this.headAccSlot);
    this.clearSlot(this.shoulderAccSlot.L);
    this.clearSlot(this.shoulderAccSlot.R);

    const effectiveAccessories =
      this.appearance.hairStyle === 'hijab'
        ? { ...this.appearance.accessories, scarf: false }
        : this.appearance.accessories;

    const built = buildOutfit({
      id: this.appearance.outfit,
      primary: this.appearance.outfitPrimary,
      accent: this.appearance.outfitAccent,
      pants: this.appearance.outfitPants,
      skin: this.appearance.skin,
      accessories: effectiveAccessories,
    });

    const m = built.materials;
    if (this.torsoMesh) this.torsoMesh.material = m.torso;
    for (const mesh of this.upperArmMeshes) mesh.material = m.upperSleeve;
    for (const mesh of this.lowerArmMeshes) mesh.material = m.lowerSleeve;
    for (const mesh of this.handMeshes) {
      (mesh.material as THREE.MeshStandardMaterial).color.set(this.appearance.skin);
    }
    const neck = this.torso.getObjectByName('neck') as THREE.Mesh | undefined;
    if (neck) (neck.material as THREE.MeshStandardMaterial).color.set(this.appearance.skin);

    for (const mesh of this.thighMeshes) mesh.material = m.thigh;
    for (const mesh of this.shinMeshes) mesh.material = m.shin;
    for (const mesh of this.bootMeshes) mesh.material = m.boot;

    const cuffMat = new THREE.MeshStandardMaterial({ color: m.cuffColor, roughness: 0.78 });
    for (const cuff of this.cuffMeshes) {
      cuff.material = cuffMat;
      if (cuff.name === 'bootCuff') cuff.visible = m.hasBootCuff;
      else cuff.visible = !m.shortSleeve;
    }

    this.torsoAccSlot.add(built.torsoAttachments);
    this.headAccSlot.add(built.headAttachments);
    this.shoulderAccSlot.L.add(built.shoulderAttachments.L);
    this.shoulderAccSlot.R.add(built.shoulderAttachments.R);
    this.clothSwayNodes = built.swayNodes;
    this.swayNodes = [...this.hairSwayNodes, ...this.clothSwayNodes];
  }

  setAppearance(next: AvatarAppearance) {
    const prev = this.appearance;
    const hairChanged = prev.hairStyle !== next.hairStyle || prev.hairColor !== next.hairColor;
    const hijabToggled = (prev.hairStyle === 'hijab') !== (next.hairStyle === 'hijab');
    const outfitChanged =
      hijabToggled ||
      prev.outfit !== next.outfit ||
      prev.outfitPrimary !== next.outfitPrimary ||
      prev.outfitAccent !== next.outfitAccent ||
      prev.outfitPants !== next.outfitPants ||
      prev.skin !== next.skin ||
      prev.accessories.glasses !== next.accessories.glasses ||
      prev.accessories.scarf !== next.accessories.scarf ||
      prev.accessories.backpack !== next.accessories.backpack ||
      prev.accessories.cape !== next.accessories.cape;
    const faceChanged = prev.skin !== next.skin || prev.expression !== next.expression;

    this.appearance = { ...next, accessories: { ...next.accessories } };
    if (hairChanged) this.rebuildHair();
    if (outfitChanged) this.rebuildOutfit();
    if (faceChanged) this.updateFace(this.isBlinking);
  }

  private updateFace(blink: boolean) {
    const key = `${this.appearance.skin}|${this.appearance.expression}|${blink ? 1 : 0}`;
    if (key === this.faceKey) return;
    this.faceKey = key;
    this.headMat.map = getHeadTexture(this.appearance.skin, this.appearance.expression, { blink });
    this.headMat.needsUpdate = true;
  }

  /** Snap animation time, pose, blink, and secondary sway to an exact deterministic starting state. */
  resetDeterministic(clip: ClipId, time = 0) {
    this.animTime = time;
    this.blinkTimer = 2.6;
    this.isBlinking = false;
    this.updateFace(false);
    evaluateClip(clip, time, this.targetPose);
    for (const k of POSE_KEYS) {
      this.currentPose[k] = this.targetPose[k];
    }
    this.prevPelvisY = this.currentPose.pelvisY;
    this.prevTorsoYaw = this.currentPose.torsoYaw;
    for (const node of this.swayNodes) {
      node.object.rotation.x = node.baseRotX;
      node.object.rotation.z = node.baseRotZ;
    }
    this.applyPose(this.currentPose);
  }

  update(dt: number, elapsed: number, clip: ClipId, playing: boolean, speed: number, windSpeed: number, instant = false) {
    if (playing) {
      this.animTime += dt * speed;
    }

    evaluateClip(clip, this.animTime, this.targetPose);

    // Smooth crossfade blending between poses via frame-rate-independent exponential damping
    const blendRate = clip === 'run' ? 16 : 11;
    for (const k of POSE_KEYS) {
      this.currentPose[k] = instant
        ? this.targetPose[k]
        : THREE.MathUtils.damp(this.currentPose[k], this.targetPose[k], blendRate, dt);
    }

    this.applyPose(this.currentPose);

    // Automatic natural eye blink
    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0) {
      this.isBlinking = !this.isBlinking;
      this.blinkTimer = this.isBlinking ? 0.13 : 2.6 + ((Math.sin(elapsed * 3.7) + 1) * 1.4);
      this.updateFace(this.isBlinking);
    }

    // Secondary spring-like wind & momentum sway on hair locks, ponytail, scarf, and cape
    const velY = dt > 0.0001 ? (this.currentPose.pelvisY - this.prevPelvisY) / dt : 0;
    const velYaw = dt > 0.0001 ? (this.currentPose.torsoYaw - this.prevTorsoYaw) / dt : 0;
    this.prevPelvisY = this.currentPose.pelvisY;
    this.prevTorsoYaw = this.currentPose.torsoYaw;

    const windGust = (0.35 + windSpeed * 0.95) * (0.78 + Math.sin(elapsed * 1.9) * 0.22);
    for (const node of this.swayNodes) {
      const waveX = Math.sin(elapsed * (2.6 + windSpeed * 1.8) + node.phase) * 0.09 * windGust;
      const waveZ = Math.cos(elapsed * (2.1 + windSpeed * 1.4) + node.phase * 0.7) * 0.075 * windGust;
      const targetX = node.baseRotX + waveX + windSpeed * 0.16 * node.weight + THREE.MathUtils.clamp(-velY * 0.045, -0.35, 0.35) * node.weight;
      const targetZ = node.baseRotZ + waveZ + THREE.MathUtils.clamp(-velYaw * 0.003, -0.25, 0.25) * node.weight;
      node.object.rotation.x = THREE.MathUtils.damp(node.object.rotation.x, targetX, 7.5, dt);
      node.object.rotation.z = THREE.MathUtils.damp(node.object.rotation.z, targetZ, 7.5, dt);
    }
  }

  private applyPose(p: ArticulatedPose) {
    this.bodyScale.scale.set(p.scaleXZ, p.scaleY, p.scaleXZ);
    this.pelvis.position.set(p.pelvisX, 2.0 + p.pelvisY, 0);
    this.pelvis.rotation.set(0, p.pelvisYaw * D2R, p.pelvisRoll * D2R);

    // Soften & scale contact shadow when jumping
    const lift = Math.max(0, p.pelvisY);
    const sScale = Math.max(0.55, 1 - lift * 0.28);
    this.contactShadow.scale.setScalar(sScale);
    (this.contactShadow.material as THREE.MeshBasicMaterial).opacity = Math.max(0.25, 1 - lift * 0.45);

    this.torso.rotation.set(p.torsoPitch * D2R, p.torsoYaw * D2R, p.torsoRoll * D2R);
    this.head.rotation.set(p.headPitch * D2R, p.headYaw * D2R, p.headRoll * D2R);

    const applyArm = (s: 'L' | 'R', pitch: number, roll: number, yaw: number, elbow: number) => {
      const sx = s === 'L' ? 1 : -1;
      const pr = pitch * D2R;
      const rollSign = Math.cos(pr) >= 0 ? 1 : -1;
      this.shoulder[s].rotation.set(-pr, yaw * D2R, sx * roll * D2R * rollSign);
      this.elbow[s].rotation.set(-elbow * D2R, 0, 0);
    };
    applyArm('L', p.lShoulderPitch, p.lShoulderRoll, p.lShoulderYaw, p.lElbowPitch);
    applyArm('R', p.rShoulderPitch, p.rShoulderRoll, p.rShoulderYaw, p.rElbowPitch);

    const applyLeg = (s: 'L' | 'R', pitch: number, roll: number, knee: number) => {
      const sx = s === 'L' ? 1 : -1;
      this.hip[s].rotation.set(-pitch * D2R, 0, sx * roll * D2R);
      this.knee[s].rotation.set(knee * D2R, 0, 0);
    };
    applyLeg('L', p.lHipPitch, p.lHipRoll, p.lKneePitch);
    applyLeg('R', p.rHipPitch, p.rHipRoll, p.rKneePitch);

    const showOrb = p.castGlow > 0.03;
    for (const orb of this.handOrbs) {
      orb.visible = showOrb;
      if (showOrb) {
        const mat = orb.material as THREE.MeshStandardMaterial;
        mat.emissiveIntensity = p.castGlow * 2.4;
        mat.opacity = Math.min(0.92, p.castGlow * 0.85);
        orb.scale.setScalar(0.55 + p.castGlow * 0.65);
      }
    }
  }
}
