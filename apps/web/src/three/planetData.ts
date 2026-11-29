import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeNoise3, mulberry32, fibonacciSphere } from '../lib/noise';
import { THEMES } from '../data/themes';
import type { PlanetConfig } from '../types';

export const PLANET_RADIUS = 8;
const AMP1 = 1.7;
const AMP2 = 0.5;
const H_RANGE = AMP1 / 2 + AMP2 / 2; // ~1.1

export interface SurfacePoint {
  dir: THREE.Vector3;
  height: number;
  pos: THREE.Vector3;
  quat: THREE.Quaternion;
}

export interface ScatterItem {
  pos: THREE.Vector3;
  quat: THREE.Quaternion;
  scale: number;
  tint: THREE.Color;
  variant: number;
}

export interface CloudDef {
  radius: number;
  speed: number;
  angle: number;
  tiltAxis: THREE.Vector3;
  tiltSpeed: number;
  scale: number;
}

/** The cat's own amenities, placed in a ring around the cat's spot. */
export interface CatCorner {
  tower: SurfacePoint;
  bed: SurfacePoint;
  bowls: SurfacePoint;
  yarn: SurfacePoint;
  box: SurfacePoint;
}

export interface PlanetData {
  terrain: THREE.BufferGeometry;
  water: { radius: number; geometry: THREE.BufferGeometry } | null;
  cat: SurfacePoint;
  building: SurfacePoint;
  /** basin carved for the pond (only when water exists) */
  pond: { dir: THREE.Vector3 } | null;
  /** winding paths painted into the terrain vertex colors (great-circle arcs) */
  paths: THREE.Vector3[][];
  catCorner: CatCorner | null;
  trees: ScatterItem[];
  flowers: ScatterItem[];
  grass: ScatterItem[];
  rocks: ScatterItem[];
  mushrooms: ScatterItem[];
  lanterns: ScatterItem[];
  clouds: CloudDef[];
  themeId: PlanetConfig['theme'];
}

/* ---------- color helpers ---------- */

function shade(hex: string, mul: number): THREE.Color {
  const c = new THREE.Color(hex);
  if (mul >= 1) {
    const t = mul - 1;
    c.lerp(new THREE.Color('#f4f0e6'), t * 0.9);
  } else {
    c.multiplyScalar(mul);
  }
  return c;
}

function paletteFor(config: PlanetConfig): [THREE.Color, THREE.Color, THREE.Color, THREE.Color] {
  const t = THEMES[config.theme];
  if (config.terrainColor) {
    const base = config.terrainColor;
    return [shade(base, 0.5), new THREE.Color(base), shade(base, 1.22), shade(base, 1.45)];
  }
  return t.terrain.map((c) => new THREE.Color(c)) as [THREE.Color, THREE.Color, THREE.Color, THREE.Color];
}

/* ---------- placement ---------- */

const UP = new THREE.Vector3(0, 1, 0);

function makeSurfacePoint(dir: THREE.Vector3, height: number): SurfacePoint {
  const d = dir.clone().normalize();
  return {
    dir: d,
    height,
    pos: d.clone().multiplyScalar(PLANET_RADIUS + height),
    quat: new THREE.Quaternion().setFromUnitVectors(UP, d),
  };
}

function jitter(dir: THREE.Vector3, rng: () => number, amount: number): THREE.Vector3 {
  const v = dir.clone();
  v.x += (rng() - 0.5) * amount;
  v.y += (rng() - 0.5) * amount;
  v.z += (rng() - 0.5) * amount;
  return v.normalize();
}

/* ---------- terrain ---------- */

/** angular width of painted paths (radians) */
const PATH_WIDTH = 0.055;
const PATH_COS = Math.cos(PATH_WIDTH);

