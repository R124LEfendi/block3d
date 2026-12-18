import { ArrayBufferTarget as Mp4ArrayBufferTarget, Muxer as Mp4Muxer } from 'mp4-muxer';
import { ArrayBufferTarget as WebmArrayBufferTarget, Muxer as WebmMuxer } from 'webm-muxer';
import {
  getResolutionSpec,
  type OfflineRenderProgress,
  type OfflineRenderResult,
  type OfflineRenderSettings,
  type RenderResolutionId,
  type StudioState,
  type VideoCodecSupport,
} from '../../types/studio';
import type { StudioEngine } from '../StudioEngine';
import { buildCliBundleZip, buildPngSequenceZip, getTotalFrames } from './offlineBundle';

const PNG_SEQUENCE_LIMITS: Record<RenderResolutionId, number> = {
  hd720: 300,
  square1080: 300,
  fhd1080: 240,
  shorts1080: 240,
  uhd4k: 60,
};

export function getPngSequenceLimit(resId: RenderResolutionId): number {
  return PNG_SEQUENCE_LIMITS[resId] ?? 240;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 1024) return `${Math.max(0, Math.round(bytes))} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(mb >= 100 ? 0 : 1).replace('.', ',')} MB`;
}

export function isAbortError(err: unknown): boolean {
  return err instanceof DOMException && err.name === 'AbortError';
}

export function validateRenderSettings(
  settings: OfflineRenderSettings,
  codecSupport: VideoCodecSupport,
): string | null {
  if (settings.format === 'mp4' && codecSupport.checked && !codecSupport.mp4) {
    return 'Browser ini tidak mendukung encoder MP4; gunakan WebM atau Paket CLI.';
  }
  if (settings.format === 'webm' && codecSupport.checked && !codecSupport.webm) {
    return 'Browser ini tidak mendukung encoder WebM; gunakan Urutan PNG atau Paket CLI.';
  }
  if (settings.format === 'pngSequence') {
    const total = getTotalFrames(settings);
    const limit = getPngSequenceLimit(settings.resolution);
    if (total > limit) {
      return `Maksimal ${limit} frame untuk ZIP di resolusi ini; pakai Video MP4 atau Paket CLI.`;
    }
  }
  return null;
}

export function yieldMainThread(ms = 0): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export function throwIfAborted(signal: AbortSignal) {
  if (signal.aborted) {
    throw new DOMException('Render dibatalkan', 'AbortError');
  }
}

export function computeBitrate(width: number, height: number, fps: number, highQuality: boolean): number {
  const pixels = width * height;
  let base = 5_000_000;
  if (pixels > 1920 * 1080) {
    base = highQuality ? 32_000_000 : 20_000_000;
  } else if (pixels > 1280 * 720) {
    base = highQuality ? 14_000_000 : 9_000_000;
  } else {
    base = highQuality ? 8_000_000 : 5_000_000;
  }
  return Math.round(base * (fps > 30 ? 1.35 : 1));
}

export interface ResolvedCodec {
  config: VideoEncoderConfig;
  muxerCodec: string;
}

function getMp4Candidates(width: number, height: number, fps: number): string[] {
  const pixels = width * height;
  if (pixels > 1920 * 1080) {
    return ['avc1.640033', 'avc1.640034', 'avc1.4d0033'];
  }
  if (pixels * fps > 1920 * 1080 * 35) {
    return ['avc1.64002a', 'avc1.640029', 'avc1.4d002a'];
  }
  if (pixels > 1280 * 720) {
    return ['avc1.640028', 'avc1.4d0028', 'avc1.420028'];
  }
  return ['avc1.640020', 'avc1.4d001f', 'avc1.42001f'];
}

