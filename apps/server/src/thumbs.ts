/**
 * Extracts raw image bytes from a `data:image/...;base64,...` string.
 * Returns null when the payload is malformed or not an image.
 */
export function decodeThumbnail(dataUrl: string): { bytes: Uint8Array; ext: 'jpg' | 'png' | 'webp' } | null {
  const match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!match) return null;
  const [, kind, base64] = match;
  try {
    const bin = atob(base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const ext = kind === 'png' ? 'png' : kind === 'webp' ? 'webp' : 'jpg';
    return { bytes, ext };
  } catch {
    return null;
  }
}

/** SHA-1 content hash for immutable R2 keys. */
export async function contentHash(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-1', bytes as unknown as ArrayBuffer);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Absolute public URL for a thumbnail key. */
export function thumbnailUrl(key: string | null | undefined, reqUrl: string): string | undefined {
  if (!key) return undefined;
  return new URL(`/thumbs/${key}`, reqUrl).toString();
}
