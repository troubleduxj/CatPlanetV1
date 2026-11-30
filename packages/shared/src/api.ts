import { z } from 'zod';
import { CatProfileSchema, PlanetConfigSchema } from './planet';

/* ---------- cats ---------- */

/** PUT /me/cats/:id — upsert one of my cats. */
export const SaveCatRequestSchema = CatProfileSchema;
export type SaveCatRequest = z.infer<typeof SaveCatRequestSchema>;

export const MyCatSchema = CatProfileSchema.extend({
  id: z.string(),
  createdAt: z.string(),
});
export type MyCat = z.infer<typeof MyCatSchema>;

export const MyCatsResponseSchema = z.object({
  cats: z.array(MyCatSchema),
});
export type MyCatsResponse = z.infer<typeof MyCatsResponseSchema>;

/* ---------- visibility ---------- */

export const VisibilitySchema = z.enum(['private', 'link', 'public']);
export type Visibility = z.infer<typeof VisibilitySchema>;

/* ---------- planets ---------- */

/** A planet in the community feed. */
export const FeedPlanetSchema = z.object({
  id: z.string(),
  name: z.string().min(1).max(60),
  creator: z.object({
    id: z.string(),
    displayName: z.string(),
    handle: z.string().nullable(),
    /** whether the current viewer follows this creator */
    followedByMe: z.boolean().default(false),
  }),
  cat: z.object({
    name: z.string(),
    presetId: z.string(),
  }),
  config: PlanetConfigSchema,
  /** absolute URL of the rendered thumbnail (may be empty for legacy rows) */
  thumbnailUrl: z.string().url().or(z.literal('')).optional(),
  likeCount: z.number().int().min(0),
  likedByMe: z.boolean().default(false),
  createdAt: z.string(),
});
export type FeedPlanet = z.infer<typeof FeedPlanetSchema>;

/** PUT /me/planets/:id — create or update one of my planets. */
export const SavePlanetRequestSchema = z.object({
  name: z.string().min(1).max(60),
  /** must reference a cat owned by the caller */
  catId: z.string().min(1).max(40),
  config: PlanetConfigSchema,
  /** defaults to private for new planets; omitted on update keeps current */
  visibility: VisibilitySchema.optional(),
  /** base64 data URL captured client-side; server decodes into R2 */
  thumbnailDataUrl: z.string().max(400_000).optional(),
});
export type SavePlanetRequest = z.infer<typeof SavePlanetRequestSchema>;

export const SavePlanetResponseSchema = z.object({
  id: z.string(),
  thumbnailUrl: z.string().optional(),
});
export type SavePlanetResponse = z.infer<typeof SavePlanetResponseSchema>;

export const MyPlanetSchema = z.object({
  id: z.string(),
  name: z.string(),
  catId: z.string(),
  config: PlanetConfigSchema,
  visibility: VisibilitySchema,
  thumbnailUrl: z.string().optional(),
  likeCount: z.number().int().min(0),
  createdAt: z.string(),
  updatedAt: z.string(),
});

/** PATCH /me/planets/:id/visibility */
export const UpdateVisibilityRequestSchema = z.object({
  visibility: VisibilitySchema,
});
export type UpdateVisibilityRequest = z.infer<typeof UpdateVisibilityRequestSchema>;

/* ---------- comments ---------- */

export const CommentSchema = z.object({
  id: z.string(),
  body: z.string(),
  createdAt: z.string(),
  deleted: z.boolean(),
  author: z.object({
    id: z.string(),
    displayName: z.string(),
    handle: z.string().nullable(),
  }),
  /** viewer may soft-delete this comment (author or planet owner) */
  canDelete: z.boolean(),
});
export type Comment = z.infer<typeof CommentSchema>;

export const CommentsResponseSchema = z.object({
  comments: z.array(CommentSchema),
  nextCursor: z.string().optional(),
});
export type CommentsResponse = z.infer<typeof CommentsResponseSchema>;

export const CreateCommentRequestSchema = z.object({
  body: z.string().min(1).max(500),
});
export type CreateCommentRequest = z.infer<typeof CreateCommentRequestSchema>;
export type MyPlanet = z.infer<typeof MyPlanetSchema>;

export const MyPlanetsResponseSchema = z.object({
  planets: z.array(MyPlanetSchema),
});
export type MyPlanetsResponse = z.infer<typeof MyPlanetsResponseSchema>;