function buildTerrainGeometry(
  config: PlanetConfig,
  heightAt: (dir: THREE.Vector3) => number,
  palette: [THREE.Color, THREE.Color, THREE.Color, THREE.Color],
  waterLevel: number | null,
  pathDirs: THREE.Vector3[],
  pathColor: THREE.Color,
  crustColor: THREE.Color,
): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(PLANET_RADIUS, 40);
  const posAttr = geo.getAttribute('position') as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);
  const dir = new THREE.Vector3();
  const nPatch = makeNoise3(config.seed ^ 0x5bd1e995);

  const shore = palette[0].clone().lerp(new THREE.Color('#d9c98d'), 0.55);
  const foamWhite = new THREE.Color('#f2f6f4');
  const c = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    dir.fromBufferAttribute(posAttr, i).normalize();
    const h = heightAt(dir);
    const r = PLANET_RADIUS + h;
    posAttr.setXYZ(i, dir.x * r, dir.y * r, dir.z * r);

    // vertical gradient across palette
    const t = THREE.MathUtils.clamp((h + H_RANGE) / (2 * H_RANGE), 0, 1);
    if (t < 0.5) c.lerpColors(palette[0], palette[1], t * 2);
    else if (t < 0.8) c.lerpColors(palette[1], palette[2], (t - 0.5) / 0.3);
    else c.lerpColors(palette[2], palette[3], (t - 0.8) / 0.2);

    // patchy variation
    const patch = nPatch(dir.x * 2.6, dir.y * 2.6, dir.z * 2.6);
    if (patch > 0.6) {
      c.lerp(palette[3], (patch - 0.6) * 0.9);
    } else if (patch < 0.32) {
      c.lerp(palette[0], (0.32 - patch) * 0.9);
    }

    // shore band near water level
    if (waterLevel !== null && h < waterLevel + 0.22) {
      const s = THREE.MathUtils.clamp(1 - (h - waterLevel + 0.22) / 0.22, 0, 1);
      c.lerp(shore, s * 0.8);
      // underwater crust: sandy shore fades into darker rock with depth
      if (h < waterLevel) {
        const depth = Math.min(1, (waterLevel - h) / 0.5);
        c.lerp(crustColor, depth * 0.78);
      } else if (h < waterLevel + 0.045) {
        // foam sparkle right at the waterline (dithered)
        const foamN = nPatch(dir.x * 7.5, dir.y * 7.5, dir.z * 7.5);
        if (foamN > 0.42) {
          c.lerp(foamWhite, 0.3 + foamN * 0.4);
        }
      }
    }

    // winding dirt paths (soft vertex-color blend along great-circle arcs)
    if (pathDirs.length > 0) {
      let bestDot = -1;
      for (let p = 0; p < pathDirs.length; p++) {
        const d = dir.dot(pathDirs[p]);
        if (d > bestDot) bestDot = d;
      }
      if (bestDot > PATH_COS) {
        let pathT = (bestDot - PATH_COS) / (1 - PATH_COS); // 0 edge → 1 center
        pathT = THREE.MathUtils.clamp(pathT, 0, 1);
        const dither = 0.72 + patch * 0.4;
        c.lerp(pathColor, Math.min(1, pathT * 1.6 * dither));
      }
    }

    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/* ---------- geometry factories for scatter ---------- */

function vertexPaint(geo: THREE.BufferGeometry, color: THREE.Color): THREE.BufferGeometry {
  const count = geo.getAttribute('position').count;
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    arr[i * 3] = color.r;
    arr[i * 3 + 1] = color.g;
    arr[i * 3 + 2] = color.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

function coneColored(r: number, h: number, color: THREE.Color, y: number, seg = 7): THREE.BufferGeometry {
  const g = new THREE.ConeGeometry(r, h, seg);
  g.translate(0, y, 0);
  return vertexPaint(g, color);
}

function sphereColored(r: number, color: THREE.Color, y: number, x = 0, z = 0): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(r, 7, 6);
  g.translate(x, y, z);
  return vertexPaint(g, color);
}

function cylColored(rt: number, rb: number, h: number, color: THREE.Color, y: number): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(rt, rb, h, 6);
  g.translate(0, y, 0);
  return vertexPaint(g, color);
}

