import { useRef } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Download,
  FileText,
  Film,
  Maximize2,
  Mic,
  MicOff,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  SkipBack,
  SkipForward,
  Subtitles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { getTotalFrames } from '../engine/render/offlineBundle';
import { formatBytes, validateRenderSettings } from '../engine/render/offlineRunner';
import { getStoryTotalFrames, validateStoryRenderSettings } from '../engine/render/storyRunner';
import { formatTimecode } from '../projects/story';
import type {
  StoryProject,
  StoryRenderFormatId,
  StoryRenderFps,
  StoryRenderResolutionId,
  StoryRenderSettings,
  StorySample,
} from '../types/story';
import {
  ACCESSORY_OPTIONS,
  BUILDING_OPTIONS,
  CAMERA_OPTIONS,
  CAST_PRESETS,
  CLIP_OPTIONS,
  EXPRESSION_OPTIONS,
  getResolutionSpec,
  HAIR_OPTIONS,
  HAIR_SWATCHES,
  INTERIOR_SET_OPTIONS,
  isInteriorSet,
  LOOK_OPTIONS,
  OUTFIT_ACCENT_SWATCHES,
  OUTFIT_OPTIONS,
  OUTFIT_PRIMARY_SWATCHES,
  RENDER_CAMERA_OPTIONS,
  RENDER_FORMAT_OPTIONS,
  RENDER_FPS_OPTIONS,
  RENDER_RESOLUTION_OPTIONS,
  SET_OPTIONS,
  SKIN_SWATCHES,
  WEATHER_OPTIONS,
  type BuildingId,
  type CameraPresetId,
  type DockTabId,
  type ExteriorSetId,
  type OfflineRenderResult,
  type OfflineRenderSettings,
  type RenderFormatId,
  type StudioState,
  type VideoCodecSupport,
} from '../types/studio';

interface ControlDockProps {
  state: StudioState;
  activeTab: DockTabId;
  activeCamera: CameraPresetId;
  collapsed: boolean;
  renderSettings: OfflineRenderSettings;
  codecSupport: VideoCodecSupport;
  isRendering: boolean;
  lastRender: OfflineRenderResult | null;
  storyProject: StoryProject;
  storySample: StorySample;
  storyDuration: number;
  storyPlaying: boolean;
  storySubtitles: boolean;
  storyAudioEnabled: boolean;
  storyVoiceEnabled: boolean;
  storyRenderSettings: StoryRenderSettings;
  lastStoryRender: OfflineRenderResult | null;
  onTabChange: (tab: DockTabId) => void;
  onToggleCollapse: () => void;
  onChange: (patch: Partial<StudioState>) => void;
  onCameraSelect: (preset: CameraPresetId, overrideBuilding?: BuildingId) => void;
  onSnapshot: () => void;
  onExportJson: () => void;
  onRenderSettingsChange: (patch: Partial<OfflineRenderSettings>) => void;
  onStartRender: () => void;
  onDownloadLastRender: () => void;
  onStoryTogglePlay: () => void;
  onStorySeek: (timeSec: number) => void;
  onStorySelectShot: (shotIndex: number) => void;
  onStoryPrevShot: () => void;
  onStoryNextShot: () => void;
  onStoryRestart: () => void;
  onStoryToggleSubtitles: () => void;
  onStoryToggleAudio: () => void;
  onStoryToggleVoice: () => void;
  onStoryCinemaMode: () => void;
  onOpenScript: () => void;
  onStoryRenderSettingsChange: (patch: Partial<StoryRenderSettings>) => void;
  onStartStoryRender: () => void;
  onDownloadLastStoryRender: () => void;
}

const TABS: { id: DockTabId; label: string }[] = [
  { id: 'project', label: 'Project' },
  { id: 'character', label: 'Character' },
  { id: 'outfit', label: 'Outfit' },
  { id: 'animation', label: 'Animation' },
  { id: 'lighting', label: 'Lighting' },
  { id: 'weather', label: 'Weather' },
  { id: 'buildings', label: 'Buildings' },
  { id: 'render', label: 'Render' },
];

const STORY_FORMAT_OPTIONS: { id: StoryRenderFormatId; label: string }[] = [
  { id: 'mp4', label: 'MP4' },
  { id: 'webm', label: 'WebM' },
  { id: 'cliBundle', label: 'CLI Bundle' },
];

const STORY_RESOLUTION_OPTIONS: { id: StoryRenderResolutionId; label: string }[] = [
  { id: 'hd720', label: '720p' },
  { id: 'fhd1080', label: '1080p' },
  { id: 'shorts1080', label: '9:16' },
];

const STORY_FPS_OPTIONS: StoryRenderFps[] = [24, 30];

function segBtn(active: boolean, disabled = false): string {
  if (disabled) {
    return 'px-2.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 bg-white/[0.03] text-neutral-500 cursor-not-allowed';
  }
  return `px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400 focus-visible:outline-offset-1 ${
    active
      ? 'bg-amber-500 text-[#0c0e12]'
      : 'bg-white/[0.06] text-neutral-200 hover:bg-white/[0.12] hover:text-white'
  }`;
}

