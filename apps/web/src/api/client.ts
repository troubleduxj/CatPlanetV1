import type {
  MyCatsResponse,
  MyPlanetsResponse,
  SessionResponse,
  SessionUser,
} from '@cat-planet/shared';

const API_URL = (import.meta.env.VITE_API_URL as string | undefined) ?? 'http://localhost:8787';
const TOKEN_KEY = 'cat-planet-token';

export class ApiError extends Error {
  status: number;
  constructor(status: number, body: string) {
    super(`API ${status}: ${body}`);
    this.status = status;
  }
}

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function clearToken(): void {
  localStorage.removeItem(TOKEN_KEY);
}

async function rawFetch<T>(path: string, init: RequestInit): Promise<T> {
  const token = getToken();
  const res = await fetch(API_URL + path, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init.headers,
    },
  });
  if (!res.ok) throw new ApiError(res.status, await res.text());
  return res.json() as Promise<T>;
}

/** JSON request with auth header; clears stale/revoked tokens on 401 without creating anonymous accounts. */
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  try {
    return await rawFetch<T>(path, init);
  } catch (e) {
    if (e instanceof ApiError && e.status === 401 && getToken() && path !== '/session/login') {
      clearToken();
    }
    throw e;
  }
}

/**
 * Verifies & refreshes an existing stored session token.
 * Returns null immediately for non-logged-in guests without issuing any network write.
 */
export async function ensureSession(): Promise<SessionUser | null> {
  if (!getToken()) return null;
  const res = await rawFetch<SessionResponse>('/session', {
    method: 'POST',
    body: JSON.stringify({}),
  });
  localStorage.setItem(TOKEN_KEY, res.token);
  return res.user;
}

export function getMyCats(): Promise<MyCatsResponse> {
  return api<MyCatsResponse>('/me/cats');
}

export function getMyPlanets(): Promise<MyPlanetsResponse> {
  return api<MyPlanetsResponse>('/me/planets');
}