function getWebmCandidates(width: number, height: number): { codec: string; muxerCodec: string }[] {
  const pixels = width * height;
  if (pixels > 1920 * 1080) {
    return [
      { codec: 'vp09.00.51.08', muxerCodec: 'V_VP9' },
      { codec: 'vp09.00.50.08', muxerCodec: 'V_VP9' },
      { codec: 'vp8', muxerCodec: 'V_VP8' },
    ];
  }
  if (pixels > 1280 * 720) {
    return [
      { codec: 'vp09.00.41.08', muxerCodec: 'V_VP9' },
      { codec: 'vp09.00.40.08', muxerCodec: 'V_VP9' },
      { codec: 'vp8', muxerCodec: 'V_VP8' },
    ];
  }
  return [
    { codec: 'vp09.00.31.08', muxerCodec: 'V_VP9' },
    { codec: 'vp09.00.10.08', muxerCodec: 'V_VP9' },
    { codec: 'vp8', muxerCodec: 'V_VP8' },
  ];
}

export async function resolveVideoCodec(
  format: 'mp4' | 'webm',
  width: number,
  height: number,
  fps: number,
  bitrate: number,
): Promise<ResolvedCodec | null> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') {
    return null;
  }

  const accelModes: HardwareAcceleration[] = ['no-preference', 'prefer-software'];

  if (format === 'mp4') {
    for (const codec of getMp4Candidates(width, height, fps)) {
      for (const hardwareAcceleration of accelModes) {
        const config: VideoEncoderConfig = {
          codec,
          width,
          height,
          bitrate,
          framerate: fps,
          hardwareAcceleration,
          latencyMode: 'quality',
          avc: { format: 'avc' },
        };
        try {
          const support = await VideoEncoder.isConfigSupported(config);
          if (support.supported && support.config) {
            return { config: support.config, muxerCodec: 'avc' };
          }
        } catch {
          // Try next codec candidate
        }
      }
    }
    return null;
  }

  for (const candidate of getWebmCandidates(width, height)) {
    for (const hardwareAcceleration of accelModes) {
      const config: VideoEncoderConfig = {
        codec: candidate.codec,
        width,
        height,
        bitrate,
        framerate: fps,
        hardwareAcceleration,
        latencyMode: 'quality',
      };
      try {
        const support = await VideoEncoder.isConfigSupported(config);
        if (support.supported && support.config) {
          return { config: support.config, muxerCodec: candidate.muxerCodec };
        }
      } catch {
        // Try next codec candidate
      }
    }
  }
  return null;
}

export async function probeVideoEncoderSupport(): Promise<VideoCodecSupport> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') {
    return { checked: true, mp4: false, webm: false };
  }
  const [mp4, webm] = await Promise.all([
    resolveVideoCodec('mp4', 1280, 720, 30, 6_000_000),
    resolveVideoCodec('webm', 1280, 720, 30, 6_000_000),
  ]);
  return {
    checked: true,
    mp4: mp4 !== null,
    webm: webm !== null,
  };
}

function buildFilenameBase(state: StudioState, settings: OfflineRenderSettings): string {
  const spec = getResolutionSpec(settings.resolution);
  const safeSlug = `${state.hairStyle}-${state.outfit}-${state.look}-${spec.width}x${spec.height}`
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-');
  return `block3d-${safeSlug}`;
}