/** GET /planets/feed */
export const FeedQuerySchema = z.object({
  sort: z.enum(['latest', 'hot']).default('latest'),
  /** all = everyone public; following = only creators the viewer follows */
  scope: z.enum(['all', 'following']).default('all'),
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

/** GET /planets/starfield — curated blend of blessed + newly lit public stars for the 3D starfield */
export const StarfieldQuerySchema = z.object({
  scope: z.enum(['all', 'following']).default('all'),
  theme: z
    .enum(['forest', 'ocean', 'sakura', 'snow', 'galaxy', 'dream', 'all'])
    .default('all'),
  limit: z.coerce.number().int().min(1).max(120).default(80),
});
export type StarfieldQuery = z.infer<typeof StarfieldQuerySchema>;

export const StarfieldResponseSchema = z.object({
  planets: z.array(FeedPlanetSchema),
});
export type StarfieldResponse = z.infer<typeof StarfieldResponseSchema>;

/* ---------- session & identity ---------- */

/** POST /session — bootstrap an anonymous identity. */
export const SessionBootstrapSchema = z.object({
  displayName: z.string().min(1).max(30).optional(),
});
export type SessionBootstrap = z.infer<typeof SessionBootstrapSchema>;

/** The identity attached to a session token. */
export const UserRoleSchema = z.enum(['user', 'admin']);
export type UserRole = z.infer<typeof UserRoleSchema>;

export const SessionUserSchema = z.object({
  id: z.string(),
  displayName: z.string(),
  createdAt: z.string(),
  /** null for anonymous accounts */
  email: z.string().nullable(),
  /** null until the user claims a profile address */
  handle: z.string().nullable(),
  /** true once the account has an email credential */
  registered: z.boolean(),
  /** handle may be changed exactly once */
  handleChanged: z.boolean(),
  /** 'admin' when granted via DB role or ADMIN_EMAILS allowlist */
  role: UserRoleSchema.default('user'),
});
export type SessionUser = z.infer<typeof SessionUserSchema>;

export const SessionResponseSchema = z.object({
  token: z.string(),
  user: SessionUserSchema,
});
export type SessionResponse = z.infer<typeof SessionResponseSchema>;

/** POST /session/register — create a registered account. */
export const RegisterRequestSchema = z.object({
  email: z.string().email().max(120),
  password: z.string().min(8).max(100),
  displayName: z.string().min(1).max(30).optional(),
});
export type RegisterRequest = z.infer<typeof RegisterRequestSchema>;

/** POST /session/login */
export const LoginRequestSchema = z.object({
  email: z.string().email().max(120),
  password: z.string().min(8).max(100),
});
export type LoginRequest = z.infer<typeof LoginRequestSchema>;

/** POST /session/forgot-password */
export const ForgotPasswordRequestSchema = z.object({
  email: z.string().email().max(120),
});
export type ForgotPasswordRequest = z.infer<typeof ForgotPasswordRequestSchema>;

/** POST /session/reset-password */
export const ResetPasswordRequestSchema = z.object({
  token: z.string().min(16).max(200),
  password: z.string().min(8).max(100),
});
export type ResetPasswordRequest = z.infer<typeof ResetPasswordRequestSchema>;

/** POST /me/change-password */
export const ChangePasswordRequestSchema = z.object({
  currentPassword: z.string().min(8).max(100),
  newPassword: z.string().min(8).max(100),
});
export type ChangePasswordRequest = z.infer<typeof ChangePasswordRequestSchema>;

/** POST /me/link-email — upgrade an anonymous account in place. */
export const LinkEmailRequestSchema = z.object({
  email: z.string().email().max(120),
  password: z.string().min(8).max(100),
});
export type LinkEmailRequest = z.infer<typeof LinkEmailRequestSchema>;

/** PATCH /me/handle — claim or change the profile address (once). */
export const UpdateHandleRequestSchema = z.object({
  handle: z
    .string()
    .regex(/^[a-z0-9][a-z0-9-]{2,29}$/)
    .refine((v) => !/--/.test(v), 'no consecutive dashes'),
});
export type UpdateHandleRequest = z.infer<typeof UpdateHandleRequestSchema>;

/** PATCH /me — update display name and/or bio. */
export const UpdateMeRequestSchema = z.object({
  displayName: z.string().min(1).max(30).optional(),
  bio: z.string().max(200).optional(),
});
export type UpdateMeRequest = z.infer<typeof UpdateMeRequestSchema>;

/* ---------- profiles & follows ---------- */

export const ProfileSchema = z.object({
  id: z.string(),
  displayName: z.string(),
  handle: z.string(),
  bio: z.string().nullable(),
  createdAt: z.string(),
  followers: z.number().int().min(0),
  following: z.number().int().min(0),
  planetCount: z.number().int().min(0),
  /** null when viewed anonymously */
  followedByMe: z.boolean().nullable(),
  isMe: z.boolean(),
});
export type Profile = z.infer<typeof ProfileSchema>;

export const ProfileResponseSchema = z.object({
  profile: ProfileSchema,
  planets: z.array(FeedPlanetSchema),
});
export type ProfileResponse = z.infer<typeof ProfileResponseSchema>;

export const FollowResponseSchema = z.object({
  handle: z.string(),
  following: z.boolean(),
  followers: z.number().int().min(0),
});
export type FollowResponse = z.infer<typeof FollowResponseSchema>;

export const FollowListEntrySchema = z.object({
  id: z.string(),
  displayName: z.string(),
  handle: z.string(),
  followedByMe: z.boolean().nullable(),
});
export type FollowListEntry = z.infer<typeof FollowListEntrySchema>;

export const FollowListResponseSchema = z.object({
  users: z.array(FollowListEntrySchema),
});
export type FollowListResponse = z.infer<typeof FollowListResponseSchema>;

/* ---------- likes ---------- */

export const LikeResponseSchema = z.object({
  planetId: z.string(),
  likeCount: z.number().int().min(0),
  likedByMe: z.boolean(),
});
export type LikeResponse = z.infer<typeof LikeResponseSchema>;

/* ---------- admin: user management ---------- */

export const AdminUsersFilterSchema = z.enum(['all', 'registered', 'anonymous', 'disabled', 'admin']);
export type AdminUsersFilter = z.infer<typeof AdminUsersFilterSchema>;

export const AdminUsersQuerySchema = z.object({
  q: z.string().max(80).optional(),
  status: AdminUsersFilterSchema.default('all'),
  page: z.coerce.number().int().min(1).max(500).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});
export type AdminUsersQuery = z.infer<typeof AdminUsersQuerySchema>;

export const AdminUserItemSchema = z.object({
  id: z.string(),
  displayName: z.string(),
  email: z.string().nullable(),
  handle: z.string().nullable(),
  bio: z.string().nullable(),
  role: UserRoleSchema,
  /** true when protected by server ADMIN_EMAILS env allowlist */
  isEnvAdmin: z.boolean(),
  registered: z.boolean(),
  disabled: z.boolean(),
  disabledAt: z.string().nullable(),
  createdAt: z.string(),
  catCount: z.number().int().min(0),
  planetCount: z.number().int().min(0),
  publicPlanetCount: z.number().int().min(0),
  commentCount: z.number().int().min(0),
  likeCountGiven: z.number().int().min(0),
});
export type AdminUserItem = z.infer<typeof AdminUserItemSchema>;

export const AdminUsersSummarySchema = z.object({
  totalUsers: z.number().int().min(0),
  registeredUsers: z.number().int().min(0),
  anonymousUsers: z.number().int().min(0),
  disabledUsers: z.number().int().min(0),
  adminUsers: z.number().int().min(0),
});
export type AdminUsersSummary = z.infer<typeof AdminUsersSummarySchema>;

export const AdminUsersResponseSchema = z.object({
  summary: AdminUsersSummarySchema,
  users: z.array(AdminUserItemSchema),
  page: z.number().int().min(1),
  limit: z.number().int().min(1),
  total: z.number().int().min(0),
  totalPages: z.number().int().min(1),
});
export type AdminUsersResponse = z.infer<typeof AdminUsersResponseSchema>;

export const AdminUpdateUserRequestSchema = z.object({
  displayName: z.string().trim().min(1).max(30).optional(),
  role: UserRoleSchema.optional(),
  disabled: z.boolean().optional(),
  revokeSessions: z.boolean().optional(),
});
export type AdminUpdateUserRequest = z.infer<typeof AdminUpdateUserRequestSchema>;
