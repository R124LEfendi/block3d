import { strToU8, zipSync, type Zippable } from 'fflate';
import type { OfflineRenderSettings, StudioState } from '../../types/studio';
import { getResolutionSpec } from '../../types/studio';
import type { CameraPoseState } from '../StudioEngine';

export interface SceneExportPayload {
  version: number;
  cast: {
    hero: {
      skin: string;
      hair: { style: StudioState['hairStyle']; color: string };
      expression: StudioState['expression'];
      outfit: {
        id: StudioState['outfit'];
        primary: string;
        accent: string;
        legs: string;
        accessories: StudioState['accessories'];
      };
    };
  };
  scene: {
    set: StudioState['setId'];
    featuredBuilding: StudioState['featuredBuilding'];
    look: StudioState['look'];
    sunAzimuth: number;
    rimIntensity: number;
    exposure: number;
    godRays: boolean;
    weather: {
      mode: StudioState['weather'];
      intensity: number;
      windSpeed: number;
    };
    clip: StudioState['clip'];
    playing: boolean;
    animSpeed: number;
  };
  camera?: CameraPoseState;
  render?: {
    format: OfflineRenderSettings['format'];
    resolution: OfflineRenderSettings['resolution'];
    width: number;
    height: number;
    fps: OfflineRenderSettings['fps'];
    duration: number;
    totalFrames: number;
    cameraMove: OfflineRenderSettings['cameraMove'];
    quality: OfflineRenderSettings['quality'];
    background: OfflineRenderSettings['background'];
    seed: number;
  };
  studioState: Omit<StudioState, 'audioEnabled'>;
}

export function getTotalFrames(settings: OfflineRenderSettings): number {
  if (settings.format === 'png') return 1;
  return Math.max(1, Math.round(settings.duration * settings.fps));
}

export function buildSceneExportPayload(
  state: StudioState,
  camera?: CameraPoseState,
  renderSettings?: OfflineRenderSettings,
): SceneExportPayload {
  const { audioEnabled: _ignored, ...restState } = state;
  void _ignored;

  const payload: SceneExportPayload = {
    version: 2,
    cast: {
      hero: {
        skin: state.skin,
        hair: { style: state.hairStyle, color: state.hairColor },
        expression: state.expression,
        outfit: {
          id: state.outfit,
          primary: state.outfitPrimary,
          accent: state.outfitAccent,
          legs: state.outfitPants,
          accessories: { ...state.accessories },
        },
      },
    },
    scene: {
      set: state.setId,
      featuredBuilding: state.featuredBuilding,
      look: state.look,
      sunAzimuth: state.sunAzimuth,
      rimIntensity: state.rimIntensity,
      exposure: state.exposure,
      godRays: state.godRays,
      weather: {
        mode: state.weather,
        intensity: state.weatherIntensity,
        windSpeed: state.windSpeed,
      },
      clip: state.clip,
      playing: state.playing,
      animSpeed: state.animSpeed,
    },
    studioState: {
      ...restState,
      accessories: { ...state.accessories },
    },
  };

  if (camera) {
    payload.camera = {
      position: [...camera.position],
      target: [...camera.target],
      fov: camera.fov,
    };
  }

  if (renderSettings) {
    const spec = getResolutionSpec(renderSettings.resolution);
    payload.render = {
      format: renderSettings.format,
      resolution: renderSettings.resolution,
      width: spec.width,
      height: spec.height,
      fps: renderSettings.fps,
      duration: renderSettings.duration,
      totalFrames: getTotalFrames(renderSettings),
      cameraMove: renderSettings.cameraMove,
      quality: renderSettings.quality,
      background: renderSettings.background,
      seed: renderSettings.seed,
    };
  }

  return payload;
}

