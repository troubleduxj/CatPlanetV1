import { eq } from 'drizzle-orm';
import type { Db } from '../db';
import { users } from '../db/schema';

/**
 * Builds a URL-safe handle from a display name or email local-part.
 * CJK/unsupported scripts fall back to `traveler`; a short random suffix
 * is appended and uniqueness is ensured against the users table.
 */
/** Pure slug logic, unit-testable without a database. */
export function slugifyBase(source: string): string {
  return (
    source
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 20)
      .replace(/-+$/g, '') || 'traveler'
  );
}

export async function ensureUniqueHandle(db: Db, source: string): Promise<string> {
  const base = slugifyBase(source);

  for (let attempt = 0; attempt < 5; attempt++) {
    const suffix = Math.random().toString(36).slice(2, 6);
    const candidate = `${base}-${suffix}`.slice(0, 30);
    const [row] = await db.select({ id: users.id }).from(users).where(eq(users.handle, candidate)).limit(1);
    if (!row) return candidate;
  }
  // practically unreachable; last resort with a longer random suffix
  return `${base.slice(0, 20)}-${Math.random().toString(36).slice(2, 10)}`;
}
