import { and, eq, lt, or, type SQL } from 'drizzle-orm';
import { planets } from '../db/schema';

export type CursorParts = string[];

export function encodeCursor(parts: CursorParts): string {
  return btoa(parts.join('|')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeCursor(cursor: string): CursorParts | null {
  try {
    const b64 = cursor.replace(/-/g, '+').replace(/_/g, '/');
    return atob(b64).split('|');
  } catch {
    return null;
  }
}

export type ParsedFeedCursor =
  | { sort: 'latest'; createdAt: number; id: string }
  | { sort: 'hot'; likeCount: number; createdAt: number; id: string };

/**
 * Parse a feed cursor for the given sort mode.
 * Returns null if the cursor is malformed or does not match the sort mode.
 */
export function parseFeedCursor(sort: 'latest' | 'hot', raw: string): ParsedFeedCursor | null {
  const parts = decodeCursor(raw);
  if (!parts) return null;

  if (sort === 'latest' && parts.length === 2) {
    const [createdAtStr, id] = parts;
    const createdAt = Number(createdAtStr);
    if (!Number.isFinite(createdAt) || !id) return null;
    return { sort: 'latest', createdAt, id };
  }

  if (sort === 'hot' && parts.length === 3) {
    const [likeCountStr, createdAtStr, id] = parts;
    const likeCount = Number(likeCountStr);
    const createdAt = Number(createdAtStr);
    if (!Number.isFinite(likeCount) || !Number.isFinite(createdAt) || !id) return null;
    return { sort: 'hot', likeCount, createdAt, id };
  }

  return null;
}

/**
 * Build the keyset pagination WHERE condition matching the feed ORDER BY:
 * - latest: (createdAt DESC, id DESC)
 * - hot:    (likeCount DESC, createdAt DESC, id DESC)
 */
export function buildFeedCursorCondition(parsed: ParsedFeedCursor): SQL | undefined {
  if (parsed.sort === 'latest') {
    return or(
      lt(planets.createdAt, parsed.createdAt),
      and(eq(planets.createdAt, parsed.createdAt), lt(planets.id, parsed.id)),
    );
  }

  return or(
    lt(planets.likeCount, parsed.likeCount),
    and(eq(planets.likeCount, parsed.likeCount), lt(planets.createdAt, parsed.createdAt)),
    and(
      eq(planets.likeCount, parsed.likeCount),
      eq(planets.createdAt, parsed.createdAt),
      lt(planets.id, parsed.id),
    ),
  );
}

/**
 * Pure comparator mirroring the SQL keyset predicate, useful for testing
 * pagination invariants against in-memory rows.
 */
export function isRowAfterCursor(
  row: { likeCount: number; createdAt: number; id: string },
  parsed: ParsedFeedCursor,
): boolean {
  if (parsed.sort === 'latest') {
    return (
      row.createdAt < parsed.createdAt ||
      (row.createdAt === parsed.createdAt && row.id < parsed.id)
    );
  }
  return (
    row.likeCount < parsed.likeCount ||
    (row.likeCount === parsed.likeCount && row.createdAt < parsed.createdAt) ||
    (row.likeCount === parsed.likeCount &&
      row.createdAt === parsed.createdAt &&
      row.id < parsed.id)
  );
}