export function generateFfmpegCommands(settings: OfflineRenderSettings): { sh: string; bat: string } {
  const fps = settings.fps;
  const transparent = settings.background === 'transparent';

  if (transparent) {
    const sh = [
      '#!/usr/bin/env bash',
      'set -euo pipefail',
      '',
      '# Menggabungkan urutan PNG transparan menjadi video WebM VP9 (kanal alpha)',
      `ffmpeg -y -framerate ${fps} -i frames/frame_%04d.png \\`,
      '  -c:v libvpx-vp9 -pix_fmt yuva420p -b:v 0 -crf 18 -auto-alt-ref 0 \\',
      '  block3d-render-alpha.webm',
      '',
      '# Opsional: untuk Apple ProRes 4444 (editing Premiere/DaVinci/Final Cut):',
      `# ffmpeg -y -framerate ${fps} -i frames/frame_%04d.png -c:v prores_ks -profile:v 4444 -pix_fmt yuva444p10le block3d-render-alpha.mov`,
      'echo "Selesai: block3d-render-alpha.webm"',
      '',
    ].join('\n');

    const bat = [
      '@echo off',
      'rem Menggabungkan urutan PNG transparan menjadi video WebM VP9 (kanal alpha)',
      `ffmpeg -y -framerate ${fps} -i frames\\frame_%%04d.png -c:v libvpx-vp9 -pix_fmt yuva420p -b:v 0 -crf 18 -auto-alt-ref 0 block3d-render-alpha.webm`,
      'echo Selesai: block3d-render-alpha.webm',
      '',
    ].join('\r\n');

    return { sh, bat };
  }

  const sh = [
    '#!/usr/bin/env bash',
    'set -euo pipefail',
    '',
    '# Menggabungkan urutan PNG menjadi video MP4 H.264 berkualitas tinggi',
    `ffmpeg -y -framerate ${fps} -i frames/frame_%04d.png \\`,
    '  -c:v libx264 -preset slow -crf 16 -pix_fmt yuv420p -movflags +faststart \\',
    '  block3d-render.mp4',
    '',
    'echo "Selesai: block3d-render.mp4"',
    '',
  ].join('\n');

  const bat = [
    '@echo off',
    'rem Menggabungkan urutan PNG menjadi video MP4 H.264 berkualitas tinggi',
    `ffmpeg -y -framerate ${fps} -i frames\\frame_%%04d.png -c:v libx264 -preset slow -crf 16 -pix_fmt yuv420p -movflags +faststart block3d-render.mp4`,
    'echo Selesai: block3d-render.mp4',
    '',
  ].join('\r\n');

  return { sh, bat };
}

export function generateReadmeText(settings: OfflineRenderSettings): string {
  const spec = getResolutionSpec(settings.resolution);
  const totalFrames = getTotalFrames(settings);
  const transparent = settings.background === 'transparent';
  const isCli = settings.format === 'cliBundle';

  const lines = [
    'Block3D Studio - Panduan Render Offline',
    '=======================================',
    '',
    `Resolusi : ${spec.width}x${spec.height} (${spec.aspectLabel})`,
    `Frame    : ${totalFrames} frame (${settings.fps} FPS, ${settings.duration.toFixed(1)} detik)`,
    `Latar    : ${transparent ? 'Transparan (kanal alpha)' : 'Adegan penuh'}`,
    `Kamera   : ${settings.cameraMove}`,
    `Kualitas : ${settings.quality === 'high' ? 'Tinggi (bayangan aktif)' : 'Standar'}`,
    `Seed     : ${settings.seed}`,
    '',
  ];

  if (isCli) {
    lines.push(
      '1. Render frame tanpa batas lewat Node.js + Playwright',
      '------------------------------------------------------',
      'Pastikan Node.js 18+ dan paket playwright sudah terpasang:',
      '  npm install playwright',
      '  npx playwright install chromium',
      '',
      'Jalankan Block3D Studio secara lokal (mis. npm run build && npm run preview),',
      'lalu jalankan perintah berikut dari folder tempat paket ini diekstrak:',
      '  node render-offline.mjs --scene scene.json --url http://localhost:4173 --out frames',
      '',
      'Opsi tambahan:',
      '  --mp4        Otomatis menggabungkan hasil ke MP4/WebM menggunakan FFmpeg',
      '  --frames 120 Menimpa jumlah total frame dari scene.json',
      '  --fps 30     Menimpa FPS dari scene.json',
      '  --width 1920 Menimpa lebar output (px)',
      '  --height 1080 Menimpa tinggi output (px)',
      '  --start 0    Menentukan indeks frame awal (0-based)',
      '',
    );
  }

  lines.push(
    `${isCli ? '2' : '1'}. Menggabungkan frame PNG dengan FFmpeg`,
    '-----------------------------------------',
    'Linux / macOS:',
    '  chmod +x gabung-ffmpeg.sh && ./gabung-ffmpeg.sh',
    '',
    'Windows (Command Prompt):',
    '  gabung-ffmpeg.bat',
    '',
    transparent
      ? 'Output default berupa WebM VP9 (yuva420p) agar latar transparan tetap terjaga.'
      : 'Output default berupa MP4 H.264 (yuv420p, CRF 16) yang kompatibel di semua pemutar.',
    '',
  );

  return lines.join('\n');
}

