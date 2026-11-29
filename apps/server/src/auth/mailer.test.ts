import { describe, expect, it, vi } from 'vitest';
import { generateResetToken, hashResetToken, sendPasswordResetEmail } from './mailer';
import type { Bindings } from '../env';

describe('password reset token & mailer', () => {
  it('generates URL-safe unique tokens and deterministic SHA-256 hex digests', async () => {
    const a = generateResetToken();
    const b = generateResetToken();
    expect(a).not.toBe(b);
    expect(a).toMatch(/^[A-Za-z0-9_-]{40,}$/);

    const h1 = await hashResetToken(a);
    const h2 = await hashResetToken(a);
    expect(h1).toBe(h2);
    expect(h1).toMatch(/^[0-9a-f]{64}$/);
  });

  it('skips delivery gracefully when RESEND_API_KEY is not configured', async () => {
    const env = { DB: {} as D1Database, THUMBNAILS: {} as R2Bucket } as Bindings;
    const res = await sendPasswordResetEmail(env, {
      to: 'cat@example.com',
      resetUrl: 'https://example.com/login?reset=abc',
    });
    expect(res).toEqual({ sent: false, reason: 'mailer_not_configured' });
  });

  it('posts to Resend API when RESEND_API_KEY and MAIL_FROM are set', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: 'email_1' }), { status: 200 }));

    const env = {
      DB: {} as D1Database,
      THUMBNAILS: {} as R2Bucket,
      RESEND_API_KEY: 're_test_123',
      MAIL_FROM: 'Cat Planet <no-reply@catplanet.app>',
    } as Bindings;

    const res = await sendPasswordResetEmail(env, {
      to: 'cat@example.com',
      resetUrl: 'https://catplanet.app/login?reset=tok',
    });

    expect(res).toEqual({ sent: true });
    expect(fetchSpy).toHaveBeenCalledWith(
      'https://api.resend.com/emails',
      expect.objectContaining({ method: 'POST' }),
    );
    fetchSpy.mockRestore();
  });
});
