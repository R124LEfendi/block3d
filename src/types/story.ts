import type {
  AccessoriesState,
  BuildingId,
  ClipId,
  ExpressionId,
  HairStyleId,
  LookId,
  OutfitId,
  RenderResolutionId,
  SetId,
  WeatherId,
} from './studio';

export type Vec3Tuple = [number, number, number];
export type ClockTuple = [number, number]; // [hours, minutes]

export interface StoryCharacterLook {
  id: string;
  name: string;
  skin: string;
  hairStyle: HairStyleId;
  hairColor: string;
  outfit: OutfitId;
  outfitPrimary: string;
  outfitAccent: string;
  outfitPants: string;
  accessories: AccessoriesState;
}

export interface StoryActorTrack {
  characterId: string;
  expression: ExpressionId;
  expressionAfter?: { at: number; expression: ExpressionId }; // normalized 0..1 within shot
  clip: ClipId;
  animSpeed: number;
  startPos: Vec3Tuple;
  endPos?: Vec3Tuple;
  startRotY: number;
  endRotY?: number;
}

export interface StoryCameraTrack {
  startPos: Vec3Tuple;
  endPos: Vec3Tuple;
  startTarget: Vec3Tuple;
  endTarget: Vec3Tuple;
  fov: number;
  endFov?: number;
  easing?: 'linear' | 'smooth' | 'easeOut' | 'easeInOut';
}

export interface StoryTitleCard {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  startLocal: number;
  endLocal: number;
  fadeDuration?: number;
  placement?: 'center' | 'upper';
}

export interface StoryNarrationLine {
  id: string;
  startLocal: number;
  endLocal: number;
  text: string;
}

export interface StoryShot {
  id: string;
  index: number;
  shortTitle: string;
  locationLabel: string;
  visualNote: string;
  duration: number;
  setId: SetId;
  featuredBuilding: BuildingId;
  look: LookId;
  sunAzimuth?: number;
  rimIntensity?: number;
  exposure?: number;
  godRays?: boolean;
  weather: WeatherId;
  weatherIntensity?: number;
  windSpeed?: number;
  clockStart?: ClockTuple;
  clockEnd?: ClockTuple;
  clockLabel?: string;
  actor: StoryActorTrack | null;
  camera: StoryCameraTrack;
  narration: StoryNarrationLine[];
  titleCard?: StoryTitleCard;
  fadeIn?: number;
  fadeOut?: number;
  fadeOutHold?: number;
  flashIn?: number;
  bellCue?: boolean;
  tickCue?: boolean;
  droneLevel?: number; // 0..1 tension bed intensity
  seed: number;
}

export interface StoryProject {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  premise: string;
  genre: string;
  language: string;
  characters: Record<string, StoryCharacterLook>;
  shots: StoryShot[];
}

export interface StorySample {
  time: number;
  duration: number;
  shot: StoryShot;
  shotIndex: number;
  shotStart: number;
  localTime: number;
  progress: number; // 0..1
  character: StoryCharacterLook | null;
  actorVisible: boolean;
  actorPos: Vec3Tuple;
  actorRotY: number;
  expression: ExpressionId;
  clip: ClipId;
  animSpeed: number;
  camera: {
    position: Vec3Tuple;
    target: Vec3Tuple;
    fov: number;
  };
  clockTime: ClockTuple | null;
  clockLabel: string | null;
  subtitle: {
    id: string;
    text: string;
    opacity: number;
  } | null;
  titleCard: {
    title: string;
    subtitle?: string;
    eyebrow?: string;
    opacity: number;
    placement: 'center' | 'upper';
  } | null;
  fadeBlack: number; // 0..1
  flashWhite: number; // 0..1
}

export type StoryRenderFormatId = 'mp4' | 'webm' | 'cliBundle';
export type StoryRenderResolutionId = Extract<RenderResolutionId, 'hd720' | 'fhd1080' | 'shorts1080'>;
export type StoryRenderFps = 24 | 30;

export interface StoryRenderSettings {
  format: StoryRenderFormatId;
  resolution: StoryRenderResolutionId;
  fps: StoryRenderFps;
  burnSubtitles: boolean;
  letterbox: boolean;
  quality: 'standard' | 'high';
}

export const DEFAULT_STORY_RENDER_SETTINGS: StoryRenderSettings = {
  format: 'mp4',
  resolution: 'hd720',
  fps: 24,
  burnSubtitles: true,
  letterbox: true,
  quality: 'high',
};
