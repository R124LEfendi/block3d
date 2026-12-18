#!/usr/bin/env node
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';

function parseArgs(argv) {
  const args = {
    url: 'http://localhost:4173',
    out: 'frames-proyek',
    project: 'project.json',
    width: null,
    height: null,
    fps: null,
    burnSubtitles: null,
    letterbox: null,
    quality: null,
    start: 0,
    frames: null,
    mp4: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    const v = argv[i + 1];
    if (k === '--url' && v) { args.url = v; i++; }
    else if (k === '--out' && v) { args.out = v; i++; }
    else if (k === '--project' && v) { args.project = v; i++; }
    else if (k === '--width' && v) { args.width = Math.max(64, Number(v)); i++; }
    else if (k === '--height' && v) { args.height = Math.max(64, Number(v)); i++; }
    else if (k === '--fps' && v) { args.fps = Math.max(1, Number(v)); i++; }
    else if (k === '--quality' && v) { args.quality = v === 'standard' ? 'standard' : 'high'; i++; }
    else if (k === '--start' && v) { args.start = Math.max(0, Number(v)); i++; }
    else if (k === '--frames' && v) { args.frames = Math.max(1, Number(v)); i++; }
    else if (k === '--no-subtitles') { args.burnSubtitles = false; }
    else if (k === '--no-letterbox') { args.letterbox = false; }
    else if (k === '--mp4') { args.mp4 = true; }
  }
  return args;
}

async function loadChromium() {
  try {
    return (await import('playwright')).chromium;
  } catch {
    return (await import('playwright-core')).chromium;
  }
}

function runFfmpeg(outDir, fps, outFile) {
  return new Promise((resolve, reject) => {
    const ffArgs = [
      '-y', '-framerate', String(fps),
      '-i', path.join(outDir, 'frame_%04d.png'),
      '-c:v', 'libx264', '-preset', 'slow', '-crf', '16',
      '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
      outFile,
    ];
    const child = spawn('ffmpeg', ffArgs, { stdio: 'inherit' });
    child.on('error', reject);
    child.on('close', (code) => (code === 0 ? resolve(outFile) : reject(new Error('ffmpeg kode ' + code))));
  });
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  let cfg = { width: 1280, height: 720, fps: 24, burnSubtitles: true, letterbox: true, quality: 'high', slug: 'studio-render' };
  try {
    const raw = JSON.parse(await fs.readFile(args.project, 'utf8'));
    if (raw.render) cfg = { ...cfg, ...raw.render };
    if (raw.project?.slug) cfg.slug = raw.project.slug;
  } catch {
    // Use defaults when project.json is not provided
  }

  const width = args.width ?? cfg.width;
  const height = args.height ?? cfg.height;
  const fps = args.fps ?? cfg.fps;
  const burnSubtitles = args.burnSubtitles ?? cfg.burnSubtitles;
  const letterbox = args.letterbox ?? cfg.letterbox;
  const quality = args.quality ?? cfg.quality;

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
    await page.waitForFunction(() => Boolean(window.__BLOCK3D_RENDER__?.getStoryMeta), { timeout: 30000 });

    const meta = await page.evaluate(() => window.__BLOCK3D_RENDER__.getStoryMeta());
    const fullFrames = Math.max(1, Math.round(meta.duration * fps));
    const endFrame = args.frames ? Math.min(fullFrames, args.start + args.frames) : fullFrames;
    const total = endFrame - args.start;

    await page.evaluate(
      (opts) => window.__BLOCK3D_RENDER__.beginStory(opts),
      { width, height, fps, totalFrames: fullFrames, quality },
    );

    const startedAt = Date.now();
    for (let i = args.start; i < endFrame; i++) {
      const tSec = i / fps;
      const dataUrl = await page.evaluate(
        (p) => window.__BLOCK3D_RENDER__.renderStoryFrame(p.tSec, p.opts),
        { tSec, opts: { burnSubtitles, letterbox, dt: 1 / fps, forceCut: i === args.start } },
      );
      const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
      const fileName = 'frame_' + String(i + 1).padStart(4, '0') + '.png';
      await fs.writeFile(path.join(args.out, fileName), Buffer.from(base64, 'base64'));

      const done = i - args.start + 1;
      const elapsedSec = (Date.now() - startedAt) / 1000;
      const eta = done > 0 ? Math.max(0, Math.round((elapsedSec / done) * (total - done))) : 0;
      process.stdout.write('\rMerender ' + done + '/' + total + ' (' + fileName + ') - sisa ~' + eta + ' dtk   ');
    }

    process.stdout.write('\n');
    await page.evaluate(() => window.__BLOCK3D_RENDER__.endStory());
    console.log('Selesai menyimpan frame ke: ' + path.resolve(args.out));
  } finally {
    await browser.close();
  }

  if (args.mp4) {
    const outFile = `${cfg.slug}-${fps}fps.mp4`;
    await runFfmpeg(args.out, fps, outFile);
    console.log('Video gabungan tersimpan di: ' + path.resolve(outFile));
  }
}

main().catch((err) => {
  console.error('Render proyek gagal:', err);
  process.exit(1);
});
