import type { BuildingId, DecorationId, ThemeId, TimeOfDay } from '../types';

export interface ThemeDef {
  id: ThemeId;
  /** terrain palette: [deep, base, high, peak] */
  terrain: [string, string, string, string];
  /** dirt/stone color for the winding paths */
  pathColor: string;
  /** override swatches users can pick from */
  terrainSwatches: { key: string; value?: string }[];
  water: {
    level: number; // relative to planet radius offset
    shallow: string;
    deep: string;
    opacity: number;
    roughness: number;
    ice?: boolean;
  } | null;
  atmosphere: string;
  trees: {
    shape: 'pine' | 'round' | 'sakura' | 'palm' | 'crystal';
    trunk: string;
    foliage: string[];
    count: number;
  };
  flowers: string[];
  grass: string;
  rocks: string;
  mushroomColors: string[];
  particles: 'dust' | 'petals' | 'snow' | 'stardust' | 'bubbles' | 'spores';
  particleColor: string;
  defaultBuilding: BuildingId;
  defaultDecorations: DecorationId[];
  /** 2D thumbnail painter hints */
  thumb: { base: string; light: string; dark: string; water: string };
}

export const THEMES: Record<ThemeId, ThemeDef> = {
  forest: {
    id: 'forest',
    pathColor: '#b49a72',
    terrain: ['#3f6b46', '#5d8a55', '#7fae6a', '#a8c98a'],
    terrainSwatches: [
      { key: 'studio.terrain.default', value: undefined },
      { key: 'studio.terrain.meadow', value: '#77a35e' },
      { key: 'studio.terrain.deepforest', value: '#33593f' },
      { key: 'studio.terrain.terracotta', value: '#b4794f' },
      { key: 'studio.terrain.mint', value: '#8fc7a0' },
    ],
    water: { level: -0.1, shallow: '#8fd4d9', deep: '#2b6f88', opacity: 0.9, roughness: 0.12 },
    atmosphere: '#8fd0e8',
    trees: { shape: 'pine', trunk: '#6d4a33', foliage: ['#3e7048', '#548b58', '#2f5c3c'], count: 62 },
    flowers: ['#f3e37c', '#e8a9b8', '#eef0f4', '#c9a7e8'],
    grass: '#6fae63',
    rocks: '#8d949c',
    mushroomColors: ['#c96f5a', '#e0e0dc'],
    particles: 'dust',
    particleColor: '#ffe9b0',
    defaultBuilding: 'cottage',
    defaultDecorations: ['trees', 'flowers', 'grass', 'pond', 'lanterns', 'rocks', 'clouds', 'catcorner', 'butterflies'],
    thumb: { base: '#5d8a55', light: '#a8c98a', dark: '#33593f', water: '#5fb0c9' },
  },
  ocean: {
    id: 'ocean',
    pathColor: '#cbb27c',
    terrain: ['#b7a068', '#c9b27c', '#dbc98f', '#e8dcab'],
    terrainSwatches: [
      { key: 'studio.terrain.default', value: undefined },
      { key: 'studio.terrain.dune', value: '#dcc687' },
      { key: 'studio.terrain.mint', value: '#9ecfa8' },
      { key: 'studio.terrain.terracotta', value: '#c98f6a' },
      { key: 'studio.terrain.meadow', value: '#83a86a' },
    ],
    water: { level: -0.12, shallow: '#7fd4d0', deep: '#176e85', opacity: 0.88, roughness: 0.1 },
    atmosphere: '#7fd4e8',
    trees: { shape: 'palm', trunk: '#8a6244', foliage: ['#4f9e5c', '#63b46e'], count: 30 },
    flowers: ['#f6b8c8', '#f3e37c', '#ffffff'],
    grass: '#a3c47f',
    rocks: '#b0b6ba',
    mushroomColors: ['#e8b0c0'],
    particles: 'bubbles',
    particleColor: '#cfeef5',
    defaultBuilding: 'lighthouse',
    defaultDecorations: ['trees', 'flowers', 'grass', 'pond', 'rocks', 'clouds', 'catcorner', 'butterflies'],
    thumb: { base: '#d9c98d', light: '#f2ecd2', dark: '#a98e56', water: '#3aa8c4' },
  },
  sakura: {
    id: 'sakura',
    pathColor: '#a8a094',
    terrain: ['#7f9e6a', '#98b57d', '#b3caa0', '#d3e3c2'],
    terrainSwatches: [
      { key: 'studio.terrain.default', value: undefined },
      { key: 'studio.terrain.meadow', value: '#a8bd8a' },
      { key: 'studio.terrain.lavender', value: '#b3a3c9' },
      { key: 'studio.terrain.mint', value: '#a5ccb0' },
      { key: 'studio.terrain.dune', value: '#d0b98f' },
    ],
    water: { level: -0.08, shallow: '#a8cfe0', deep: '#2d4f63', opacity: 0.85, roughness: 0.15 },
    atmosphere: '#f2c1d0',
    trees: { shape: 'sakura', trunk: '#5f4636', foliage: ['#f2b8c8', '#eaa0b5', '#f7d0da'], count: 55 },
    flowers: ['#ffffff', '#f7d0da', '#f3e37c'],
    grass: '#88ab6e',
    rocks: '#a8a4b0',
    mushroomColors: ['#e8b0c0', '#d9c9e8'],
    particles: 'petals',
    particleColor: '#f7c4d2',
    defaultBuilding: 'torii',
    defaultDecorations: ['trees', 'flowers', 'grass', 'pond', 'lanterns', 'clouds', 'catcorner', 'butterflies'],
    thumb: { base: '#98b57d', light: '#f2b8c8', dark: '#5f7a52', water: '#8fb8d9' },
  },
  snow: {
    id: 'snow',
    pathColor: '#cfd9e2',
    terrain: ['#9fb4cc', '#c6d6e6', '#e4edf4', '#f7fbff'],
    terrainSwatches: [
      { key: 'studio.terrain.default', value: undefined },
      { key: 'studio.terrain.mint', value: '#cfe0d8' },
      { key: 'studio.terrain.lavender', value: '#c9c9e0' },
      { key: 'studio.terrain.deepforest', value: '#8ba3b5' },
    ],
    water: { level: -0.14, shallow: '#b8d8e8', deep: '#5582a3', opacity: 0.92, roughness: 0.4, ice: true },
    atmosphere: '#bfe0f2',
    trees: { shape: 'pine', trunk: '#5a4636', foliage: ['#2f5548', '#3c6355', '#e8f0f4'], count: 58 },
    flowers: ['#d9e8f2'],
    grass: '#c6d6e0',
    rocks: '#aeb8c2',
    mushroomColors: ['#c96f5a'],
    particles: 'snow',
    particleColor: '#ffffff',
    defaultBuilding: 'cabin',
    defaultDecorations: ['trees', 'rocks', 'pond', 'clouds', 'catcorner'],
    thumb: { base: '#c6d6e6', light: '#f7fbff', dark: '#8ba3b8', water: '#a8cfe0' },
  },
  galaxy: {
    id: 'galaxy',
    pathColor: '#6a6288',
    terrain: ['#3a3355', '#4e4670', '#635a8a', '#7f76a8'],
    terrainSwatches: [
      { key: 'studio.terrain.default', value: undefined },
      { key: 'studio.terrain.lavender', value: '#6a5f8f' },
      { key: 'studio.terrain.deepforest', value: '#3d3560' },
      { key: 'studio.terrain.terracotta', value: '#7f5560' },
    ],
    water: null,
    atmosphere: '#9f8fe8',
    trees: { shape: 'crystal', trunk: '#5a5480', foliage: ['#8f7fe0', '#b0a0f0', '#6fc0d9'], count: 40 },
    flowers: ['#c0b0f5', '#7fd9e8', '#f0c0e0'],
    grass: '#5d5480',
    rocks: '#4a4460',
    mushroomColors: ['#8f7fe0'],
    particles: 'stardust',
    particleColor: '#c0b0ff',
    defaultBuilding: 'observatory',
    defaultDecorations: ['trees', 'flowers', 'rocks', 'catcorner'],
    thumb: { base: '#4e4670', light: '#8f7fe0', dark: '#2e2845', water: '#6fc0d9' },
  },
  dream: {
    id: 'dream',
    pathColor: '#c4b3a4',
    terrain: ['#a8a0d9', '#bfb8e8', '#d8d0f0', '#ece5f7'],
    terrainSwatches: [
      { key: 'studio.terrain.default', value: undefined },
      { key: 'studio.terrain.lavender', value: '#c5b8e0' },
      { key: 'studio.terrain.mint', value: '#b8dcd0' },
      { key: 'studio.terrain.dune', value: '#e0c9b0' },
    ],
    water: { level: -0.12, shallow: '#d0c0ec', deep: '#5a6a92', opacity: 0.7, roughness: 0.2 },
    atmosphere: '#d9c0f0',
    trees: { shape: 'round', trunk: '#a08a94', foliage: ['#c9a8d9', '#e0c0e8', '#b0c9e8'], count: 45 },
    flowers: ['#f0c0e0', '#c0d9f5', '#f5e0c0'],
    grass: '#c0b8e0',
    rocks: '#b0a8c9',
    mushroomColors: ['#e8a8c9', '#a8c9e8', '#c9a8e8'],
    particles: 'spores',
    particleColor: '#ecd9ff',
    defaultBuilding: 'mushroom',
    defaultDecorations: ['trees', 'flowers', 'mushrooms', 'grass', 'clouds', 'catcorner', 'butterflies'],
    thumb: { base: '#bfb8e8', light: '#ece5f7', dark: '#8a82b5', water: '#c9b8e8' },
  },
};

