import * as THREE from 'three';
import type { LookId } from '../../types/studio';

export interface LookSpec {
  skyTop: string;
  skyHorizon: string;
  skyHaze: string;
  cloudLight: string;
  cloudDark: string;
  cloudCover: number;
  sunColor: string;
  sunDir: [number, number, number];
  starStrength: number;
  fogColor: string;
  fogDensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  keyColor: string;
  keyIntensity: number;
  rimColor: string;
  rimBaseIntensity: number;
  fillColor: string;
  fillIntensity: number;
  envIntensity: number;
  nightFactor: number;
  godRayColor: string;
  godRayOpacity: number;
  bloomStrength: number;
}

export const LOOK_PRESETS: Record<LookId, LookSpec> = {
  goldenHour: {
    skyTop: '#16284a',
    skyHorizon: '#e88242',
    skyHaze: '#ffbe73',
    cloudLight: '#ffd99e',
    cloudDark: '#4e3148',
    cloudCover: 0.44,
    sunColor: '#ffd084',
    sunDir: [-0.74, 0.28, 0.6],
    starStrength: 0.14,
    fogColor: '#c97c4e',
    fogDensity: 0.011,
    hemiSky: '#6889c4',
    hemiGround: '#241310',
    hemiIntensity: 0.42,
    keyColor: '#ffb56b',
    keyIntensity: 3.45,
    rimColor: '#ff9638',
    rimBaseIntensity: 2.65,
    fillColor: '#4870b8',
    fillIntensity: 0.34,
    envIntensity: 0.28,
    nightFactor: 0.68,
    godRayColor: '#ffc97d',
    godRayOpacity: 0.28,
    bloomStrength: 0.44,
  },
  nightEmber: {
    skyTop: '#08060c',
    skyHorizon: '#421914',
    skyHaze: '#6b2c1d',
    cloudLight: '#7a3320',
    cloudDark: '#120a0e',
    cloudCover: 0.4,
    sunColor: '#ff8042',
    sunDir: [-0.62, 0.26, 0.72],
    starStrength: 0.88,
    fogColor: '#28110e',
    fogDensity: 0.014,
    hemiSky: '#3b334d',
    hemiGround: '#1a0a06',
    hemiIntensity: 0.24,
    keyColor: '#ff8b4a',
    keyIntensity: 1.75,
    rimColor: '#ff6424',
    rimBaseIntensity: 3.2,
    fillColor: '#364d80',
    fillIntensity: 0.28,
    envIntensity: 0.16,
    nightFactor: 1.0,
    godRayColor: '#ff8542',
    godRayOpacity: 0.2,
    bloomStrength: 0.58,
  },
  stormNoir: {
    skyTop: '#0b121c',
    skyHorizon: '#263646',
    skyHaze: '#384b5e',
    cloudLight: '#586d80',
    cloudDark: '#111820',
    cloudCover: 0.82,
    sunColor: '#a6c8e6',
    sunDir: [-0.55, 0.58, 0.6],
    starStrength: 0,
    fogColor: '#22313f',
    fogDensity: 0.018,
    hemiSky: '#4e6780',
    hemiGround: '#14191e',
    hemiIntensity: 0.34,
    keyColor: '#a9cce8',
    keyIntensity: 1.55,
    rimColor: '#6ac4ff',
    rimBaseIntensity: 3.1,
    fillColor: '#2a3c4d',
    fillIntensity: 0.22,
    envIntensity: 0.22,
    nightFactor: 0.94,
    godRayColor: '#8ebce0',
    godRayOpacity: 0.14,
    bloomStrength: 0.5,
  },
  daySun: {
    skyTop: '#2460ad',
    skyHorizon: '#9cc8ec',
    skyHaze: '#d8eaf7',
    cloudLight: '#ffffff',
    cloudDark: '#9cb5cf',
    cloudCover: 0.36,
    sunColor: '#fff4d6',
    sunDir: [-0.66, 0.66, 0.56],
    starStrength: 0,
    fogColor: '#a8cae6',
    fogDensity: 0.0072,
    hemiSky: '#b5d5f5',
    hemiGround: '#4a4033',
    hemiIntensity: 0.64,
    keyColor: '#fff0d0',
    keyIntensity: 3.35,
    rimColor: '#e2f0ff',
    rimBaseIntensity: 1.65,
    fillColor: '#7eaee3',
    fillIntensity: 0.38,
    envIntensity: 0.46,
    nightFactor: 0.08,
    godRayColor: '#fff4d6',
    godRayOpacity: 0.16,
    bloomStrength: 0.24,
  },
  duskMagenta: {
    skyTop: '#16112e',
    skyHorizon: '#ad5478',
    skyHaze: '#eb9484',
    cloudLight: '#f5b09b',
    cloudDark: '#341e3c',
    cloudCover: 0.46,
    sunColor: '#ffa282',
    sunDir: [0.64, 0.24, 0.72],
    starStrength: 0.58,
    fogColor: '#693c56',
    fogDensity: 0.012,
    hemiSky: '#7d5b8c',
    hemiGround: '#1c0f1c',
    hemiIntensity: 0.34,
    keyColor: '#ff9b7a',
    keyIntensity: 2.35,
    rimColor: '#ff7eb0',
    rimBaseIntensity: 2.85,
    fillColor: '#4c5fb0',
    fillIntensity: 0.3,
    envIntensity: 0.22,
    nightFactor: 0.88,
    godRayColor: '#ffa68c',
    godRayOpacity: 0.24,
    bloomStrength: 0.48,
  },
  moonlitFrost: {
    skyTop: '#060c18',
    skyHorizon: '#1c3252',
    skyHaze: '#345278',
    cloudLight: '#648ab5',
    cloudDark: '#0b1424',
    cloudCover: 0.36,
    sunColor: '#d4eaff',
    sunDir: [0.58, 0.52, 0.62],
    starStrength: 0.98,
    fogColor: '#192b44',
    fogDensity: 0.013,
    hemiSky: '#5075a6',
    hemiGround: '#0f1622',
    hemiIntensity: 0.26,
    keyColor: '#b5d9ff',
    keyIntensity: 1.65,
    rimColor: '#82c2ff',
    rimBaseIntensity: 2.9,
    fillColor: '#2c4268',
    fillIntensity: 0.24,
    envIntensity: 0.18,
    nightFactor: 0.96,
    godRayColor: '#a8d2ff',
    godRayOpacity: 0.2,
    bloomStrength: 0.52,
  },
};

function createGodRayTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const g = c.getContext('2d')!;
  const horiz = g.createLinearGradient(0, 0, 128, 0);
  horiz.addColorStop(0, 'rgba(255,255,255,0)');
  horiz.addColorStop(0.5, 'rgba(255,255,255,1)');
  horiz.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = horiz;
  g.fillRect(0, 0, 128, 256);

  g.globalCompositeOperation = 'destination-in';
  const vert = g.createLinearGradient(0, 0, 0, 256);
  vert.addColorStop(0, 'rgba(255,255,255,0)');
  vert.addColorStop(0.22, 'rgba(255,255,255,0.9)');
  vert.addColorStop(0.75, 'rgba(255,255,255,0.35)');
  vert.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = vert;
  g.fillRect(0, 0, 128, 256);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const _tmpColor = new THREE.Color();
const _sunVec = new THREE.Vector3();

export class AtmosphereRig {
  readonly skyMesh: THREE.Mesh;
  readonly hemi: THREE.HemisphereLight;
  readonly key: THREE.DirectionalLight;
  readonly rim: THREE.DirectionalLight;
  readonly fill: THREE.DirectionalLight;
  readonly godRaysGroup = new THREE.Group();
  readonly fog: THREE.FogExp2;

  private readonly skyMat: THREE.ShaderMaterial;
  private readonly rayMats: THREE.MeshBasicMaterial[] = [];
  private readonly isSoftwareGl: boolean;
  private currentNight = 0.58;
  private currentBloom = 0.36;
  private currentCover = 0.42;

