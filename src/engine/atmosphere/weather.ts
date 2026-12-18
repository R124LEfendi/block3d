import * as THREE from 'three';
import type { WeatherId } from '../../types/studio';
import { makeRng, type Rng } from '../core/rng';
import { getParticleTextures } from '../textures/pbrMaps';

export interface WeatherFrameOutput {
  wetness: number;
  fogBoost: number;
  cloudBoost: number;
  lightningFlash: number;
  thunderTriggered: boolean;
}

const RAIN_COUNT = 1250;
const SPLASH_COUNT = 64;
const FLOAT_COUNT = 340; // shared pool for snow, sakura, embers, clear dust motes
const MIST_COUNT = 16;

const _dummy = new THREE.Object3D();
const _col = new THREE.Color();

export class WeatherSystem {
  readonly group = new THREE.Group();

  // Slanted rain streaks as LineSegments
  private readonly rainLines: THREE.LineSegments;
  private readonly rainBase: Float32Array; // x, y, z, speed
  private readonly rainPos: Float32Array;

  // Expanding splash rings on cobblestone ground
  private readonly splashMesh: THREE.InstancedMesh;
  private readonly splashData: Float32Array; // x, z, age, life

  // Multi-mode floating sprites (dust motes, snow, sakura petals, embers)
  private readonly floatPoints: THREE.Points;
  private readonly floatMat: THREE.PointsMaterial;
  private readonly floatData: Float32Array; // x, y, z, speed, phase, drift
  private readonly floatPos: Float32Array;
  private readonly floatColors: Float32Array;

  // Low drifting atmospheric mist puffs for rain/storm/frost
  private readonly mistMesh: THREE.InstancedMesh;
  private readonly mistData: Float32Array; // x, y, z, speed, scale, phase

  // Jagged lightning bolt line in distance during storms
  private readonly boltLine: THREE.Line;
  private readonly boltMat: THREE.LineBasicMaterial;
  private readonly boltPos: Float32Array;

  private activeMode: WeatherId | null = null;
  private rng: Rng = makeRng(42);
  private wetness = 0;
  private fogBoost = 0;
  private cloudBoost = 0;
  private lightningTimer = 2.8;
  private lightningFlash = 0;

