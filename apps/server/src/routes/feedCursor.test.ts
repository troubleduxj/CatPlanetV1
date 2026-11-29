import { describe, expect, it } from 'vitest';
import {
  buildFeedCursorCondition,
  decodeCursor,
  encodeCursor,
  isRowAfterCursor,
  parseFeedCursor,
} from './feedCursor';

describe('feedCursor', () => {
  it('round-trips cursor encoding and decoding', () => {
    const raw = encodeCursor(['12', '1700000000000', 'planet-abc']);
    expect(decodeCursor(raw)).toEqual(['12', '1700000000000', 'planet-abc']);
  });

  it('rejects malformed or mismatched cursors', () => {
    expect(parseFeedCursor('latest', '%%%not-base64%%%')).toBeNull();
    // 3 parts given to latest (expects 2)
    expect(parseFeedCursor('latest', encodeCursor(['5', '100', 'p1']))).toBeNull();
    // 2 parts given to hot (expects 3)
    expect(parseFeedCursor('hot', encodeCursor(['100', 'p1']))).toBeNull();
    // non-numeric likeCount
    expect(parseFeedCursor('hot', encodeCursor(['NaN', '100', 'p1']))).toBeNull();
  });

  it('paginates hot feed without duplicating higher-liked older rows', () => {
    // Sorted by (likeCount DESC, createdAt DESC, id DESC)
    const rows = [
      { id: 'p-old-popular', likeCount: 50, createdAt: 1000 },
      { id: 'p-new-mid', likeCount: 10, createdAt: 3000 },
      { id: 'p-same-likes-older', likeCount: 10, createdAt: 2000 },
      { id: 'p-same-likes-tie-b', likeCount: 10, createdAt: 2000 },
      { id: 'p-low-new', likeCount: 2, createdAt: 5000 },
    ].sort((a, b) =>
      b.likeCount - a.likeCount ||
      b.createdAt - a.createdAt ||
      (b.id > a.id ? 1 : b.id < a.id ? -1 : 0),
    );

    // Take page 1 (first 2 items), build cursor from last item of page 1 (p-new-mid)
    const lastOfPage1 = rows[1]!;
    const raw = encodeCursor([
      String(lastOfPage1.likeCount),
      String(lastOfPage1.createdAt),
      lastOfPage1.id,
    ]);
    const parsed = parseFeedCursor('hot', raw);
    expect(parsed).toEqual({
      sort: 'hot',
      likeCount: lastOfPage1.likeCount,
      createdAt: lastOfPage1.createdAt,
      id: lastOfPage1.id,
    });
    expect(buildFeedCursorCondition(parsed!)).toBeDefined();

    // Regression check: p-old-popular has likeCount=50 > 10 and createdAt=1000 < 3000.
    // The buggy predicate `lt(createdAt, ts)` without `eq(likeCount, lc)` used to include it again!
    const page2 = rows.filter((r) => isRowAfterCursor(r, parsed!));
    expect(page2.map((r) => r.id)).toEqual([
      'p-same-likes-tie-b',
      'p-same-likes-older',
      'p-low-new',
    ]);
    expect(page2.map((r) => r.id)).not.toContain('p-old-popular');
  });

  it('paginates latest feed by (createdAt DESC, id DESC)', () => {
    const rows = [
      { id: 'p3', likeCount: 1, createdAt: 3000 },
      { id: 'p2', likeCount: 99, createdAt: 2000 },
      { id: 'p1', likeCount: 5, createdAt: 2000 },
      { id: 'p0', likeCount: 50, createdAt: 1000 },
    ];
    const parsed = parseFeedCursor('latest', encodeCursor(['2000', 'p2']))!;
    expect(buildFeedCursorCondition(parsed)).toBeDefined();

    const page2 = rows.filter((r) => isRowAfterCursor(r, parsed));
    expect(page2.map((r) => r.id)).toEqual(['p1', 'p0']);
  });
});
