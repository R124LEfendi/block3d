export type HairStyleId =
  | 'sidePart'
  | 'bob'
  | 'long'
  | 'ponytail'
  | 'wolfCut'
  | 'bun'
  | 'curly'
  | 'undercut'
  | 'twinTails'
  | 'hijab'
  | 'beanie'
  | 'rainHat'
  | 'wizardHat'
  | 'spikyTop';

export type OutfitId =
  | 'explorer'
  | 'varsity'
  | 'trenchCoat'
  | 'knight'
  | 'hoodie'
  | 'kimono'
  | 'batik'
  | 'chef'
  | 'mage'
  | 'raincoat';

export type ExpressionId =
  | 'neutralTalk'
  | 'bigHappy'
  | 'laugh'
  | 'happyArcs'
  | 'smug'
  | 'worried'
  | 'angryTalk'
  | 'angryFrown'
  | 'hollowShock'
  | 'nervous'
  | 'deadpan'
  | 'scream';

export type ClipId =
  | 'idle'
  | 'walk'
  | 'run'
  | 'wave'
  | 'cheer'
  | 'heroPose'
  | 'talk'
  | 'shrug'
  | 'jump'
  | 'cast';

export type LookId =
  | 'goldenHour'
  | 'nightEmber'
  | 'stormNoir'
  | 'daySun'
  | 'duskMagenta'
  | 'moonlitFrost';

export type WeatherId =
  | 'clear'
  | 'rain'
  | 'storm'
  | 'snow'
  | 'sakura'
  | 'embers';

export type ExteriorSetId =
  | 'townSquare'
  | 'fireQuarter'
  | 'harborWindmill'
  | 'citadelCourtyard';

export type InteriorSetId =
  | 'interiorTavern'
  | 'interiorBakery'
  | 'interiorCottage'
  | 'interiorBlacksmith'
  | 'interiorApothecary'
  | 'interiorGreenhouse';

export type SetId = ExteriorSetId | InteriorSetId;

export function isInteriorSet(id: SetId): id is InteriorSetId {
  return id.startsWith('interior');
}

export type BuildingId =
  | 'clockTower'
  | 'bakery'
  | 'tavern'
  | 'cottage'
  | 'blacksmith'
  | 'apothecary'
  | 'bellShrine'
  | 'watchtower'
  | 'windmill'
  | 'greenhouse';

export type CameraPresetId = 'hero' | 'hair' | 'portrait' | 'wide' | 'landmark';

export type AccessoryKey = 'glasses' | 'scarf' | 'backpack' | 'cape';

export type DockTabId =
  | 'character'
  | 'outfit'
  | 'animation'
  | 'lighting'
  | 'weather'
  | 'buildings'
  | 'render'
  | 'project';

export interface AccessoriesState {
  glasses: boolean;
  scarf: boolean;
  backpack: boolean;
  cape: boolean;
}

export interface StudioState {
  skin: string;
  hairStyle: HairStyleId;
  hairColor: string;
  expression: ExpressionId;
  outfit: OutfitId;
  outfitPrimary: string;
  outfitAccent: string;
  outfitPants: string;
  accessories: AccessoriesState;
  clip: ClipId;
  playing: boolean;
  animSpeed: number;
  turntable: boolean;
  look: LookId;
  sunAzimuth: number; // degrees 0..360 offset
  rimIntensity: number; // 0..2.5
  exposure: number; // 0.7..1.5
  godRays: boolean;
  weather: WeatherId;
  weatherIntensity: number; // 0.2..1.5
  windSpeed: number; // 0..2.0
  audioEnabled: boolean;
  setId: SetId;
  featuredBuilding: BuildingId;
}

export const DEFAULT_STUDIO_STATE: StudioState = {
  skin: '#dfb08c',
  hairStyle: 'long',
  hairColor: '#6d3b22',
  expression: 'bigHappy',
  outfit: 'explorer',
  outfitPrimary: '#244b52',
  outfitAccent: '#d9822b',
  outfitPants: '#2c303a',
  accessories: {
    glasses: false,
    scarf: true,
    backpack: true,
    cape: false,
  },
  clip: 'idle',
  playing: true,
  animSpeed: 1,
  turntable: false,
  look: 'goldenHour',
  sunAzimuth: 0,
  rimIntensity: 1.4,
  exposure: 1.08,
  godRays: true,
  weather: 'clear',
  weatherIntensity: 0.9,
  windSpeed: 0.65,
  audioEnabled: false,
  setId: 'townSquare',
  featuredBuilding: 'clockTower',
};

export interface LabeledOption<T extends string> {
  id: T;
  label: string;
  isNew?: boolean;
}

