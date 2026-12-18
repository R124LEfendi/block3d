#!/usr/bin/env node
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
    await page.route(/fonts\.(googleapis|gstatic)\.com/, (route) =>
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
      process.stdout.write('\rMerender ' + done + '/' + total + ' (' + fileName + ') - sisa ~' + eta + ' dtk   ');
    }

    process.stdout.write('\n');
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
