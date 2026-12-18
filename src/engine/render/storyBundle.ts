import { strToU8, zipSync, type Zippable } from 'fflate';
import {
  formatTimecode,
  generateScriptText,
  generateSrt,
  getProjectDuration,
} from '../../projects/story';
import type { StoryProject, StoryRenderSettings } from '../../types/story';
import { getResolutionSpec } from '../../types/studio';

export function buildStoryFfmpegSh(project: StoryProject, settings: StoryRenderSettings): string {
  const out = `${project.slug}-${settings.fps}fps.mp4`;
  return [
    '#!/usr/bin/env bash',
    'set -euo pipefail',
    `FPS="${settings.fps}"`,
    'IN_DIR="${1:-frames}"',
    `OUT_FILE="\${2:-${out}}"`,
    '',
    '# 1) Video only (subtitles are burned into frames when burnSubtitles=true)',
    'ffmpeg -y -framerate "$FPS" -i "$IN_DIR/frame_%04d.png" \\',
    '  -c:v libx264 -preset slow -crf 16 -pix_fmt yuv420p -movflags +faststart \\',
    '  "$OUT_FILE"',
    '',
    '# 2) Example muxing your own narrator voice-over / SFX:',
    '# ffmpeg -y -i "$OUT_FILE" -i narration-and-sfx.mp3 -c:v copy -c:a aac -b:a 192k -shortest "${OUT_FILE%.mp4}-audio.mp4"',
    '',
    '# 3) Example embedding optional soft subtitles from narration.srt:',
    '# ffmpeg -y -i "$OUT_FILE" -i narration.srt -c copy -c:s mov_text "${OUT_FILE%.mp4}-sub.mp4"',
    'echo "Done: $OUT_FILE"',
    '',
  ].join('\n');
}

export function buildStoryFfmpegBat(project: StoryProject, settings: StoryRenderSettings): string {
  const out = `${project.slug}-${settings.fps}fps.mp4`;
  return [
    '@echo off',
    'setlocal',
    `set FPS=${settings.fps}`,
    'set IN_DIR=%~1',
    'if "%IN_DIR%"=="" set IN_DIR=frames',
    `set OUT_FILE=%~2`,
    `if "%OUT_FILE%"=="" set OUT_FILE=${out}`,
    '',
    'ffmpeg -y -framerate %FPS% -i "%IN_DIR%\\frame_%%04d.png" -c:v libx264 -preset slow -crf 16 -pix_fmt yuv420p -movflags +faststart "%OUT_FILE%"',
    'if errorlevel 1 exit /b 1',
    'echo Done: %OUT_FILE%',
    'echo.',
    'echo Tip: To mux your own narrator voice-over/SFX:',
    'echo   ffmpeg -y -i "%OUT_FILE%" -i narration.mp3 -c:v copy -c:a aac -b:a 192k -shortest "result-with-audio.mp4"',
    '',
  ].join('\r\n');
}

export function buildStoryRenderScript(): string {
  return `#!/usr/bin/env node
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';

function parseArgs(argv) {
  const args = {
    url: 'http://localhost:4173',
    out: 'frames',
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
    child.on('close', (code) => (code === 0 ? resolve(outFile) : reject(new Error('ffmpeg exit code ' + code))));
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
    // Use default settings when project.json is absent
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
    await page.route(/fonts\\.(googleapis|gstatic)\\.com/, (route) =>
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
      process.stdout.write('\\rRendering ' + done + '/' + total + ' (' + fileName + ') - ETA ~' + eta + 's   ');
    }

    process.stdout.write('\\n');
    await page.evaluate(() => window.__BLOCK3D_RENDER__.endStory());
    console.log('Frames saved to: ' + path.resolve(args.out));
  } finally {
    await browser.close();
  }

  if (args.mp4) {
    const outFile = cfg.slug + '-' + fps + 'fps.mp4';
    await runFfmpeg(args.out, fps, outFile);
    console.log('Combined video saved to: ' + path.resolve(outFile));
  }
}

main().catch((err) => {
  console.error('Project render failed:', err);
  process.exit(1);
});
`;
}

export function buildStoryReadme(project: StoryProject, settings: StoryRenderSettings): string {
  const spec = getResolutionSpec(settings.resolution);
  const duration = getProjectDuration(project);
  const totalFrames = Math.max(1, Math.round(duration * settings.fps));
  return [
    `PROJECT RENDER PACKAGE — ${project.title.toUpperCase()}`,
    `Duration: ${formatTimecode(duration)} (${project.shots.length} shots) · ${spec.width}x${spec.height} @ ${settings.fps} FPS (${totalFrames} frames)`,
    '',
    'ARCHIVE CONTENTS:',
    '- project.json        : Full 12-shot timeline, characters, cameras, weather, and narration.',
    '- narration.srt       : Timed narrator subtitles (ready for video editors / YouTube).',
    '- narrator-script.txt : Full narrator monologue script & visual notes for voice recording.',
    '- render-project.mjs  : Deterministic offline render script (Playwright + Chromium).',
    '- mux-ffmpeg.sh       : FFmpeg commands (macOS / Linux) to combine PNGs into MP4.',
    '- mux-ffmpeg.bat      : FFmpeg commands (Windows) to combine PNGs into MP4.',
    '',
    'OFFLINE RENDER (FULL QUALITY):',
    '1. In the Block3D Studio project folder, start the local server:',
    '     npm run build && npx vite preview --port 4173',
    '2. Install Playwright once (if not already installed):',
    '     npm i -D playwright && npx playwright install chromium',
    '3. Run the project render from the folder where this archive was extracted:',
    '     node render-project.mjs --url http://localhost:4173 --mp4',
    '   (Add --no-subtitles to attach narration.srt separately.)',
    '4. Mux the resulting MP4 with your narrator voice-over & SFX using the commands in mux-ffmpeg.',
    '',
  ].join('\n');
}

export function buildStoryCliBundleZip(
  project: StoryProject,
  settings: StoryRenderSettings,
): Uint8Array {
  const spec = getResolutionSpec(settings.resolution);
  const duration = getProjectDuration(project);
  const totalFrames = Math.max(1, Math.round(duration * settings.fps));

  const payload = {
    schema: 'block3d.story.v1',
    exportedAt: new Date().toISOString(),
    render: {
      width: spec.width,
      height: spec.height,
      fps: settings.fps,
      duration,
      totalFrames,
      burnSubtitles: settings.burnSubtitles,
      letterbox: settings.letterbox,
      quality: settings.quality,
    },
    project,
  };

  const files: Zippable = {
    'project.json': [strToU8(`${JSON.stringify(payload, null, 2)}\n`), { level: 6 }],
    'narration.srt': [strToU8(generateSrt(project)), { level: 6 }],
    'narrator-script.txt': [strToU8(generateScriptText(project)), { level: 6 }],
    'render-project.mjs': [strToU8(buildStoryRenderScript()), { level: 6 }],
    'mux-ffmpeg.sh': [strToU8(buildStoryFfmpegSh(project, settings)), { level: 6 }],
    'mux-ffmpeg.bat': [strToU8(buildStoryFfmpegBat(project, settings)), { level: 6 }],
    'RENDER-README.txt': [strToU8(buildStoryReadme(project, settings)), { level: 6 }],
  };

  return zipSync(files, { level: 6 });
}