export function treeGeometry(themeId: PlanetConfig['theme']): THREE.BufferGeometry[] {
  const t = THEMES[themeId];
  const trunkC = new THREE.Color(t.trees.trunk);
  const shapes: THREE.BufferGeometry[] = [];

  switch (t.trees.shape) {
    case 'pine': {
      const [f1, f2, snow] = t.trees.foliage.map((c) => new THREE.Color(c));
      shapes.push(cylColored(0.06, 0.09, 0.5, trunkC, 0.25));
      shapes.push(coneColored(0.4, 0.72, f2, 0.72));
      shapes.push(coneColored(0.31, 0.6, f1, 1.12));
      shapes.push(coneColored(0.22, 0.46, snow ?? f2, 1.48));
      break;
    }
    case 'round': {
      const [f1, f2] = t.trees.foliage.map((c) => new THREE.Color(c));
      shapes.push(cylColored(0.06, 0.09, 0.44, trunkC, 0.22));
      shapes.push(sphereColored(0.36, f1, 0.62));
      shapes.push(sphereColored(0.26, f2, 0.84, 0.12, 0.08));
      break;
    }
    case 'sakura': {
      const [f1, f2, f3] = t.trees.foliage.map((c) => new THREE.Color(c));
      shapes.push(cylColored(0.05, 0.08, 0.42, trunkC, 0.21));
      shapes.push(sphereColored(0.3, f1, 0.56));
      shapes.push(sphereColored(0.22, f2, 0.74, 0.16, 0.05));
      shapes.push(sphereColored(0.17, f3, 0.6, -0.14, 0.1));
      break;
    }
    case 'palm': {
      const [f1, f2] = t.trees.foliage.map((c) => new THREE.Color(c));
      const trunk = new THREE.CylinderGeometry(0.05, 0.08, 0.9, 6);
      trunk.translate(0, 0.45, 0);
      trunk.rotateZ(0.12);
      shapes.push(vertexPaint(trunk, trunkC));
      for (let i = 0; i < 6; i++) {
        const leaf = new THREE.SphereGeometry(0.3, 5, 4);
        leaf.scale(1, 0.28, 0.42);
        leaf.translate(0, 0, 0.32);
        leaf.rotateX(Math.PI / 2.3);
        leaf.rotateY((i / 6) * Math.PI * 2);
        leaf.translate(0, 0.92, 0.02);
        shapes.push(vertexPaint(leaf, i % 2 ? f1 : f2));
      }
      break;
    }
    case 'crystal': {
      const [f1, f2, f3] = t.trees.foliage.map((c) => new THREE.Color(c));
      shapes.push(coneColored(0.16, 0.7, f1, 0.35, 5));
      shapes.push(coneColored(0.1, 0.42, f2, 0.6, 5));
      shapes.push(sphereColored(0.08, f3, 0.85));
      break;
    }
  }
  const merged = mergeGeometries(shapes);
  shapes.forEach((s) => s.dispose());
  return [merged];
}

export function flowerHeadGeometry(): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(0.055, 0);
  return g;
}

export function flowerStemGeometry(): THREE.BufferGeometry {
  return cylColored(0.014, 0.02, 0.12, new THREE.Color('#4f7a4a'), 0.06);
}

export function grassBladeGeometry(): THREE.BufferGeometry {
  const g = new THREE.ConeGeometry(0.022, 0.17, 4);
  g.translate(0, 0.08, 0);
  return vertexPaint(g, new THREE.Color('#ffffff'));
}

export function rockGeometry(): THREE.BufferGeometry {
  const g = new THREE.DodecahedronGeometry(0.26, 0);
  g.scale(1.25, 0.8, 1);
  return vertexPaint(g, new THREE.Color('#ffffff'));
}