export function generateCliScriptSource(): string {
  return `#!/usr/bin/env node
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';

function parseArgs(argv) {
  const args = {
    scene: 'scene.json',
    url: 'http://localhost:4173',
    out: 'frames',
    mp4: false,
    frames: null,
    fps: null,
    width: null,
    height: null,
    start: 0,
  };
  for (let i = 0; i < argv.length; i++) {
    const key = argv[i];
    const next = argv[i + 1];
    if (key === '--scene' && next) { args.scene = next; i++; }
    else if (key === '--url' && next) { args.url = next; i++; }
    else if (key === '--out' && next) { args.out = next; i++; }
    else if (key === '--frames' && next) { args.frames = Math.max(1, Number(next)); i++; }
    else if (key === '--fps' && next) { args.fps = Math.max(1, Number(next)); i++; }
    else if (key === '--width' && next) { args.width = Math.max(64, Number(next)); i++; }
    else if (key === '--height' && next) { args.height = Math.max(64, Number(next)); i++; }
    else if (key === '--start' && next) { args.start = Math.max(0, Number(next)); i++; }
    else if (key === '--mp4') { args.mp4 = true; }
  }
  return args;
}

async function loadChromium() {
  try {
    const pw = await import('playwright');
    return pw.chromium;
  } catch {
    const pw = await import('playwright-core');
    return pw.chromium;
  }
}

function runFfmpeg(outDir, fps, transparent) {
  return new Promise((resolve, reject) => {
    const input = path.join(outDir, 'frame_%04d.png');
    const output = transparent ? 'block3d-render-alpha.webm' : 'block3d-render.mp4';
    const ffArgs = transparent
      ? ['-y', '-framerate', String(fps), '-i', input, '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-b:v', '0', '-crf', '18', '-auto-alt-ref', '0', output]
      : ['-y', '-framerate', String(fps), '-i', input, '-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', output];
    const child = spawn('ffmpeg', ffArgs, { stdio: 'inherit' });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) resolve(output);
      else reject(new Error('ffmpeg keluar dengan kode ' + code));
    });
  });
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const raw = await fs.readFile(args.scene, 'utf8');
  const payload = JSON.parse(raw);

  const renderCfg = payload.render ?? {};
  const width = args.width ?? renderCfg.width ?? 1920;
  const height = args.height ?? renderCfg.height ?? 1080;
  const fps = args.fps ?? renderCfg.fps ?? 30;
  const totalFrames = args.frames ?? renderCfg.totalFrames ?? Math.max(1, Math.round((renderCfg.duration ?? 3) * fps));
  const cameraMove = renderCfg.cameraMove ?? 'static';
  const quality = renderCfg.quality ?? 'high';
  const transparent = renderCfg.background === 'transparent';
  const seed = Number.isFinite(renderCfg.seed) ? renderCfg.seed : 42;

  await fs.mkdir(args.out, { recursive: true });

  const targetUrl = new URL(args.url);
  targetUrl.searchParams.set('renderMode', '1');

  const chromium = await loadChromium();
  const browser = await chromium.launch({
    headless: true,
    args: ['--use-gl=angle', '--enable-webgl', '--ignore-gpu-blocklist'],
  });

  try {
    const page = await browser.newPage({
      viewport: { width: Math.min(width, 1920), height: Math.min(height, 1080) },
      deviceScaleFactor: 1,
    });
    await page.route(/fonts\\.(googleapis|gstatic)\\.com/, (route) =>
      route.fulfill({ status: 200, contentType: 'text/css', body: '' }),
    );
    await page.goto(targetUrl.toString(), { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => Boolean(window.__BLOCK3D_RENDER__), { timeout: 30000 });

    if (payload.studioState) {
      await page.evaluate((st) => window.__BLOCK3D_RENDER__.setState(st), payload.studioState);
    }
    if (payload.camera) {
      await page.evaluate((cam) => window.__BLOCK3D_RENDER__.setCamera(cam), payload.camera);
    }

    await page.evaluate(
      (opts) => window.__BLOCK3D_RENDER__.begin(opts),
      { width, height, fps, totalFrames, cameraMove, quality, transparent, seed },
    );

    const startedAt = Date.now();
    for (let i = args.start; i < totalFrames; i++) {
      const dataUrl = await page.evaluate((idx) => {
        window.__BLOCK3D_RENDER__.renderFrame(idx);
        return window.__BLOCK3D_RENDER__.captureDataUrl();
      }, i);
      const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
      const fileName = 'frame_' + String(i + 1).padStart(4, '0') + '.png';
      await fs.writeFile(path.join(args.out, fileName), Buffer.from(base64, 'base64'));

      const done = i - args.start + 1;
      const total = totalFrames - args.start;
      const elapsedSec = (Date.now() - startedAt) / 1000;
      const eta = done > 0 ? Math.max(0, Math.round((elapsedSec / done) * (total - done))) : 0;
      process.stdout.write('\\rMerender ' + done + '/' + total + ' (' + fileName + ') - sisa ~' + eta + ' dtk   ');
    }

    process.stdout.write('\\n');
    await page.evaluate(() => window.__BLOCK3D_RENDER__.end());
    console.log('Selesai menyimpan frame ke: ' + path.resolve(args.out));
  } finally {
    await browser.close();
  }

  if (args.mp4) {
    const outFile = await runFfmpeg(args.out, fps, transparent);
    console.log('Video gabungan tersimpan di: ' + path.resolve(outFile));
  }
}

main().catch((err) => {
  console.error('Render offline gagal:', err);
  process.exit(1);
});
`;
}

