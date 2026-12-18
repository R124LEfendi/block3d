import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import type { ClockTuple, StorySample } from '../types/story';
import type {
  BuildingId,
  CameraPresetId,
  RenderCameraMoveId,
  RenderQualityId,
  SetId,
  StudioState,
} from '../types/studio';
import { storySampleToStudioState } from '../projects/story';
import { AtmosphereRig } from './atmosphere/looks';
import { WeatherSystem } from './atmosphere/weather';
import { ProceduralAmbience } from './audio/ambience';
import { ArticulatedAvatar } from './avatar/avatar';
import {
  buildRoomEnvTexture,
  createStudioRenderer,
  detectSoftwareGl,
  scheduleAfterDraw,
} from './core/renderer';
import { configureTextureAnisotropy } from './textures/pbrMaps';
import { createWorldSet, type WorldSetController } from './world/sets';

export interface CameraPoseState {
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
}

export interface OfflineRenderSessionOptions {
  width: number;
  height: number;
  fps: number;
  totalFrames: number;
  cameraMove: RenderCameraMoveId;
  quality: RenderQualityId;
  transparent: boolean;
  seed: number;
  startTime?: number;
  skipReset?: boolean;
}

interface SavedViewportState {
  pixelRatio: number;
  cameraPos: THREE.Vector3;
  cameraTarget: THREE.Vector3;
  cameraFov: number;
  controlsEnabled: boolean;
  controlsAutoRotate: boolean;
  controlsDamping: boolean;
  shadowMapEnabled: boolean;
  keyCastShadow: boolean;
  fog: THREE.Scene['fog'];
  skyVisible: boolean;
  godRaysVisible: boolean;
  worldVisible: boolean;
  weatherVisible: boolean;
  clearColor: THREE.Color;
  clearAlpha: number;
  elapsed: number;
  objectFit: string;
  directorMode: boolean;
  directorCamera: CameraPoseState | null;
  directorClockTime: ClockTuple | null;
  actorVisible: boolean;
  actorPos: THREE.Vector3;
  actorRotY: number;
  state: StudioState;
}

interface OfflineSession {
  opts: OfflineRenderSessionOptions;
  baseOffset: THREE.Vector3;
  baseTarget: THREE.Vector3;
  saved: SavedViewportState;
}

const _goalPos = new THREE.Vector3();
const _goalTarget = new THREE.Vector3();
const _tmpOffset = new THREE.Vector3();
const _upAxis = new THREE.Vector3(0, 1, 0);

const TALL_BUILDINGS = new Set<BuildingId>(['clockTower', 'watchtower', 'windmill']);

export class StudioEngine {
  readonly isSoftwareGl: boolean;
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private readonly envTexture: THREE.Texture;
  private readonly atmosphere: AtmosphereRig;
  private readonly weather: WeatherSystem;
  private readonly avatar: ArticulatedAvatar;
  private readonly ambience = new ProceduralAmbience();
  private readonly interiorFog = new THREE.FogExp2('#1c1816', 0.0028);

  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private worldSet: WorldSetController;
  private activeSetId: SetId;
  private state: StudioState;

  private readonly headless: boolean;
  private lastPreset: CameraPresetId = 'hero';
  private cameraTransitionActive = false;
  private frameHandle = 0;
  private frameCount = 0;
  private lastNow = performance.now();
  private elapsed = 0;
  private disposed = false;
  private contextLost = false;
  private offlineSession: OfflineSession | null = null;
  private directorMode = false;
  private directorPlaying = false;
  private directorCamera: CameraPoseState | null = null;
  private directorClockTime: ClockTuple | null = null;

  private readonly resizeObserver: ResizeObserver;
  private readonly onContextLost: (e: Event) => void;
  private readonly onContextRestored: () => void;

