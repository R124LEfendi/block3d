import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CinemaOverlay } from './components/CinemaOverlay';
import { ControlDock } from './components/ControlDock';
import { FrameGuideOverlay } from './components/FrameGuideOverlay';
import { RenderProgressOverlay } from './components/RenderProgressOverlay';
import { ScriptModal } from './components/ScriptModal';
import { StoryAudioController } from './engine/audio/storyAudio';
import { drawCinemaOverlay2D } from './engine/render/cinemaOverlay';
import { buildSceneExportPayload } from './engine/render/offlineBundle';
import {
  isAbortError,
  probeVideoEncoderSupport,
  runOfflineRender,
  triggerFileDownload,
} from './engine/render/offlineRunner';
import { runStoryOfflineRender } from './engine/render/storyRunner';
import {
  StudioEngine,
  type CameraPoseState,
  type OfflineRenderSessionOptions,
} from './engine/StudioEngine';
import {
  getProjectDuration,
  getShotStartTimes,
  sampleStoryFrame,
} from './projects/story';
import preview from './projects/preview';
import {
  DEFAULT_STORY_RENDER_SETTINGS,
  type StoryRenderSettings,
} from './types/story';
import {
  DEFAULT_RENDER_SETTINGS,
  DEFAULT_STUDIO_STATE,
  getResolutionSpec,
  type BuildingId,
  type CameraPresetId,
  type DockTabId,
  type OfflineRenderProgress,
  type OfflineRenderResult,
  type OfflineRenderSettings,
  type StudioState,
  type VideoCodecSupport,
} from './types/studio';

const STORAGE_KEY = 'block3d-studio-state-v1';
const RENDER_STORAGE_KEY = 'block3d-render-settings-v1';
const STORY_RENDER_STORAGE_KEY = 'block3d-story-render-v1';

const localProjects = import.meta.glob<typeof preview>('./projects/story.local.ts', {
  eager: true,
  import: 'default',
});
const STORY_PROJECT = localProjects['./projects/story.local.ts'] ?? preview;
const STORY_DURATION = getProjectDuration(STORY_PROJECT);
const STORY_SHOT_STARTS = getShotStartTimes(STORY_PROJECT);

interface StoryBridgeBeginOptions {
  width: number;
  height: number;
  fps: number;
  totalFrames: number;
  quality?: 'standard' | 'high';
}

interface StoryBridgeFrameOptions {
  burnSubtitles?: boolean;
  letterbox?: boolean;
  dt?: number;
  forceCut?: boolean;
}

interface Block3DRenderBridge {
  getState: () => StudioState;
  setState: (patch: Partial<StudioState>) => void;
  setCameraPreset: (preset: CameraPresetId, overrideBuilding?: BuildingId) => void;
  getCamera: () => CameraPoseState;
  setCamera: (pose: CameraPoseState) => void;
  begin: (opts: OfflineRenderSessionOptions) => void;
  renderFrame: (frameIndex: number) => void;
  captureDataUrl: () => string;
  end: () => void;
  getStoryMeta: () => { id: string; slug: string; title: string; duration: number; shotCount: number };
  seekStory: (tSec: number) => void;
  beginStory: (opts: StoryBridgeBeginOptions) => void;
  renderStoryFrame: (tSec: number, opts?: StoryBridgeFrameOptions) => string;
  endStory: () => void;
}

declare global {
  interface Window {
    __BLOCK3D_RENDER__?: Block3DRenderBridge;
  }
}

function loadInitialState(): StudioState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STUDIO_STATE;
    const parsed = JSON.parse(raw) as Partial<StudioState>;
    return {
      ...DEFAULT_STUDIO_STATE,
      ...parsed,
      // Always start audio muted until user explicitly enables it
      audioEnabled: false,
      accessories: {
        ...DEFAULT_STUDIO_STATE.accessories,
        ...(parsed.accessories ?? {}),
      },
    };
  } catch {
    return DEFAULT_STUDIO_STATE;
  }
}

function loadInitialRenderSettings(): OfflineRenderSettings {
  try {
    const raw = window.localStorage.getItem(RENDER_STORAGE_KEY);
    if (!raw) return DEFAULT_RENDER_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<OfflineRenderSettings>;
    const merged: OfflineRenderSettings = {
      ...DEFAULT_RENDER_SETTINGS,
      ...parsed,
    };
    merged.duration = Math.min(15, Math.max(1, Number(merged.duration) || DEFAULT_RENDER_SETTINGS.duration));
    merged.seed = Math.min(99999, Math.max(1, Math.round(Number(merged.seed) || DEFAULT_RENDER_SETTINGS.seed)));
    if ((merged.format === 'mp4' || merged.format === 'webm') && merged.background === 'transparent') {
      merged.background = 'scene';
    }
    return merged;
  } catch {
    return DEFAULT_RENDER_SETTINGS;
  }
}

