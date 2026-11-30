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
  /** Session JWT lifetime in days (default: 30) */
  AUTH_TOKEN_TTL_DAYS?: string;
  /** Optional Resend API key for transactional emails (password reset) */
  RESEND_API_KEY?: string;
  /** Sender address for transactional emails, e.g. "Cat Planet <no-reply@example.com>" */
  MAIL_FROM?: string;
  /** Public web app origin for reset links, e.g. "https://cat-planet-web.pages.dev" */
  WEB_ORIGIN?: string;
  /** Comma-separated super-admin email allowlist (wrangler secret or vars) */
  ADMIN_EMAILS?: string;
}

export interface Variables {
  userId: string;
}

export type AppEnv = { Bindings: Bindings; Variables: Variables };

export function authSecret(env: Bindings): string {
  return env.AUTH_SECRET ?? 'dev-only-secret-change-me-before-deploy';
}

export function tokenTtlSeconds(env: Bindings): number {
  const days = Number(env.AUTH_TOKEN_TTL_DAYS);
  const validDays = Number.isFinite(days) && days >= 1 && days <= 365 ? days : 30;
  return Math.floor(validDays * 24 * 60 * 60);
}

export function parseAdminEmails(raw?: string): Set<string> {
  if (!raw) return new Set();
  return new Set(
    raw
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );
}

export function isAdminEmail(env: Bindings, email: string | null | undefined): boolean {
  if (!email) return false;
  return parseAdminEmails(env.ADMIN_EMAILS).has(email.trim().toLowerCase());
}
