import { CAT_PRESETS, FUR_COLORS } from '../data/presets';
import type { CatMorphParams, PresetId } from '../types';

export const EYE_COLOR_SWATCHES = [
  '#D69A32', // Warm Amber
  '#6EB37E', // Emerald Green
  '#5EA8E6', // Sky Sapphire
  '#C98A54', // Copper Honey
  '#8FA4B8', // Misty Silver
  '#52A8A8', // Jade Teal
  '#C98CA7', // Rose Quartz
] as const;

export const NOSE_COLOR_SWATCHES = [
  '#E0989D', // Sakura Pink
  '#C27C74', // Warm Terracotta
  '#5A453F', // Cocoa Bean
  '#35373E', // Charcoal Slate
] as const;

export const COLLAR_COLOR_SWATCHES = [
  '#9C3E36', // Classic Crimson
  '#3A5F7D', // Slate Navy
  '#4E7358', // Pine Moss
  '#C7944C', // Antique Ochre
  '#8C6074', // Dusty Plum
  '#D9B8B0', // Soft Rose
  '#DDD6C7', // Cream Linen
] as const;

function isHex(val: unknown): val is string {
  return typeof val === 'string' && /^#[0-9a-fA-F]{6}$/.test(val.trim());
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

export function getDefaultCatMorph(presetId: PresetId): CatMorphParams {
  const preset = CAT_PRESETS[presetId] ?? CAT_PRESETS['orange-tabby'];
  return {
    chubbiness: presetId === 'gray-white' || presetId === 'white-fluffy' ? 1.08 : 1.0,
    earScale: 1.0,
    earStyle: presetId === 'gray-white' ? 'rounded' : 'pointed',
    tailStyle: presetId === 'white-fluffy' || presetId === 'ragdoll' ? 'fluffy' : 'curved',
    coatPattern: 'preset',
    furFluff:
      presetId === 'white-fluffy' || presetId === 'ragdoll'
        ? 'long'
        : presetId === 'gray-white'
          ? 'plush'
          : 'short',
    faceMarking: presetId === 'orange-tabby' ? 'forehead-m' : 'none',
    pawSocks:
      presetId === 'orange-tabby' || presetId === 'gray-white' || presetId === 'black-white',
    eyeStyle: presetId === 'ragdoll' ? 'starry' : 'round',
    leftEyeColor: preset.eye,
    rightEyeColor: preset.eye,
    noseColor: preset.nose,
    headwear: 'none',
    neckAccessory: 'collar',
    collarColor: '#9C3E36',
    hasBell: true,
  };
}

export function resolveCatMorph(
  presetId: PresetId,
  partial?: Partial<CatMorphParams>,
): CatMorphParams {
  const base = getDefaultCatMorph(presetId);
  if (!partial) return base;
  return {
    chubbiness:
      typeof partial.chubbiness === 'number' && Number.isFinite(partial.chubbiness)
        ? clamp(partial.chubbiness, 0.85, 1.22)
        : base.chubbiness,
    earScale:
      typeof partial.earScale === 'number' && Number.isFinite(partial.earScale)
        ? clamp(partial.earScale, 0.84, 1.24)
        : base.earScale,
    earStyle: partial.earStyle ?? base.earStyle,
    tailStyle: partial.tailStyle ?? base.tailStyle,
    coatPattern: partial.coatPattern ?? base.coatPattern,
    furFluff: partial.furFluff ?? base.furFluff,
    faceMarking: partial.faceMarking ?? base.faceMarking,
    pawSocks: typeof partial.pawSocks === 'boolean' ? partial.pawSocks : base.pawSocks,
    eyeStyle: partial.eyeStyle ?? base.eyeStyle,
    leftEyeColor: isHex(partial.leftEyeColor) ? partial.leftEyeColor : base.leftEyeColor,
    rightEyeColor: isHex(partial.rightEyeColor) ? partial.rightEyeColor : base.rightEyeColor,
    noseColor: isHex(partial.noseColor) ? partial.noseColor : base.noseColor,
    headwear: partial.headwear ?? base.headwear,
    neckAccessory: partial.neckAccessory ?? base.neckAccessory,
    collarColor: isHex(partial.collarColor) ? partial.collarColor : base.collarColor,
    hasBell: typeof partial.hasBell === 'boolean' ? partial.hasBell : base.hasBell,
  };
}

export function generateHarmoniousCatLook(rng: () => number = Math.random): {
  presetId: PresetId;
  furColor: string;
  morph: CatMorphParams;
} {
  const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(rng() * arr.length)]!;
  const presetIds = Object.keys(CAT_PRESETS) as PresetId[];
  const presetId = pick(presetIds);
  const preset = CAT_PRESETS[presetId];
  const furColor = rng() > 0.45 ? preset.body : pick(FUR_COLORS).value;
  const eyeA = pick(EYE_COLOR_SWATCHES);
  const eyeB = rng() < 0.28 ? pick(EYE_COLOR_SWATCHES) : eyeA;

  return {
    presetId,
    furColor,
    morph: {
      chubbiness: Math.round((0.92 + rng() * 0.24) * 100) / 100,
      earScale: Math.round((0.92 + rng() * 0.22) * 100) / 100,
      earStyle: pick(['pointed', 'rounded', 'folded'] as const),
      tailStyle: pick(['curved', 'fluffy', 'bobtail'] as const),
      coatPattern: pick(['preset', 'solid', 'tabby', 'bicolor', 'calico', 'pointed'] as const),
      furFluff: pick(['short', 'plush', 'long'] as const),
      faceMarking: pick(['none', 'blaze', 'forehead-m', 'beauty-mark', 'cheeks-blush'] as const),
      pawSocks: rng() > 0.38,
      eyeStyle: pick(['round', 'almond', 'sleepy', 'starry'] as const),
      leftEyeColor: eyeA,
      rightEyeColor: eyeB,
      noseColor: pick(NOSE_COLOR_SWATCHES),
      headwear: pick(['none', 'none', 'flower', 'beret', 'crown', 'leaf', 'halo'] as const),
      neckAccessory: pick(['collar', 'scarf', 'bowtie', 'none'] as const),
      collarColor: pick(COLLAR_COLOR_SWATCHES),
      hasBell: rng() > 0.3,
    },
  };
}