export const HAIR_OPTIONS: LabeledOption<HairStyleId>[] = [
  { id: 'long', label: 'Panjang Gelombang' },
  { id: 'wolfCut', label: 'Wolf Cut', isNew: true },
  { id: 'ponytail', label: 'Kuncir Kuda' },
  { id: 'sidePart', label: 'Belah Samping' },
  { id: 'bob', label: 'Bob Berlapis' },
  { id: 'undercut', label: 'Undercut', isNew: true },
  { id: 'twinTails', label: 'Kepang Kembar', isNew: true },
  { id: 'bun', label: 'Cepol Tinggi' },
  { id: 'curly', label: 'Keriting Volume' },
  { id: 'spikyTop', label: 'Spiky Modern' },
  { id: 'hijab', label: 'Hijab Drape', isNew: true },
  { id: 'beanie', label: 'Beanie Rajut' },
  { id: 'rainHat', label: 'Topi Hujan' },
  { id: 'wizardHat', label: 'Topi Penyihir', isNew: true },
];

export const OUTFIT_OPTIONS: LabeledOption<OutfitId>[] = [
  { id: 'explorer', label: 'Petualang', isNew: true },
  { id: 'knight', label: 'Zirah Kesatria', isNew: true },
  { id: 'batik', label: 'Kemeja Batik', isNew: true },
  { id: 'trenchCoat', label: 'Mantel Panjang' },
  { id: 'varsity', label: 'Jaket Kampus' },
  { id: 'hoodie', label: 'Hoodie Rajut', isNew: true },
  { id: 'kimono', label: 'Haori Kimono', isNew: true },
  { id: 'mage', label: 'Jubah Penyihir', isNew: true },
  { id: 'chef', label: 'Koki Roti', isNew: true },
  { id: 'raincoat', label: 'Jas Hujan', isNew: true },
];

export const EXPRESSION_OPTIONS: LabeledOption<ExpressionId>[] = [
  { id: 'bigHappy', label: 'Ceria' },
  { id: 'neutralTalk', label: 'Ramah' },
  { id: 'laugh', label: 'Tertawa' },
  { id: 'happyArcs', label: 'Senyum' },
  { id: 'smug', label: 'Percaya Diri' },
  { id: 'worried', label: 'Cemas' },
  { id: 'angryTalk', label: 'Tegas' },
  { id: 'angryFrown', label: 'Marah' },
  { id: 'hollowShock', label: 'Terkejut' },
  { id: 'nervous', label: 'Gugup' },
  { id: 'deadpan', label: 'Datar' },
  { id: 'scream', label: 'Teriak' },
];

export const CLIP_OPTIONS: LabeledOption<ClipId>[] = [
  { id: 'idle', label: 'Santai' },
  { id: 'walk', label: 'Berjalan' },
  { id: 'run', label: 'Berlari' },
  { id: 'wave', label: 'Melambai' },
  { id: 'talk', label: 'Berbicara' },
  { id: 'heroPose', label: 'Pose Heroik' },
  { id: 'cheer', label: 'Bersorak' },
  { id: 'jump', label: 'Melompat' },
  { id: 'shrug', label: 'Angkat Bahu' },
  { id: 'cast', label: 'Sihir' },
];

export const LOOK_OPTIONS: (LabeledOption<LookId> & { swatch: string })[] = [
  { id: 'goldenHour', label: 'Senja Emas', swatch: '#e59247' },
  { id: 'nightEmber', label: 'Malam Bara', swatch: '#b9482e' },
  { id: 'stormNoir', label: 'Badai Dramatis', swatch: '#4a657a' },
  { id: 'daySun', label: 'Siang Cerah', swatch: '#6ba8df' },
  { id: 'duskMagenta', label: 'Lembayung', swatch: '#b56e92' },
  { id: 'moonlitFrost', label: 'Rembulan', swatch: '#3d557a' },
];

export const WEATHER_OPTIONS: LabeledOption<WeatherId>[] = [
  { id: 'clear', label: 'Cerah' },
  { id: 'rain', label: 'Hujan' },
  { id: 'storm', label: 'Badai Petir' },
  { id: 'snow', label: 'Salju' },
  { id: 'sakura', label: 'Kelopak Bunga' },
  { id: 'embers', label: 'Bara Api' },
];

export const SET_OPTIONS: LabeledOption<ExteriorSetId>[] = [
  { id: 'townSquare', label: 'Alun-Alun Kota' },
  { id: 'fireQuarter', label: 'Distrik Bara' },
  { id: 'harborWindmill', label: 'Desa Kincir' },
  { id: 'citadelCourtyard', label: 'Pelataran Benteng' },
];

export const INTERIOR_SET_OPTIONS: LabeledOption<InteriorSetId>[] = [
  { id: 'interiorTavern', label: 'Penginapan' },
  { id: 'interiorBakery', label: 'Toko Roti' },
  { id: 'interiorCottage', label: 'Rumah Kayu' },
  { id: 'interiorBlacksmith', label: 'Pandai Besi' },
  { id: 'interiorApothecary', label: 'Toko Ramuan' },
  { id: 'interiorGreenhouse', label: 'Rumah Kaca' },
];

