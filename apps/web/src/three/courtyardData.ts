import * as THREE from 'three';
import { makeNoise3, mulberry32 } from '../lib/noise';
import { THEMES } from '../data/themes';
import type { PlanetConfig } from '../types';

/**
 * Animal-Crossing-style Micro-Curved Landing Courtyard Engine (Phase 2B — Route C).
 * Single source of truth: deterministically generated from the exact same `PlanetConfig`
 * as the outer orbit sphere, expanding usable living ground by >4× with gentle rolling-horizon
 * curvature (`-r² * HORIZON_CURVE`) while keeping the central plaza and building terrace level.
 */

export const ISLAND_RADIUS = 16.5;
export const HORIZON_CURVE = 0.0082;
export const COURTYARD_WATER_BASE_Y = -0.34;

export const COURTYARD_BUILDING_XZ: [number, number] = [0.6, -8.5];
export const COURTYARD_POND_XZ: [number, number] = [6.6, 3.2];
export const COURTYARD_POND_RADIUS = 4.35;
export const COURTYARD_CAT_HOME_XZ: [number, number] = [0.0, 0.6];
export const COURTYARD_CATHOUSE_XZ: [number, number] = [-4.9, -2.5];

export interface CourtyardSpot {
  pos: THREE.Vector3;
  rotY: number;
}

export interface CourtyardScatter {
  pos: THREE.Vector3;
  rotY: number;
  scale: number;
  tint: THREE.Color;
  variant: number;
}

export interface CourtyardCloud {
  x: number;
  y: number;
  z: number;
  scale: number;
  speed: number;
  phase: number;
}

export interface CourtyardData {
  terrain: THREE.BufferGeometry;
  cliffSkirt: THREE.BufferGeometry;
  pondWater: THREE.BufferGeometry | null;
  oceanHalo: THREE.BufferGeometry | null;
  heightAt: (x: number, z: number) => number;
  waterYAt: (x: number, z: number) => number;
  catHome: CourtyardSpot;
  catHouse: CourtyardSpot;
  building: CourtyardSpot;
  pondCenter: THREE.Vector3 | null;
  catCorner: {
    tower: CourtyardSpot;
    bed: CourtyardSpot;
    bowls: CourtyardSpot;
    yarn: CourtyardSpot;
    box: CourtyardSpot;
  } | null;
  roamPoints: { id: string; x: number; z: number }[];
  steppingStones: CourtyardSpot[];
  fencePosts: CourtyardSpot[];
  trees: CourtyardScatter[];
  flowers: CourtyardScatter[];
  grass: CourtyardScatter[];
  rocks: CourtyardScatter[];
  mushrooms: CourtyardScatter[];
  lanterns: CourtyardScatter[];
  clouds: CourtyardCloud[];
}

/* ---------- math helpers ---------- */

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function distToSegmentSq(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): number {
  const vx = bx - ax;
  const vz = bz - az;
  const wx = px - ax;
  const wz = pz - az;
  const c1 = vx * wx + vz * wz;
  if (c1 <= 0) return wx * wx + wz * wz;
  const c2 = vx * vx + vz * vz;
  if (c2 <= c1) {
    const dx = px - bx;
    const dz = pz - bz;
    return dx * dx + dz * dz;
  }
  const t = c1 / c2;
  const dx = px - (ax + t * vx);
  const dz = pz - (az + t * vz);
  return dx * dx + dz * dz;
}

function paletteFor(config: PlanetConfig): [THREE.Color, THREE.Color, THREE.Color, THREE.Color] {
  const t = THEMES[config.theme];
  if (!config.terrainColor) {
    return t.terrain.map((c) => new THREE.Color(c)) as [
      THREE.Color,
      THREE.Color,
      THREE.Color,
      THREE.Color,
    ];
  }
  const base = new THREE.Color(config.terrainColor);
  const hsl = { h: 0, s: 0, l: 0 };
  base.getHSL(hsl);
  return [
    new THREE.Color().setHSL(hsl.h, Math.min(1, hsl.s * 1.1), Math.max(0.14, hsl.l * 0.68)),
    base.clone(),
    new THREE.Color().setHSL(hsl.h, hsl.s * 0.9, Math.min(0.88, hsl.l * 1.18)),
    new THREE.Color().setHSL(hsl.h, hsl.s * 0.72, Math.min(0.95, hsl.l * 1.36)),
  ];
}