function loadInitialStoryRenderSettings(): StoryRenderSettings {
  try {
    const raw = window.localStorage.getItem(STORY_RENDER_STORAGE_KEY);
    if (!raw) return DEFAULT_STORY_RENDER_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<StoryRenderSettings>;
    return {
      ...DEFAULT_STORY_RENDER_SETTINGS,
      ...parsed,
      fps: parsed.fps === 30 ? 30 : 24,
      quality: parsed.quality === 'standard' ? 'standard' : 'high',
    };
  } catch {
    return DEFAULT_STORY_RENDER_SETTINGS;
  }
}

export default function App() {
  const isHeadless = useMemo(
    () => new URLSearchParams(window.location.search).get('renderMode') === '1',
    [],
  );

  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<StudioEngine | null>(null);
  const stateRef = useRef<StudioState>(DEFAULT_STUDIO_STATE);
  const activeCameraRef = useRef<CameraPresetId>('hero');
  const toastTimerRef = useRef<number>(0);
  const renderAbortRef = useRef<AbortController | null>(null);
  const lastRenderUrlRef = useRef<string | null>(null);
  const lastStoryRenderUrlRef = useRef<string | null>(null);
  const storyAudioRef = useRef<StoryAudioController | null>(null);

  const [state, setState] = useState<StudioState>(loadInitialState);
  stateRef.current = state;

  const [renderSettings, setRenderSettings] = useState<OfflineRenderSettings>(loadInitialRenderSettings);
  const [storyRenderSettings, setStoryRenderSettings] = useState<StoryRenderSettings>(
    loadInitialStoryRenderSettings,
  );
  const [codecSupport, setCodecSupport] = useState<VideoCodecSupport>({
    checked: false,
    mp4: false,
    webm: false,
  });
  const [renderProgress, setRenderProgress] = useState<OfflineRenderProgress | null>(null);
  const [lastRender, setLastRender] = useState<OfflineRenderResult | null>(null);
  const [lastStoryRender, setLastStoryRender] = useState<OfflineRenderResult | null>(null);

  const [activeTab, setActiveTab] = useState<DockTabId>(() => (isHeadless ? 'character' : 'project'));
  const [activeCamera, setActiveCamera] = useState<CameraPresetId>('hero');
  const [collapsed, setCollapsed] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [storyTime, setStoryTime] = useState(0);
  const [storyPlaying, setStoryPlaying] = useState(false);
  const [storySubtitles, setStorySubtitles] = useState(true);
  const [storyAudioEnabled, setStoryAudioEnabled] = useState(false);
  const [storyVoiceEnabled, setStoryVoiceEnabled] = useState(false);
  const [scriptOpen, setScriptOpen] = useState(false);

  const inProject = !isHeadless && activeTab === 'project';
  const directorActiveRef = useRef<boolean>(inProject);
  directorActiveRef.current = inProject;
  activeCameraRef.current = activeCamera;

  const storyTimeRef = useRef<number>(storyTime);
  const storyPlayingRef = useRef<boolean>(storyPlaying);
  const storyAudioEnabledRef = useRef<boolean>(storyAudioEnabled);
  const storyVoiceEnabledRef = useRef<boolean>(storyVoiceEnabled);
  const scriptOpenRef = useRef<boolean>(scriptOpen);
  const prevShotIdRef = useRef<string>('');
  const prevInProjectRef = useRef<boolean>(inProject);

  storyTimeRef.current = storyTime;
  storyPlayingRef.current = storyPlaying;
  storyAudioEnabledRef.current = storyAudioEnabled;
  storyVoiceEnabledRef.current = storyVoiceEnabled;
  scriptOpenRef.current = scriptOpen;

  const storySample = useMemo(
    () => sampleStoryFrame(STORY_PROJECT, storyTime),
    [storyTime],
  );

  const showToast = useCallback((msg: string, durationMs = 2600) => {
    setToast(msg);
    window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), durationMs);
  }, []);

  // Mount Three.js engine once inside isolated container ref & register headless bridge
  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const engine = new StudioEngine(el, stateRef.current, {
      onContextLostChange: setContextLost,
      headless: isHeadless,
    });
    engineRef.current = engine;

    if (!storyAudioRef.current) {
      storyAudioRef.current = new StoryAudioController();
    }

    if (!isHeadless && directorActiveRef.current) {
      const initialSample = sampleStoryFrame(STORY_PROJECT, storyTimeRef.current);
      prevShotIdRef.current = initialSample.shot.id;
      engine.applyStorySample(initialSample, { forceSnap: true, playing: false, renderNow: true });
    }

    let bridgeCompCanvas: HTMLCanvasElement | null = null;
    let bridgeCompCtx: CanvasRenderingContext2D | null = null;
    let bridgePrevShotId = '';
    let bridgeWidth = 1280;
    let bridgeHeight = 720;
    let bridgeDefaultDt = 1 / 24;

    window.__BLOCK3D_RENDER__ = {
      getState: () => ({ ...stateRef.current, accessories: { ...stateRef.current.accessories } }),
      setState: (patch) => {
        const next: StudioState = {
          ...stateRef.current,
          ...patch,
          audioEnabled: false,
          accessories: {
            ...stateRef.current.accessories,
            ...(patch.accessories ?? {}),
          },
        };
        stateRef.current = next;
        engine.syncState(next);
        setState(next);
      },
      setCameraPreset: (preset, overrideBuilding) => {
        engine.goToCamera(preset, overrideBuilding);
      },
      getCamera: () => engine.getCameraState(),
      setCamera: (pose) => engine.setCameraState(pose),
      begin: (opts) => engine.beginOfflineRender(opts),
      renderFrame: (frameIndex) => engine.renderOfflineFrame(frameIndex),
      captureDataUrl: () => engine.captureCanvasDataUrl(),
      end: () => engine.endOfflineRender(),
      getStoryMeta: () => ({
        id: STORY_PROJECT.id,
        slug: STORY_PROJECT.slug,
        title: STORY_PROJECT.title,
        duration: STORY_DURATION,
        shotCount: STORY_PROJECT.shots.length,
      }),
      seekStory: (tSec) => {
        const clamped = Math.max(0, Math.min(STORY_DURATION, Number(tSec) || 0));
        if (!isHeadless && !directorActiveRef.current) {
          directorActiveRef.current = true;
          prevInProjectRef.current = true;
          setActiveTab('project');
        }
        storyPlayingRef.current = false;
        setStoryPlaying(false);
        storyTimeRef.current = clamped;
        setStoryTime(clamped);
        storyAudioRef.current?.resetCues();
        const sample = sampleStoryFrame(STORY_PROJECT, clamped);
        prevShotIdRef.current = sample.shot.id;
        engine.applyStorySample(sample, { forceSnap: true, playing: false, renderNow: true });
      },
      beginStory: (opts) => {
        bridgeWidth = Math.max(64, Math.round(opts.width));
        bridgeHeight = Math.max(64, Math.round(opts.height));
        bridgeDefaultDt = 1 / Math.max(1, opts.fps || 24);
        bridgePrevShotId = '';
        bridgeCompCanvas = document.createElement('canvas');
        bridgeCompCanvas.width = bridgeWidth;
        bridgeCompCanvas.height = bridgeHeight;
        bridgeCompCtx = bridgeCompCanvas.getContext('2d');
        engine.beginOfflineRender({
          width: bridgeWidth,
          height: bridgeHeight,
          fps: opts.fps,
          totalFrames: opts.totalFrames,
          cameraMove: 'static',
          quality: opts.quality ?? 'high',
          transparent: false,
          seed: STORY_PROJECT.shots[0]?.seed ?? 42,
          skipReset: true,
        });
      },
      renderStoryFrame: (tSec, opts = {}) => {
        const sample = sampleStoryFrame(STORY_PROJECT, tSec);
        const isCut = Boolean(opts.forceCut) || sample.shot.id !== bridgePrevShotId;
        bridgePrevShotId = sample.shot.id;
        engine.renderOfflineStoryFrame(sample, isCut, opts.dt ?? bridgeDefaultDt);
        if (bridgeCompCanvas && bridgeCompCtx) {
          drawCinemaOverlay2D(bridgeCompCtx, engine.getCanvas(), bridgeWidth, bridgeHeight, sample, {
            burnSubtitles: opts.burnSubtitles ?? true,
            letterbox: opts.letterbox ?? true,
          });
          return bridgeCompCanvas.toDataURL('image/png');
        }
        return engine.captureCanvasDataUrl();
      },
      endStory: () => {
        bridgeCompCanvas = null;
        bridgeCompCtx = null;
        bridgePrevShotId = '';
        engine.endOfflineRender();
      },
    };

    return () => {
      renderAbortRef.current?.abort();
      storyAudioRef.current?.dispose();
      storyAudioRef.current = null;
      delete window.__BLOCK3D_RENDER__;
      engine.dispose();
      engineRef.current = null;
      window.clearTimeout(toastTimerRef.current);
      if (lastRenderUrlRef.current) {
        URL.revokeObjectURL(lastRenderUrlRef.current);
        lastRenderUrlRef.current = null;
      }
      if (lastStoryRenderUrlRef.current) {
        URL.revokeObjectURL(lastStoryRenderUrlRef.current);
        lastStoryRenderUrlRef.current = null;
      }
    };
  }, [isHeadless]);

  // Probe WebCodecs MP4 / WebM support once in interactive mode
  useEffect(() => {
    if (isHeadless) return;
    let alive = true;
    void probeVideoEncoderSupport().then((support) => {
      if (!alive) return;
      setCodecSupport(support);
      setRenderSettings((prev) => {
        if (prev.format === 'mp4' && !support.mp4) {
          return { ...prev, format: support.webm ? 'webm' : 'pngSequence' };
        }
        if (prev.format === 'webm' && !support.webm) {
          return { ...prev, format: 'pngSequence' };
        }
        return prev;
      });
      setStoryRenderSettings((prev) => {
        if (prev.format === 'mp4' && !support.mp4) {
          return { ...prev, format: support.webm ? 'webm' : 'cliBundle' };
        }
        if (prev.format === 'webm' && !support.webm) {
          return { ...prev, format: 'cliBundle' };
        }
        return prev;
      });
    });
    return () => {
      alive = false;
    };
  }, [isHeadless]);

  // Sync manual studio state changes into WebGL (never stomps over active story director mode)
  useEffect(() => {
    if (!directorActiveRef.current) {
      engineRef.current?.syncState(state);
    }
    if (isHeadless) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...state, audioEnabled: false }));
    } catch {
      // Ignore storage quota errors
    }
  }, [state, isHeadless]);

  // Cleanly enter / exit director mode when switching between Proyek and manual Studio tabs
  useEffect(() => {
    if (isHeadless) return;
    const engine = engineRef.current;
    if (!engine || prevInProjectRef.current === inProject) return;
    prevInProjectRef.current = inProject;

    if (inProject) {
      const sample = sampleStoryFrame(STORY_PROJECT, storyTimeRef.current);
      prevShotIdRef.current = sample.shot.id;
      engine.applyStorySample(sample, { forceSnap: true, playing: false, renderNow: true });
    } else {
      setStoryPlaying(false);
      storyPlayingRef.current = false;
      setScriptOpen(false);
      storyAudioRef.current?.stopSpeech();
      storyAudioRef.current?.update({
        enabled: false,
        playing: false,
        voiceEnabled: false,
        time: storyTimeRef.current,
        shotId: '',
        droneLevel: 0,
        tickCue: false,
        bellCue: false,
        subtitle: null,
      });
      engine.restoreManualView(stateRef.current, activeCameraRef.current);
    }
  }, [inProject, isHeadless]);

  // Story timeline playback loop
  useEffect(() => {
    if (!inProject || !storyPlaying) {
      storyAudioRef.current?.update({
        enabled: false,
        playing: false,
        voiceEnabled: false,
        time: storyTimeRef.current,
        shotId: prevShotIdRef.current,
        droneLevel: 0,
        tickCue: false,
        bellCue: false,
        subtitle: null,
      });
      return;
    }

    let rafId = 0;
    let lastNow = performance.now();
    let lastUiSync = storyTimeRef.current;

    const tick = (now: number) => {
      const dt = Math.min(0.12, Math.max(0, (now - lastNow) / 1000));
      lastNow = now;

      const engine = engineRef.current;
      if (!engine || engine.isOfflineActive() || !directorActiveRef.current) {
        return;
      }

      const nextTime = storyTimeRef.current + dt;
      if (nextTime >= STORY_DURATION) {
        storyTimeRef.current = STORY_DURATION;
        setStoryTime(STORY_DURATION);
        storyPlayingRef.current = false;
        setStoryPlaying(false);
        const endSample = sampleStoryFrame(STORY_PROJECT, STORY_DURATION);
        const endCut = endSample.shot.id !== prevShotIdRef.current;
        prevShotIdRef.current = endSample.shot.id;
        engine.applyStorySample(endSample, { forceSnap: endCut, playing: false, renderNow: true });
        return;
      }

      storyTimeRef.current = nextTime;
      const sample = sampleStoryFrame(STORY_PROJECT, nextTime);
      const shotChanged = sample.shot.id !== prevShotIdRef.current;
      prevShotIdRef.current = sample.shot.id;

      if (engine.isSoftwareGl) {
        engine.applyStorySample(sample, {
          forceSnap: shotChanged,
          playing: true,
          renderNow: true,
          dt,
        });
      } else {
        engine.applyStorySample(sample, {
          forceSnap: shotChanged,
          playing: true,
        });
      }

      storyAudioRef.current?.update({
        enabled: storyAudioEnabledRef.current,
        playing: true,
        voiceEnabled: storyVoiceEnabledRef.current,
        time: nextTime,
        shotId: sample.shot.id,
        droneLevel: sample.shot.droneLevel ?? 0.35,
        tickCue: Boolean(sample.shot.tickCue),
        bellCue: Boolean(sample.shot.bellCue),
        subtitle: sample.subtitle ? { id: sample.subtitle.id, text: sample.subtitle.text } : null,
      });

      if (shotChanged || Math.abs(nextTime - lastUiSync) >= 0.04) {
        lastUiSync = nextTime;
        setStoryTime(nextTime);
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [inProject, storyPlaying]);

  // Persist offline render preferences locally
  useEffect(() => {
    if (isHeadless) return;
    try {
      window.localStorage.setItem(RENDER_STORAGE_KEY, JSON.stringify(renderSettings));
    } catch {
      // Ignore storage quota errors
    }
  }, [renderSettings, isHeadless]);

  useEffect(() => {
    if (isHeadless) return;
    try {
      window.localStorage.setItem(STORY_RENDER_STORAGE_KEY, JSON.stringify(storyRenderSettings));
    } catch {
      // Ignore storage quota errors
    }
  }, [storyRenderSettings, isHeadless]);

  const seekStoryTo = useCallback((rawTime: number) => {
    const clamped = Math.max(0, Math.min(STORY_DURATION, rawTime));
    storyTimeRef.current = clamped;
    setStoryTime(clamped);
    storyAudioRef.current?.resetCues();
    const sample = sampleStoryFrame(STORY_PROJECT, clamped);
    prevShotIdRef.current = sample.shot.id;
    engineRef.current?.applyStorySample(sample, {
      forceSnap: true,
      playing: storyPlayingRef.current,
      renderNow: true,
    });
  }, []);

  const handleStoryTogglePlay = useCallback(() => {
    if (!storyPlayingRef.current && storyTimeRef.current >= STORY_DURATION - 0.05) {
      storyTimeRef.current = 0;
      setStoryTime(0);
      storyAudioRef.current?.resetCues();
      const startSample = sampleStoryFrame(STORY_PROJECT, 0);
      prevShotIdRef.current = startSample.shot.id;
      engineRef.current?.applyStorySample(startSample, { forceSnap: true, playing: true, renderNow: true });
      storyPlayingRef.current = true;
      setStoryPlaying(true);
      return;
    }
    const next = !storyPlayingRef.current;
    storyPlayingRef.current = next;
    setStoryPlaying(next);
    if (!next) {
      const sample = sampleStoryFrame(STORY_PROJECT, storyTimeRef.current);
      engineRef.current?.applyStorySample(sample, { playing: false, renderNow: false });
    }
  }, []);

  // Keyboard shortcuts: H toggles dock, Space toggles film playback inside Proyek tab
  useEffect(() => {
    if (isHeadless) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLButtonElement
      ) {
        return;
      }
      if (scriptOpenRef.current) return;
      if (e.key === 'h' || e.key === 'H') {
        setCollapsed((c) => !c);
      } else if (e.code === 'Space' && directorActiveRef.current) {
        e.preventDefault();
        handleStoryTogglePlay();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isHeadless, handleStoryTogglePlay]);

  const handlePatch = useCallback((patch: Partial<StudioState>) => {
    setState((prev) => ({
      ...prev,
      ...patch,
      accessories: patch.accessories ? { ...patch.accessories } : prev.accessories,
    }));
  }, []);

  const handleRenderSettingsChange = useCallback((patch: Partial<OfflineRenderSettings>) => {
    setRenderSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleCameraSelect = useCallback((preset: CameraPresetId, overrideBuilding?: BuildingId) => {
    setActiveCamera(preset);
    engineRef.current?.goToCamera(preset, overrideBuilding);
  }, []);

  const handleSnapshot = useCallback(() => {
    const engine = engineRef.current;
    if (!engine || engine.isOfflineActive()) return;
    if (directorActiveRef.current) {
      const sample = sampleStoryFrame(STORY_PROJECT, storyTimeRef.current);
      const glCanvas = engine.getCanvas();
      const comp = document.createElement('canvas');
      comp.width = Math.max(1, glCanvas.width);
      comp.height = Math.max(1, glCanvas.height);
      const ctx = comp.getContext('2d');
      engine.applyStorySample(sample, { playing: storyPlayingRef.current, renderNow: true });
      if (ctx) {
        drawCinemaOverlay2D(ctx, glCanvas, comp.width, comp.height, sample, {
          burnSubtitles: storySubtitles,
          letterbox: storyRenderSettings.letterbox && storyRenderSettings.resolution !== 'shorts1080',
        });
        triggerFileDownload(comp.toDataURL('image/png'), `${STORY_PROJECT.slug}-${sample.shot.id}.png`);
      } else {
        triggerFileDownload(engine.captureSnapshot(), `${STORY_PROJECT.slug}-${sample.shot.id}.png`);
      }
      showToast(`Shot ${String(sample.shot.index).padStart(2, '0')} saved`);
      return;
    }
    const url = engine.captureSnapshot();
    triggerFileDownload(url, `block3d-${state.hairStyle}-${state.outfit}-${state.look}.png`);
    showToast('PNG image saved');
  }, [state.hairStyle, state.look, state.outfit, storySubtitles, storyRenderSettings.letterbox, storyRenderSettings.resolution, showToast]);

  const handleExportJson = useCallback(() => {
    if (directorActiveRef.current) {
      const spec = getResolutionSpec(storyRenderSettings.resolution);
      const payload = {
        project: STORY_PROJECT,
        render: { ...storyRenderSettings, width: spec.width, height: spec.height },
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      triggerFileDownload(url, `${STORY_PROJECT.slug}-project.json`);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast('Video project JSON exported');
      return;
    }
    const payload = buildSceneExportPayload(
      state,
      engineRef.current?.getCameraState(),
      renderSettings,
    );
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    triggerFileDownload(url, 'block3d-cast-scene.json');
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('JSON configuration exported');
  }, [state, renderSettings, storyRenderSettings, showToast]);

  const handleStorySelectShot = useCallback(
    (shotIndex: number) => {
      const idx = Math.max(0, Math.min(STORY_PROJECT.shots.length - 1, shotIndex));
      seekStoryTo(STORY_SHOT_STARTS[idx] ?? 0);
    },
    [seekStoryTo],
  );

  const handleStoryPrevShot = useCallback(() => {
    const current = sampleStoryFrame(STORY_PROJECT, storyTimeRef.current);
    const targetIdx = current.localTime > 0.8 ? current.shotIndex : Math.max(0, current.shotIndex - 1);
    seekStoryTo(STORY_SHOT_STARTS[targetIdx] ?? 0);
  }, [seekStoryTo]);

  const handleStoryNextShot = useCallback(() => {
    const current = sampleStoryFrame(STORY_PROJECT, storyTimeRef.current);
    const targetIdx = Math.min(STORY_PROJECT.shots.length - 1, current.shotIndex + 1);
    seekStoryTo(STORY_SHOT_STARTS[targetIdx] ?? 0);
  }, [seekStoryTo]);

  const handleStoryRestart = useCallback(() => {
    seekStoryTo(0);
    storyPlayingRef.current = true;
    setStoryPlaying(true);
  }, [seekStoryTo]);

  const handleStoryCinemaMode = useCallback(() => {
    setCollapsed(true);
    if (!storyPlayingRef.current && storyTimeRef.current < STORY_DURATION - 0.1) {
      storyPlayingRef.current = true;
      setStoryPlaying(true);
    }
  }, []);

  const handleStoryToggleAudio = useCallback(() => {
    setStoryAudioEnabled((prev) => {
      const next = !prev;
      if (!next) {
        storyAudioRef.current?.stopSpeech();
      }
      return next;
    });
  }, []);

  const handleStoryToggleVoice = useCallback(() => {
    const next = !(storyVoiceEnabledRef.current && storyAudioEnabledRef.current);
    storyVoiceEnabledRef.current = next;
    setStoryVoiceEnabled(next);
    if (next && !storyAudioEnabledRef.current) {
      storyAudioEnabledRef.current = true;
      setStoryAudioEnabled(true);
    } else if (!next) {
      storyAudioRef.current?.stopSpeech();
    }
  }, []);

  const handleStoryRenderSettingsChange = useCallback((patch: Partial<StoryRenderSettings>) => {
    setStoryRenderSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleStartStoryRender = useCallback(async () => {
    const engine = engineRef.current;
    if (!engine || renderAbortRef.current) return;

    storyPlayingRef.current = false;
    setStoryPlaying(false);
    storyAudioRef.current?.stopSpeech();

    const controller = new AbortController();
    renderAbortRef.current = controller;

    try {
      const result = await runStoryOfflineRender(
        engine,
        STORY_PROJECT,
        storyRenderSettings,
        (prog) => setRenderProgress(prog),
        controller.signal,
      );

      if (lastStoryRenderUrlRef.current) {
        URL.revokeObjectURL(lastStoryRenderUrlRef.current);
      }
      lastStoryRenderUrlRef.current = result.url;
      setLastStoryRender(result);

      triggerFileDownload(result.url, result.filename);
      showToast(result.summary, 3800);
    } catch (err) {
      if (isAbortError(err)) {
        showToast('Render cancelled');
      } else {
        const msg = err instanceof Error ? err.message : 'An error occurred while rendering the film';
        showToast(msg, 4500);
      }
    } finally {
      renderAbortRef.current = null;
      setRenderProgress(null);
      if (directorActiveRef.current) {
        const sample = sampleStoryFrame(STORY_PROJECT, storyTimeRef.current);
        prevShotIdRef.current = sample.shot.id;
        engine.applyStorySample(sample, { forceSnap: true, playing: false, renderNow: true });
      }
    }
  }, [storyRenderSettings, showToast]);

  const handleDownloadLastStoryRender = useCallback(() => {
    if (!lastStoryRender) return;
    triggerFileDownload(lastStoryRender.url, lastStoryRender.filename);
    showToast(`Downloading ${lastStoryRender.filename}`);
  }, [lastStoryRender, showToast]);

  const handleStartRender = useCallback(async () => {
    const engine = engineRef.current;
    if (!engine || renderAbortRef.current) return;

    const controller = new AbortController();
    renderAbortRef.current = controller;

    try {
      const result = await runOfflineRender(
        engine,
        stateRef.current,
        renderSettings,
        (prog) => setRenderProgress(prog),
        controller.signal,
      );

      if (lastRenderUrlRef.current) {
        URL.revokeObjectURL(lastRenderUrlRef.current);
      }
      lastRenderUrlRef.current = result.url;
      setLastRender(result);

      triggerFileDownload(result.url, result.filename);
      showToast(result.summary, 3600);
    } catch (err) {
      if (isAbortError(err)) {
        showToast('Offline render cancelled');
      } else {
        const msg = err instanceof Error ? err.message : 'An error occurred while rendering';
        showToast(msg, 4500);
      }
    } finally {
      renderAbortRef.current = null;
      setRenderProgress(null);
    }
  }, [renderSettings, showToast]);

  const handleCancelRender = useCallback(() => {
    renderAbortRef.current?.abort();
  }, []);

  const handleDownloadLastRender = useCallback(() => {
    if (!lastRender) return;
    triggerFileDownload(lastRender.url, lastRender.filename);
    showToast(`Downloading ${lastRender.filename}`);
  }, [lastRender, showToast]);

  const showFrameGuide = !isHeadless && activeTab === 'render' && !collapsed && !renderProgress;
  const activeResolutionSpec = getResolutionSpec(renderSettings.resolution);
  const activeStoryLetterbox =
    storyRenderSettings.letterbox && storyRenderSettings.resolution !== 'shorts1080';
  const showWordmark = !isHeadless && !renderProgress && !(inProject && collapsed);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#0b0d12]">
      {/* Isolated WebGL mount node */}
      <div ref={mountRef} className="w-full h-full" />

      {/* Live cinema overlay (letterbox, fades, title card, clock stamp, narrator subtitles) */}
      {inProject && !renderProgress && (
        <CinemaOverlay
          sample={storySample}
          showSubtitles={storySubtitles}
          letterbox={activeStoryLetterbox}
          dockCollapsed={collapsed}
        />
      )}

      {/* Exact aspect-ratio framing guide while configuring offline render */}
      {showFrameGuide && <FrameGuideOverlay resolution={activeResolutionSpec} />}

      {/* Minimal top-left wordmark (hidden in collapsed Cinema Mode; aligned beneath letterbox bar) */}
      {showWordmark && (
        <header
          className={`fixed left-6 z-20 pointer-events-none ${
            inProject && activeStoryLetterbox ? 'top-[calc(7vh+12px)]' : 'top-5'
          }`}
        >
          <h1 className="font-display text-lg font-semibold tracking-tight text-white [text-shadow:0_2px_12px_rgba(0,0,0,0.65)] whitespace-nowrap">
            Block3D Studio
          </h1>
        </header>
      )}

      {/* Brief confirmation toast above dock */}
      {!isHeadless && toast && (
        <div
          role="status"
          className={`fixed left-1/2 -translate-x-1/2 z-30 px-4 py-2 text-xs font-medium text-white bg-[#0e1116]/95 border border-white/15 rounded-lg shadow-xl pointer-events-none whitespace-nowrap max-w-[92vw] truncate ${
            collapsed || renderProgress ? 'bottom-24' : 'bottom-[242px]'
          }`}
        >
          {toast}
        </div>
      )}

      {/* Full narrator script & shot-jump modal */}
      {inProject && scriptOpen && !renderProgress && (
        <ScriptModal
          project={STORY_PROJECT}
          currentShotIndex={storySample.shotIndex}
          onJumpToShot={handleStorySelectShot}
          onClose={() => setScriptOpen(false)}
        />
      )}

      {/* WebGL context loss fallback */}
      {contextLost && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#0b0d12]/95 px-6 text-center">
          <div className="max-w-sm space-y-2">
            <h2 className="font-display text-lg font-semibold text-white">Tampilan 3D terhenti</h2>
            <p className="text-sm text-neutral-300">
              Konteks WebGL terputus sementara. Muat ulang halaman jika tampilan tidak pulih otomatis.
            </p>
          </div>
        </div>
      )}

      {/* Offline render progress overlay (replaces dock while active) */}
      {!isHeadless && renderProgress && (
        <RenderProgressOverlay progress={renderProgress} onCancel={handleCancelRender} />
      )}

      {/* Unified collapsible bottom control dock */}
      {!isHeadless && !renderProgress && (
        <ControlDock
          state={state}
          activeTab={activeTab}
          activeCamera={activeCamera}
          collapsed={collapsed}
          renderSettings={renderSettings}
          codecSupport={codecSupport}
          isRendering={renderProgress !== null}
          lastRender={lastRender}
          storyProject={STORY_PROJECT}
          storySample={storySample}
          storyDuration={STORY_DURATION}
          storyPlaying={storyPlaying}
          storySubtitles={storySubtitles}
          storyAudioEnabled={storyAudioEnabled}
          storyVoiceEnabled={storyVoiceEnabled}
          storyRenderSettings={storyRenderSettings}
          lastStoryRender={lastStoryRender}
          onTabChange={setActiveTab}
          onToggleCollapse={() => setCollapsed((c) => !c)}
          onChange={handlePatch}
          onCameraSelect={handleCameraSelect}
          onSnapshot={handleSnapshot}
          onExportJson={handleExportJson}
          onRenderSettingsChange={handleRenderSettingsChange}
          onStartRender={() => void handleStartRender()}
          onDownloadLastRender={handleDownloadLastRender}
          onStoryTogglePlay={handleStoryTogglePlay}
          onStorySeek={seekStoryTo}
          onStorySelectShot={handleStorySelectShot}
          onStoryPrevShot={handleStoryPrevShot}
          onStoryNextShot={handleStoryNextShot}
          onStoryRestart={handleStoryRestart}
          onStoryToggleSubtitles={() => setStorySubtitles((s) => !s)}
          onStoryToggleAudio={handleStoryToggleAudio}
          onStoryToggleVoice={handleStoryToggleVoice}
          onStoryCinemaMode={handleStoryCinemaMode}
          onOpenScript={() => {
            storyPlayingRef.current = false;
            setStoryPlaying(false);
            setScriptOpen(true);
          }}
          onStoryRenderSettingsChange={handleStoryRenderSettingsChange}
          onStartStoryRender={() => void handleStartStoryRender()}
          onDownloadLastStoryRender={handleDownloadLastStoryRender}
        />
      )}
    </main>
  );
}