export function mushroomGeometry(): [THREE.BufferGeometry, THREE.BufferGeometry] {
  const stem = cylColored(0.055, 0.075, 0.22, new THREE.Color('#e8e2d4'), 0.11);
  const cap = new THREE.SphereGeometry(0.18, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2);
  cap.scale(1, 0.75, 1);
  cap.translate(0, 0.21, 0);
  return [stem, vertexPaint(cap, new THREE.Color('#ffffff'))];
}

export function lanternGeometry(): [THREE.BufferGeometry, THREE.BufferGeometry] {
  const post = cylColored(0.025, 0.035, 0.52, new THREE.Color('#4a3a2c'), 0.26);
  const lamp = new THREE.SphereGeometry(0.1, 8, 6);
  lamp.translate(0, 0.6, 0);
  return [post, lamp];
}

export function cloudGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const white = new THREE.Color('#f4f2ee');
  const specs: [number, number, number, number][] = [
    [0.5, 0, 0, 0],
    [0.34, 0.42, 0.1, 0.06],
    [0.3, -0.4, 0.08, -0.05],
    [0.24, 0.1, 0.16, -0.12],
  ];
  for (const [r, x, y, z] of specs) {
    const g = new THREE.SphereGeometry(r, 8, 7);
    g.scale(1.25, 0.72, 1);
    g.translate(x, y, z);
    parts.push(vertexPaint(g, white));
  }
  const merged = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  return merged;
}

/* ---------- main builder ---------- */

const cache = new Map<string, PlanetData>();
const CACHE_MAX = 14;

export function getPlanetData(config: PlanetConfig): PlanetData {
  const key = JSON.stringify([
    config.theme,
    config.seed,
    config.terrainColor ?? '',
    [...config.decorations].sort(),
  ]);
  const hit = cache.get(key);
  if (hit) return hit;

  const data = buildPlanetData(config);
  if (cache.size >= CACHE_MAX) {
    const oldest = cache.keys().next().value;
    if (oldest) {
      const old = cache.get(oldest);
      old?.terrain.dispose();
      old?.water?.geometry.dispose();
      cache.delete(oldest);
    }
  }
  cache.set(key, data);
  return data;
}