/* ---------- cache ---------- */

const courtyardCache = new Map<string, CourtyardData>();
const CACHE_MAX = 10;

export function getCourtyardData(config: PlanetConfig): CourtyardData {
  const key = JSON.stringify([
    config.theme,
    config.seed,
    config.terrainColor ?? '',
    config.building,
    [...config.decorations].sort(),
  ]);
  const hit = courtyardCache.get(key);
  if (hit) return hit;

  const data = buildCourtyardData(config);
  if (courtyardCache.size >= CACHE_MAX) {
    const oldest = courtyardCache.keys().next().value;
    if (oldest) {
      const old = courtyardCache.get(oldest);
      old?.terrain.dispose();
      old?.cliffSkirt.dispose();
      old?.pondWater?.dispose();
      old?.oceanHalo?.dispose();
      courtyardCache.delete(oldest);
    }
  }
  courtyardCache.set(key, data);
  return data;
}

/* ---------- main courtyard builder ---------- */

function buildCourtyardData(config: PlanetConfig): CourtyardData {
  const theme = THEMES[config.theme];
  const rng = mulberry32((config.seed ^ 0x51a7b3) >>> 0);
  const n1 = makeNoise3(config.seed ^ 0x2468ace1);
  const n2 = makeNoise3(config.seed ^ 0x7f4a7c15);

  const waterOn = config.decorations.includes('pond') && theme.water !== null;
  const hasBuilding = config.building !== 'none';
  const [bx, bz] = COURTYARD_BUILDING_XZ;
  const [px, pz] = COURTYARD_POND_XZ;
  const [hx, hz] = COURTYARD_CATHOUSE_XZ;

  const curveDrop = (x: number, z: number) => -(x * x + z * z) * HORIZON_CURVE;
  const waterYAt = (x: number, z: number) => COURTYARD_WATER_BASE_Y + curveDrop(x, z);

  /* height field combining micro-curved rolling horizon + flat central plaza +
     leveled North Landmark Terrace + carved Southeast Jelly Pond Cove + gentle outer hills */
  const heightAt = (x: number, z: number): number => {
    const r = Math.hypot(x, z);
    const drop = curveDrop(x, z);

    // Gentle organic rolling meadows outside center plaza
    const hillMask = smoothstep(4.2, 10.5, r) * (1 - smoothstep(14.5, ISLAND_RADIUS, r));
    const organic =
      ((n1(x * 0.14, 0.3, z * 0.14) - 0.5) * 1.05 +
        (n2(x * 0.31, 0.8, z * 0.31) - 0.5) * 0.32) *
      hillMask;

    // Gentle mound toward outer scenic hills (north-west / north-east backdrop)
    const backdropRise =
      smoothstep(7.5, 13.5, r) * (1 - smoothstep(14.4, ISLAND_RADIUS, r)) * (z < 2 ? 0.55 : 0.16);

    let h = drop + organic + backdropRise;

    // 1. Center sunlit plaza + CatHouse meadow: gently flattened for crisp furniture & roaming
    const plazaDist = Math.hypot(x + 1.0, z + 0.3);
    const plazaFlat = 1 - smoothstep(3.8, 6.8, plazaDist);
    h = THREE.MathUtils.lerp(h, drop + 0.04, plazaFlat * 0.9);

    // 2. North Landmark Terrace: generous raised plateau completely flat under the full-scale building
    const bDist = Math.hypot(x - bx, z - bz);
    const terraceRise = (1 - smoothstep(3.6, 6.2, bDist)) * 0.84;
    const terraceFlat = 1 - smoothstep(3.4, 4.9, bDist);
    const buildingBaseY = curveDrop(bx, bz) + 0.86;
    h += terraceRise;
    h = THREE.MathUtils.lerp(h, buildingBaseY, terraceFlat);

    // 3. Southeast Jelly Pond Basin (carved cleanly below local curved water surface)
    if (waterOn) {
      const dx = (x - px) / 1.08;
      const dz = (z - pz) / 0.94;
      const pDist = Math.hypot(dx, dz);
      if (pDist < COURTYARD_POND_RADIUS + 1.4) {
        const shoreBlend = 1 - smoothstep(COURTYARD_POND_RADIUS - 0.6, COURTYARD_POND_RADIUS + 1.2, pDist);
        const basin = 1 - smoothstep(0.6, COURTYARD_POND_RADIUS + 0.35, pDist);
        const rimSmooth = THREE.MathUtils.lerp(h, drop + 0.06, shoreBlend * 0.72);
        h = rimSmooth - basin * 1.48;
      }
    }

    // 4. Soft rounded cliff lip right at the island boundary
    const rimT = smoothstep(ISLAND_RADIUS - 1.2, ISLAND_RADIUS, r);
    h -= rimT * 0.38;

    return h;
  };

  /* path segments for dirt/stepping-stone vertex painting */
  const pathSegments: [number, number, number, number, number][] = [
    [0, 0.6, bx, bz + 3.8, 1.15], // plaza → building terrace steps
    [0, 0.6, hx + 1.8, hz + 1.0, 0.95], // plaza → CatHouse front mat
    [0, 0.6, 0.0, 8.0, 0.96], // plaza → front scenic overlook
  ];
  if (waterOn) {
    pathSegments.push([0, 0.6, px - 3.7, pz - 0.8, 0.9]); // plaza → pond wooden dock
  }

  /* ---------- 1. Micro-curved top island terrain mesh ---------- */
  const RINGS = 44;
  const SEGS = 84;
  const palette = paletteFor(config);
  const pathColor = new THREE.Color(theme.pathColor);
  const sandColor = new THREE.Color(theme.pathColor).lerp(new THREE.Color('#efe4c4'), 0.38);
  const crustColor = theme.water
    ? new THREE.Color(theme.water.deep).multiplyScalar(0.62)
    : new THREE.Color('#5a4f46');

  const vertCount = 1 + RINGS * SEGS;
  const positions = new Float32Array(vertCount * 3);
  const colors = new Float32Array(vertCount * 3);
  const indices: number[] = [];

  const paintVertex = (idx: number, x: number, y: number, z: number) => {
    positions[idx * 3] = x;
    positions[idx * 3 + 1] = y;
    positions[idx * 3 + 2] = z;

    const drop = curveDrop(x, z);
    const relH = y - drop; // elevation relative to rolling dome
    const col = new THREE.Color();

    if (waterOn && y < waterYAt(x, z) - 0.06) {
      // Submerged pond bed
      const depth = THREE.MathUtils.clamp((waterYAt(x, z) - y) / 1.1, 0, 1);
      col.lerpColors(sandColor, crustColor, 0.25 + depth * 0.65);
    } else if (waterOn && y < waterYAt(x, z) + 0.16) {
      // Soft sandy shoreline transition
      const shoreT = THREE.MathUtils.clamp((y - (waterYAt(x, z) - 0.06)) / 0.22, 0, 1);
      col.lerpColors(sandColor, palette[1], shoreT);
    } else {
      const t = THREE.MathUtils.clamp((relH + 0.35) / 1.45, 0, 1);
      if (t < 0.35) col.lerpColors(palette[0], palette[1], t / 0.35);
      else if (t < 0.72) col.lerpColors(palette[1], palette[2], (t - 0.35) / 0.37);
      else col.lerpColors(palette[2], palette[3], (t - 0.72) / 0.28);
    }

    // Subtle organic meadow color variation
    const tint = (n2(x * 0.28, 1.7, z * 0.28) - 0.5) * 0.07;
    col.offsetHSL(0, 0, tint);

    // Sunny plaza subtle warm meadow highlight
    const pDist = Math.hypot(x, z - 0.4);
    if (pDist < 4.4) {
      col.lerp(palette[2], (1 - smoothstep(1.8, 4.4, pDist)) * 0.24);
    }

    // Winding garden paths
    let minPath = 999;
    for (const [ax, az, cx, cz, width] of pathSegments) {
      const d = Math.sqrt(distToSegmentSq(x, z, ax, az, cx, cz)) / width;
      if (d < minPath) minPath = d;
    }
    if (minPath < 1.25 && (!waterOn || y > waterYAt(x, z) + 0.05)) {
      const pAmt = 1 - smoothstep(0.55, 1.22, minPath);
      col.lerp(pathColor, pAmt * 0.68);
    }

    colors[idx * 3] = col.r;
    colors[idx * 3 + 1] = col.g;
    colors[idx * 3 + 2] = col.b;
  };

  paintVertex(0, 0, heightAt(0, 0), 0);
  for (let ri = 1; ri <= RINGS; ri++) {
    const frac = ri / RINGS;
    // Slightly denser sampling near outer rim & pond
    const rad = ISLAND_RADIUS * Math.pow(frac, 0.94);
    for (let si = 0; si < SEGS; si++) {
      const a = (si / SEGS) * Math.PI * 2;
      const x = Math.cos(a) * rad;
      const z = Math.sin(a) * rad;
      paintVertex(1 + (ri - 1) * SEGS + si, x, heightAt(x, z), z);
    }
  }

  // Center fan
  for (let si = 0; si < SEGS; si++) {
    const next = (si + 1) % SEGS;
    indices.push(0, 1 + next, 1 + si);
  }
  // Concentric rings (CCW when viewed from +Y so normals point upward!)
  for (let ri = 1; ri < RINGS; ri++) {
    const rowA = 1 + (ri - 1) * SEGS;
    const rowB = 1 + ri * SEGS;
    for (let si = 0; si < SEGS; si++) {
      const next = (si + 1) % SEGS;
      indices.push(rowA + si, rowA + next, rowB + next);
      indices.push(rowA + si, rowB + next, rowB + si);
    }
  }

  const terrain = new THREE.BufferGeometry();
  terrain.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  terrain.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrain.setIndex(indices);
  terrain.computeVertexNormals();

  /* ---------- 2. Sculpted floating clay island cliff skirt ---------- */
  const SKIRT_RINGS = 6;
  const skirtVerts = (SKIRT_RINGS + 1) * SEGS + 1;
  const sPos = new Float32Array(skirtVerts * 3);
  const sCol = new Float32Array(skirtVerts * 3);
  const sIdx: number[] = [];
  const rimCol = new THREE.Color(theme.rocks).lerp(palette[0], 0.35);
  const bottomCol = new THREE.Color(theme.rocks).multiplyScalar(0.56);

  const rimProfile: [number, number][] = [
    [1.0, 0.0],
    [0.985, -0.75],
    [0.91, -2.0],
    [0.76, -3.5],
    [0.54, -4.8],
    [0.28, -5.7],
    [0.08, -6.1],
  ];

  for (let ri = 0; ri <= SKIRT_RINGS; ri++) {
    const [rMul, yDrop] = rimProfile[ri]!;
    const tCol = ri / SKIRT_RINGS;
    const c = new THREE.Color().lerpColors(rimCol, bottomCol, tCol);
    for (let si = 0; si < SEGS; si++) {
      const a = (si / SEGS) * Math.PI * 2;
      const topX = Math.cos(a) * ISLAND_RADIUS;
      const topZ = Math.sin(a) * ISLAND_RADIUS;
      const topY = heightAt(topX, topZ);
      const jitterR = ri === 0 ? 1 : 1 + (n1(Math.cos(a) * 2.4, ri * 0.7, Math.sin(a) * 2.4) - 0.5) * 0.08;
      const rad = ISLAND_RADIUS * rMul * jitterR;
      const idx = ri * SEGS + si;
      sPos[idx * 3] = Math.cos(a) * rad;
      sPos[idx * 3 + 1] = topY + yDrop;
      sPos[idx * 3 + 2] = Math.sin(a) * rad;
      sCol[idx * 3] = c.r;
      sCol[idx * 3 + 1] = c.g;
      sCol[idx * 3 + 2] = c.b;
    }
  }
  // Bottom cap vertex
  const capIdx = (SKIRT_RINGS + 1) * SEGS;
  const rimEdgeY = curveDrop(ISLAND_RADIUS, 0) - 0.38;
  sPos[capIdx * 3] = 0;
  sPos[capIdx * 3 + 1] = rimEdgeY - 6.35;
  sPos[capIdx * 3 + 2] = 0;
  sCol[capIdx * 3] = bottomCol.r;
  sCol[capIdx * 3 + 1] = bottomCol.g;
  sCol[capIdx * 3 + 2] = bottomCol.b;

  for (let ri = 0; ri < SKIRT_RINGS; ri++) {
    const rowA = ri * SEGS;
    const rowB = (ri + 1) * SEGS;
    for (let si = 0; si < SEGS; si++) {
      const next = (si + 1) % SEGS;
      sIdx.push(rowA + si, rowA + next, rowB + next);
      sIdx.push(rowA + si, rowB + next, rowB + si);
    }
  }
  const lastRow = SKIRT_RINGS * SEGS;
  for (let si = 0; si < SEGS; si++) {
    const next = (si + 1) % SEGS;
    sIdx.push(lastRow + si, lastRow + next, capIdx);
  }

  const cliffSkirt = new THREE.BufferGeometry();
  cliffSkirt.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  cliffSkirt.setAttribute('color', new THREE.BufferAttribute(sCol, 3));
  cliffSkirt.setIndex(sIdx);
  cliffSkirt.computeVertexNormals();

  /* ---------- 3. Curved Jelly Pond Water Geometry (with aDepth for GPU shader!) ---------- */
  let pondWater: THREE.BufferGeometry | null = null;
  let oceanHalo: THREE.BufferGeometry | null = null;

  if (waterOn && theme.water) {
    const W_RINGS = 24;
    const W_SEGS = 48;
    const wRad = COURTYARD_POND_RADIUS + 0.85;
    const wCount = 1 + W_RINGS * W_SEGS;
    const wPos = new Float32Array(wCount * 3);
    const wCol = new Float32Array(wCount * 3);
    const wDepth = new Float32Array(wCount);
    const wIdx: number[] = [];
    const shallow = new THREE.Color(theme.water.shallow);
    const deep = new THREE.Color(theme.water.deep);
    const tmp = new THREE.Color();

    const setWaterV = (idx: number, x: number, z: number) => {
      const wy = waterYAt(x, z);
      const gy = heightAt(x, z);
      const depth = THREE.MathUtils.clamp((wy - gy) / 0.95, 0, 1);
      wPos[idx * 3] = x;
      wPos[idx * 3 + 1] = wy;
      wPos[idx * 3 + 2] = z;
      wDepth[idx] = depth;
      tmp.lerpColors(shallow, deep, depth);
      wCol[idx * 3] = tmp.r;
      wCol[idx * 3 + 1] = tmp.g;
      wCol[idx * 3 + 2] = tmp.b;
    };

    setWaterV(0, px, pz);
    for (let ri = 1; ri <= W_RINGS; ri++) {
      const r = (ri / W_RINGS) * wRad;
      for (let si = 0; si < W_SEGS; si++) {
        const a = (si / W_SEGS) * Math.PI * 2;
        setWaterV(1 + (ri - 1) * W_SEGS + si, px + Math.cos(a) * r * 1.08, pz + Math.sin(a) * r * 0.94);
      }
    }
    for (let si = 0; si < W_SEGS; si++) {
      const next = (si + 1) % W_SEGS;
      wIdx.push(0, 1 + next, 1 + si);
    }
    for (let ri = 1; ri < W_RINGS; ri++) {
      const rowA = 1 + (ri - 1) * W_SEGS;
      const rowB = 1 + ri * W_SEGS;
      for (let si = 0; si < W_SEGS; si++) {
        const next = (si + 1) % W_SEGS;
        wIdx.push(rowA + si, rowA + next, rowB + next);
        wIdx.push(rowA + si, rowB + next, rowB + si);
      }
    }
    pondWater = new THREE.BufferGeometry();
    pondWater.setAttribute('position', new THREE.BufferAttribute(wPos, 3));
    pondWater.setAttribute('color', new THREE.BufferAttribute(wCol, 3));
    pondWater.setAttribute('aDepth', new THREE.BufferAttribute(wDepth, 1));
    pondWater.setIndex(wIdx);
    pondWater.computeVertexNormals();

    // Tropical island ocean ring around the entire courtyard for Ocean theme
    if (config.theme === 'ocean') {
      const O_RINGS = 12;
      const O_SEGS = 64;
      const innerR = ISLAND_RADIUS - 1.3;
      const outerR = ISLAND_RADIUS + 7.5;
      const oCount = (O_RINGS + 1) * O_SEGS;
      const oPos = new Float32Array(oCount * 3);
      const oCol = new Float32Array(oCount * 3);
      const oDepth = new Float32Array(oCount);
      const oIdx: number[] = [];

      for (let ri = 0; ri <= O_RINGS; ri++) {
        const f = ri / O_RINGS;
        const rad = THREE.MathUtils.lerp(innerR, outerR, f);
        const depth = THREE.MathUtils.clamp(f * 1.15, 0.02, 1);
        tmp.lerpColors(shallow, deep, depth);
        for (let si = 0; si < O_SEGS; si++) {
          const a = (si / O_SEGS) * Math.PI * 2;
          const x = Math.cos(a) * rad;
          const z = Math.sin(a) * rad;
          const idx = ri * O_SEGS + si;
          oPos[idx * 3] = x;
          oPos[idx * 3 + 1] = curveDrop(ISLAND_RADIUS, 0) - 0.55 - f * 0.65;
          oPos[idx * 3 + 2] = z;
          oDepth[idx] = depth;
          oCol[idx * 3] = tmp.r;
          oCol[idx * 3 + 1] = tmp.g;
          oCol[idx * 3 + 2] = tmp.b;
        }
      }
      for (let ri = 0; ri < O_RINGS; ri++) {
        const rowA = ri * O_SEGS;
        const rowB = (ri + 1) * O_SEGS;
        for (let si = 0; si < O_SEGS; si++) {
          const next = (si + 1) % O_SEGS;
          oIdx.push(rowA + si, rowA + next, rowB + next);
          oIdx.push(rowA + si, rowB + next, rowB + si);
        }
      }
      oceanHalo = new THREE.BufferGeometry();
      oceanHalo.setAttribute('position', new THREE.BufferAttribute(oPos, 3));
      oceanHalo.setAttribute('color', new THREE.BufferAttribute(oCol, 3));
      oceanHalo.setAttribute('aDepth', new THREE.BufferAttribute(oDepth, 1));
      oceanHalo.setIndex(oIdx);
      oceanHalo.computeVertexNormals();
    }
  }

  /* ---------- 4. Key Zone Anchors ---------- */
  const spotAt = (x: number, z: number, rotY = 0, lift = 0): CourtyardSpot => ({
    pos: new THREE.Vector3(x, heightAt(x, z) + lift, z),
    rotY,
  });

  const catHome = spotAt(COURTYARD_CAT_HOME_XZ[0], COURTYARD_CAT_HOME_XZ[1], 0);
  // CatHouse faces directly toward the sunny center plaza!
  const houseYaw = Math.atan2(COURTYARD_CAT_HOME_XZ[0] - hx, COURTYARD_CAT_HOME_XZ[1] - hz);
  const catHouse = spotAt(hx, hz, houseYaw);
  const building = spotAt(bx, bz, -0.08);
  const pondCenter = waterOn ? new THREE.Vector3(px, waterYAt(px, pz), pz) : null;

  const catCorner = config.decorations.includes('catcorner')
    ? {
        tower: spotAt(-6.5, 1.8, 0.72),
        bed: spotAt(-2.4, 3.4, 0.35),
        bowls: spotAt(-2.6, -1.0, 0.5),
        yarn: spotAt(2.1, 1.9, 0.9),
        box: spotAt(-5.2, 5.2, -0.55),
      }
    : null;

  /* ---------- 5. Collision-free Scenic Roaming Waypoints ---------- */
  const roamPoints: { id: string; x: number; z: number }[] = [
    { id: 'plaza', x: COURTYARD_CAT_HOME_XZ[0], z: COURTYARD_CAT_HOME_XZ[1] },
    { id: 'cathouse', x: hx + 2.25, z: hz + 1.45 },
    { id: 'toys', x: 1.1, z: 2.6 },
    { id: 'garden-west', x: -1.5, z: 5.0 },
    { id: 'meadow-east', x: 4.5, z: -2.6 },
    { id: 'front-overlook', x: 0.4, z: 6.2 },
  ];
  if (hasBuilding) {
    roamPoints.push({ id: 'terrace-foot', x: bx, z: bz + 4.9 });
  }
  if (waterOn) {
    roamPoints.push({ id: 'pond-overlook', x: px - 4.2, z: pz - 0.6 });
  }

  /* ---------- 6. Stepping Stones & Scenic Overlook Fence ---------- */
  const steppingStones: CourtyardSpot[] = [];
  const addStones = (ax: number, az: number, cx: number, cz: number, count: number) => {
    for (let i = 1; i < count; i++) {
      const f = i / count;
      const sx = THREE.MathUtils.lerp(ax, cx, f) + (rng() - 0.5) * 0.24;
      const sz = THREE.MathUtils.lerp(az, cz, f) + (rng() - 0.5) * 0.24;
      if (waterOn && heightAt(sx, sz) < waterYAt(sx, sz) + 0.08) continue;
      steppingStones.push(spotAt(sx, sz, rng() * Math.PI * 2, 0.015));
    }
  };
  addStones(0, 0.6, bx, bz + 4.4, 5);
  addStones(0, 0.6, hx + 2.1, hz + 1.2, 4);
  if (waterOn) addStones(0, 0.6, px - 3.8, pz - 0.7, 5);

  // Cute curved low meadow fence framing the front-left & front-right island overlook
  const fencePosts: CourtyardSpot[] = [];
  for (const arc of [
    { start: 0.52, end: 1.24, count: 6 },
    { start: 1.9, end: 2.62, count: 6 },
  ]) {
    for (let i = 0; i < arc.count; i++) {
      const a = THREE.MathUtils.lerp(arc.start, arc.end, i / (arc.count - 1));
      const fx = Math.cos(a) * 13.6;
      const fz = Math.sin(a) * 13.6;
      if (waterOn && Math.hypot(fx - px, fz - pz) < COURTYARD_POND_RADIUS + 1.4) continue;
      fencePosts.push(spotAt(fx, fz, -a + Math.PI / 2));
    }
  }

  /* ---------- 7. Seeded Vegetation & Props ---------- */
  const keepClear = (x: number, z: number, extraPad = 0): boolean => {
    const r = Math.hypot(x, z);
    if (r > ISLAND_RADIUS - 1.35) return false;
    // Keep water basin dry for land props
    if (waterOn && heightAt(x, z) < waterYAt(x, z) + 0.14) return false;
    // Center sunny plaza + enlarged CatHouse + full-scale Main Building + CatCorner
    if (Math.hypot(x, z - 0.6) < 4.7 + extraPad) return false;
    if (Math.hypot(x - hx, z - hz) < 3.4 + extraPad) return false;
    if (Math.hypot(x - bx, z - bz) < 5.7 + extraPad) return false;
    if (catCorner) {
      for (const s of Object.values(catCorner)) {
        if (Math.hypot(x - s.pos.x, z - s.pos.z) < 1.8 + extraPad) return false;
      }
    }
    // Keep main garden paths clear
    for (const [ax, az, cx, cz, width] of pathSegments) {
      if (Math.sqrt(distToSegmentSq(x, z, ax, az, cx, cz)) < width + 0.45 + extraPad) return false;
    }
    return true;
  };

  const scatter2D = (
    count: number,
    attempts: number,
    opts: {
      minSpacing: number;
      minR?: number;
      maxR?: number;
      scale: [number, number];
      extraPad?: number;
      keepFrontSightline?: boolean;
      allowNearPlaza?: boolean;
    },
  ): CourtyardScatter[] => {
    const out: CourtyardScatter[] = [];
    for (let i = 0; i < attempts && out.length < count; i++) {
      const rad = Math.sqrt(rng()) * ((opts.maxR ?? ISLAND_RADIUS - 1.4) - (opts.minR ?? 1.5)) + (opts.minR ?? 1.5);
      const ang = rng() * Math.PI * 2;
      const x = Math.cos(ang) * rad;
      const z = Math.sin(ang) * rad;
      if (rad > (opts.maxR ?? ISLAND_RADIUS - 1.4)) continue;

      // Leave the front camera sightline gently open for tall trees!
      if (opts.keepFrontSightline && z > 5.2 && Math.abs(x) < 5.6) continue;

      if (opts.allowNearPlaza) {
        if (waterOn && heightAt(x, z) < waterYAt(x, z) + 0.12) continue;
        if (Math.hypot(x - hx, z - hz) < 2.5) continue;
        if (Math.hypot(x - bx, z - bz) < 4.6) continue;
        if (Math.hypot(x, z - 0.6) < 1.8) continue;
      } else if (!keepClear(x, z, opts.extraPad ?? 0)) {
        continue;
      }

      if (out.some((o) => Math.hypot(o.pos.x - x, o.pos.z - z) < opts.minSpacing)) continue;

      out.push({
        pos: new THREE.Vector3(x, heightAt(x, z) - 0.03, z),
        rotY: rng() * Math.PI * 2,
        scale: opts.scale[0] + rng() * (opts.scale[1] - opts.scale[0]),
        tint: new THREE.Color().setHSL(0, 0, 1).offsetHSL((rng() - 0.5) * 0.02, 0, (rng() - 0.5) * 0.14),
        variant: Math.floor(rng() * 3),
      });
    }
    return out;
  };

  const trees = config.decorations.includes('trees')
    ? scatter2D(Math.min(34, Math.round(theme.trees.count * 0.62)), 540, {
        minSpacing: 2.75,
        minR: 6.8,
        maxR: ISLAND_RADIUS - 1.6,
        scale: [1.95, 2.95],
        extraPad: 0.45,
        keepFrontSightline: true,
      })
    : [];

  const flowers = config.decorations.includes('flowers')
    ? scatter2D(95, 520, {
        minSpacing: 0.82,
        minR: 2.0,
        maxR: ISLAND_RADIUS - 1.5,
        scale: [1.3, 2.0],
        allowNearPlaza: true,
      })
    : [];

  const grass = config.decorations.includes('grass')
    ? scatter2D(155, 650, {
        minSpacing: 0.62,
        minR: 2.2,
        maxR: ISLAND_RADIUS - 1.4,
        scale: [1.35, 2.2],
        allowNearPlaza: true,
      })
    : [];

  const rocks = config.decorations.includes('rocks')
    ? scatter2D(15, 220, {
        minSpacing: 2.2,
        minR: 5.5,
        maxR: ISLAND_RADIUS - 1.4,
        scale: [1.3, 2.3],
      })
    : [];

  const mushrooms = config.decorations.includes('mushrooms')
    ? scatter2D(18, 220, {
        minSpacing: 1.5,
        minR: 4.8,
        maxR: ISLAND_RADIUS - 1.8,
        scale: [1.2, 1.9],
      })
    : [];

  // Hand-curated garden lanterns lining the paths & terrace steps!
  const lanterns: CourtyardScatter[] = [];
  if (config.decorations.includes('lanterns')) {
    const lanternSpots: [number, number][] = [
      [-1.35, -3.5],
      [2.55, -3.6],
      [-2.15, -2.5],
      [-1.7, 5.2],
      [2.1, 5.2],
      [2.2, 1.3],
      [-7.6, -1.8],
    ];
    for (const [lx, lz] of lanternSpots) {
      if (waterOn && heightAt(lx, lz) < waterYAt(lx, lz) + 0.1) continue;
      lanterns.push({
        pos: new THREE.Vector3(lx, heightAt(lx, lz) - 0.02, lz),
        rotY: rng() * Math.PI * 2,
        scale: 1.48,
        tint: new THREE.Color('#ffffff'),
        variant: 0,
      });
    }
  }

  // Soft pillowy meringue clouds floating gently above the courtyard horizon
  const clouds: CourtyardCloud[] = config.decorations.includes('clouds')
    ? Array.from({ length: 7 }, (_, i) => {
        const a = (i / 7) * Math.PI * 2 + rng() * 0.4;
        const r = 12 + rng() * 11;
        return {
          x: Math.cos(a) * r,
          y: 9.2 + rng() * 4.2,
          z: Math.sin(a) * r - 3.5,
          scale: 2.2 + rng() * 1.4,
          speed: 0.25 + rng() * 0.28,
          phase: rng() * Math.PI * 2,
        };
      })
    : [];

  return {
    terrain,
    cliffSkirt,
    pondWater,
    oceanHalo,
    heightAt,
    waterYAt,
    catHome,
    catHouse,
    building,
    pondCenter,
    catCorner,
    roamPoints,
    steppingStones,
    fencePosts,
    trees,
    flowers,
    grass,
    rocks,
    mushrooms,
    lanterns,
    clouds,
  };
}