  constructor() {
    const tex = getParticleTextures();

    // 1. Rain streaks
    this.rainBase = new Float32Array(RAIN_COUNT * 4);
    this.rainPos = new Float32Array(RAIN_COUNT * 6);
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPos, 3));
    const rainMat = new THREE.LineBasicMaterial({
      color: '#dceeff',
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });
    this.rainLines = new THREE.LineSegments(rainGeo, rainMat);
    this.rainLines.frustumCulled = false;
    this.rainLines.visible = false;
    this.group.add(this.rainLines);

    // 2. Ground raindrop splash ripples
    this.splashData = new Float32Array(SPLASH_COUNT * 4);
    const splashGeo = new THREE.PlaneGeometry(0.65, 0.65);
    splashGeo.rotateX(-Math.PI / 2);
    const splashMat = new THREE.MeshBasicMaterial({
      map: tex.ring,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    this.splashMesh = new THREE.InstancedMesh(splashGeo, splashMat, SPLASH_COUNT);
    this.splashMesh.frustumCulled = false;
    this.splashMesh.visible = false;
    this.group.add(this.splashMesh);

    // 3. Floating particle system (snow / sakura / embers / dust motes)
    this.floatData = new Float32Array(FLOAT_COUNT * 6);
    this.floatPos = new Float32Array(FLOAT_COUNT * 3);
    this.floatColors = new Float32Array(FLOAT_COUNT * 3);
    const fGeo = new THREE.BufferGeometry();
    fGeo.setAttribute('position', new THREE.BufferAttribute(this.floatPos, 3));
    fGeo.setAttribute('color', new THREE.BufferAttribute(this.floatColors, 3));
    this.floatMat = new THREE.PointsMaterial({
      size: 0.24,
      map: tex.disc,
      vertexColors: true,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      sizeAttenuation: true,
      blending: THREE.AdditiveBlending,
    });
    this.floatPoints = new THREE.Points(fGeo, this.floatMat);
    this.floatPoints.frustumCulled = false;
    this.group.add(this.floatPoints);

    // 4. Low drifting mist planes
    this.mistData = new Float32Array(MIST_COUNT * 6);
    const mistMat = new THREE.MeshBasicMaterial({
      map: tex.mist,
      color: '#a8bac9',
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    });
    this.mistMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 0.55), mistMat, MIST_COUNT);
    this.mistMesh.frustumCulled = false;
    this.mistMesh.visible = false;
    this.group.add(this.mistMesh);

    // 5. Distant storm lightning bolt
    const boltSegs = 12;
    this.boltPos = new Float32Array(boltSegs * 3);
    const boltGeo = new THREE.BufferGeometry();
    boltGeo.setAttribute('position', new THREE.BufferAttribute(this.boltPos, 3));
    this.boltMat = new THREE.LineBasicMaterial({ color: '#e8f4ff', transparent: true, opacity: 0 });
    this.boltLine = new THREE.Line(boltGeo, this.boltMat);
    this.boltLine.frustumCulled = false;
    this.boltLine.visible = false;
    this.group.add(this.boltLine);

    this.reset(42);
    this.configureMode('clear');
  }

  /** Reset all weather particles and lightning state deterministically from a seed. */
  reset(seed = 42) {
    this.rng = makeRng(Math.floor(seed) || 1);
    for (let i = 0; i < RAIN_COUNT; i++) {
      this.rainBase[i * 4] = (this.rng() - 0.5) * 44;
      this.rainBase[i * 4 + 1] = this.rng() * 24;
      this.rainBase[i * 4 + 2] = (this.rng() - 0.5) * 44 - 4;
      this.rainBase[i * 4 + 3] = 24 + this.rng() * 12;
    }
    for (let i = 0; i < SPLASH_COUNT; i++) {
      this.splashData[i * 4] = (this.rng() - 0.5) * 26;
      this.splashData[i * 4 + 1] = (this.rng() - 0.5) * 26 - 2;
      this.splashData[i * 4 + 2] = this.rng() * 0.6;
      this.splashData[i * 4 + 3] = 0.4 + this.rng() * 0.35;
    }
    for (let i = 0; i < FLOAT_COUNT; i++) {
      this.floatData[i * 6] = (this.rng() - 0.5) * 34;
      this.floatData[i * 6 + 1] = this.rng() * 16;
      this.floatData[i * 6 + 2] = (this.rng() - 0.5) * 34 - 3;
      this.floatData[i * 6 + 3] = 0.6 + this.rng() * 1.1;
      this.floatData[i * 6 + 4] = this.rng() * Math.PI * 2;
      this.floatData[i * 6 + 5] = 0.4 + this.rng() * 0.9;
    }
    for (let i = 0; i < MIST_COUNT; i++) {
      this.mistData[i * 6] = (this.rng() - 0.5) * 48;
      this.mistData[i * 6 + 1] = 1.6 + this.rng() * 3.2;
      this.mistData[i * 6 + 2] = -6 - this.rng() * 24;
      this.mistData[i * 6 + 3] = 0.6 + this.rng() * 0.8;
      this.mistData[i * 6 + 4] = 8 + this.rng() * 8;
      this.mistData[i * 6 + 5] = this.rng() * Math.PI * 2;
    }
    this.lightningTimer = 1.4 + this.rng() * 1.8;
    this.lightningFlash = 0;
    this.boltLine.visible = false;
  }

  private configureMode(mode: WeatherId) {
    if (this.activeMode === mode) return;
    this.activeMode = mode;
    const tex = getParticleTextures();
    const isRain = mode === 'rain' || mode === 'storm';

    this.rainLines.visible = isRain;
    this.splashMesh.visible = isRain;
    this.mistMesh.visible = mode === 'storm' || mode === 'rain' || mode === 'snow';
    this.floatPoints.visible = !isRain;

    const palette: string[] =
      mode === 'sakura'
        ? ['#ffb7ce', '#ffd6e4', '#fff0f5', '#f79ab8']
        : mode === 'embers'
          ? ['#ff6a1a', '#ffaa2b', '#ffe066', '#ff4500']
          : mode === 'snow'
            ? ['#ffffff', '#e6f2ff', '#d4e8ff']
            : ['#ffe6a8', '#fff4d4', '#ffd07a'];

    for (let i = 0; i < FLOAT_COUNT; i++) {
      _col.set(palette[i % palette.length]);
      this.floatColors[i * 3] = _col.r;
      this.floatColors[i * 3 + 1] = _col.g;
      this.floatColors[i * 3 + 2] = _col.b;
    }
    this.floatPoints.geometry.attributes.color.needsUpdate = true;

    if (mode === 'snow') {
      this.floatMat.map = tex.snowflake;
      this.floatMat.size = 0.42;
      this.floatMat.blending = THREE.NormalBlending;
    } else if (mode === 'sakura') {
      this.floatMat.map = tex.petal;
      this.floatMat.size = 0.44;
      this.floatMat.blending = THREE.NormalBlending;
    } else if (mode === 'embers') {
      this.floatMat.map = tex.disc;
      this.floatMat.size = 0.4;
      this.floatMat.blending = THREE.AdditiveBlending;
    } else {
      this.floatMat.map = tex.disc;
      this.floatMat.size = 0.2;
      this.floatMat.blending = THREE.AdditiveBlending;
    }
    this.floatMat.needsUpdate = true;
  }

  private spawnBolt() {
    const startX = (this.rng() - 0.5) * 34;
    const z = -42 - this.rng() * 14;
    const segs = this.boltPos.length / 3;
    let x = startX;
    for (let i = 0; i < segs; i++) {
      const t = i / (segs - 1);
      if (i > 0 && i < segs - 1) x += (this.rng() - 0.5) * 3.8;
      this.boltPos[i * 3] = x;
      this.boltPos[i * 3 + 1] = THREE.MathUtils.lerp(42, 6, t);
      this.boltPos[i * 3 + 2] = z;
    }
    this.boltLine.geometry.attributes.position.needsUpdate = true;
    this.boltLine.visible = true;
  }

  update(
    dt: number,
    elapsed: number,
    mode: WeatherId,
    intensity: number,
    windSpeed: number,
    camera: THREE.Camera,
    instant = false,
  ): WeatherFrameOutput {
    this.configureMode(mode);

    const isStorm = mode === 'storm';
    const isRain = mode === 'rain' || isStorm;
    const targetWet = isRain ? Math.min(1, 0.72 + intensity * 0.28) : 0;
    const targetFog = isStorm ? 0.008 * intensity : isRain ? 0.0045 * intensity : mode === 'snow' ? 0.003 * intensity : 0;
    const targetCloud = isStorm ? 0.45 : isRain ? 0.28 : mode === 'snow' ? 0.18 : 0;

    this.wetness = instant ? targetWet : THREE.MathUtils.damp(this.wetness, targetWet, 2.2, dt);
    this.fogBoost = instant ? targetFog : THREE.MathUtils.damp(this.fogBoost, targetFog, 2.2, dt);
    this.cloudBoost = instant ? targetCloud : THREE.MathUtils.damp(this.cloudBoost, targetCloud, 2.0, dt);

    // Rain streak integration
    if (isRain) {
      const activeCount = Math.floor(Math.min(RAIN_COUNT, (isStorm ? 1050 : 680) * intensity));
      const slantX = (isStorm ? 5.2 : 2.4) * (0.4 + windSpeed);
      const streakLen = isStorm ? 2.05 : 1.35;
      for (let i = 0; i < RAIN_COUNT; i++) {
        const bi = i * 4;
        const pi = i * 6;
        if (i >= activeCount) {
          this.rainPos[pi + 1] = -999;
          this.rainPos[pi + 4] = -999;
          continue;
        }
        const spd = this.rainBase[bi + 3] * (isStorm ? 1.3 : 1);
        this.rainBase[bi] += slantX * dt;
        this.rainBase[bi + 1] -= spd * dt;
        if (this.rainBase[bi + 1] < 0) {
          this.rainBase[bi + 1] = 22 + this.rng() * 4;
          this.rainBase[bi] = (this.rng() - 0.5) * 44;
          this.rainBase[bi + 2] = (this.rng() - 0.5) * 44 - 4;
        }
        if (this.rainBase[bi] > 24) this.rainBase[bi] -= 48;
        const x = this.rainBase[bi];
        const y = this.rainBase[bi + 1];
        const z = this.rainBase[bi + 2];
        this.rainPos[pi] = x;
        this.rainPos[pi + 1] = y;
        this.rainPos[pi + 2] = z;
        this.rainPos[pi + 3] = x + slantX * (streakLen / spd);
        this.rainPos[pi + 4] = y - streakLen;
        this.rainPos[pi + 5] = z;
      }
      this.rainLines.geometry.attributes.position.needsUpdate = true;
      (this.rainLines.material as THREE.LineBasicMaterial).opacity = Math.min(0.84, (isStorm ? 0.74 : 0.56) * intensity);

      // Ground splash rings
      for (let i = 0; i < SPLASH_COUNT; i++) {
        const si = i * 4;
        this.splashData[si + 2] += dt * (isStorm ? 1.45 : 1.0);
        if (this.splashData[si + 2] >= this.splashData[si + 3]) {
          this.splashData[si] = (this.rng() - 0.5) * 26;
          this.splashData[si + 1] = (this.rng() - 0.5) * 26 - 2;
          this.splashData[si + 2] = 0;
        }
        const p = this.splashData[si + 2] / this.splashData[si + 3];
        const sc = 0.25 + p * 1.45;
        _dummy.position.set(this.splashData[si], 0.032, this.splashData[si + 1]);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(sc, 1, sc);
        _dummy.updateMatrix();
        this.splashMesh.setMatrixAt(i, _dummy.matrix);
      }
      this.splashMesh.instanceMatrix.needsUpdate = true;
    }

    // Floating particles (snow, sakura, embers, clear dust)
    if (this.floatPoints.visible) {
      const targetCount = Math.floor(
        Math.min(
          FLOAT_COUNT,
          (mode === 'clear' ? 110 : mode === 'embers' ? 190 : 280) * intensity,
        ),
      );
      this.floatPoints.geometry.setDrawRange(0, targetCount);
      const rise = mode === 'embers';
      const gentle = mode === 'clear';

      for (let i = 0; i < targetCount; i++) {
        const di = i * 6;
        let x = this.floatData[di];
        let y = this.floatData[di + 1];
        let z = this.floatData[di + 2];
        const spd = this.floatData[di + 3];
        const phase = this.floatData[di + 4];
        const drift = this.floatData[di + 5];

        if (gentle) {
          x += Math.sin(elapsed * 0.45 + phase) * 0.18 * dt;
          y += Math.cos(elapsed * 0.35 + phase) * 0.1 * dt;
          z += Math.sin(elapsed * 0.3 + phase * 1.4) * 0.14 * dt;
        } else if (rise) {
          y += spd * (1.2 + intensity * 0.7) * dt;
          x += (windSpeed * 1.1 + Math.sin(elapsed * 2.2 + phase) * drift) * dt;
          if (y > 16) {
            y = 0.2;
            x = (this.rng() - 0.5) * 28;
            z = (this.rng() - 0.5) * 28 - 4;
          }
        } else {
          // Snow or tumbling sakura petals
          y -= spd * (mode === 'snow' ? 1.45 : 1.15) * dt;
          x += (windSpeed * (mode === 'sakura' ? 2.4 : 1.2) + Math.sin(elapsed * 1.6 + phase) * drift * 1.2) * dt;
          z += Math.cos(elapsed * 1.3 + phase) * drift * 0.6 * dt;
          if (y < 0.1) {
            y = 16;
            x = (this.rng() - 0.5) * 34 - windSpeed * 4;
            z = (this.rng() - 0.5) * 34 - 3;
          }
        }
        if (x > 18) x -= 36;
        if (x < -18) x += 36;

        this.floatData[di] = x;
        this.floatData[di + 1] = y;
        this.floatData[di + 2] = z;
        this.floatPos[i * 3] = x;
        this.floatPos[i * 3 + 1] = y;
        this.floatPos[i * 3 + 2] = z;
      }
      this.floatPoints.geometry.attributes.position.needsUpdate = true;
      this.floatMat.opacity = Math.min(0.95, (gentle ? 0.62 : 0.88) * Math.min(1.2, intensity));
    }

    // Drifting low mist puffs
    if (this.mistMesh.visible) {
      for (let i = 0; i < MIST_COUNT; i++) {
        const mi = i * 6;
        this.mistData[mi] += (this.mistData[mi + 3] + windSpeed * 1.4) * dt;
        if (this.mistData[mi] > 28) this.mistData[mi] = -28;
        _dummy.position.set(
          this.mistData[mi],
          this.mistData[mi + 1] + Math.sin(elapsed * 0.5 + this.mistData[mi + 5]) * 0.3,
          this.mistData[mi + 2],
        );
        _dummy.quaternion.copy(camera.quaternion);
        _dummy.scale.setScalar(this.mistData[mi + 4]);
        _dummy.updateMatrix();
        this.mistMesh.setMatrixAt(i, _dummy.matrix);
      }
      this.mistMesh.instanceMatrix.needsUpdate = true;
      (this.mistMesh.material as THREE.MeshBasicMaterial).opacity = (isStorm ? 0.22 : 0.12) * Math.min(1.2, intensity);
    }

    // Periodic lightning strike during thunderstorms
    let thunderTriggered = false;
    if (isStorm) {
      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        this.lightningFlash = 1.0;
        this.lightningTimer = 3.2 + this.rng() * 4.5;
        this.spawnBolt();
        thunderTriggered = true;
      }
    }
    this.lightningFlash = Math.max(0, this.lightningFlash - dt * 4.8);
    if (this.lightningFlash > 0.08 && isStorm) {
      this.boltMat.opacity = Math.min(1, this.lightningFlash * 1.4);
    } else {
      this.boltLine.visible = false;
    }

    return {
      wetness: this.wetness,
      fogBoost: this.fogBoost,
      cloudBoost: this.cloudBoost,
      lightningFlash: this.lightningFlash,
      thunderTriggered,
    };
  }
}
