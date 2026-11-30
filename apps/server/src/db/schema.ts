import { index, integer, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core';

/**
 * Anonymous-first identity: a user row is created on first /session call.
 * Email/OAuth can attach to the same row later without a migration of planets.
 */
export const users = sqliteTable('users', {
  id: text('id').primaryKey(),
  displayName: text('display_name').notNull(),
  createdAt: integer('created_at').notNull(),
  /** null for anonymous accounts; unique when present */
  email: text('email').unique(),
  /** PBKDF2 hash; null for anonymous accounts */
  passwordHash: text('password_hash'),
  /** public profile address (/u/:handle); unique when present */
  handle: text('handle').unique(),
  /** public short bio (≤200 chars) */
  bio: text('bio'),
  /** handle may be changed exactly once */
  handleChanged: integer('handle_changed').notNull().default(0),
  /** incremented on password reset or logout-all to revoke older JWTs */
  tokenVersion: integer('token_version').notNull().default(0),
  /** account role: 'user' | 'admin' */
  role: text('role').notNull().default('user'),
  /** epoch ms when account was disabled by an admin; null when active */
  disabledAt: integer('disabled_at'),
});

export const cats = sqliteTable('cats', {
  id: text('id').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  type: text('type').notNull().default('virtual'),
  breed: text('breed'),
  gender: text('gender'),
  birthday: text('birthday'),
  /** JSON string array of personality keys */
  personality: text('personality').notNull().default('[]'),
  furColor: text('fur_color'),
  description: text('description'),
  presetId: text('preset_id').notNull(),
  /** Optional JSON string of 16-dim CatMorphParams overrides */
  morph: text('morph'),
  createdAt: integer('created_at').notNull(),
});

export const planets = sqliteTable('planets', {
  id: text('id').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  catId: text('cat_id')
    .notNull()
    .references(() => cats.id, { onDelete: 'cascade' }),
  /** JSON string of the deterministic PlanetConfig (~1KB) */
  config: text('config').notNull(),
  /** R2 object key of the rendered thumbnail (nullable for legacy rows) */
  thumbnailKey: text('thumbnail_key'),
  /** private | link | public — existing rows backfilled to public */
  visibility: text('visibility').notNull().default('private'),
  likeCount: integer('like_count').notNull().default(0),
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
});

export const follows = sqliteTable(
  'follows',
  {
    followerId: text('follower_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    followeeId: text('followee_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.followerId, t.followeeId] }),
    index('idx_follows_followee').on(t.followeeId),
  ],
);

export const comments = sqliteTable(
  'comments',
  {
    id: text('id').primaryKey(),
    planetId: text('planet_id')
      .notNull()
      .references(() => planets.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    body: text('body').notNull(),
    createdAt: integer('created_at').notNull(),
    /** soft delete: row stays as a tombstone "已删除" placeholder */
    deletedAt: integer('deleted_at'),
  },
  (t) => [index('idx_comments_planet').on(t.planetId, t.createdAt)],
);

export const likes = sqliteTable(
  'likes',
  {
    planetId: text('planet_id')
      .notNull()
      .references(() => planets.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.planetId, t.userId] })],
);

/** Persistent fixed-window rate-limit counters shared across Workers isolates. */
export const rateLimits = sqliteTable('rate_limits', {
  key: text('key').primaryKey(),
  count: integer('count').notNull(),
  resetAt: integer('reset_at').notNull(),
});

/** Single-use password reset tokens (stored as SHA-256 hex digests). */
export const passwordResets = sqliteTable(
  'password_resets',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: integer('expires_at').notNull(),
    usedAt: integer('used_at'),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [index('idx_password_resets_user').on(t.userId)],
);