  constructor(scene: THREE.Scene, isSoftwareGl: boolean) {
    this.isSoftwareGl = isSoftwareGl;
    const init = LOOK_PRESETS.goldenHour;

    const fbmOctaves = isSoftwareGl ? 2 : 4;
    // Procedural animated sky dome with drifting fBm clouds, sun Mie glow, stars & lightning flash
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTop: { value: new THREE.Color(init.skyTop) },
        uHorizon: { value: new THREE.Color(init.skyHorizon) },
        uHaze: { value: new THREE.Color(init.skyHaze) },
        uCloudLight: { value: new THREE.Color(init.cloudLight) },
        uCloudDark: { value: new THREE.Color(init.cloudDark) },
        uSunColor: { value: new THREE.Color(init.sunColor) },
        uSunDir: { value: new THREE.Vector3(...init.sunDir).normalize() },
        uCover: { value: init.cloudCover },
        uStars: { value: init.starStrength },
        uTime: { value: 0 },
        uFlash: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = position;
          vec4 mv = modelViewMatrix * vec4(position, 0.0);
          gl_Position = projectionMatrix * vec4(mv.xyz, 1.0);
          gl_Position.z = gl_Position.w * 0.9999;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vDir;
        uniform vec3 uTop, uHorizon, uHaze, uCloudLight, uCloudDark, uSunColor, uSunDir;
        uniform float uCover, uStars, uTime, uFlash;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }
        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }
        float fbm(vec2 p) {
          float a = 0.5;
          float s = 0.0;
          for (int i = 0; i < ${fbmOctaves}; i++) {
            s += a * noise(p);
            p = p * 2.04 + vec2(13.2, 7.7);
            a *= 0.5;
          }
          return s;
        }

        void main() {
          vec3 d = normalize(vDir);
          float h = max(d.y, 0.0);
          vec3 col = mix(uHorizon, uTop, pow(smoothstep(0.0, 0.72, h), 0.78));

          // Sun / moon disc and warm Mie atmospheric halo
          float sunDot = max(dot(d, normalize(uSunDir)), 0.0);
          float halo = pow(sunDot, 7.0) * 0.42 + pow(sunDot, 42.0) * 0.48;
          float disc = smoothstep(0.9985, 0.9994, sunDot);
          col += uSunColor * (halo + disc * 1.6) * smoothstep(-0.04, 0.06, d.y);

          // Twinkling procedural starfield at dusk/night
          if (uStars > 0.01 && d.y > 0.05) {
            vec2 sp = floor((d.xz / (d.y + 0.35)) * 170.0);
            float sh = hash(sp);
            if (sh > 0.992) {
              float tw = 0.65 + 0.35 * sin(uTime * 3.0 + sh * 900.0);
              col += vec3(0.92, 0.95, 1.0) * uStars * tw * smoothstep(0.05, 0.35, d.y);
            }
          }

          // Animated layered fBm clouds
          if (uCover > 0.01 && d.y > 0.01) {
            vec2 uv = d.xz / (d.y + 0.16) * 0.85 + vec2(uTime * 0.014, uTime * 0.006);
            float n = fbm(uv);
            float edge = 1.0 - clamp(uCover, 0.0, 0.92);
            float c = smoothstep(edge - 0.14, edge + 0.2, n) * smoothstep(0.01, 0.14, d.y);
            float lit = smoothstep(0.25, 0.85, fbm(uv * 1.9 + uSunDir.xz * 0.45));
            vec3 cCol = mix(uCloudDark, uCloudLight, lit);
            cCol += uSunColor * pow(sunDot, 6.0) * 0.35 * (1.0 - lit * 0.5);
            col = mix(col, cCol, c * 0.9);
          }

          // Horizon mist band
          col = mix(uHaze, col, smoothstep(0.0, 0.14, h));

          // Lightning illumination surge
          col += vec3(0.68, 0.8, 0.98) * uFlash * (0.45 + 0.55 * h);

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(280, 32, 18), this.skyMat);
    this.skyMesh.frustumCulled = false;
    this.skyMesh.renderOrder = -1000;
    scene.add(this.skyMesh);

    this.fog = new THREE.FogExp2(init.fogColor, init.fogDensity);
    scene.fog = this.fog;

    // 3-point + bounce dramatic lighting rig
    this.hemi = new THREE.HemisphereLight(init.hemiSky, init.hemiGround, init.hemiIntensity);
    scene.add(this.hemi);

    this.key = new THREE.DirectionalLight(init.keyColor, init.keyIntensity);
    this.key.position.set(init.sunDir[0] * 38, init.sunDir[1] * 38, init.sunDir[2] * 38);
    this.key.target.position.set(0, 2, 0);
    this.key.castShadow = !this.isSoftwareGl;
    this.key.shadow.mapSize.set(2048, 2048);
    const d = 24;
    this.key.shadow.camera.left = -d;
    this.key.shadow.camera.right = d;
    this.key.shadow.camera.top = d;
    this.key.shadow.camera.bottom = -d;
    this.key.shadow.camera.near = 2;
    this.key.shadow.camera.far = 96;
    this.key.shadow.bias = -0.0005;
    this.key.shadow.normalBias = 0.035;
    this.key.shadow.radius = 3;
    scene.add(this.key, this.key.target);

    // Crisp rim / backlight behind subject to carve hair & beveled edges from the scene
    this.rim = new THREE.DirectionalLight(init.rimColor, init.rimBaseIntensity);
    this.rim.position.set(-init.sunDir[0] * 20, 12, -16);
    this.rim.target.position.set(0, 3, 0);
    scene.add(this.rim, this.rim.target);

    // Subtle cool/warm opposite fill for sculptural volume
    this.fill = new THREE.DirectionalLight(init.fillColor, init.fillIntensity);
    this.fill.position.set(14, 7, 10);
    scene.add(this.fill);

    // Lightweight additive volumetric god-ray light shafts
    const rayTex = createGodRayTexture();
    const rayConfigs: [number, number, number, number, number][] = [
      [-6.8, 10.5, -5.8, 5.8, 28],
      [-0.8, 11.5, -7.8, 6.8, 30],
      [5.4, 11.0, -6.4, 5.4, 28],
      [11.2, 12.0, -10.5, 7.2, 30],
    ];
    for (const [x, y, z, w, h] of rayConfigs) {
      const mat = new THREE.MeshBasicMaterial({
        map: rayTex,
        color: init.godRayColor,
        transparent: true,
        opacity: init.godRayOpacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      this.rayMats.push(mat);
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      plane.position.set(x, y, z);
      plane.rotation.set(0.18, 0.25, -0.44);
      this.godRaysGroup.add(plane);
    }
    scene.add(this.godRaysGroup);
  }

  get nightFactor(): number {
    return this.currentNight;
  }

  get bloomStrength(): number {
    return this.currentBloom;
  }

  update(
    scene: THREE.Scene,
    dt: number,
    elapsed: number,
    opts: {
      lookId: LookId;
      sunAzimuthDeg: number;
      rimMultiplier: number;
      godRaysEnabled: boolean;
      fogBoost: number;
      cloudBoost: number;
      lightningFlash: number;
      forceSnap?: boolean;
    },
  ) {
    const target = LOOK_PRESETS[opts.lookId];
    // Snap look transitions when requested (e.g. offline frame 0) or on software WebGL
    const snap = Boolean(opts.forceSnap) || this.isSoftwareGl;
    const k = snap ? 1 : 1 - Math.exp(-3.4 * dt);
    const stepVal = (cur: number, tgt: number, rate: number) =>
      snap ? tgt : THREE.MathUtils.damp(cur, tgt, rate, dt);

    const lerpCol = (c: THREE.Color, hex: string) => {
      _tmpColor.set(hex);
      c.lerp(_tmpColor, k);
    };

    const u = this.skyMat.uniforms;
    lerpCol(u.uTop.value as THREE.Color, target.skyTop);
    lerpCol(u.uHorizon.value as THREE.Color, target.skyHorizon);
    lerpCol(u.uHaze.value as THREE.Color, target.skyHaze);
    lerpCol(u.uCloudLight.value as THREE.Color, target.cloudLight);
    lerpCol(u.uCloudDark.value as THREE.Color, target.cloudDark);
    lerpCol(u.uSunColor.value as THREE.Color, target.sunColor);

    this.currentCover = stepVal(this.currentCover, Math.min(0.92, target.cloudCover + opts.cloudBoost), 3);
    u.uCover.value = this.currentCover;
    u.uStars.value = stepVal(u.uStars.value as number, target.starStrength * (1 - opts.cloudBoost * 0.9), 3);
    u.uTime.value = elapsed;
    u.uFlash.value = opts.lightningFlash;

    // Rotate sun & key light smoothly by azimuth slider
    const az = THREE.MathUtils.degToRad(opts.sunAzimuthDeg);
    const sx = target.sunDir[0];
    const sy = target.sunDir[1];
    const sz = target.sunDir[2];
    const rx = sx * Math.cos(az) + sz * Math.sin(az);
    const rz = -sx * Math.sin(az) + sz * Math.cos(az);
    _sunVec.set(rx, sy, rz).normalize();
    (u.uSunDir.value as THREE.Vector3).lerp(_sunVec, snap ? 1 : Math.min(1, k * 1.4)).normalize();

    const curSun = u.uSunDir.value as THREE.Vector3;
    this.key.position.set(curSun.x * 38, Math.max(8, curSun.y * 38), curSun.z * 38);
    this.rim.position.set(-curSun.x * 20, 10.5, -Math.max(8, curSun.z * 18));

    lerpCol(this.fog.color, target.fogColor);
    this.fog.density = stepVal(this.fog.density, target.fogDensity + opts.fogBoost, 3);

    lerpCol(this.hemi.color, target.hemiSky);
    lerpCol(this.hemi.groundColor, target.hemiGround);
    this.hemi.intensity = stepVal(this.hemi.intensity, target.hemiIntensity + opts.lightningFlash * 1.8, 4);

    lerpCol(this.key.color, target.keyColor);
    this.key.intensity = stepVal(this.key.intensity, target.keyIntensity * (1 - opts.cloudBoost * 0.32) + opts.lightningFlash * 4.5, 5);

    lerpCol(this.rim.color, target.rimColor);
    this.rim.intensity = stepVal(this.rim.intensity, target.rimBaseIntensity * opts.rimMultiplier + opts.lightningFlash * 3.0, 4);

    lerpCol(this.fill.color, target.fillColor);
    this.fill.intensity = stepVal(this.fill.intensity, target.fillIntensity, 4);

    scene.environmentIntensity = stepVal(scene.environmentIntensity, target.envIntensity, 3);
    this.currentNight = stepVal(this.currentNight, target.nightFactor, 3);
    this.currentBloom = stepVal(this.currentBloom, target.bloomStrength, 3);

    // God rays follow key azimuth and shimmer gently
    this.godRaysGroup.visible = opts.godRaysEnabled && opts.cloudBoost < 0.38;
    if (this.godRaysGroup.visible) {
      this.godRaysGroup.rotation.y = stepVal(this.godRaysGroup.rotation.y, az * 0.45, 3);
      this.rayMats.forEach((m, i) => {
        lerpCol(m.color, target.godRayColor);
        const pulse = 0.8 + Math.sin(elapsed * 0.8 + i * 1.7) * 0.2;
        m.opacity = stepVal(m.opacity, target.godRayOpacity * 0.45 * pulse, 3);
      });
    }
  }
}
