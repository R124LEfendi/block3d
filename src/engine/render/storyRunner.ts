import { ArrayBufferTarget as Mp4ArrayBufferTarget, Muxer as Mp4Muxer } from 'mp4-muxer';
import { ArrayBufferTarget as WebmArrayBufferTarget, Muxer as WebmMuxer } from 'webm-muxer';
import { getProjectDuration, sampleStoryFrame } from '../../projects/story';
import type { StoryProject, StoryRenderSettings } from '../../types/story';
import {
  getResolutionSpec,
  type OfflineRenderProgress,
  type OfflineRenderResult,
  type VideoCodecSupport,
} from '../../types/studio';
import type { StudioEngine } from '../StudioEngine';
import { drawCinemaOverlay2D } from './cinemaOverlay';
import {
  computeBitrate,
  estimateEtaSeconds,
  formatBytes,
  recordDuration,
  resolveVideoCodec,
  throwIfAborted,
  yieldMainThread,
} from './offlineRunner';
import { buildStoryCliBundleZip } from './storyBundle';

export function getStoryTotalFrames(project: StoryProject, settings: StoryRenderSettings): number {
  return Math.max(1, Math.round(getProjectDuration(project) * settings.fps));
}

export function validateStoryRenderSettings(
  settings: StoryRenderSettings,
  codecSupport: VideoCodecSupport,
): string | null {
  if (settings.format === 'mp4' && codecSupport.checked && !codecSupport.mp4) {
    return 'This browser does not support the MP4 encoder; use WebM or CLI Bundle.';
  }
  if (settings.format === 'webm' && codecSupport.checked && !codecSupport.webm) {
    return 'This browser does not support the WebM encoder; use CLI Bundle.';
  }
  return null;
}