export interface TimeOfDayDef {
  id: TimeOfDay;
  sun: { color: string; intensity: number; position: [number, number, number] };
  ambient: { color: string; intensity: number };
  hemisphere: { sky: string; ground: string; intensity: number };
  stars: number;
  moon: boolean;
  windowGlow: number;
  fog: string;
}

export const TIME_OF_DAY: Record<TimeOfDay, TimeOfDayDef> = {
  dawn: {
    id: 'dawn',
    sun: { color: '#ffb28a', intensity: 2.1, position: [-7, 2.5, 4] },
    ambient: { color: '#8890c0', intensity: 0.55 },
    hemisphere: { sky: '#c9a0b8', ground: '#4a5568', intensity: 0.4 },
    stars: 0.4,
    moon: false,
    windowGlow: 0.35,
    fog: '#2a2440',
  },
  day: {
    id: 'day',
    sun: { color: '#fff3de', intensity: 2.6, position: [6, 7, 4] },
    ambient: { color: '#a8bcd8', intensity: 0.85 },
    hemisphere: { sky: '#bcd4e8', ground: '#5a6a58', intensity: 0.55 },
    stars: 0.12,
    moon: false,
    windowGlow: 0,
    fog: '#101828',
  },
  dusk: {
    id: 'dusk',
    sun: { color: '#ff9e6b', intensity: 2.0, position: [7, 1.5, -4] },
    ambient: { color: '#8a7fae', intensity: 0.6 },
    hemisphere: { sky: '#d99a7f', ground: '#3a4258', intensity: 0.45 },
    stars: 0.5,
    moon: false,
    windowGlow: 0.7,
    fog: '#2e1f35',
  },
  night: {
    id: 'night',
    sun: { color: '#a9c0ec', intensity: 1.9, position: [-6, 5, -3] },
    ambient: { color: '#6a789f', intensity: 0.62 },
    hemisphere: { sky: '#42548a', ground: '#232c40', intensity: 0.5 },
    stars: 1,
    moon: true,
    windowGlow: 1,
    fog: '#0c1220',
  },
};

/* ---------- lighting moods: color temperature of the rig ---------- */

export interface LightingMoodDef {
  id: import('../types').LightingMood;
  sun: string;
  fill: string;
  ground: string;
  rim: string;
}

export const LIGHTING_MOODS: Record<import('../types').LightingMood, LightingMoodDef> = {
  'warm-golden': { id: 'warm-golden', sun: '#ffd8a6', fill: '#8faad9', ground: '#3a2923', rim: '#b4d1ff' },
  'soft-moonlight': { id: 'soft-moonlight', sun: '#d2e2ff', fill: '#6e88bf', ground: '#1f2638', rim: '#96c2ff' },
  'rose-twilight': { id: 'rose-twilight', sun: '#ffc9d4', fill: '#a696ce', ground: '#382436', rim: '#ffd5b8' },
  'crisp-aurora': { id: 'crisp-aurora', sun: '#cbe8f5', fill: '#7da7d9', ground: '#222842', rim: '#b4a4f0' },
};
