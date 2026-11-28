import { z } from 'zod';
import { CatProfileSchema, PlanetConfigSchema } from './planet';

/* ---------- planets ---------- */

/** A planet in the community feed. */
export const FeedPlanetSchema = z.object({
  id: z.string(),
  name: z.string().min(1).max(60),
  creator: z.object({
    id: z.string(),
    displayName: z.string(),
  }),
  cat: z.object({
    name: z.string(),
    presetId: z.string(),
  }),
  config: PlanetConfigSchema,
  /** URL of the rendered thumbnail in R2 (may be empty for legacy rows) */
  thumbnailUrl: z.string().url().or(z.literal('')).optional(),
  likeCount: z.number().int().min(0),
  likedByMe: z.boolean().default(false),
  createdAt: z.string(),
});
export type FeedPlanet = z.infer<typeof FeedPlanetSchema>;

/** Create or update one of my planets. */
export const SavePlanetRequestSchema = z.object({
  id: z.string().min(1).max(40).optional(),
  name: z.string().min(1).max(60),
  cat: CatProfileSchema,
  config: PlanetConfigSchema,
  /** base64 data URL captured client-side; server uploads to R2 */
  thumbnailDataUrl: z.string().max(400_000).optional(),
});
export type SavePlanetRequest = z.infer<typeof SavePlanetRequestSchema>;

export const SavePlanetResponseSchema = z.object({
  id: z.string(),
  thumbnailUrl: z.string().optional(),
});
export type SavePlanetResponse = z.infer<typeof SavePlanetResponseSchema>;

/** GET /planets/feed */
export const FeedQuerySchema = z.object({
  sort: z.enum(['latest', 'hot']).default('latest'),
  theme: z
    .enum(['forest', 'ocean', 'sakura', 'snow', 'galaxy', 'dream', 'all'])
    .default('all'),
  cursor: z.string().max(64).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(24),
});
export type FeedQuery = z.infer<typeof FeedQuerySchema>;

export const FeedResponseSchema = z.object({
  planets: z.array(FeedPlanetSchema),
  nextCursor: z.string().optional(),
});
export type FeedResponse = z.infer<typeof FeedResponseSchema>;

/* ---------- session ---------- */

/** POST /session — bootstrap an anonymous identity. */
export const SessionBootstrapSchema = z.object({
  displayName: z.string().min(1).max(30).optional(),
});
export type SessionBootstrap = z.infer<typeof SessionBootstrapSchema>;

export const SessionResponseSchema = z.object({
  token: z.string(),
  user: z.object({
    id: z.string(),
    displayName: z.string(),
    createdAt: z.string(),
  }),
});
export type SessionResponse = z.infer<typeof SessionResponseSchema>;

/** PATCH /me — update display name. */
export const UpdateMeRequestSchema = z.object({
  displayName: z.string().min(1).max(30),
});
export type UpdateMeRequest = z.infer<typeof UpdateMeRequestSchema>;

/* ---------- likes ---------- */

export const LikeResponseSchema = z.object({
  planetId: z.string(),
  likeCount: z.number().int().min(0),
  likedByMe: z.boolean(),
});
export type LikeResponse = z.infer<typeof LikeResponseSchema>;
