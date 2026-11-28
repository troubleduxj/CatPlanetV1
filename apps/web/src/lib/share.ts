import type { PlanetConfig, SharedPlanetPayload } from '../types';

/** Base64url encode a JSON string (UTF-8 safe). */
function b64encode(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function b64decode(str: string): string {
  const b64 = str.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export function encodeSharedPlanet(payload: SharedPlanetPayload): string {
  return b64encode(JSON.stringify(payload));
}

export function decodeSharedPlanet(code: string): SharedPlanetPayload | null {
  try {
    const obj = JSON.parse(b64decode(code));
    if (obj && typeof obj === 'object' && obj.config && typeof obj.config.theme === 'string') {
      return obj as SharedPlanetPayload;
    }
    return null;
  } catch {
    return null;
  }
}

/** Build the shareable URL for a planet. */
export function buildShareUrl(
  planetName: string,
  catName: string,
  presetId: string,
  config: PlanetConfig,
  creator?: string,
): string {
  const origin =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://catplanet.app/';
  const base = origin;
  const code = encodeSharedPlanet({
    planetName,
    catName,
    presetId,
    config,
    creator,
  } as SharedPlanetPayload);
  return `${base}#/planet?shared=${code}`;
}

/** Read the `shared` query param from the hash router. */
export function readSharedCode(): string | null {
  const hash = window.location.hash;
  const qIndex = hash.indexOf('?');
  if (qIndex < 0) return null;
  const params = new URLSearchParams(hash.slice(qIndex + 1));
  return params.get('shared');
}
