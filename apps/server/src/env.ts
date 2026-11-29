export interface Bindings {
  /** D1 database binding */
  DB: D1Database;
  /** R2 bucket for planet thumbnails */
  THUMBNAILS: R2Bucket;
  /** HMAC secret for session JWTs (wrangler secret in production) */
  AUTH_SECRET?: string;
  /** comma-separated allowed CORS origins */
  ALLOWED_ORIGINS?: string;
  /** PBKDF2 iterations — free tier needs ~30k; raise to 600k on Paid */
  AUTH_PBKDF2_ITERATIONS?: string;
}

export interface Variables {
  userId: string;
}

export type AppEnv = { Bindings: Bindings; Variables: Variables };

export function authSecret(env: Bindings): string {
  return env.AUTH_SECRET ?? 'dev-only-secret-change-me-before-deploy';
}
