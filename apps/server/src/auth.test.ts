import { describe, expect, it } from 'vitest';
import { issueSessionToken, verifySessionPayload } from './auth';
import { tokenTtlSeconds, type Bindings } from './env';

function makeEnv(extra: Partial<Bindings> = {}): Bindings {
  return {
    DB: {} as D1Database,
    THUMBNAILS: {} as R2Bucket,
    AUTH_SECRET: 'unit-test-secret-key',
    ...extra,
  };
}

describe('auth JWT & tokenVersion', () => {
  it('embeds and verifies userId and tokenVersion', async () => {
    const env = makeEnv();
    const token = await issueSessionToken(env, 'user-123', 4);
    const payload = await verifySessionPayload(env, token);
    expect(payload).toEqual({ userId: 'user-123', tokenVersion: 4 });
  });

  it('rejects tokens signed with a different secret', async () => {
    const token = await issueSessionToken(makeEnv({ AUTH_SECRET: 'secret-a' }), 'user-1', 0);
    const payload = await verifySessionPayload(makeEnv({ AUTH_SECRET: 'secret-b' }), token);
    expect(payload).toBeNull();
  });

  it('defaults TTL to 30 days and respects valid AUTH_TOKEN_TTL_DAYS overrides', () => {
    expect(tokenTtlSeconds(makeEnv())).toBe(30 * 86400);
    expect(tokenTtlSeconds(makeEnv({ AUTH_TOKEN_TTL_DAYS: '7' }))).toBe(7 * 86400);
    // invalid values fall back to 30 days
    expect(tokenTtlSeconds(makeEnv({ AUTH_TOKEN_TTL_DAYS: '0' }))).toBe(30 * 86400);
    expect(tokenTtlSeconds(makeEnv({ AUTH_TOKEN_TTL_DAYS: '9999' }))).toBe(30 * 86400);
  });
});
