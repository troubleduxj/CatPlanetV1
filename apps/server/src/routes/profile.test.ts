import { describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { follows, users } from '../db/schema';
import { issueSessionToken } from '../auth';

const mockState = {
  joinConditions: [] as unknown[],
  selectCalls: 0,
  followerRows: [
    { id: 'u-alice', displayName: 'Alice', handle: 'alice-1234' },
    { id: 'u-bob', displayName: 'Bob', handle: 'bob-5678' },
  ],
  myFollowingRows: [{ followeeId: 'u-alice' }],
};

vi.mock('../db', () => ({
  createDb: () => ({
    select: (fields: Record<string, unknown>) => {
      mockState.selectCalls += 1;
      const isFollowingLookup = 'followeeId' in fields && Object.keys(fields).length === 1;
      return {
        from: () => ({
          innerJoin: (_table: unknown, onCond: unknown) => {
            mockState.joinConditions.push(onCond);
            return {
              where: () => ({
                orderBy: async () => mockState.followerRows,
              }),
            };
          },
          where: async () => (isFollowingLookup ? mockState.myFollowingRows : []),
        }),
      };
    },
  }),
}));

import { profileRoute } from './profile';

describe('GET /me/followers', () => {
  it('joins users on follows.followerId and computes followedByMe without N+1 queries', async () => {
    mockState.joinConditions = [];
    mockState.selectCalls = 0;

    const env = {
      DB: {} as D1Database,
      THUMBNAILS: {} as R2Bucket,
      AUTH_SECRET: 'test-secret-for-unit-tests',
    };
    const token = await issueSessionToken(env, 'u-me');

    const res = await profileRoute.request(
      '/me/followers',
      { headers: { Authorization: `Bearer ${token}` } },
      env,
    );

    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      users: Array<{ id: string; displayName: string; handle: string; followedByMe: boolean }>;
    };

    // Returns followers with accurate follow-back flags
    expect(body.users).toEqual([
      { id: 'u-alice', displayName: 'Alice', handle: 'alice-1234', followedByMe: true },
      { id: 'u-bob', displayName: 'Bob', handle: 'bob-5678', followedByMe: false },
    ]);

    // Must join on follows.followerId = users.id (NOT follows.followeeId)
    expect(mockState.joinConditions).toHaveLength(1);
    expect(mockState.joinConditions[0]).toEqual(eq(follows.followerId, users.id));

    // Exactly 2 queries total (followers + myFollowing), regardless of follower count
    expect(mockState.selectCalls).toBe(2);
  });
});