export function triggerFileDownload(url: string, filename: string) {
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export function estimateEtaSeconds(
  frameDurationsMs: number[],
  remainingFrames: number,
  extraMs = 0,
): number | null {
  if (frameDurationsMs.length === 0 || remainingFrames <= 0) return null;
  const sum = frameDurationsMs.reduce((acc, v) => acc + v, 0);
  const avg = sum / frameDurationsMs.length;
  return (avg * remainingFrames + extraMs) / 1000;
}

export function recordDuration(windowList: number[], ms: number) {
  windowList.push(ms);
  if (windowList.length > 16) windowList.shift();
}

export async function runOfflineRender(
  engine: StudioEngine,
  state: StudioState,
  settings: OfflineRenderSettings,
  onProgress: (progress: OfflineRenderProgress) => void,
  signal: AbortSignal,
): Promise<OfflineRenderResult> {
  const spec = getResolutionSpec(settings.resolution);
  const totalFrames = getTotalFrames(settings);
  const baseName = buildFilenameBase(state, settings);
  const yieldMs = engine.isSoftwareGl ? 16 : 0;

  // 1. Instant headless CLI bundle (no canvas resizing required)
  if (settings.format === 'cliBundle') {
    onProgress({
      phase: 'package',
      label: 'Menyiapkan paket render CLI',
      frame: 0,
      totalFrames: 1,
      ratio: 0.5,
      etaSeconds: null,
    });
    await yieldMainThread(0);
    throwIfAborted(signal);

    const zipBytes = buildCliBundleZip(state, engine.getCameraState(), settings);
    const blob = new Blob([zipBytes.slice()], { type: 'application/zip' });
    const url = URL.createObjectURL(blob);
    const filename = `${baseName}-cli.zip`;
    return {
      url,
      filename,
      sizeBytes: blob.size,
      summary: `Paket CLI siap (${formatBytes(blob.size)})`,
    };
  }

  // 2. Single high-resolution PNG frame (captures current live pose)
  if (settings.format === 'png') {
    onProgress({
      phase: 'render',
      label: `Merender PNG ${spec.width}×${spec.height}`,
      frame: 0,
      totalFrames: 1,
      ratio: 0.25,
      etaSeconds: null,
    });
    await yieldMainThread(yieldMs);
    throwIfAborted(signal);

    const transparent = settings.background === 'transparent';
    engine.beginOfflineRender({
      width: spec.width,
      height: spec.height,
      fps: settings.fps,
      totalFrames: 1,
      cameraMove: 'static',
      quality: settings.quality,
      transparent,
      seed: settings.seed,
      skipReset: true,
    });

    let blob: Blob;
    try {
      engine.renderOfflineFrame(0);
      // Read buffer synchronously before yielding so preserveDrawingBuffer stays false
      blob = await engine.captureCanvasBlob('image/png');
    } finally {
      engine.endOfflineRender();
    }

    throwIfAborted(signal);
    const url = URL.createObjectURL(blob);
    const suffix = transparent ? '-alpha.png' : '.png';
    return {
      url,
      filename: `${baseName}${suffix}`,
      sizeBytes: blob.size,
      summary: `PNG ${spec.width}×${spec.height} selesai (${formatBytes(blob.size)})`,
    };
  }

  // 3. Deterministic PNG sequence archive (ZIP)
  if (settings.format === 'pngSequence') {
    const limit = getPngSequenceLimit(settings.resolution);
    if (totalFrames > limit) {
      throw new Error(`Maksimal ${limit} frame untuk ZIP di resolusi ini.`);
    }

    onProgress({
      phase: 'prepare',
      label: 'Menyiapkan urutan PNG',
      frame: 0,
      totalFrames,
      ratio: 0,
      etaSeconds: null,
    });
    await yieldMainThread(yieldMs);
    throwIfAborted(signal);

    const transparent = settings.background === 'transparent';
    const cameraPose = engine.getCameraState();
    const frames: { name: string; data: Uint8Array }[] = [];
    const recentMs: number[] = [];

    engine.beginOfflineRender({
      width: spec.width,
      height: spec.height,
      fps: settings.fps,
      totalFrames,
      cameraMove: settings.cameraMove,
      quality: settings.quality,
      transparent,
      seed: settings.seed,
    });

    try {
      onProgress({
        phase: 'render',
        label: 'Merender urutan PNG',
        frame: 0,
        totalFrames,
        ratio: 0.01,
        etaSeconds: null,
      });
      await yieldMainThread(yieldMs);
      for (let i = 0; i < totalFrames; i++) {
        throwIfAborted(signal);
        const t0 = performance.now();
        engine.renderOfflineFrame(i);
        const blobPromise = engine.captureCanvasBlob('image/png');
        const blob = await blobPromise;
        const buf = await blob.arrayBuffer();
        frames.push({
          name: `frame_${String(i + 1).padStart(4, '0')}.png`,
          data: new Uint8Array(buf),
        });
        recordDuration(recentMs, performance.now() - t0);

        const done = i + 1;
        onProgress({
          phase: 'render',
          label: 'Merender urutan PNG',
          frame: done,
          totalFrames,
          ratio: (done / totalFrames) * 0.9,
          etaSeconds: estimateEtaSeconds(recentMs, totalFrames - done, 400),
        });
        await yieldMainThread(yieldMs);
      }
    } finally {
      engine.endOfflineRender();
    }

    throwIfAborted(signal);
    onProgress({
      phase: 'package',
      label: 'Mengemas arsip ZIP',
      frame: totalFrames,
      totalFrames,
      ratio: 0.95,
      etaSeconds: 1,
    });
    await yieldMainThread(16);

    const zipBytes = buildPngSequenceZip(frames, state, cameraPose, settings);
    const zipBlob = new Blob([zipBytes.slice()], { type: 'application/zip' });
    const url = URL.createObjectURL(zipBlob);
    return {
      url,
      filename: `${baseName}-${settings.fps}fps-frames.zip`,
      sizeBytes: zipBlob.size,
      summary: `${totalFrames} frame PNG siap (${formatBytes(zipBlob.size)})`,
    };
  }

  // 4. Deterministic MP4 / WebM video via WebCodecs VideoEncoder
  const isMp4 = settings.format === 'mp4';
  const bitrate = computeBitrate(spec.width, spec.height, settings.fps, settings.quality === 'high');
  const resolved = await resolveVideoCodec(settings.format, spec.width, spec.height, settings.fps, bitrate);
  if (!resolved) {
    throw new Error(
      `Encoder ${isMp4 ? 'MP4' : 'WebM'} tidak tersedia pada ${spec.width}×${spec.height}. Coba 1080p, ${
        isMp4 ? 'Video WebM' : 'Urutan PNG'
      }, atau Paket CLI.`,
    );
  }

  onProgress({
    phase: 'prepare',
    label: `Menyiapkan encoder ${isMp4 ? 'MP4' : 'WebM'}`,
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

  const recentMs: number[] = [];
  const canvas = engine.getCanvas();
  const frameDurationUs = Math.round(1_000_000 / settings.fps);
  const keyFrameInterval = Math.max(1, settings.fps * 2);

  engine.beginOfflineRender({
    width: spec.width,
    height: spec.height,
    fps: settings.fps,
    totalFrames,
    cameraMove: settings.cameraMove,
    quality: settings.quality,
    transparent: false,
    seed: settings.seed,
  });

  let closed = false;
  try {
    onProgress({
      phase: 'render',
      label: `Merender video ${isMp4 ? 'MP4' : 'WebM'}`,
      frame: 0,
      totalFrames,
      ratio: 0.01,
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
      engine.renderOfflineFrame(i);

      const timestamp = Math.round((i * 1_000_000) / settings.fps);
      const vf = new VideoFrame(canvas, { timestamp, duration: frameDurationUs });
      try {
        encoder.encode(vf, { keyFrame: i % keyFrameInterval === 0 });
      } finally {
        vf.close();
      }
      recordDuration(recentMs, performance.now() - t0);

      const done = i + 1;
      onProgress({
        phase: 'render',
        label: `Merender video ${isMp4 ? 'MP4' : 'WebM'}`,
        frame: done,
        totalFrames,
        ratio: (done / totalFrames) * 0.92,
        etaSeconds: estimateEtaSeconds(recentMs, totalFrames - done, 300),
      });
      await yieldMainThread(yieldMs);
    }

    throwIfAborted(signal);
    if (encoderError) throw encoderError;

    onProgress({
      phase: 'encode',
      label: `Menyelesaikan file ${isMp4 ? 'MP4' : 'WebM'}`,
      frame: totalFrames,
      totalFrames,
      ratio: 0.96,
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
    const url = URL.createObjectURL(blob);
    return {
      url,
      filename: `${baseName}-${settings.fps}fps.mp4`,
      sizeBytes: blob.size,
      summary: `Video MP4 selesai (${formatBytes(blob.size)})`,
    };
  }

  webmMuxer!.finalize();
  const blob = new Blob([webmTarget!.buffer], { type: 'video/webm' });
  const url = URL.createObjectURL(blob);
  return {
    url,
    filename: `${baseName}-${settings.fps}fps.webm`,
    sizeBytes: blob.size,
    summary: `Video WebM selesai (${formatBytes(blob.size)})`,
  };
}