export function buildCliBundleZip(
  state: StudioState,
  camera: CameraPoseState | undefined,
  settings: OfflineRenderSettings,
): Uint8Array {
  const payload = buildSceneExportPayload(state, camera, settings);
  const ffmpeg = generateFfmpegCommands(settings);
  const files: Zippable = {
    'scene.json': [strToU8(JSON.stringify(payload, null, 2)), { level: 6 }],
    'render-offline.mjs': [strToU8(generateCliScriptSource()), { level: 6 }],
    'gabung-ffmpeg.sh': [strToU8(ffmpeg.sh), { level: 6 }],
    'gabung-ffmpeg.bat': [strToU8(ffmpeg.bat), { level: 6 }],
    'CARA-RENDER.txt': [strToU8(generateReadmeText(settings)), { level: 6 }],
  };
  return zipSync(files);
}

export function buildPngSequenceZip(
  frames: { name: string; data: Uint8Array }[],
  state: StudioState,
  camera: CameraPoseState | undefined,
  settings: OfflineRenderSettings,
): Uint8Array {
  const payload = buildSceneExportPayload(state, camera, settings);
  const ffmpeg = generateFfmpegCommands(settings);
  const frameFolder: Zippable = {};
  for (const frame of frames) {
    // PNG is already compressed; store at level 0 for fast packing and lower RAM usage
    frameFolder[frame.name] = [frame.data, { level: 0 }];
  }
  const files: Zippable = {
    frames: frameFolder,
    'scene.json': [strToU8(JSON.stringify(payload, null, 2)), { level: 6 }],
    'gabung-ffmpeg.sh': [strToU8(ffmpeg.sh), { level: 6 }],
    'gabung-ffmpeg.bat': [strToU8(ffmpeg.bat), { level: 6 }],
    'CARA-RENDER.txt': [strToU8(generateReadmeText(settings)), { level: 6 }],
  };
  return zipSync(files);
}
