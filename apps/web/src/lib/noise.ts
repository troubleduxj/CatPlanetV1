/**
 * Seeded pseudo-random utilities + compact 3D simplex noise.
 * Deterministic so a planet with the same seed always renders identically.
 */

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Simple, fast seeded 3D value noise with smooth interpolation. */
export function makeNoise3(seed: number) {
  const rng = mulberry32(seed);
  // Hash lattice based on seed offsets
  const ox = rng() * 512;
  const oy = rng() * 512;
  const oz = rng() * 512;

  function hash(x: number, y: number, z: number): number {
    let h = x * 374761393 + y * 668265263 + z * 2147483647;
    h = (h ^ (h >>> 13)) * 1274126177;
    h = h ^ (h >>> 16);
    return ((h >>> 0) % 65536) / 65536;
  }

  function smooth(t: number): number {
    return t * t * (3 - 2 * t);
  }

  return function noise3(x: number, y: number, z: number): number {
    const xi = Math.floor(x + ox);
    const yi = Math.floor(y + oy);
    const zi = Math.floor(z + oz);
    const xf = smooth(x + ox - xi);
    const yf = smooth(y + oy - yi);
    const zf = smooth(z + oz - zi);

    const c000 = hash(xi, yi, zi);
    const c100 = hash(xi + 1, yi, zi);
    const c010 = hash(xi, yi + 1, zi);
    const c110 = hash(xi + 1, yi + 1, zi);
    const c001 = hash(xi, yi, zi + 1);
    const c101 = hash(xi + 1, yi, zi + 1);
    const c011 = hash(xi, yi + 1, zi + 1);
    const c111 = hash(xi + 1, yi + 1, zi + 1);

    const x00 = c000 + (c100 - c000) * xf;
    const x10 = c010 + (c110 - c010) * xf;
    const x01 = c001 + (c101 - c001) * xf;
    const x11 = c011 + (c111 - c011) * xf;

    const y0 = x00 + (x10 - x00) * yf;
    const y1 = x01 + (x11 - x01) * yf;

    return y0 + (y1 - y0) * zf; // 0..1
  };
}

/** Seeded point on a unit sphere (uniform-ish via fibonacci). */
export function fibonacciSphere(count: number, i: number): [number, number, number] {
  const phi = Math.PI * (3 - Math.sqrt(5));
  const y = 1 - (i / (count - 1)) * 2;
  const radius = Math.sqrt(Math.max(0, 1 - y * y));
  const theta = phi * i;
  return [Math.cos(theta) * radius, y, Math.sin(theta) * radius];
}