export const BUILDING_OPTIONS: LabeledOption<BuildingId>[] = [
  { id: 'clockTower', label: 'Menara Jam' },
  { id: 'bakery', label: 'Toko Roti' },
  { id: 'tavern', label: 'Penginapan' },
  { id: 'cottage', label: 'Rumah Kayu' },
  { id: 'blacksmith', label: 'Pandai Besi' },
  { id: 'apothecary', label: 'Toko Ramuan' },
  { id: 'bellShrine', label: 'Balai Lonceng' },
  { id: 'watchtower', label: 'Menara Jaga' },
  { id: 'windmill', label: 'Kincir Angin' },
  { id: 'greenhouse', label: 'Rumah Kaca' },
];

export const CAMERA_OPTIONS: LabeledOption<CameraPresetId>[] = [
  { id: 'hero', label: 'Utama' },
  { id: 'hair', label: 'Rambut' },
  { id: 'portrait', label: 'Potret' },
  { id: 'wide', label: 'Lebar' },
  { id: 'landmark', label: 'Bangunan' },
];

export const HAIR_SWATCHES = [
  { label: 'Hitam Jelaga', color: '#1b1a1e' },
  { label: 'Espresso', color: '#3b2419' },
  { label: 'Kastanye', color: '#6d3b22' },
  { label: 'Karamel', color: '#a86b38' },
  { label: 'Pirang Madu', color: '#d4b06a' },
  { label: 'Tembaga', color: '#a13d24' },
  { label: 'Perak', color: '#d7d8de' },
  { label: 'Zamrud', color: '#2a6f6a' },
  { label: 'Biru Malam', color: '#2c4068' },
];

export const SKIN_SWATCHES = [
  { label: 'Terang', color: '#f3d4bc' },
  { label: 'Kuning Langsat', color: '#dfb08c' },
  { label: 'Sawo Matang', color: '#c0875f' },
  { label: 'Hangat', color: '#9a6440' },
  { label: 'Gelap', color: '#6a412a' },
];

export const OUTFIT_PRIMARY_SWATCHES = [
  { label: 'Toska Gelap', color: '#244b52' },
  { label: 'Merah Marun', color: '#7e262b' },
  { label: 'Biru Kelasi', color: '#25385c' },
  { label: 'Oker Emas', color: '#c68d28' },
  { label: 'Hijau Lumut', color: '#34523b' },
  { label: 'Arang', color: '#2d3138' },
  { label: 'Ungu Plum', color: '#583868' },
  { label: 'Krem Gading', color: '#e6dfd3' },
  { label: 'Cokelat Sadel', color: '#6a442c' },
];

export const OUTFIT_ACCENT_SWATCHES = [
  { label: 'Amber', color: '#d9822b' },
  { label: 'Emas', color: '#e3b84f' },
  { label: 'Krem', color: '#efe8da' },
  { label: 'Merah Bata', color: '#b83c2c' },
  { label: 'Biru Langit', color: '#4d90b8' },
  { label: 'Zamrud', color: '#33856f' },
  { label: 'Kulit Gelap', color: '#3b261b' },
];

export interface CastPreset {
  id: string;
  label: string;
  patch: Partial<StudioState>;
}

/** Cast presets honoring block3d's original data/cast.json characters */
export const CAST_PRESETS: CastPreset[] = [
  {
    id: 'pip',
    label: 'Pip',
    patch: {
      skin: '#d9a27a',
      hairStyle: 'bun',
      hairColor: '#2a6f6a',
      expression: 'bigHappy',
      outfit: 'varsity',
      outfitPrimary: '#c68d28',
      outfitAccent: '#25385c',
      outfitPants: '#232e4a',
      accessories: { glasses: false, scarf: true, backpack: true, cape: false },
    },
  },
  {
    id: 'nana',
    label: 'Nana',
    patch: {
      skin: '#c0875f',
      hairStyle: 'bob',
      hairColor: '#d7d8de',
      expression: 'happyArcs',
      outfit: 'mage',
      outfitPrimary: '#583868',
      outfitAccent: '#e3b84f',
      outfitPants: '#382a42',
      accessories: { glasses: true, scarf: true, backpack: false, cape: true },
    },
  },
  {
    id: 'baker',
    label: 'Baker',
    patch: {
      skin: '#f3d4bc',
      hairStyle: 'beanie',
      hairColor: '#3b2419',
      expression: 'neutralTalk',
      outfit: 'chef',
      outfitPrimary: '#e6dfd3',
      outfitAccent: '#b83c2c',
      outfitPants: '#4e4238',
      accessories: { glasses: false, scarf: false, backpack: false, cape: false },
    },
  },
  {
    id: 'guard',
    label: 'Guard',
    patch: {
      skin: '#9a6440',
      hairStyle: 'undercut',
      hairColor: '#1b1a1e',
      expression: 'smug',
      outfit: 'knight',
      outfitPrimary: '#244b52',
      outfitAccent: '#e3b84f',
      outfitPants: '#2a2d34',
      accessories: { glasses: false, scarf: false, backpack: false, cape: true },
    },
  },
  {
    id: 'aria',
    label: 'Aria',
    patch: {
      skin: '#dfb08c',
      hairStyle: 'long',
      hairColor: '#6d3b22',
      expression: 'bigHappy',
      outfit: 'explorer',
      outfitPrimary: '#244b52',
      outfitAccent: '#d9822b',
      outfitPants: '#2c303a',
      accessories: { glasses: false, scarf: true, backpack: true, cape: false },
    },
  },
];