  constructor(
    container: HTMLElement,
    initialState: StudioState,
    callbacks: { onContextLostChange?: (lost: boolean) => void; headless?: boolean } = {},
  ) {
    this.container = container;
    this.headless = Boolean(callbacks.headless);
    this.state = { ...initialState, accessories: { ...initialState.accessories } };
    this.isSoftwareGl = detectSoftwareGl();

    this.renderer = createStudioRenderer(this.isSoftwareGl);
    this.renderer.toneMappingExposure = initialState.exposure;
    configureTextureAnisotropy(this.renderer);

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    this.renderer.setSize(width, height, false);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.display = 'block';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.envTexture = buildRoomEnvTexture(this.renderer);
    this.scene.environment = this.envTexture;
    this.scene.environmentIntensity = 0.28;

    this.camera = new THREE.PerspectiveCamera(40, width / height, 0.25, 420);
    this.camera.position.set(2.2, 3.35, 13.0);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(0, 1.85, 0);
    this.controls.enablePan = false;
    this.controls.minDistance = 2.6;
    this.controls.maxDistance = 42;
    this.controls.maxPolarAngle = Math.PI * 0.485;
    this.controls.minPolarAngle = 0.2;
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.autoRotateSpeed = 1.35;
    this.controls.addEventListener('start', () => {
      this.cameraTransitionActive = false;
    });
    this.controls.update();

    this.atmosphere = new AtmosphereRig(this.scene, this.isSoftwareGl);
    this.weather = new WeatherSystem();
    this.scene.add(this.weather.group);

    this.activeSetId = initialState.setId;
    this.worldSet = createWorldSet(initialState.setId, initialState.featuredBuilding);
    this.scene.add(this.worldSet.root);
    this.controls.maxDistance = this.worldSet.isInterior ? 26 : 42;
    if (this.worldSet.isInterior && !this.headless) {
      this.camera.position.set(1.9, 3.5, 12.2);
      this.controls.target.set(0, 2.3, -0.8);
      this.controls.update();
    }
    this.worldSet.updateCutaway?.(this.camera.position);

    this.avatar = new ArticulatedAvatar({
      skin: initialState.skin,
      hairStyle: initialState.hairStyle,
      hairColor: initialState.hairColor,
      expression: initialState.expression,
      outfit: initialState.outfit,
      outfitPrimary: initialState.outfitPrimary,
      outfitAccent: initialState.outfitAccent,
      outfitPants: initialState.outfitPants,
      accessories: initialState.accessories,
    });
    this.scene.add(this.avatar.root);

    // Optional GPU-only post-processing bloom for lanterns, braziers & sun glow
    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.max(1, Math.floor(width / 2)), Math.max(1, Math.floor(height / 2))),
        0.34,
        0.48,
        1.25,
      );
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
      this.renderer.compile(this.scene, this.camera);
    }

    this.onContextLost = (e: Event) => {
      e.preventDefault();
      this.contextLost = true;
      callbacks.onContextLostChange?.(true);
    };
    this.onContextRestored = () => {
      this.contextLost = false;
      callbacks.onContextLostChange?.(false);
      this.lastNow = performance.now();
    };
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestored);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    // Draw initial frame promptly
    this.step(0.016);
    this.renderNow();
    if (!this.headless) {
      this.scheduleNext();
    }
  }

  private handleResize() {
    if (this.disposed || this.offlineSession) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
    if (this.composer) {
      this.composer.setSize(width, height);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(Math.max(1, Math.floor(width / 2)), Math.max(1, Math.floor(height / 2)));
    }
  }

  syncState(next: StudioState) {
    this.state = { ...next, accessories: { ...next.accessories } };
    this.renderer.toneMappingExposure = next.exposure;
    this.controls.autoRotate = !this.offlineSession && !this.directorMode && !this.isSoftwareGl && next.turntable;

    this.avatar.setAppearance({
      skin: next.skin,
      hairStyle: next.hairStyle,
      hairColor: next.hairColor,
      expression: next.expression,
      outfit: next.outfit,
      outfitPrimary: next.outfitPrimary,
      outfitAccent: next.outfitAccent,
      outfitPants: next.outfitPants,
      accessories: next.accessories,
    });

    if (next.setId !== this.activeSetId) {
      const wasInterior = this.worldSet.isInterior;
      this.activeSetId = next.setId;
      this.scene.remove(this.worldSet.root);
      this.worldSet.dispose();
      this.worldSet = createWorldSet(next.setId, next.featuredBuilding);
      if (this.offlineSession?.opts.transparent) {
        this.worldSet.root.visible = false;
      }
      this.scene.add(this.worldSet.root);

      const nowInterior = this.worldSet.isInterior;
      this.controls.maxDistance = nowInterior ? 26 : 42;
      if (!this.headless && !this.offlineSession && !this.directorMode) {
        if (wasInterior !== nowInterior) {
          const targetPreset: CameraPresetId =
            this.lastPreset === 'wide'
              ? 'wide'
              : this.lastPreset === 'hair' || this.lastPreset === 'portrait'
                ? this.lastPreset
                : !nowInterior && this.lastPreset === 'landmark'
                  ? 'landmark'
                  : 'hero';
          this.goToCamera(targetPreset, next.featuredBuilding);
        } else if (nowInterior && this.lastPreset === 'landmark') {
          this.goToCamera('landmark');
        }
      }
      this.worldSet.setClockTime?.(this.directorClockTime);
      this.worldSet.updateCutaway?.(this.camera.position);
    } else {
      this.worldSet.setFeaturedBuilding(next.featuredBuilding);
      this.worldSet.setClockTime?.(this.directorClockTime);
    }
  }

  private applyInteriorAtmosphere(transparent: boolean) {
    const isInterior = this.worldSet.isInterior;
    this.weather.group.visible = !transparent && (!isInterior || this.state.weather === 'clear');
    if (transparent) return;
    if (isInterior) {
      this.interiorFog.color.copy(this.atmosphere.fog.color);
      this.interiorFog.density = Math.min(0.0045, this.atmosphere.fog.density * 0.24);
      this.scene.fog = this.interiorFog;
    } else {
      this.scene.fog = this.atmosphere.fog;
    }
  }

  goToCamera(preset: CameraPresetId, overrideBuilding?: BuildingId, instant = false) {
    this.lastPreset = preset;
    const fp = this.worldSet.featuredPosition;
    const isInterior = this.worldSet.isInterior;
    const tall = TALL_BUILDINGS.has(overrideBuilding ?? this.state.featuredBuilding);

    switch (preset) {
      case 'hero':
        if (isInterior) {
          _goalPos.set(1.9, 3.5, 12.2);
          _goalTarget.set(0, 2.3, -0.8);
        } else {
          _goalPos.set(2.2, 3.35, 13.0);
          _goalTarget.set(0, 1.85, 0);
        }
        break;
      case 'hair':
        _goalPos.set(1.75, 5.18, 4.2);
        _goalTarget.set(0, 4.5, 0);
        break;
      case 'portrait':
        _goalPos.set(1.08, 4.28, 7.0);
        _goalTarget.set(0, 3.52, 0);
        break;
      case 'wide':
        if (isInterior) {
          _goalPos.set(0, 5.2, 19.2);
          _goalTarget.set(0, 3.6, -2.4);
        } else {
          _goalPos.set(5.4, 11.4, 33.4);
          _goalTarget.set(0, 7.9, -9.5);
        }
        break;
      case 'landmark':
        if (isInterior && this.worldSet.focalCamera) {
          _goalPos.set(...this.worldSet.focalCamera.pos);
          _goalTarget.set(...this.worldSet.focalCamera.target);
        } else {
          _goalPos.set(
            fp.x - (tall ? 11.6 : 6.4),
            tall ? 11.2 : 6.5,
            fp.z + (tall ? 38.5 : 20.5),
          );
          _goalTarget.set(fp.x, tall ? 8.8 : 4.2, fp.z);
        }
        break;
    }

    if (instant || this.isSoftwareGl || this.headless || this.offlineSession) {
      // Snap cleanly on software WebGL, headless mode, or offline render setup
      this.camera.position.copy(_goalPos);
      this.controls.target.copy(_goalTarget);
      this.controls.update();
      this.worldSet.updateCutaway?.(this.camera.position);
      this.cameraTransitionActive = false;
    } else {
      this.cameraTransitionActive = true;
    }
  }

  getCanvas(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  isOfflineActive(): boolean {
    return this.offlineSession !== null;
  }

  getCameraState(): CameraPoseState {
    return {
      position: [this.camera.position.x, this.camera.position.y, this.camera.position.z],
      target: [this.controls.target.x, this.controls.target.y, this.controls.target.z],
      fov: this.camera.fov,
    };
  }

  setCameraState(pose: CameraPoseState) {
    this.cameraTransitionActive = false;
    this.camera.position.set(pose.position[0], pose.position[1], pose.position[2]);
    this.controls.target.set(pose.target[0], pose.target[1], pose.target[2]);
    if (Number.isFinite(pose.fov) && pose.fov >= 15 && pose.fov <= 100) {
      this.camera.fov = pose.fov;
      this.camera.updateProjectionMatrix();
    }
    this.controls.update();
    this.worldSet.updateCutaway?.(this.camera.position);
  }

  private applyDirectorCameraPose(pose: CameraPoseState) {
    this.camera.position.set(pose.position[0], pose.position[1], pose.position[2]);
    if (Math.abs(this.camera.fov - pose.fov) > 0.001 && Number.isFinite(pose.fov) && pose.fov >= 15 && pose.fov <= 100) {
      this.camera.fov = pose.fov;
      this.camera.updateProjectionMatrix();
    }
    this.camera.lookAt(pose.target[0], pose.target[1], pose.target[2]);
    this.camera.updateMatrixWorld();
    this.controls.target.set(pose.target[0], pose.target[1], pose.target[2]);
    this.worldSet.updateCutaway?.(this.camera.position);
  }

  setDirectorMode(enabled: boolean) {
    if (this.directorMode === enabled) return;
    this.directorMode = enabled;
    this.cameraTransitionActive = false;
    if (enabled) {
      this.controls.enabled = false;
      this.controls.autoRotate = false;
    } else {
      this.directorPlaying = false;
      this.directorCamera = null;
      this.directorClockTime = null;
      this.worldSet.setClockTime?.(null);
      this.avatar.root.visible = true;
      this.avatar.root.position.set(0, 0, 0);
      this.avatar.root.rotation.set(0, 0, 0);
      if (Math.abs(this.camera.fov - 40) > 0.001) {
        this.camera.fov = 40;
        this.camera.updateProjectionMatrix();
      }
      if (!this.offlineSession) {
        this.controls.enabled = true;
        this.controls.autoRotate = !this.isSoftwareGl && this.state.turntable;
      }
    }
  }

  /**
   * Exits story director mode, restores the user's saved manual StudioState and camera preset,
   * snaps atmosphere/lighting immediately, and draws a fresh frame (critical on software WebGL).
   */
  restoreManualView(next: StudioState, preset: CameraPresetId) {
    if (this.disposed) return;
    this.setDirectorMode(false);
    this.syncState(next);
    this.goToCamera(preset, undefined, true);
    this.avatar.resetDeterministic(next.clip, 0);

    const isInterior = this.worldSet.isInterior;
    const weatherOut = this.weather.update(
      0,
      this.elapsed,
      next.weather,
      next.weatherIntensity,
      next.windSpeed,
      this.camera,
      true,
    );
    this.atmosphere.update(this.scene, 0, this.elapsed, {
      lookId: next.look,
      sunAzimuthDeg: next.sunAzimuth,
      rimMultiplier: next.rimIntensity,
      godRaysEnabled: isInterior ? false : next.godRays,
      fogBoost: weatherOut.fogBoost,
      cloudBoost: weatherOut.cloudBoost,
      lightningFlash: 0,
      forceSnap: true,
    });
    this.applyInteriorAtmosphere(false);
    this.worldSet.setNightFactor(this.atmosphere.nightFactor);
    this.worldSet.setWetness(isInterior ? 0 : weatherOut.wetness);
    this.worldSet.updateCutaway?.(this.camera.position);

    if (!this.contextLost) {
      this.renderNow();
      if (this.isSoftwareGl) {
        this.renderer.getContext().finish();
      }
    }
  }

  /**
   * Applies a sampled timeline frame from a multi-shot story project.
   * Uses direct camera.lookAt (bypassing OrbitControls polar clamp) for low-angle shots.
   */
  applyStorySample(
    sample: StorySample,
    opts: { forceSnap?: boolean; playing?: boolean; renderNow?: boolean; dt?: number } = {},
  ) {
    if (this.disposed) return;
    this.directorMode = true;
    this.directorPlaying = Boolean(opts.playing);
    this.controls.enabled = false;
    this.controls.autoRotate = false;
    this.cameraTransitionActive = false;

    const nextState = storySampleToStudioState(sample, false);
    this.directorClockTime = sample.clockTime;
    this.syncState(nextState);

    this.avatar.root.visible = sample.actorVisible;
    this.avatar.root.position.set(sample.actorPos[0], sample.actorPos[1], sample.actorPos[2]);
    this.avatar.root.rotation.set(0, sample.actorRotY, 0);
    this.worldSet.setClockTime?.(sample.clockTime);

    this.directorCamera = {
      position: [...sample.camera.position],
      target: [...sample.camera.target],
      fov: sample.camera.fov * (this.camera.aspect < 1 ? 1.22 : 1),
    };
    this.applyDirectorCameraPose(this.directorCamera);

    const isInterior = this.worldSet.isInterior;
    const isSnap = Boolean(opts.forceSnap);

    if (isSnap) {
      this.elapsed = sample.time;
      this.weather.reset(sample.shot.seed);
      this.worldSet.resetDeterministic();
      this.avatar.resetDeterministic(sample.clip, sample.localTime * sample.animSpeed);
      const weatherOut = this.weather.update(
        0,
        sample.time,
        nextState.weather,
        nextState.weatherIntensity,
        nextState.windSpeed,
        this.camera,
        true,
      );
      this.atmosphere.update(this.scene, 0, sample.time, {
        lookId: nextState.look,
        sunAzimuthDeg: nextState.sunAzimuth,
        rimMultiplier: nextState.rimIntensity,
        godRaysEnabled: isInterior ? false : nextState.godRays,
        fogBoost: weatherOut.fogBoost,
        cloudBoost: weatherOut.cloudBoost,
        lightningFlash: weatherOut.lightningFlash,
        forceSnap: true,
      });
      this.applyInteriorAtmosphere(false);
      this.worldSet.setNightFactor(this.atmosphere.nightFactor);
      this.worldSet.setWetness(isInterior ? 0 : weatherOut.wetness);
      this.worldSet.update(0, sample.time, nextState.windSpeed);
      this.worldSet.setClockTime?.(sample.clockTime);
    } else if (opts.renderNow || opts.dt !== undefined) {
      const dt = Math.max(0, opts.dt ?? 0);
      this.elapsed = sample.time;
      const weatherOut = this.weather.update(
        dt,
        sample.time,
        nextState.weather,
        nextState.weatherIntensity,
        nextState.windSpeed,
        this.camera,
        false,
      );
      this.atmosphere.update(this.scene, dt, sample.time, {
        lookId: nextState.look,
        sunAzimuthDeg: nextState.sunAzimuth,
        rimMultiplier: nextState.rimIntensity,
        godRaysEnabled: isInterior ? false : nextState.godRays,
        fogBoost: weatherOut.fogBoost,
        cloudBoost: weatherOut.cloudBoost,
        lightningFlash: weatherOut.lightningFlash,
        forceSnap: false,
      });
      this.applyInteriorAtmosphere(false);
      this.worldSet.setNightFactor(this.atmosphere.nightFactor);
      this.worldSet.setWetness(isInterior ? 0 : weatherOut.wetness);
      this.worldSet.update(dt, sample.time, nextState.windSpeed);
      this.worldSet.setClockTime?.(sample.clockTime);
      this.avatar.update(dt, sample.time, sample.clip, Boolean(opts.playing), sample.animSpeed, nextState.windSpeed, false);
    }

    if (this.bloomPass) {
      this.bloomPass.strength = this.atmosphere.bloomStrength * 0.15 + (sample.clip === 'cast' ? 0.14 : 0);
    }

    // Mute weather ambience while the story soundtrack handles audio cues
    this.ambience.update(false, nextState.weather, 0, 0, false);

    if (opts.renderNow && !this.contextLost) {
      this.renderNow();
      if (this.isSoftwareGl) {
        this.renderer.getContext().finish();
      }
    }
  }

  beginOfflineRender(opts: OfflineRenderSessionOptions) {
    if (this.disposed) return;
    if (this.offlineSession) {
      this.endOfflineRender();
    }

    window.cancelAnimationFrame(this.frameHandle);
    window.clearTimeout(this.frameHandle);
    this.cameraTransitionActive = false;

    const clearColor = new THREE.Color();
    this.renderer.getClearColor(clearColor);
    const saved: SavedViewportState = {
      pixelRatio: this.renderer.getPixelRatio(),
      cameraPos: this.camera.position.clone(),
      cameraTarget: this.controls.target.clone(),
      cameraFov: this.camera.fov,
      controlsEnabled: this.controls.enabled,
      controlsAutoRotate: this.controls.autoRotate,
      controlsDamping: this.controls.enableDamping,
      shadowMapEnabled: this.renderer.shadowMap.enabled,
      keyCastShadow: this.atmosphere.key.castShadow,
      fog: this.scene.fog,
      skyVisible: this.atmosphere.skyMesh.visible,
      godRaysVisible: this.atmosphere.godRaysGroup.visible,
      worldVisible: this.worldSet.root.visible,
      weatherVisible: this.weather.group.visible,
      clearColor,
      clearAlpha: this.renderer.getClearAlpha(),
      elapsed: this.elapsed,
      objectFit: this.renderer.domElement.style.objectFit,
      directorMode: this.directorMode,
      directorCamera: this.directorCamera
        ? {
            position: [...this.directorCamera.position],
            target: [...this.directorCamera.target],
            fov: this.directorCamera.fov,
          }
        : null,
      directorClockTime: this.directorClockTime ? [...this.directorClockTime] : null,
      actorVisible: this.avatar.root.visible,
      actorPos: this.avatar.root.position.clone(),
      actorRotY: this.avatar.root.rotation.y,
      state: { ...this.state, accessories: { ...this.state.accessories } },
    };

    const baseTarget = this.controls.target.clone();
    const baseOffset = this.camera.position.clone().sub(baseTarget);
    this.offlineSession = { opts: { ...opts }, baseOffset, baseTarget, saved };

    // Silence procedural ambience during deterministic offline stepping
    this.ambience.update(false, this.state.weather, 0, 0, false);

    this.controls.enabled = false;
    this.controls.autoRotate = false;
    this.controls.enableDamping = false;

    const width = Math.max(64, Math.round(opts.width));
    const height = Math.max(64, Math.round(opts.height));
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(width, height, false);
    this.renderer.domElement.style.objectFit = 'contain';
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();

    if (this.composer && !opts.transparent) {
      this.composer.setSize(width, height);
    }
    if (this.bloomPass && !opts.transparent) {
      this.bloomPass.resolution.set(Math.max(1, Math.floor(width / 2)), Math.max(1, Math.floor(height / 2)));
    }

    const enableShadows = opts.quality === 'high' || !this.isSoftwareGl;
    this.renderer.shadowMap.enabled = enableShadows;
    this.renderer.shadowMap.autoUpdate = true;
    this.renderer.shadowMap.needsUpdate = true;
    this.atmosphere.key.castShadow = enableShadows;

    if (opts.transparent) {
      this.renderer.setClearColor(0x000000, 0);
      this.scene.fog = null;
      this.atmosphere.skyMesh.visible = false;
      this.atmosphere.godRaysGroup.visible = false;
      this.worldSet.root.visible = false;
      this.weather.group.visible = false;
    } else {
      this.renderer.setClearColor('#0b0d12', 1);
      this.atmosphere.skyMesh.visible = true;
      this.worldSet.root.visible = true;
      this.applyInteriorAtmosphere(false);
    }

    if (!opts.skipReset) {
      const s = this.state;
      const isInterior = this.worldSet.isInterior;
      const startTime = opts.startTime ?? 0;
      this.elapsed = startTime;
      this.weather.reset(opts.seed);
      this.worldSet.resetDeterministic();
      this.avatar.resetDeterministic(s.clip, startTime);

      // Settle weather wetness/fog/clouds and sky uniforms immediately for frame 0
      const weatherOut = this.weather.update(
        0,
        startTime,
        s.weather,
        s.weatherIntensity,
        s.windSpeed,
        this.camera,
        true,
      );
      this.atmosphere.update(this.scene, 0, startTime, {
        lookId: s.look,
        sunAzimuthDeg: s.sunAzimuth,
        rimMultiplier: s.rimIntensity,
        godRaysEnabled: opts.transparent || isInterior ? false : s.godRays,
        fogBoost: weatherOut.fogBoost,
        cloudBoost: weatherOut.cloudBoost,
        lightningFlash: weatherOut.lightningFlash,
        forceSnap: true,
      });
      this.applyInteriorAtmosphere(opts.transparent);
      this.worldSet.setNightFactor(this.atmosphere.nightFactor);
      this.worldSet.setWetness(isInterior ? 0 : weatherOut.wetness);
      this.worldSet.update(0, startTime, s.windSpeed);
    }
    this.worldSet.updateCutaway?.(this.camera.position);
  }

  renderOfflineFrame(frameIndex: number) {
    const session = this.offlineSession;
    if (!session || this.disposed || this.contextLost) return;
    const { opts, baseOffset, baseTarget } = session;
    const total = Math.max(1, opts.totalFrames);
    const fps = Math.max(1, opts.fps);
    const progress = total > 1 ? THREE.MathUtils.clamp(frameIndex / (total - 1), 0, 1) : 0;
    const smooth = progress * progress * (3 - 2 * progress);

    _tmpOffset.copy(baseOffset);
    if (opts.cameraMove === 'orbit360' && total > 1) {
      // Divide by total (not total - 1) so frame N loops seamlessly back to frame 0
      const angle = (frameIndex / total) * Math.PI * 2;
      _tmpOffset.applyAxisAngle(_upAxis, angle);
    } else if (opts.cameraMove === 'dollyIn') {
      const zoom = THREE.MathUtils.lerp(1.0, 0.78, smooth);
      _tmpOffset.multiplyScalar(zoom);
    } else if (opts.cameraMove === 'panArc') {
      const angle = THREE.MathUtils.degToRad(THREE.MathUtils.lerp(-14, 14, smooth));
      _tmpOffset.applyAxisAngle(_upAxis, angle);
    }

    this.camera.position.copy(baseTarget).add(_tmpOffset);
    this.camera.lookAt(baseTarget);
    this.camera.updateMatrixWorld();
    this.worldSet.updateCutaway?.(this.camera.position);

    const s = this.state;
    const isInterior = this.worldSet.isInterior;
    if (!opts.skipReset) {
      const dt = frameIndex === 0 ? 0 : 1 / fps;
      const elapsed = (opts.startTime ?? 0) + frameIndex / fps;
      this.elapsed = elapsed;

      const weatherOut = this.weather.update(
        dt,
        elapsed,
        s.weather,
        s.weatherIntensity,
        s.windSpeed,
        this.camera,
        frameIndex === 0,
      );
      this.atmosphere.update(this.scene, dt, elapsed, {
        lookId: s.look,
        sunAzimuthDeg: s.sunAzimuth,
        rimMultiplier: s.rimIntensity,
        godRaysEnabled: opts.transparent || isInterior ? false : s.godRays,
        fogBoost: weatherOut.fogBoost,
        cloudBoost: weatherOut.cloudBoost,
        lightningFlash: weatherOut.lightningFlash,
        forceSnap: frameIndex === 0,
      });
      this.applyInteriorAtmosphere(opts.transparent);
      this.worldSet.setNightFactor(this.atmosphere.nightFactor);
      this.worldSet.setWetness(isInterior ? 0 : weatherOut.wetness);
      this.worldSet.update(dt, elapsed, s.windSpeed);
      this.avatar.update(dt, elapsed, s.clip, frameIndex > 0, s.animSpeed, s.windSpeed, frameIndex === 0);
    }

    if (this.bloomPass) {
      this.bloomPass.strength = this.atmosphere.bloomStrength * 0.15 + (s.clip === 'cast' ? 0.14 : 0);
    }

    if (opts.transparent) {
      this.renderer.setClearColor(0x000000, 0);
      this.renderer.clear();
      this.renderer.render(this.scene, this.camera);
    } else if (this.composer && !this.isSoftwareGl) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    if (this.isSoftwareGl) {
      this.renderer.getContext().finish();
    }

    this.frameCount += 1;
    this.renderer.domElement.dataset.frame = String(this.frameCount);
  }

  /** Renders a single deterministic frame of a multi-shot story project during an active offline session. */
  renderOfflineStoryFrame(sample: StorySample, isCut: boolean, dt: number) {
    const session = this.offlineSession;
    if (!session || this.disposed || this.contextLost) return;
    this.applyStorySample(sample, {
      forceSnap: isCut,
      playing: !isCut,
      renderNow: true,
      dt: isCut ? 0 : dt,
    });
  }

  captureCanvasBlob(type = 'image/png', quality?: number): Promise<Blob> {
    const canvas = this.renderer.domElement;
    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) {
          resolve(blob);
          return;
        }
        try {
          const dataUrl = canvas.toDataURL(type, quality);
          const bin = atob(dataUrl.slice(dataUrl.indexOf(',') + 1));
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          resolve(new Blob([bytes], { type }));
        } catch (err) {
          reject(err instanceof Error ? err : new Error('Gagal membaca frame canvas'));
        }
      }, type, quality);
    });
  }

  captureCanvasDataUrl(): string {
    return this.renderer.domElement.toDataURL('image/png');
  }

  endOfflineRender() {
    const session = this.offlineSession;
    if (!session) return;
    const { saved } = session;
    this.offlineSession = null;

    if (this.disposed) return;

    this.renderer.setPixelRatio(saved.pixelRatio);
    this.renderer.domElement.style.objectFit = saved.objectFit;
    this.renderer.shadowMap.enabled = saved.shadowMapEnabled;
    this.renderer.shadowMap.needsUpdate = true;
    this.atmosphere.key.castShadow = saved.keyCastShadow;
    this.renderer.setClearColor(saved.clearColor, saved.clearAlpha);

    this.directorMode = saved.directorMode;
    this.directorCamera = saved.directorCamera;
    this.directorClockTime = saved.directorClockTime;
    this.syncState(saved.state);
    this.avatar.root.visible = saved.actorVisible;
    this.avatar.root.position.copy(saved.actorPos);
    this.avatar.root.rotation.set(0, saved.actorRotY, 0);
    this.worldSet.setClockTime?.(saved.directorClockTime);

    this.scene.fog = saved.fog;
    this.atmosphere.skyMesh.visible = saved.skyVisible;
    this.atmosphere.godRaysGroup.visible = saved.godRaysVisible;
    this.worldSet.root.visible = saved.worldVisible;
    this.weather.group.visible = saved.weatherVisible;
    this.elapsed = saved.elapsed;

    this.camera.fov = saved.cameraFov;
    this.camera.position.copy(saved.cameraPos);
    this.controls.target.copy(saved.cameraTarget);
    this.controls.enabled = saved.directorMode ? false : saved.controlsEnabled;
    this.controls.autoRotate = !saved.directorMode && !this.isSoftwareGl && this.state.turntable && saved.controlsAutoRotate;
    this.controls.enableDamping = saved.controlsDamping;
    if (saved.directorMode && saved.directorCamera) {
      this.applyDirectorCameraPose(saved.directorCamera);
    } else {
      this.controls.update();
      this.worldSet.updateCutaway?.(this.camera.position);
    }

    this.handleResize();
    this.renderNow();
    this.lastNow = performance.now();
    if (!this.headless) {
      this.scheduleNext();
    }
  }

  captureSnapshot(): string {
    this.renderNow();
    return this.renderer.domElement.toDataURL('image/png');
  }

  private step(dt: number) {
    this.elapsed += dt;
    const s = this.state;

    if (this.directorMode) {
      if (this.directorCamera) {
        this.applyDirectorCameraPose(this.directorCamera);
      }
    } else {
      // Smooth camera preset transition
      if (this.cameraTransitionActive) {
        const k = 1 - Math.exp(-5.8 * dt);
        this.camera.position.lerp(_goalPos, k);
        this.controls.target.lerp(_goalTarget, k);
        if (this.camera.position.distanceToSquared(_goalPos) < 0.002 && this.controls.target.distanceToSquared(_goalTarget) < 0.002) {
          this.camera.position.copy(_goalPos);
          this.controls.target.copy(_goalTarget);
          this.cameraTransitionActive = false;
        }
      }
      this.controls.update();
      this.worldSet.updateCutaway?.(this.camera.position);
    }

    const isInterior = this.worldSet.isInterior;
    const weatherOut = this.weather.update(
      dt,
      this.elapsed,
      s.weather,
      s.weatherIntensity,
      s.windSpeed,
      this.camera,
      this.isSoftwareGl,
    );

    this.atmosphere.update(this.scene, dt, this.elapsed, {
      lookId: s.look,
      sunAzimuthDeg: s.sunAzimuth,
      rimMultiplier: s.rimIntensity,
      godRaysEnabled: isInterior ? false : s.godRays,
      fogBoost: weatherOut.fogBoost,
      cloudBoost: weatherOut.cloudBoost,
      lightningFlash: weatherOut.lightningFlash,
    });
    this.applyInteriorAtmosphere(false);

    this.worldSet.setNightFactor(this.atmosphere.nightFactor);
    this.worldSet.setWetness(isInterior ? 0 : weatherOut.wetness);
    this.worldSet.update(dt, this.elapsed, s.windSpeed);
    if (this.directorMode) {
      this.worldSet.setClockTime?.(this.directorClockTime);
    }

    const shouldAnimateAvatar = this.directorMode ? this.directorPlaying : s.playing;
    this.avatar.update(dt, this.elapsed, s.clip, shouldAnimateAvatar, s.animSpeed, s.windSpeed, this.isSoftwareGl);

    if (this.bloomPass) {
      this.bloomPass.strength = this.atmosphere.bloomStrength * 0.15 + (s.clip === 'cast' ? 0.14 : 0);
    }

    this.ambience.update(
      this.directorMode ? false : s.audioEnabled,
      s.weather,
      s.weatherIntensity,
      s.windSpeed,
      weatherOut.thunderTriggered,
    );
  }

  private renderNow() {
    if (this.contextLost) return;
    if (this.composer && !this.isSoftwareGl) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
    this.frameCount += 1;
    this.renderer.domElement.dataset.frame = String(this.frameCount);
  }

  private readonly tick = () => {
    if (this.disposed || this.offlineSession || this.headless) return;
    const now = performance.now();
    const dt = Math.min(0.08, Math.max(0.001, (now - this.lastNow) / 1000));
    this.lastNow = now;

    if (!this.contextLost) {
      this.step(dt);
      this.renderNow();
    }
    this.scheduleNext();
  };

  private scheduleNext() {
    if (this.disposed || this.offlineSession || this.headless) return;
    if (this.isSoftwareGl) {
      scheduleAfterDraw(this.renderer, this.tick, (id) => {
        this.frameHandle = id;
      });
    } else {
      this.frameHandle = window.requestAnimationFrame(this.tick);
    }
  }

  dispose() {
    this.disposed = true;
    this.offlineSession = null;
    window.cancelAnimationFrame(this.frameHandle);
    window.clearTimeout(this.frameHandle);
    this.resizeObserver.disconnect();
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestored);
    this.controls.dispose();
    this.worldSet.dispose();
    this.ambience.dispose();
    this.composer?.dispose();
    this.envTexture.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