function buildPlanetData(config: PlanetConfig): PlanetData {
  const theme = THEMES[config.theme];
  const rng = mulberry32(config.seed);
  const n1 = makeNoise3(config.seed);
  const n2 = makeNoise3(config.seed ^ 0x9e3779b9);

  const waterOn = config.decorations.includes('pond') && theme.water !== null;
  const waterLevel = waterOn ? theme.water!.level : null;

  /* fixed habitat directions */
  const catDir = new THREE.Vector3(0.16, 0.22, 0.95).normalize();
  const buildingDir = jitter(catDir.clone(), rng, 1.35).normalize();
  // keep building at a comfortable distance from the cat
  if (buildingDir.angleTo(catDir) < 0.7) {
    buildingDir.lerp(new THREE.Vector3(0, 0, 1).crossVectors(catDir, UP).normalize(), 0.8).normalize();
  }
  const pondDir = new THREE.Vector3()
    .crossVectors(catDir, new THREE.Vector3(0.3, 1, 0.1).normalize())
    .normalize();
  const hillDir = jitter(catDir.clone(), rng, 2.4).normalize();

  const rawHeight = (dir: THREE.Vector3): number => {
    let h = (n1(dir.x * 0.9, dir.y * 0.9, dir.z * 0.9) - 0.5) * AMP1;
    h += (n2(dir.x * 2.4, dir.y * 2.4, dir.z * 2.4) - 0.5) * AMP2;

    const gauss = (d: number, radius: number, amp: number) =>
      amp * Math.exp(-((d * d) / (radius * radius)) * 2.2);

    if (waterOn) h += gauss(dir.angleTo(pondDir), 0.3, -0.95);
    h += gauss(dir.angleTo(hillDir), 0.32, 0.55);
    h += gauss(dir.angleTo(catDir), 0.36, 1.0);
    h += gauss(dir.angleTo(buildingDir), 0.3, 0.6);
    return h;
  };

  const catHeight = rawHeight(catDir);
  const buildingHeight = rawHeight(buildingDir);
  const pondHeight = waterOn && theme.water ? theme.water.level - 0.06 : rawHeight(pondDir);

  const flatten = (dir: THREE.Vector3, h: number): number => {
    const spots: [THREE.Vector3, number, number][] = [
      [catDir, catHeight, 0.4],
      [buildingDir, buildingHeight, 0.26],
      ...(waterOn ? ([[pondDir, pondHeight, 0.24]] as [THREE.Vector3, number, number][]) : []),
    ];
    let out = h;
    for (const [sd, sh, radius] of spots) {
      const d = dir.angleTo(sd);
      if (d < radius) {
        const t = THREE.MathUtils.smoothstep(d / radius, 0, 1);
        out = THREE.MathUtils.lerp(sh, out, t);
      }
    }
    return out;
  };

  const heightAt = (dir: THREE.Vector3) => flatten(dir, rawHeight(dir));

  /* winding paths: cat ↔ building, cat ↔ pond shore, building ↔ pond shore */
  const identity = new THREE.Quaternion();
  const slerpDir = (a: THREE.Vector3, b: THREE.Vector3, t: number): THREE.Vector3 => {
    const q = new THREE.Quaternion().setFromUnitVectors(a, b);
    return a.clone().applyQuaternion(identity.clone().slerp(q, t)).normalize();
  };
  const slerpPath = (a: THREE.Vector3, b: THREE.Vector3, bow: number, steps: number): THREE.Vector3[] => {
    const pts: THREE.Vector3[] = [];
    const side = new THREE.Vector3().crossVectors(a, b);
    if (side.lengthSq() < 1e-6) side.set(0, 1, 0);
    side.normalize();
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const dir = slerpDir(a, b, t);
      dir.applyAxisAngle(side, Math.sin(t * Math.PI) * bow);
      pts.push(dir.normalize());
    }
    return pts;
  };

  const paths: THREE.Vector3[][] = [];
  const pathBow = (rng() - 0.5) * 0.28;
  paths.push(slerpPath(catDir, buildingDir, pathBow, Math.ceil(catDir.angleTo(buildingDir) / 0.05)));

  if (waterOn) {
    const pondAngle = catDir.angleTo(pondDir);
    // cat → pond shore
    const shoreCat = slerpDir(catDir, pondDir, Math.max(0.12, (pondAngle - 0.24) / pondAngle));
    paths.push(slerpPath(catDir, shoreCat, pathBow * 0.7, Math.ceil((pondAngle - 0.24) / 0.05)));
    // building → pond shore
    const bpAngle = buildingDir.angleTo(pondDir);
    const shoreBp = slerpDir(buildingDir, pondDir, Math.max(0.12, (bpAngle - 0.24) / bpAngle));
    paths.push(slerpPath(buildingDir, shoreBp, (rng() - 0.5) * 0.2, Math.ceil((bpAngle - 0.24) / 0.05)));
  }

  const pathDirs = paths.flat();

  const palette = paletteFor(config);
  const crustColor = theme.water
    ? new THREE.Color(theme.water.deep).multiplyScalar(0.62)
    : new THREE.Color('#4a4238');
  const terrain = buildTerrainGeometry(
    config,
    heightAt,
    palette,
    waterLevel,
    pathDirs,
    new THREE.Color(theme.pathColor),
    crustColor,
  );

  /* water sphere with depth-graded vertex colors */
  let water: PlanetData['water'] = null;
  if (waterOn && theme.water) {
    const wr = PLANET_RADIUS + theme.water.level;
    const geo = new THREE.SphereGeometry(wr, 72, 48);
    const posAttr = geo.getAttribute('position') as THREE.BufferAttribute;
    const colors = new Float32Array(posAttr.count * 3);
    const shallow = new THREE.Color(theme.water.shallow);
    const deep = new THREE.Color(theme.water.deep);
    const tmp = new THREE.Color();
    const wdir = new THREE.Vector3();
    for (let i = 0; i < posAttr.count; i++) {
      wdir.fromBufferAttribute(posAttr, i).normalize();
      const h = heightAt(wdir);
      const depth = THREE.MathUtils.clamp((theme.water.level - h) / 0.45, 0, 1);
      tmp.lerpColors(shallow, deep, depth);
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    water = { radius: wr, geometry: geo };
  }

  const cat = makeSurfacePoint(catDir, heightAt(catDir));
  const building = makeSurfacePoint(buildingDir, heightAt(buildingDir));

  /* scatter helpers */
  const tooClose = (dir: THREE.Vector3, min: number, ...dirs: THREE.Vector3[]) =>
    dirs.some((d) => dir.angleTo(d) < min);

  const land = (dir: THREE.Vector3, margin = 0.07) =>
    waterLevel === null || heightAt(dir) > waterLevel + margin;

  const scatter = (
    count: number,
    candidates: number,
    opts: {
      avoid: [THREE.Vector3, number][];
      cluster?: { freq: number; threshold: number; near?: THREE.Vector3; pull?: number };
      sink?: number;
      maxAngleTo?: [THREE.Vector3, number];
      scale?: [number, number];
    },
  ): ScatterItem[] => {
    const items: ScatterItem[] = [];
    const seenDirs: THREE.Vector3[] = [];
    for (let i = 0; i < candidates && items.length < count; i++) {
      const dir = jitter(new THREE.Vector3(...(fibonacciSphere(candidates, i) as [number, number, number])), rng, 0.12);
      if (tooClose(dir, 0.085, ...seenDirs)) continue;
      let ok = true;
      for (const [ad, dist] of opts.avoid) {
        if (dir.angleTo(ad) < dist) {
          ok = false;
          break;
        }
      }
      if (!ok || !land(dir)) continue;
      if (opts.maxAngleTo) {
        const [center, max] = opts.maxAngleTo;
        if (dir.angleTo(center) > max) continue;
      }
      if (opts.cluster) {
        const c = opts.cluster;
        let v = n1(dir.x * c.freq, dir.y * c.freq, dir.z * c.freq);
        if (c.near) {
          const d = dir.angleTo(c.near);
          v = THREE.MathUtils.lerp(v, 1, Math.exp(-(d * d) * 3) * (c.pull ?? 0.5));
        }
        if (v < c.threshold) continue;
      }
      const h = heightAt(dir) + (opts.sink ?? -0.02);
      seenDirs.push(dir);
      items.push({
        pos: dir.clone().multiplyScalar(PLANET_RADIUS + h),
        quat: new THREE.Quaternion().setFromUnitVectors(UP, dir),
        scale: opts.scale ? opts.scale[0] + rng() * (opts.scale[1] - opts.scale[0]) : 0.8 + rng() * 0.5,
        tint: new THREE.Color().setHSL(0, 0, 1).offsetHSL((rng() - 0.5) * 0.02, 0, (rng() - 0.5) * 0.16),
        variant: Math.floor(rng() * 3),
      });
    }
    return items;
  };

  /* the cat's own corner: a ring of amenities around the habitat */
  let catCorner: CatCorner | null = null;
  const cornerDirs: THREE.Vector3[] = [];
  if (config.decorations.includes('catcorner')) {
    const tangent1 = new THREE.Vector3().crossVectors(UP, catDir);
    if (tangent1.lengthSq() < 0.01) tangent1.set(1, 0, 0);
    tangent1.normalize();
    const tangent2 = new THREE.Vector3().crossVectors(catDir, tangent1).normalize();
    const ringPoint = (theta: number, dist: number): SurfacePoint => {
      const dir = catDir
        .clone()
        .multiplyScalar(Math.cos(dist))
        .addScaledVector(
          tangent1.clone().multiplyScalar(Math.cos(theta)).addScaledVector(tangent2, Math.sin(theta)),
          Math.sin(dist),
        )
        .normalize();
      return makeSurfacePoint(dir, heightAt(dir));
    };
    catCorner = {
      tower: ringPoint(0.4 + rng() * 0.5, 0.3),
      bed: ringPoint(2.1 + rng() * 0.4, 0.24),
      bowls: ringPoint(3.2 + rng() * 0.3, 0.17),
      yarn: ringPoint(3.9 + rng() * 0.4, 0.13),
      box: ringPoint(5.3 + rng() * 0.4, 0.31),
    };
    cornerDirs.push(catCorner.tower.dir, catCorner.bed.dir, catCorner.bowls.dir, catCorner.box.dir);
  }

  const avoidAll: [THREE.Vector3, number][] = [
    [catDir, 0.26],
    [buildingDir, 0.22],
    ...(waterOn ? ([[pondDir, 0.2]] as [THREE.Vector3, number][]) : []),
    ...cornerDirs.map((d) => [d, 0.11] as [THREE.Vector3, number]),
  ];

  const trees: ScatterItem[] = config.decorations.includes('trees')
    ? scatter(theme.trees.count, 520, {
        avoid: avoidAll,
        cluster: { freq: 3.1, threshold: 0.56, near: hillDir, pull: 0.45 },
        scale: [0.95, 1.7],
      })
    : [];

  const flowers: ScatterItem[] = config.decorations.includes('flowers')
    ? scatter(100, 700, {
        avoid: [
          [catDir, 0.17],
          [buildingDir, 0.15],
          ...(waterOn ? ([[pondDir, 0.13]] as [THREE.Vector3, number][]) : []),
        ],
        cluster: { freq: 4.2, threshold: 0.4, near: catDir, pull: 0.5 },
        sink: -0.01,
        scale: [0.9, 1.6],
      })
    : [];

  const grass: ScatterItem[] = config.decorations.includes('grass')
    ? scatter(520, 900, {
        avoid: [
          [catDir, 0.16],
          ...(waterOn ? ([[pondDir, 0.12]] as [THREE.Vector3, number][]) : []),
        ],
        sink: -0.015,
        scale: [0.9, 1.9],
      })
    : [];

  const rocks: ScatterItem[] = config.decorations.includes('rocks')
    ? scatter(14, 200, { avoid: avoidAll, sink: -0.09, scale: [0.7, 1.7] })
    : [];

  const mushrooms: ScatterItem[] = config.decorations.includes('mushrooms')
    ? scatter(12, 240, {
        avoid: [[catDir, 0.2], [buildingDir, 0.18]],
        cluster: { freq: 3.6, threshold: 0.45, near: hillDir, pull: 0.4 },
        sink: -0.02,
        scale: [1.0, 1.8],
      })
    : [];

  const lanterns: ScatterItem[] = config.decorations.includes('lanterns')
    ? scatter(6, 300, {
        avoid: [[catDir, 0.18], [buildingDir, 0.1]],
        maxAngleTo: [catDir, 0.75],
        sink: -0.01,
        scale: [1.1, 1.5],
      })
    : [];

  const clouds: CloudDef[] = config.decorations.includes('clouds')
    ? Array.from({ length: 5 }, () => {
        const axis = jitter(new THREE.Vector3(0, 1, 0), rng, 0.5).normalize();
        return {
          radius: PLANET_RADIUS * (1.5 + rng() * 0.35),
          speed: (0.015 + rng() * 0.03) * (rng() > 0.5 ? 1 : -1),
          angle: rng() * Math.PI * 2,
          tiltAxis: axis,
          tiltSpeed: 0,
          scale: 0.8 + rng() * 0.9,
        };
      })
    : [];

  return {
    terrain,
    water,
    cat,
    building,
    pond: waterOn ? { dir: pondDir.clone() } : null,
    paths,
    catCorner,
    trees,
    flowers,
    grass,
    rocks,
    mushrooms,
    lanterns,
    clouds,
    themeId: config.theme,
  };
}
