import { describe, expect, it, vi } from 'vitest';
import { issueSessionToken } from '../auth';
import type { Bindings } from '../env';

const mockState = {
  targetUser: {
    id: 'u-target',
    displayName: 'Target',
    email: 'target@example.com',
    handle: 'target-1234',
    bio: null,
    role: 'user',
    tokenVersion: 0,
    disabledAt: null as number | null,
    createdAt: 1796000000000,
  },
  adminUser: {
    id: 'u-admin',
    displayName: 'Boss',
    email: 'boss@example.com',
    handle: 'boss-0001',
    bio: null,
    role: 'admin',
    tokenVersion: 0,
    disabledAt: null as number | null,
    createdAt: 1795000000000,
  },
  selectStep: 0,
};

vi.mock('../db', () => ({
  createDb: () => ({
    select: () => ({
      from: () => ({
        where: () => ({
          limit: async () => {
            mockState.selectStep += 1;
            // First select is requireAdmin middleware (adminUser), second is target user lookup
            return mockState.selectStep === 1 ? [mockState.adminUser] : [mockState.targetUser];
          },
        }),
      }),
    }),
  }),
}));

import { adminRoute } from './admin';

function makeEnv(extra: Partial<Bindings> = {}): Bindings {
  return {
    DB: { prepare: () => ({}) } as unknown as D1Database,
    THUMBNAILS: {} as R2Bucket,
    AUTH_SECRET: 'unit-test-secret',
    ADMIN_EMAILS: 'super@example.com',
    ...extra,
  };
}

describe('adminRoute safety guards', () => {
  it('prevents an admin from disabling or demoting themselves', async () => {
    const env = makeEnv();
    const token = await issueSessionToken(env, 'u-admin', 0);

    mockState.selectStep = 0;
    mockState.targetUser = { ...mockState.adminUser };
    const res1 = await adminRoute.request(
      '/users/u-admin',
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ disabled: true }),
      },
      env,
    );
    expect(res1.status).toBe(400);
    expect(await res1.json()).toEqual({ error: 'cannot_modify_self' });

    mockState.selectStep = 0;
    const res2 = await adminRoute.request(
      '/users/u-admin',
      {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      },
      env,
    );
    expect(res2.status).toBe(400);
    expect(await res2.json()).toEqual({ error: 'cannot_delete_self' });
  });

  it('protects ADMIN_EMAILS super-admins from being disabled or deleted', async () => {
    const env = makeEnv({ ADMIN_EMAILS: 'super@example.com' });
    const token = await issueSessionToken(env, 'u-admin', 0);

    mockState.targetUser = {
      ...mockState.targetUser,
      id: 'u-super',
      email: 'super@example.com',
      role: 'admin',
    };

    mockState.selectStep = 0;
    const res1 = await adminRoute.request(
      '/users/u-super',
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ disabled: true }),
      },
      env,
    );
    expect(res1.status).toBe(403);
    expect(await res1.json()).toEqual({ error: 'protected_admin' });

    mockState.selectStep = 0;
    const res2 = await adminRoute.request(
      '/users/u-super',
      {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      },
      env,
    );
    expect(res2.status).toBe(403);
    expect(await res2.json()).toEqual({ error: 'protected_admin' });
  });

  it('rejects promoting an anonymous user (no email) to admin', async () => {
    const env = makeEnv();
    const token = await issueSessionToken(env, 'u-admin', 0);

    mockState.targetUser = {
      ...mockState.targetUser,
      id: 'u-anon',
      email: null as unknown as string,
      role: 'user',
    };
    mockState.selectStep = 0;
    const res = await adminRoute.request(
      '/users/u-anon',
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ role: 'admin' }),
      },
      env,
    );
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'cannot_promote_anonymous' });
  });
});
