export type Lang = 'en' | 'zh';

export type { TranslationKey } from './i18n/en';

export type ThemeId = 'forest' | 'ocean' | 'sakura' | 'snow' | 'galaxy' | 'dream';
export type TimeOfDay = 'dawn' | 'day' | 'dusk' | 'night';
export type LightingMood = 'warm-golden' | 'soft-moonlight' | 'rose-twilight' | 'crisp-aurora';
export type BuildingId =
  | 'none'
  | 'cottage'
  | 'cabin'
  | 'lighthouse'
  | 'torii'
  | 'observatory'
  | 'mushroom';

export type DecorationId =
  | 'trees'
  | 'flowers'
  | 'grass'
  | 'pond'
  | 'lanterns'
  | 'mushrooms'
  | 'rocks'
  | 'clouds'
  | 'catcorner'
  | 'butterflies';

export type CatTypeId = 'real' | 'virtual';
export type Gender = 'male' | 'female' | 'unknown';
export type PresetId =
  | 'orange-tabby'
  | 'gray-white'
  | 'black-white'
  | 'white-fluffy'
  | 'calico'
  | 'ragdoll';

export type { CatMorphParams } from '@cat-planet/shared';
import type { CatMorphParams } from '@cat-planet/shared';

export type CameraPresetId = 'overview' | 'cat' | 'building' | 'pond';
export type PlanetViewMode = 'orbit' | 'courtyard';
export type CatBehaviorMode = 'roam' | 'stay';

export interface Cat {
  id: string;
  type: CatTypeId;
  name: string;
  breed?: string;
  gender?: Gender;
  birthday?: string;
  personality: string[];
  furColor?: string;
  description?: string;
  photo?: string;
  presetId: PresetId;
  morph?: Partial<CatMorphParams>;
  createdAt: number;
}

export interface PlanetConfig {
  theme: ThemeId;
  seed: number;
  terrainColor?: string;
  timeOfDay: TimeOfDay;
  /** color temperature of the light rig, independent of sun position */
  mood?: LightingMood;
  building: BuildingId;
  decorations: DecorationId[];
}

export type Visibility = 'private' | 'link' | 'public';

export interface CatPlanet {
  id: string;
  name: string;
  catId: string;
  config: PlanetConfig;
  /** private by default for new planets; public planets join the community feed */
  visibility: Visibility;
  /** real 3D capture captured at save time (data URL); cards prefer this */
  thumbnail?: string;
  /** 'own' = created in studio, 'imported' = saved from a shared link; absent = official sample */
  origin?: 'own' | 'imported';
  /** original creator for imported planets */
  creator?: string;
  createdAt: number;
  updatedAt: number;
}

export interface SamplePlanet {
  id: string;
  planetName: string;
  creator: string;
  baseLikes: number;
  cat: { name: string; presetId: PresetId };
  config: PlanetConfig;
}

export interface SharedPlanetPayload {
  planetName: string;
  catName: string;
  presetId: PresetId;
  /** display name of the person who shared it */
  creator?: string;
  config: PlanetConfig;
}