function getRenderCtaLabel(format: RenderFormatId): string {
  if (format === 'png') return 'Render PNG';
  if (format === 'cliBundle') return 'Download CLI Bundle';
  return 'Start Render';
}

function toggleBtn(active: boolean, disabled = false): string {
  if (disabled) {
    return 'px-2.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 bg-white/[0.03] text-neutral-500 cursor-not-allowed';
  }
  return `px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400 focus-visible:outline-offset-1 ${
    active
      ? 'bg-white/[0.15] text-amber-300'
      : 'bg-white/[0.06] text-neutral-300 hover:bg-white/[0.12] hover:text-white'
  }`;
}

function getStoryRenderCtaLabel(format: StoryRenderFormatId): string {
  return format === 'cliBundle' ? 'Download CLI Bundle' : 'Render Film';
}

export function ControlDock({
  state,
  activeTab,
  activeCamera,
  collapsed,
  renderSettings,
  codecSupport,
  isRendering,
  lastRender,
  storyProject,
  storySample,
  storyDuration,
  storyPlaying,
  storySubtitles,
  storyAudioEnabled,
  storyVoiceEnabled,
  storyRenderSettings,
  lastStoryRender,
  onTabChange,
  onToggleCollapse,
  onChange,
  onCameraSelect,
  onSnapshot,
  onExportJson,
  onRenderSettingsChange,
  onStartRender,
  onDownloadLastRender,
  onStoryTogglePlay,
  onStorySeek,
  onStorySelectShot,
  onStoryPrevShot,
  onStoryNextShot,
  onStoryRestart,
  onStoryToggleSubtitles,
  onStoryToggleAudio,
  onStoryToggleVoice,
  onStoryCinemaMode,
  onOpenScript,
  onStoryRenderSettingsChange,
  onStartStoryRender,
  onDownloadLastStoryRender,
}: ControlDockProps) {
  const lastExteriorSetRef = useRef<ExteriorSetId>('townSquare');
  const inInterior = isInteriorSet(state.setId);
  if (!isInteriorSet(state.setId)) {
    lastExteriorSetRef.current = state.setId;
  }

  const isVideoFormat = renderSettings.format === 'mp4' || renderSettings.format === 'webm';
  const resSpec = getResolutionSpec(renderSettings.resolution);
  const totalFrames = getTotalFrames(renderSettings);
  const renderError = validateRenderSettings(renderSettings, codecSupport);

  const inProject = activeTab === 'project';
  const storyResSpec = getResolutionSpec(storyRenderSettings.resolution);
  const storyTotalFrames = getStoryTotalFrames(storyProject, storyRenderSettings);
  const storyRenderError = validateStoryRenderSettings(storyRenderSettings, codecSupport);
  const isStoryPortrait = storyRenderSettings.resolution === 'shorts1080';

  return (
    <div
      className={`fixed bottom-4 left-1/2 -translate-x-1/2 z-20 w-[min(1200px,96vw)] flex flex-col items-center transition-transform duration-200 ease-out pointer-events-none ${
        collapsed ? 'translate-y-[calc(100%-16px)]' : 'translate-y-0'
      }`}
    >
      {/* Collapse / expand handle attached to top edge of dock (exact 32px height pairs with bottom-4) */}
      <div className="flex items-center gap-1.5">
        {collapsed && inProject && (
          <button
            type="button"
            onClick={onStoryTogglePlay}
            aria-label={storyPlaying ? 'Pause film' : 'Play film'}
            className="pointer-events-auto h-8 flex items-center gap-1.5 px-3 text-xs font-medium text-neutral-100 bg-[#0e1116]/95 border border-b-0 border-white/12 rounded-t-lg hover:text-white hover:bg-[#161b23]/95 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400"
          >
            {storyPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{storyPlaying ? 'Pause' : 'Play'}</span>
          </button>
        )}
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-expanded={!collapsed}
          aria-label={collapsed ? 'Open control panel' : 'Hide control panel'}
          className="pointer-events-auto h-8 flex items-center gap-1.5 px-3.5 text-xs font-medium text-neutral-200 bg-[#0e1116]/95 border border-b-0 border-white/12 rounded-t-lg hover:text-white hover:bg-[#161b23]/95 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400"
        >
          {collapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          <span>{collapsed ? 'Open Controls' : 'Hide'}</span>
        </button>
      </div>

      {/* Main unified bottom dock (solid/opaque rgba, no backdrop-blur over WebGL) */}
      <div className="pointer-events-auto w-full bg-[#0e1116]/95 border border-white/12 rounded-xl shadow-2xl overflow-hidden">
        {/* Top bar: 8 category tabs + camera presets (or story timecode) + export actions */}
        <div className="flex items-center justify-between gap-2.5 px-3 py-2 border-b border-white/10 overflow-x-auto studio-scroll">
          <div className="flex items-center gap-1 shrink-0" role="tablist" aria-label="Studio categories">
            {TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onTabChange(tab.id)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400 ${
                    active
                      ? 'bg-white/[0.14] text-amber-400'
                      : 'text-neutral-300 hover:text-white hover:bg-white/[0.06]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 shrink-0 pl-2.5 border-l border-white/10">
            {inProject ? (
              <div className="hidden sm:flex items-center gap-2 px-1 font-mono tabular-nums text-[11px] text-neutral-300 whitespace-nowrap shrink-0">
                <span>
                  {formatTimecode(storySample.time)} / {formatTimecode(storyDuration)}
                </span>
                <span className="text-neutral-500">·</span>
                <span className="text-neutral-400">
                  Shot {String(storySample.shot.index).padStart(2, '0')}/{storyProject.shots.length}
                </span>
              </div>
            ) : (
              <div className="hidden sm:flex items-center gap-0.5">
                {CAMERA_OPTIONS.map((cam) => (
                  <button
                    key={cam.id}
                    type="button"
                    onClick={() => onCameraSelect(cam.id)}
                    className={`px-1.5 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400 ${
                      activeCamera === cam.id
                        ? 'text-amber-400 bg-amber-500/15'
                        : 'text-neutral-400 hover:text-neutral-100'
                    }`}
                  >
                    {cam.id === 'landmark' && inInterior ? 'Focus' : cam.label}
                  </button>
                ))}
              </div>
            )}

            <div className="flex items-center gap-1.5 pl-2 border-l border-white/10">
              <button
                type="button"
                onClick={onSnapshot}
                title="Save PNG image"
                className="flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium text-neutral-200 bg-white/[0.07] hover:bg-white/[0.14] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400"
              >
                <Camera className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Photo</span>
              </button>
              <button
                type="button"
                onClick={onExportJson}
                title={inProject ? 'Export video project JSON' : 'Export character data cast.json'}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-300 ${
                  activeTab === 'render' || inProject
                    ? 'text-neutral-200 bg-white/[0.07] hover:bg-white/[0.14]'
                    : 'text-[#0c0e12] bg-amber-500 hover:bg-amber-400'
                }`}
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export</span>
              </button>
            </div>
          </div>
        </div>

        {/* Active tab content area */}
        <div className="px-4 py-3 min-h-[108px] flex flex-col justify-center gap-2.5">
          {inProject && (
            <>
              {/* Row 1: Transport controls, timeline scrubber, and viewing toggles */}
              <div className="flex items-center gap-3 overflow-x-auto studio-scroll pb-0.5">
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={onStoryTogglePlay}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0c0e12] bg-white hover:bg-neutral-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400"
                  >
                    {storyPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    <span>{storyPlaying ? 'Pause' : 'Play'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onStoryPrevShot}
                    title="Previous shot"
                    aria-label="Previous shot"
                    className="p-1.5 text-neutral-200 bg-white/[0.06] hover:bg-white/[0.14] hover:text-white rounded-md transition-colors shrink-0 cursor-pointer"
                  >
                    <SkipBack className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={onStoryNextShot}
                    title="Next shot"
                    aria-label="Next shot"
                    className="p-1.5 text-neutral-200 bg-white/[0.06] hover:bg-white/[0.14] hover:text-white rounded-md transition-colors shrink-0 cursor-pointer"
                  >
                    <SkipForward className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={onStoryRestart}
                    title="Replay from start"
                    aria-label="Replay from start"
                    className="p-1.5 text-neutral-200 bg-white/[0.06] hover:bg-white/[0.14] hover:text-white rounded-md transition-colors shrink-0 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>

                <input
                  type="range"
                  min={0}
                  max={storyDuration}
                  step={0.05}
                  value={Math.min(storyDuration, Math.max(0, storySample.time))}
                  aria-label="Film timeline"
                  onChange={(e) => onStorySeek(parseFloat(e.target.value))}
                  className="studio-slider flex-1 min-w-[140px]"
                />

                <div className="flex items-center gap-1.5 shrink-0 pl-2.5 border-l border-white/10">
                  <button
                    type="button"
                    onClick={onStoryCinemaMode}
                    title="Cinema fullscreen mode"
                    className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-neutral-200 bg-white/[0.06] hover:bg-white/[0.14] hover:text-white rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                    <span>Cinema</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={storySubtitles}
                    onClick={onStoryToggleSubtitles}
                    title="Show or hide narrator subtitles"
                    className={`flex items-center gap-1.5 ${toggleBtn(storySubtitles)}`}
                  >
                    <Subtitles className="w-3.5 h-3.5" />
                    <span>Subtitle</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={storyAudioEnabled}
                    onClick={onStoryToggleAudio}
                    title="Toggle background music and clock ticks"
                    className={`flex items-center gap-1.5 ${toggleBtn(storyAudioEnabled)}`}
                  >
                    {storyAudioEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                    <span>Audio</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={storyVoiceEnabled && storyAudioEnabled}
                    onClick={onStoryToggleVoice}
                    title="Preview narrator voice (browser Web Speech)"
                    className={`flex items-center gap-1.5 ${toggleBtn(storyVoiceEnabled && storyAudioEnabled)}`}
                  >
                    {storyVoiceEnabled && storyAudioEnabled ? (
                      <Mic className="w-3.5 h-3.5" />
                    ) : (
                      <MicOff className="w-3.5 h-3.5" />
                    )}
                    <span>Narrator</span>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenScript}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-neutral-200 bg-white/[0.06] hover:bg-white/[0.14] hover:text-white rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Script</span>
                  </button>
                </div>
              </div>

              {/* Row 2: 12-shot clickable storyboard strip */}
              <div className="flex items-center gap-1.5 overflow-x-auto studio-scroll pb-0.5" aria-label="Shot list">
                <span className="text-[11px] text-neutral-400 pr-1.5 shrink-0 whitespace-nowrap">Shots</span>
                {storyProject.shots.map((shot, idx) => (
                  <button
                    key={shot.id}
                    type="button"
                    onClick={() => onStorySelectShot(idx)}
                    title={`${String(shot.index).padStart(2, '0')}. ${shot.shortTitle} (${shot.locationLabel})`}
                    className={segBtn(idx === storySample.shotIndex)}
                  >
                    <span className="font-mono tabular-nums opacity-75 mr-1">
                      {String(shot.index).padStart(2, '0')}
                    </span>
                    {shot.shortTitle}
                  </button>
                ))}
              </div>

              {/* Row 3: Full-project offline video export */}
              <div className="flex items-center gap-3 overflow-x-auto studio-scroll">
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-[11px] text-neutral-400 pr-1 whitespace-nowrap">Render</span>
                  {STORY_FORMAT_OPTIONS.map((opt) => {
                    const unsupported =
                      (opt.id === 'mp4' && codecSupport.checked && !codecSupport.mp4) ||
                      (opt.id === 'webm' && codecSupport.checked && !codecSupport.webm);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={unsupported}
                        title={
                          unsupported
                            ? `Encoder ${opt.label} tidak didukung di browser ini`
                            : undefined
                        }
                        onClick={() => onStoryRenderSettingsChange({ format: opt.id })}
                        className={segBtn(storyRenderSettings.format === opt.id, unsupported)}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-1 shrink-0 pl-2.5 border-l border-white/10">
                  {STORY_RESOLUTION_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onStoryRenderSettingsChange({ resolution: opt.id })}
                      className={segBtn(storyRenderSettings.resolution === opt.id)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1 shrink-0 pl-2.5 border-l border-white/10">
                  {STORY_FPS_OPTIONS.map((fps) => (
                    <button
                      key={fps}
                      type="button"
                      onClick={() => onStoryRenderSettingsChange({ fps })}
                      className={segBtn(storyRenderSettings.fps === fps)}
                    >
                      {fps} FPS
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1 shrink-0 pl-2.5 border-l border-white/10">
                  <button
                    type="button"
                    aria-pressed={storyRenderSettings.burnSubtitles}
                    title="Burn subtitles permanently into the video"
                    onClick={() =>
                      onStoryRenderSettingsChange({ burnSubtitles: !storyRenderSettings.burnSubtitles })
                    }
                    className={toggleBtn(storyRenderSettings.burnSubtitles)}
                  >
                    Burn Text
                  </button>
                  <button
                    type="button"
                    disabled={isStoryPortrait}
                    aria-pressed={storyRenderSettings.letterbox && !isStoryPortrait}
                    title={
                      isStoryPortrait
                        ? 'Letterbox is not used for vertical 9:16 format'
                        : 'Tampilkan bingkai sinema atas dan bawah'
                    }
                    onClick={() =>
                      onStoryRenderSettingsChange({ letterbox: !storyRenderSettings.letterbox })
                    }
                    className={toggleBtn(storyRenderSettings.letterbox && !isStoryPortrait, isStoryPortrait)}
                  >
                    Letterbox
                  </button>
                </div>

                <div className="ml-auto flex items-center gap-2 shrink-0 pl-2">
                  {storyRenderError ? (
                    <span className="text-[11px] text-amber-300 whitespace-nowrap shrink-0">
                      {storyRenderError}
                    </span>
                  ) : (
                    <span className="font-mono tabular-nums text-[11px] text-neutral-400 whitespace-nowrap shrink-0">
                      {storyTotalFrames} frame · {storyResSpec.width}×{storyResSpec.height}
                    </span>
                  )}

                  {lastStoryRender && (
                    <button
                      type="button"
                      onClick={onDownloadLastStoryRender}
                      className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-amber-300 bg-amber-500/12 hover:bg-amber-500/22 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download ({formatBytes(lastStoryRender.sizeBytes)})</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={isRendering || storyRenderError !== null}
                    onClick={onStartStoryRender}
                    className={`flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-300 ${
                      isRendering || storyRenderError !== null
                        ? 'bg-white/[0.06] text-neutral-500 cursor-not-allowed'
                        : 'bg-amber-500 hover:bg-amber-400 text-[#0c0e12] cursor-pointer'
                    }`}
                  >
                    <Film className="w-3.5 h-3.5" />
                    <span>{getStoryRenderCtaLabel(storyRenderSettings.format)}</span>
                  </button>
                </div>
              </div>
            </>
          )}
          {activeTab === 'character' && (
            <>
              <div className="flex items-center gap-4 overflow-x-auto studio-scroll py-1.5 -my-1">
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-[11px] text-neutral-400 pr-1 whitespace-nowrap">Preset</span>
                  {CAST_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onChange(preset.patch)}
                      className="px-2 py-1 text-[11px] font-medium text-neutral-200 bg-white/[0.06] hover:bg-white/[0.14] rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5 shrink-0 pl-3 border-l border-white/10">
                  <span className="text-[11px] text-neutral-400 pr-1 whitespace-nowrap">Rambut</span>
                  {HAIR_SWATCHES.map((sw) => (
                    <button
                      key={sw.color}
                      type="button"
                      title={sw.label}
                      aria-label={`Warna rambut ${sw.label}`}
                      onClick={() => onChange({ hairColor: sw.color })}
                      className={`w-5 h-5 rounded-full shrink-0 cursor-pointer transition-transform ${
                        state.hairColor.toLowerCase() === sw.color.toLowerCase()
                          ? 'ring-2 ring-amber-400 ring-offset-2 ring-offset-[#0e1116] scale-105'
                          : 'ring-1 ring-white/20 hover:scale-110'
                      }`}
                      style={{ backgroundColor: sw.color }}
                    />
                  ))}
                </div>

                <div className="flex items-center gap-1.5 shrink-0 pl-3 border-l border-white/10">
                  <span className="text-[11px] text-neutral-400 pr-1 whitespace-nowrap">Kulit</span>
                  {SKIN_SWATCHES.map((sw) => (
                    <button
                      key={sw.color}
                      type="button"
                      title={sw.label}
                      aria-label={`Warna kulit ${sw.label}`}
                      onClick={() => onChange({ skin: sw.color })}
                      className={`w-5 h-5 rounded-full shrink-0 cursor-pointer transition-transform ${
                        state.skin.toLowerCase() === sw.color.toLowerCase()
                          ? 'ring-2 ring-amber-400 ring-offset-2 ring-offset-[#0e1116] scale-105'
                          : 'ring-1 ring-white/20 hover:scale-110'
                      }`}
                      style={{ backgroundColor: sw.color }}
                    />
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto studio-scroll pb-0.5">
                <span className="text-[11px] text-neutral-400 pr-1.5 shrink-0 whitespace-nowrap">Gaya</span>
                {HAIR_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChange({ hairStyle: opt.id })}
                    className={segBtn(state.hairStyle === opt.id)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto studio-scroll pb-0.5">
                <span className="text-[11px] text-neutral-400 pr-1.5 shrink-0 whitespace-nowrap">Ekspresi</span>
                {EXPRESSION_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChange({ expression: opt.id })}
                    className={segBtn(state.expression === opt.id)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </>
          )}

          {activeTab === 'outfit' && (
            <>
              <div className="flex items-center gap-1.5 overflow-x-auto studio-scroll pb-0.5">
                <span className="text-[11px] text-neutral-400 pr-1.5 shrink-0 whitespace-nowrap">Busana</span>
                {OUTFIT_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChange({ outfit: opt.id })}
                    className={segBtn(state.outfit === opt.id)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-4 overflow-x-auto studio-scroll py-1.5 -my-1">
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-[11px] text-neutral-400 pr-1 whitespace-nowrap">Utama</span>
                  {OUTFIT_PRIMARY_SWATCHES.map((sw) => (
                    <button
                      key={sw.color}
                      type="button"
                      title={sw.label}
                      aria-label={`Warna utama ${sw.label}`}
                      onClick={() => onChange({ outfitPrimary: sw.color })}
                      className={`w-5 h-5 rounded-full shrink-0 cursor-pointer transition-transform ${
                        state.outfitPrimary.toLowerCase() === sw.color.toLowerCase()
                          ? 'ring-2 ring-amber-400 ring-offset-2 ring-offset-[#0e1116]'
                          : 'ring-1 ring-white/20 hover:scale-110'
                      }`}
                      style={{ backgroundColor: sw.color }}
                    />
                  ))}
                </div>

                <div className="flex items-center gap-1.5 shrink-0 pl-3 border-l border-white/10">
                  <span className="text-[11px] text-neutral-400 pr-1 whitespace-nowrap">Aksen</span>
                  {OUTFIT_ACCENT_SWATCHES.map((sw) => (
                    <button
                      key={sw.color}
                      type="button"
                      title={sw.label}
                      aria-label={`Warna aksen ${sw.label}`}
                      onClick={() => onChange({ outfitAccent: sw.color })}
                      className={`w-5 h-5 rounded-full shrink-0 cursor-pointer transition-transform ${
                        state.outfitAccent.toLowerCase() === sw.color.toLowerCase()
                          ? 'ring-2 ring-amber-400 ring-offset-2 ring-offset-[#0e1116]'
                          : 'ring-1 ring-white/20 hover:scale-110'
                      }`}
                      style={{ backgroundColor: sw.color }}
                    />
                  ))}
                </div>

                <div className="flex items-center gap-1.5 shrink-0 pl-3 border-l border-white/10">
                  <span className="text-[11px] text-neutral-400 pr-1 whitespace-nowrap">Aksesori</span>
                  {ACCESSORY_OPTIONS.map((acc) => {
                    const on = state.accessories[acc.key];
                    return (
                      <button
                        key={acc.key}
                        type="button"
                        aria-pressed={on}
                        onClick={() =>
                          onChange({
                            accessories: { ...state.accessories, [acc.key]: !on },
                          })
                        }
                        className={segBtn(on)}
                      >
                        {acc.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {activeTab === 'animation' && (
            <>
              <div className="flex items-center gap-1.5 overflow-x-auto studio-scroll pb-0.5">
                <span className="text-[11px] text-neutral-400 pr-1.5 shrink-0 whitespace-nowrap">Gerakan</span>
                {CLIP_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChange({ clip: opt.id, playing: true })}
                    className={segBtn(state.clip === opt.id)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-5">
                <button
                  type="button"
                  onClick={() => onChange({ playing: !state.playing })}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-neutral-100 bg-white/[0.08] hover:bg-white/[0.15] rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  {state.playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  <span>{state.playing ? 'Pause' : 'Play'}</span>
                </button>

                <label className="flex items-center gap-3 text-xs text-neutral-300">
                  <span className="whitespace-nowrap">Kecepatan</span>
                  <input
                    type="range"
                    min={0.25}
                    max={2}
                    step={0.05}
                    value={state.animSpeed}
                    onChange={(e) => onChange({ animSpeed: parseFloat(e.target.value) })}
                    className="studio-slider w-36"
                  />
                  <span className="font-mono tabular-nums text-[11px] text-neutral-200 w-9">
                    {state.animSpeed.toFixed(2)}x
                  </span>
                </label>

                <button
                  type="button"
                  aria-pressed={state.turntable}
                  onClick={() => onChange({ turntable: !state.turntable })}
                  className={`flex items-center gap-1.5 ${segBtn(state.turntable)}`}
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  <span>Orbit Camera</span>
                </button>
              </div>
            </>
          )}

          {activeTab === 'lighting' && (
            <>
              <div className="flex items-center gap-1.5 overflow-x-auto studio-scroll pb-0.5">
                <span className="text-[11px] text-neutral-400 pr-1.5 shrink-0 whitespace-nowrap">Suasana</span>
                {LOOK_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChange({ look: opt.id })}
                    className={`flex items-center gap-2 ${segBtn(state.look === opt.id)}`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-sm shrink-0 ring-1 ring-black/25"
                      style={{ backgroundColor: opt.swatch }}
                    />
                    <span>{opt.label}</span>
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-5">
                <label className="flex items-center gap-2.5 text-xs text-neutral-300">
                  <span className="whitespace-nowrap">Arah Matahari</span>
                  <input
                    type="range"
                    min={0}
                    max={360}
                    step={2}
                    value={state.sunAzimuth}
                    onChange={(e) => onChange({ sunAzimuth: parseFloat(e.target.value) })}
                    className="studio-slider w-28"
                  />
                  <span className="font-mono tabular-nums text-[11px] text-neutral-200 w-9">
                    {Math.round(state.sunAzimuth)}°
                  </span>
                </label>

                <label className="flex items-center gap-2.5 text-xs text-neutral-300">
                  <span className="whitespace-nowrap">Cahaya Tepi</span>
                  <input
                    type="range"
                    min={0}
                    max={2.4}
                    step={0.05}
                    value={state.rimIntensity}
                    onChange={(e) => onChange({ rimIntensity: parseFloat(e.target.value) })}
                    className="studio-slider w-24"
                  />
                  <span className="font-mono tabular-nums text-[11px] text-neutral-200 w-8">
                    {state.rimIntensity.toFixed(1)}
                  </span>
                </label>

                <label className="flex items-center gap-2.5 text-xs text-neutral-300">
                  <span className="whitespace-nowrap">Eksposur</span>
                  <input
                    type="range"
                    min={0.75}
                    max={1.45}
                    step={0.02}
                    value={state.exposure}
                    onChange={(e) => onChange({ exposure: parseFloat(e.target.value) })}
                    className="studio-slider w-24"
                  />
                  <span className="font-mono tabular-nums text-[11px] text-neutral-200 w-8">
                    {state.exposure.toFixed(2)}
                  </span>
                </label>

                <button
                  type="button"
                  aria-pressed={state.godRays}
                  onClick={() => onChange({ godRays: !state.godRays })}
                  className={segBtn(state.godRays)}
                >
                  Berkas Sinar
                </button>
              </div>
            </>
          )}

          {activeTab === 'weather' && (
            <>
              <div className="flex items-center gap-1.5 overflow-x-auto studio-scroll pb-0.5">
                <span className="text-[11px] text-neutral-400 pr-1.5 shrink-0 whitespace-nowrap">Cuaca</span>
                {WEATHER_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      const patch: Partial<StudioState> = { weather: opt.id };
                      if (opt.id === 'storm') patch.look = 'stormNoir';
                      if (opt.id === 'embers' && state.look === 'daySun') patch.look = 'nightEmber';
                      onChange(patch);
                    }}
                    className={segBtn(state.weather === opt.id)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-5">
                <label className="flex items-center gap-2.5 text-xs text-neutral-300">
                  <span className="whitespace-nowrap">Intensitas</span>
                  <input
                    type="range"
                    min={0.2}
                    max={1.5}
                    step={0.05}
                    value={state.weatherIntensity}
                    onChange={(e) => onChange({ weatherIntensity: parseFloat(e.target.value) })}
                    className="studio-slider w-32"
                  />
                  <span className="font-mono tabular-nums text-[11px] text-neutral-200 w-10">
                    {Math.round(state.weatherIntensity * 100)}%
                  </span>
                </label>

                <label className="flex items-center gap-2.5 text-xs text-neutral-300">
                  <span className="whitespace-nowrap">Angin</span>
                  <input
                    type="range"
                    min={0}
                    max={2}
                    step={0.05}
                    value={state.windSpeed}
                    onChange={(e) => onChange({ windSpeed: parseFloat(e.target.value) })}
                    className="studio-slider w-32"
                  />
                  <span className="font-mono tabular-nums text-[11px] text-neutral-200 w-10">
                    {state.windSpeed.toFixed(1)}x
                  </span>
                </label>

                <button
                  type="button"
                  aria-pressed={state.audioEnabled}
                  onClick={() => onChange({ audioEnabled: !state.audioEnabled })}
                  className={`flex items-center gap-1.5 ${segBtn(state.audioEnabled)}`}
                >
                  {state.audioEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                  <span>{state.audioEnabled ? 'Audio On' : 'Ambient Audio'}</span>
                </button>
              </div>
            </>
          )}

          {activeTab === 'buildings' && (
            <>
              <div className="flex items-center gap-1.5 overflow-x-auto studio-scroll pb-0.5">
                <span className="text-[11px] text-neutral-400 pr-1.5 shrink-0 whitespace-nowrap">Distrik</span>
                {SET_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChange({ setId: opt.id })}
                    className={segBtn(state.setId === opt.id)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto studio-scroll pb-0.5" aria-label="Ruangan interior">
                <span className="text-[11px] text-neutral-400 pr-1.5 shrink-0 whitespace-nowrap">Interior</span>
                {INTERIOR_SET_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-label={`Interior ${opt.label}`}
                    onClick={() => {
                      const nextPreset: CameraPresetId =
                        activeCamera === 'wide' || activeCamera === 'hair' || activeCamera === 'portrait'
                          ? activeCamera
                          : 'hero';
                      if (!inInterior && activeCamera === 'landmark') {
                        onCameraSelect(nextPreset);
                      }
                      onChange({ setId: opt.id });
                    }}
                    className={segBtn(state.setId === opt.id)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto studio-scroll pb-0.5">
                <span className="text-[11px] text-neutral-400 pr-1.5 shrink-0 whitespace-nowrap">Aset Utama</span>
                {BUILDING_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      onChange(
                        inInterior
                          ? { setId: lastExteriorSetRef.current, featuredBuilding: opt.id }
                          : { featuredBuilding: opt.id },
                      );
                      onCameraSelect('landmark', opt.id);
                    }}
                    className={segBtn(!inInterior && state.featuredBuilding === opt.id)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </>
          )}
          {activeTab === 'render' && (
            <>
              {/* Row 1: Output format + background cutout */}
              <div className="flex items-center gap-4 overflow-x-auto studio-scroll pb-0.5">
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-[11px] text-neutral-400 pr-1 whitespace-nowrap">Format</span>
                  {RENDER_FORMAT_OPTIONS.map((opt) => {
                    const unsupported =
                      (opt.id === 'mp4' && codecSupport.checked && !codecSupport.mp4) ||
                      (opt.id === 'webm' && codecSupport.checked && !codecSupport.webm);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={unsupported}
                        title={
                          unsupported
                            ? `Encoder ${opt.label} tidak didukung di browser ini`
                            : undefined
                        }
                        onClick={() => {
                          const patch: Partial<OfflineRenderSettings> = { format: opt.id };
                          if ((opt.id === 'mp4' || opt.id === 'webm') && renderSettings.background === 'transparent') {
                            patch.background = 'scene';
                          }
                          onRenderSettingsChange(patch);
                        }}
                        className={segBtn(renderSettings.format === opt.id, unsupported)}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-1.5 shrink-0 pl-3 border-l border-white/10">
                  <span className="text-[11px] text-neutral-400 pr-1 whitespace-nowrap">Background</span>
                  <button
                    type="button"
                    onClick={() => onRenderSettingsChange({ background: 'scene' })}
                    className={segBtn(renderSettings.background === 'scene')}
                  >
                    Scene
                  </button>
                  <button
                    type="button"
                    disabled={isVideoFormat}
                    title={
                      isVideoFormat
                        ? 'Transparent background is only available for PNG, PNG Sequence, and CLI Bundle'
                        : 'Render character only with transparent alpha background'
                    }
                    onClick={() => onRenderSettingsChange({ background: 'transparent' })}
                    className={segBtn(renderSettings.background === 'transparent' && !isVideoFormat, isVideoFormat)}
                  >
                    Transparan
                  </button>
                </div>
              </div>

              {/* Row 2: Resolution + quality + deterministic seed + concise summary */}
              <div className="flex items-center gap-4 overflow-x-auto studio-scroll pb-0.5">
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-[11px] text-neutral-400 pr-1 whitespace-nowrap">Resolusi</span>
                  {RENDER_RESOLUTION_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onRenderSettingsChange({ resolution: opt.id })}
                      className={segBtn(renderSettings.resolution === opt.id)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5 shrink-0 pl-3 border-l border-white/10">
                  <span className="text-[11px] text-neutral-400 pr-1 whitespace-nowrap">Kualitas</span>
                  <button
                    type="button"
                    onClick={() => onRenderSettingsChange({ quality: 'standard' })}
                    className={segBtn(renderSettings.quality === 'standard')}
                  >
                    Standar
                  </button>
                  <button
                    type="button"
                    onClick={() => onRenderSettingsChange({ quality: 'high' })}
                    className={segBtn(renderSettings.quality === 'high')}
                  >
                    Tinggi
                  </button>
                </div>

                <label className="flex items-center gap-1.5 shrink-0 pl-3 border-l border-white/10 text-[11px] text-neutral-400">
                  <span className="whitespace-nowrap">Seed</span>
                  <input
                    type="number"
                    min={1}
                    max={99999}
                    step={1}
                    aria-label="Seed cuaca dan partikel"
                    value={renderSettings.seed}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10);
                      onRenderSettingsChange({ seed: Number.isFinite(val) ? Math.max(1, Math.min(99999, val)) : 42 });
                    }}
                    className="w-16 px-2 py-1 text-xs font-mono tabular-nums text-neutral-100 bg-white/[0.06] border border-white/12 rounded-md focus:outline-none focus:border-amber-400"
                  />
                </label>

                {renderError ? (
                  <span className="ml-auto text-[11px] text-amber-300 whitespace-nowrap shrink-0">
                    {renderError}
                  </span>
                ) : (
                  <span className="ml-auto font-mono tabular-nums text-[11px] text-neutral-400 whitespace-nowrap shrink-0">
                    {totalFrames} frame · {resSpec.width}×{resSpec.height}
                  </span>
                )}
              </div>

              {/* Row 3: Timing & camera motion + primary render action */}
              <div className="flex items-center gap-4 overflow-x-auto studio-scroll">
                {renderSettings.format === 'png' ? (
                  <span className="text-xs text-neutral-400 whitespace-nowrap shrink-0">
                    Captures the current pose at full resolution with no pause or frame drop.
                  </span>
                ) : (
                  <>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[11px] text-neutral-400 pr-1 whitespace-nowrap">FPS</span>
                      {RENDER_FPS_OPTIONS.map((fps) => (
                        <button
                          key={fps}
                          type="button"
                          onClick={() => onRenderSettingsChange({ fps })}
                          className={segBtn(renderSettings.fps === fps)}
                        >
                          {fps}
                        </button>
                      ))}
                    </div>

                    <label className="flex items-center gap-2 shrink-0 text-xs text-neutral-300">
                      <span className="whitespace-nowrap">Duration</span>
                      <input
                        type="range"
                        min={1}
                        max={15}
                        step={0.5}
                        value={renderSettings.duration}
                        onChange={(e) => onRenderSettingsChange({ duration: parseFloat(e.target.value) })}
                        className="studio-slider w-24"
                      />
                      <span className="font-mono tabular-nums text-[11px] text-neutral-200 w-14 text-right whitespace-nowrap shrink-0">
                        {renderSettings.duration.toFixed(1)} s
                      </span>
                    </label>

                    <div className="flex items-center gap-1.5 shrink-0 pl-3 border-l border-white/10">
                      <span className="text-[11px] text-neutral-400 pr-1 whitespace-nowrap">Camera</span>
                      {RENDER_CAMERA_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onRenderSettingsChange({ cameraMove: opt.id })}
                          className={segBtn(renderSettings.cameraMove === opt.id)}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </>
                )}

                <div className="ml-auto flex items-center gap-2 shrink-0 pl-2">
                  {lastRender && (
                    <button
                      type="button"
                      onClick={onDownloadLastRender}
                      className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-amber-300 bg-amber-500/12 hover:bg-amber-500/22 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download ({formatBytes(lastRender.sizeBytes)})</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={isRendering || renderError !== null}
                    onClick={onStartRender}
                    className={`flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-300 ${
                      isRendering || renderError !== null
                        ? 'bg-white/[0.06] text-neutral-500 cursor-not-allowed'
                        : 'bg-amber-500 hover:bg-amber-400 text-[#0c0e12] cursor-pointer'
                    }`}
                  >
                    <Film className="w-3.5 h-3.5" />
                    <span>{getRenderCtaLabel(renderSettings.format)}</span>
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