export const ACCESSORY_OPTIONS: { key: AccessoryKey; label: string }[] = [
  { key: 'glasses', label: 'Kacamata' },
  { key: 'scarf', label: 'Syal' },
  { key: 'backpack', label: 'Ransel' },
  { key: 'cape', label: 'Jubah' },
];

export type RenderFormatId = 'png' | 'pngSequence' | 'mp4' | 'webm' | 'cliBundle';
export type RenderResolutionId = 'hd720' | 'fhd1080' | 'shorts1080' | 'square1080' | 'uhd4k';
export type RenderFps = 24 | 30 | 60;
export type RenderCameraMoveId = 'static' | 'orbit360' | 'dollyIn' | 'panArc';
export type RenderQualityId = 'standard' | 'high';
export type RenderBackgroundId = 'scene' | 'transparent';

export interface OfflineRenderSettings {
  format: RenderFormatId;
  resolution: RenderResolutionId;
  fps: RenderFps;
  duration: number; // seconds (1..15)
  cameraMove: RenderCameraMoveId;
  quality: RenderQualityId;
  background: RenderBackgroundId;
  seed: number;
}

export interface RenderResolutionSpec {
  id: RenderResolutionId;
  label: string;
  aspectLabel: string;
  width: number;
  height: number;
}

export interface VideoCodecSupport {
  checked: boolean;
  mp4: boolean;
  webm: boolean;
}

export interface OfflineRenderProgress {
  phase: 'prepare' | 'render' | 'encode' | 'package';
  label: string;
  frame: number;
  totalFrames: number;
  ratio: number; // 0..1
  etaSeconds: number | null;
}

export interface OfflineRenderResult {
  url: string;
  filename: string;
  sizeBytes: number;
  summary: string;
}

export const DEFAULT_RENDER_SETTINGS: OfflineRenderSettings = {
  format: 'png',
  resolution: 'fhd1080',
  fps: 30,
  duration: 3,
  cameraMove: 'static',
  quality: 'high',
  background: 'scene',
  seed: 42,
};

export const RENDER_FORMAT_OPTIONS: LabeledOption<RenderFormatId>[] = [
  { id: 'png', label: 'Gambar PNG' },
  { id: 'pngSequence', label: 'Urutan PNG (ZIP)' },
  { id: 'mp4', label: 'Video MP4' },
  { id: 'webm', label: 'Video WebM' },
  { id: 'cliBundle', label: 'Paket CLI (ZIP)' },
];

export const RENDER_RESOLUTION_OPTIONS: RenderResolutionSpec[] = [
  { id: 'hd720', label: '720p', aspectLabel: '16:9', width: 1280, height: 720 },
  { id: 'fhd1080', label: '1080p', aspectLabel: '16:9', width: 1920, height: 1080 },
  { id: 'shorts1080', label: 'Shorts 9:16', aspectLabel: '9:16', width: 1080, height: 1920 },
  { id: 'square1080', label: 'Persegi 1:1', aspectLabel: '1:1', width: 1080, height: 1080 },
  { id: 'uhd4k', label: '4K', aspectLabel: '16:9', width: 3840, height: 2160 },
];

export const RENDER_FPS_OPTIONS: RenderFps[] = [24, 30, 60];

export const RENDER_CAMERA_OPTIONS: LabeledOption<RenderCameraMoveId>[] = [
  { id: 'static', label: 'Statis' },
  { id: 'orbit360', label: 'Putar 360°' },
  { id: 'dollyIn', label: 'Dolly Masuk' },
  { id: 'panArc', label: 'Geser Halus' },
];

export function getResolutionSpec(id: RenderResolutionId): RenderResolutionSpec {
  return RENDER_RESOLUTION_OPTIONS.find((r) => r.id === id) ?? RENDER_RESOLUTION_OPTIONS[1];
}
