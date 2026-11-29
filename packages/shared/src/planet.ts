import { z } from 'zod';

/* ---------- enums ---------- */

export const ThemeIdSchema = z.enum([
  'forest',
  'ocean',
  'sakura',
  'snow',
  'galaxy',
  'dream',
]);
export type ThemeId = z.infer<typeof ThemeIdSchema>;

export const TimeOfDaySchema = z.enum(['dawn', 'day', 'dusk', 'night']);
export type TimeOfDay = z.infer<typeof TimeOfDaySchema>;

export const LightingMoodSchema = z.enum([
  'warm-golden',
  'soft-moonlight',
  'rose-twilight',
  'crisp-aurora',
]);
export type LightingMood = z.infer<typeof LightingMoodSchema>;

export const BuildingIdSchema = z.enum([
  'none',
  'cottage',
  'cabin',
  'lighthouse',
  'torii',
  'observatory',
  'mushroom',
]);
export type BuildingId = z.infer<typeof BuildingIdSchema>;

export const DecorationIdSchema = z.enum([
  'trees',
  'flowers',
  'grass',
  'pond',
  'lanterns',
  'mushrooms',
  'rocks',
  'clouds',
  'catcorner',
  'butterflies',
]);
export type DecorationId = z.infer<typeof DecorationIdSchema>;

export const CatPresetIdSchema = z.enum([
  'orange-tabby',
  'gray-white',
  'black-white',
  'white-fluffy',
  'calico',
  'ragdoll',
]);
export type CatPresetId = z.infer<typeof CatPresetIdSchema>;

/* ---------- planet ---------- */

/**
 * The full visual recipe of a planet. Deterministic: the same seed + config
 * renders the same world on every client — the server only stores this.
 */
export const PlanetConfigSchema = z.object({
  theme: ThemeIdSchema,
  seed: z.number().int().min(0).max(2_147_483_647),
  terrainColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  timeOfDay: TimeOfDaySchema,
  mood: LightingMoodSchema.optional(),
  building: BuildingIdSchema,
  decorations: z.array(DecorationIdSchema),
});
export type PlanetConfig = z.infer<typeof PlanetConfigSchema>;

/* ---------- cat ---------- */

export const GenderSchema = z.enum(['male', 'female', 'unknown']).optional();
export type Gender = z.infer<typeof GenderSchema>;

const HexColorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/);

export const CatEarStyleSchema = z.enum(['pointed', 'rounded', 'folded']);
export const CatTailStyleSchema = z.enum(['curved', 'fluffy', 'bobtail']);
export const CatCoatPatternSchema = z.enum([
  'preset',
  'solid',
  'tabby',
  'bicolor',
  'calico',
  'pointed',
]);
export const CatFurFluffSchema = z.enum(['short', 'plush', 'long']);
export const CatFaceMarkingSchema = z.enum([
  'none',
  'blaze',
  'forehead-m',
  'beauty-mark',
  'cheeks-blush',
]);
export const CatEyeStyleSchema = z.enum(['round', 'almond', 'sleepy', 'starry']);
export const CatHeadwearSchema = z.enum(['none', 'flower', 'beret', 'crown', 'leaf', 'halo']);
export const CatNeckAccessorySchema = z.enum(['collar', 'scarf', 'bowtie', 'none']);

/** 16-dimension customizable cat appearance parameters (stored as compact JSON). */
export const CatMorphSchema = z.object({
  chubbiness: z.number().min(0.85).max(1.22),
  earScale: z.number().min(0.84).max(1.24),
  earStyle: CatEarStyleSchema,
  tailStyle: CatTailStyleSchema,
  coatPattern: CatCoatPatternSchema,
  furFluff: CatFurFluffSchema,
  faceMarking: CatFaceMarkingSchema,
  pawSocks: z.boolean(),
  eyeStyle: CatEyeStyleSchema,
  leftEyeColor: HexColorSchema,
  rightEyeColor: HexColorSchema,
  noseColor: HexColorSchema,
  headwear: CatHeadwearSchema,
  neckAccessory: CatNeckAccessorySchema,
  collarColor: HexColorSchema,
  hasBell: z.boolean(),
});
export type CatMorphParams = z.infer<typeof CatMorphSchema>;

export const CatProfileSchema = z.object({
  name: z.string().min(1).max(40),
  type: z.enum(['real', 'virtual']).default('virtual'),
  breed: z.string().max(60).optional(),
  gender: GenderSchema,
  birthday: z.string().max(20).optional(),
  personality: z.array(z.string().max(30)).max(12).default([]),
  furColor: z.string().max(9).optional(),
  description: z.string().max(500).optional(),
  presetId: CatPresetIdSchema,
  morph: CatMorphSchema.partial().optional(),
});
export type CatProfile = z.infer<typeof CatProfileSchema>;

/* ---------- user ---------- */

export const UserProfileSchema = z.object({
  id: z.string(),
  displayName: z.string().min(1).max(30),
  createdAt: z.string(),
});
export type UserProfile = z.infer<typeof UserProfileSchema>;

/* ---------- offline archive documents ---------- */

export const CatArchiveSchema = z.object({
  schema: z.literal('cat-planet/cat-model'),
  version: z.literal('1.0'),
  exportedAt: z.string(),
  cat: CatProfileSchema,
});
export type CatArchiveDocument = z.infer<typeof CatArchiveSchema>;

export const PlanetArchiveSchema = z.object({
  schema: z.literal('cat-planet/planet-model'),
  version: z.literal('1.0'),
  exportedAt: z.string(),
  planet: z.object({
    name: z.string().min(1).max(60),
    creator: z.string().max(40).optional(),
    cat: CatProfileSchema,
    config: PlanetConfigSchema,
  }),
});
export type PlanetArchiveDocument = z.infer<typeof PlanetArchiveSchema>;