export async function runStoryOfflineRender(
  engine: StudioEngine,
  project: StoryProject,
  settings: StoryRenderSettings,
  onProgress: (progress: OfflineRenderProgress) => void,
  signal: AbortSignal,
): Promise<OfflineRenderResult> {
  const spec = getResolutionSpec(settings.resolution);
  const totalFrames = getStoryTotalFrames(project, settings);
  const baseName = `${project.slug}-${spec.width}x${spec.height}-${settings.fps}fps`;
  const yieldMs = engine.isSoftwareGl ? 16 : 0;

  // 1. Instant headless CLI bundle (project.json + SRT + script + Playwright + FFmpeg)
  if (settings.format === 'cliBundle') {
    onProgress({
      phase: 'package',
      label: 'Preparing CLI project bundle',
      frame: 0,
      totalFrames: 1,
      ratio: 0.5,
      etaSeconds: null,
    });
    await yieldMainThread(0);
    throwIfAborted(signal);

    const zipBytes = buildStoryCliBundleZip(project, settings);
    const blob = new Blob([zipBytes.slice()], { type: 'application/zip' });
    const url = URL.createObjectURL(blob);
    return {
      url,
      filename: `${project.slug}-cli.zip`,
      sizeBytes: blob.size,
      summary: `CLI project bundle ready (${formatBytes(blob.size)})`,
    };
  }

  // 2. Full-film deterministic MP4 / WebM via WebCodecs + shared 2D cinema compositor
  const isMp4 = settings.format === 'mp4';
  const bitrate = computeBitrate(spec.width, spec.height, settings.fps, settings.quality === 'high');
  const resolved = await resolveVideoCodec(settings.format, spec.width, spec.height, settings.fps, bitrate);
  if (!resolved) {
    throw new Error(
      `Encoder ${isMp4 ? 'MP4' : 'WebM'} is not available at ${spec.width}×${spec.height}. Try 720p, ${
        isMp4 ? 'WebM video' : 'CLI Bundle'
      }, or CLI Bundle.`,
    );
  }

  onProgress({
    phase: 'prepare',
    label: `Preparing ${isMp4 ? 'MP4' : 'WebM'} encoder`,
    frame: 0,
    totalFrames,
    ratio: 0,
    etaSeconds: null,
  });
  await yieldMainThread(yieldMs);
  throwIfAborted(signal);

  const mp4Target = isMp4 ? new Mp4ArrayBufferTarget() : null;
  const mp4Muxer =
    isMp4 && mp4Target
      ? new Mp4Muxer({
          target: mp4Target,
          video: {
            codec: 'avc',
            width: spec.width,
            height: spec.height,
            frameRate: settings.fps,
          },
          fastStart: 'in-memory',
        })
      : null;

  const webmTarget = !isMp4 ? new WebmArrayBufferTarget() : null;
  const webmMuxer =
    !isMp4 && webmTarget
      ? new WebmMuxer({
          target: webmTarget,
          video: {
            codec: resolved.muxerCodec,
            width: spec.width,
            height: spec.height,
            frameRate: settings.fps,
          },
        })
      : null;

  let encoderError: Error | null = null;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => {
      if (mp4Muxer) mp4Muxer.addVideoChunk(chunk, meta);
      else if (webmMuxer) webmMuxer.addVideoChunk(chunk, meta);
    },
    error: (err) => {
      encoderError = err instanceof Error ? err : new Error(String(err));
    },
  });
  encoder.configure(resolved.config);

  const compCanvas = document.createElement('canvas');
  compCanvas.width = spec.width;
  compCanvas.height = spec.height;
  const compCtx = compCanvas.getContext('2d');
  if (!compCtx) {
    encoder.close();
    throw new Error('Failed to create 2D compositor canvas for subtitle rendering.');
  }

  const glCanvas = engine.getCanvas();
  const dt = 1 / settings.fps;
  const frameDurationUs = Math.round(1_000_000 / settings.fps);
  const keyFrameInterval = Math.max(1, settings.fps * 2);
  const recentMs: number[] = [];

  engine.beginOfflineRender({
    width: spec.width,
    height: spec.height,
    fps: settings.fps,
    totalFrames,
    cameraMove: 'static',
    quality: settings.quality,
    transparent: false,
    seed: project.shots[0]?.seed ?? 42,
    skipReset: true,
  });

  let closed = false;
  let prevShotId = '';
  try {
    onProgress({
      phase: 'render',
      label: `Rendering ${isMp4 ? 'MP4' : 'WebM'} film`,
      frame: 0,
      totalFrames,
      ratio: 0.005,
      etaSeconds: null,
    });
    await yieldMainThread(yieldMs);

    for (let i = 0; i < totalFrames; i++) {
      throwIfAborted(signal);
      if (encoderError) throw encoderError;

      while (encoder.encodeQueueSize > 8 && !signal.aborted && !encoderError) {
        await yieldMainThread(8);
      }
      throwIfAborted(signal);
      if (encoderError) throw encoderError;

      const t0 = performance.now();
      const sample = sampleStoryFrame(project, i / settings.fps);
      const isCut = sample.shot.id !== prevShotId;
      prevShotId = sample.shot.id;

      engine.renderOfflineStoryFrame(sample, isCut, dt);
      drawCinemaOverlay2D(compCtx, glCanvas, spec.width, spec.height, sample, {
        burnSubtitles: settings.burnSubtitles,
        letterbox: settings.letterbox,
      });

      const timestamp = Math.round((i * 1_000_000) / settings.fps);
      const vf = new VideoFrame(compCanvas, { timestamp, duration: frameDurationUs });
      try {
        encoder.encode(vf, { keyFrame: isCut || i % keyFrameInterval === 0 });
      } finally {
        vf.close();
      }
      recordDuration(recentMs, performance.now() - t0);

      const done = i + 1;
      onProgress({
        phase: 'render',
        label: `Shot ${String(sample.shot.index).padStart(2, '0')}/${project.shots.length} · ${sample.shot.shortTitle}`,
        frame: done,
        totalFrames,
        ratio: (done / totalFrames) * 0.94,
        etaSeconds: estimateEtaSeconds(recentMs, totalFrames - done, 500),
      });
      await yieldMainThread(yieldMs);
    }

    throwIfAborted(signal);
    if (encoderError) throw encoderError;

    onProgress({
      phase: 'encode',
      label: `Finalizing ${isMp4 ? 'MP4' : 'WebM'} file`,
      frame: totalFrames,
      totalFrames,
      ratio: 0.97,
      etaSeconds: 1,
    });
    await encoder.flush();
    encoder.close();
    closed = true;
    if (encoderError) throw encoderError;
  } finally {
    if (!closed && encoder.state !== 'closed') {
      try {
        encoder.close();
      } catch {
        // Ignore double-close on abort
      }
    }
    engine.endOfflineRender();
  }

  if (mp4Muxer && mp4Target) {
    mp4Muxer.finalize();
    const blob = new Blob([mp4Target.buffer], { type: 'video/mp4' });
    return {
      url: URL.createObjectURL(blob),
      filename: `${baseName}.mp4`,
      sizeBytes: blob.size,
      summary: `MP4 film complete (${formatBytes(blob.size)})`,
    };
  }

  webmMuxer!.finalize();
  const blob = new Blob([webmTarget!.buffer], { type: 'video/webm' });
  return {
    url: URL.createObjectURL(blob),
    filename: `${baseName}.webm`,
    sizeBytes: blob.size,
    summary: `WebM film complete (${formatBytes(blob.size)})`,
  };
}
