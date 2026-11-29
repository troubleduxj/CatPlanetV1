import type { Bindings } from '../env';

const encoder = new TextEncoder();

/** Generate a cryptographically strong URL-safe reset token (256 bits). */
export function generateResetToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** SHA-256 hex digest of a raw token — only the hash is persisted in D1. */
export async function hashResetToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(token));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export interface MailResult {
  sent: boolean;
  reason?: string;
}

/**
 * Send a password-reset email via Resend HTTP API when configured.
 * Falls back gracefully in local development when RESEND_API_KEY is unset.
 */
export async function sendPasswordResetEmail(
  env: Bindings,
  opts: { to: string; resetUrl: string },
): Promise<MailResult> {
  if (!env.RESEND_API_KEY || !env.MAIL_FROM) {
    console.warn('[mailer] RESEND_API_KEY or MAIL_FROM not configured; skipping email delivery');
    return { sent: false, reason: 'mailer_not_configured' };
  }

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: env.MAIL_FROM,
      to: [opts.to],
      subject: 'Reset your Cat Planet password',
      text: [
        'We received a request to reset your Cat Planet password.',
        '',
        `Reset link (valid for 1 hour): ${opts.resetUrl}`,
        '',
        'If you did not request this, you can safely ignore this email.',
      ].join('\n'),
    }),
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    console.error('[mailer] resend delivery failed', res.status, detail);
    return { sent: false, reason: `http_${res.status}` };
  }
  return { sent: true };
}
