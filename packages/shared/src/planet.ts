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
});
export type CatProfile = z.infer<typeof CatProfileSchema>;

/* ---------- user ---------- */

export const UserProfileSchema = z.object({
  id: z.string(),
  displayName: z.string().min(1).max(30),
  createdAt: z.string(),
});
export type UserProfile = z.infer<typeof UserProfileSchema>;
