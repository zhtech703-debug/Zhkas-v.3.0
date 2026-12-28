export type AndroidTier = 'android13+' | 'android12' | 'android7_11' | 'low_ram';

export type BackdropId =
  | 'aurora'
  | 'ocean'
  | 'sage_mist'
  | 'sunset'
  | 'minimal'
  | 'mountains'
  | 'dune'
  | 'leaf'
  | 'custom';

export interface CustomBackdrop {
  dataUrl: string;
  label: string;
}

export interface GlassConfig {
  frost: number;       // 0 - 12 dp
  refraction: number;  // -2.0 - 2.0
  edge: number;        // 4 - 28 dp
  dispersion: number;  // 0 - 1
  shine: number;       // 0 - 1
  depth: number;       // 0 - 1
  shadow: number;      // 0 - 1
  elasticity: number;  // 0 - 2
  tiltShine: boolean;
  postTouchMicroAnim: boolean;
  cornerRadius: number; // px/dp
  tintOpacity: number;  // 0 - 0.65
  darkGlass: boolean;
}

export const DEFAULT_GLASS_CONFIG: GlassConfig = {
  frost: 1,
  refraction: 1.4,
  edge: 16,
  dispersion: 0.45,
  shine: 0.85,
  depth: 0.14,
  shadow: 0.24,
  elasticity: 1.2,
  tiltShine: true,
  postTouchMicroAnim: true,
  cornerRadius: 26,
  tintOpacity: 0.08,
  darkGlass: false,
};

export interface BackdropOption {
  id: BackdropId;
  label: string;
  location: string;
  src: string;
  recommendedDarkGlass: boolean;
}

export const BACKDROP_OPTIONS: BackdropOption[] = [
  {
    id: 'aurora',
    label: 'Lique Aurora',
    location: 'Adaptive Light / Dark',
    src: '',
    recommendedDarkGlass: false,
  },
  {
    id: 'ocean',
    label: 'Samudra',
    location: 'Sky Teal / Deep Sea',
    src: '',
    recommendedDarkGlass: false,
  },
  {
    id: 'sage_mist',
    label: 'Kabut Sage',
    location: 'Warm Olive Minimal',
    src: '',
    recommendedDarkGlass: false,
  },
  {
    id: 'sunset',
    label: 'Senja Kalem',
    location: 'Soft Peach / Dusk',
    src: '',
    recommendedDarkGlass: false,
  },
  {
    id: 'minimal',
    label: 'Polos AMOLED',
    location: 'Hemat baterai Fold',
    src: '',
    recommendedDarkGlass: false,
  },
  {
    id: 'mountains',
    label: 'Blue Ridges',
    location: 'Twilight Alpine',
    src: '/src/assets/images/backdrop_blue_mountains_1798000722597.jpg',
    recommendedDarkGlass: true,
  },
  {
    id: 'dune',
    label: 'Sand Crest',
    location: 'Golden Desert',
    src: '/src/assets/images/backdrop_sand_dune_1798000722332.jpg',
    recommendedDarkGlass: false,
  },
  {
    id: 'leaf',
    label: 'Wet Fern',
    location: 'Botanical Macro',
    src: '/src/assets/images/backdrop_wet_leaf_1798000721435.jpg',
    recommendedDarkGlass: true,
  },
];


export interface TierMeta {
  id: AndroidTier;
  label: string;
  shortLabel: string;
  summary: string;
  capabilities: string;
}

export const ANDROID_TIERS: TierMeta[] = [
  {
    id: 'android13+',
    label: 'Android 13+ (API 33+)',
    shortLabel: 'Android 13+',
    summary: 'Full AGSL RuntimeShader refraction, chromatic dispersion, RenderEffect blur, and specular rim.',
    capabilities: 'Refraction · Frost · Dispersion · Rim · Tilt',
  },
  {
    id: 'android12',
    label: 'Android 12 (API 31–32)',
    shortLabel: 'Android 12',
    summary: 'RenderEffect frosted blur, tint, and specular rim. Optical rim bending is disabled.',
    capabilities: 'Frost · Tint · Rim (No bending)',
  },
  {
    id: 'android7_11',
    label: 'Android 7–11 (API 24–30)',
    shortLabel: 'Android 7–11',
    summary: 'Lightweight translucent tint and crisp specular rim without GPU blur or refraction.',
    capabilities: 'Tint · Rim (No blur, no bending)',
  },
  {
    id: 'low_ram',
    label: 'Low-RAM Fallback',
    shortLabel: 'Low RAM',
    summary: 'Disables GlassFade and sets frost to 0 with stronger tint opacity to preserve 60fps.',
    capabilities: 'Higher tint alpha · Static shine · No GlassFade',
  },
];
