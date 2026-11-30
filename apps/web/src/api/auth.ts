import type { SessionUser } from '@cat-planet/shared';
import { api, clearToken, ensureSession } from './client';
import { syncOnBoot } from './sync';
import { useStore } from '../store/useStore';

/**
 * Register → token stored → full boot sync pulls the (empty) cloud state.
 */
export async function register(email: string, password: string, displayName?: string): Promise<SessionUser> {
  const res = await api<{ token: string; user: SessionUser }>('/session/register', {
    method: 'POST',
    body: JSON.stringify({ email, password, displayName }),
  });
  localStorage.setItem('cat-planet-token', res.token);
  useStore.getState().setSessionUser(res.user);
  await syncOnBoot();
  return res.user;
}

export async function login(email: string, password: string): Promise<SessionUser> {
  const res = await api<{ token: string; user: SessionUser }>('/session/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  localStorage.setItem('cat-planet-token', res.token);
  useStore.getState().setSessionUser(res.user);
  await syncOnBoot();
  return res.user;
}

/** Links the current (possibly anonymous) account to an email — planets survive. */
export async function linkEmail(email: string, password: string): Promise<SessionUser> {
  const res = await api<SessionUser>('/me/link-email', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  useStore.getState().setSessionUser(res);
  await syncOnBoot();
  return res;
}

export async function updateHandle(handle: string): Promise<void> {
  await api('/me/handle', { method: 'PATCH', body: JSON.stringify({ handle }) });
  await refreshSessionUser();
}

export async function updateProfile(patch: { displayName?: string; bio?: string }): Promise<void> {
  const user = await api<SessionUser>('/me', { method: 'PATCH', body: JSON.stringify(patch) });
  useStore.getState().setSessionUser(user);
  if (patch.displayName !== undefined) useStore.getState().setUserName(patch.displayName);
}

/** Re-pulls the identity for the current token (returns null when not signed in). */
export async function refreshSessionUser(): Promise<SessionUser | null> {
  const user = await ensureSession();
  useStore.getState().setSessionUser(user);
  return user;
}

/** Sign out: wipe the token and the local cache (cloud data stays safe). */
export function logout(): void {
  clearToken();
  useStore.getState().logout();
}
