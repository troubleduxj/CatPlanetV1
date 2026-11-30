import { SAMPLE_PLANETS } from '../data/samplePlanets';
import { THEMES } from '../data/themes';
import { mulberry32 } from '../lib/noise';
import type { PlanetCardData } from '../components/PlanetCard';
import type { GraphicsTier } from './graphicsQuality';
import type { Cat, CatMorphParams, CatPlanet, PlanetConfig, PresetId, ThemeId } from '../types';

export type StarfieldMode = 'hero' | 'explore';
export type StarfieldTier = 'anchor' | 'mid' | 'far';

export interface StarfieldPlanetItem {
  id: string;
  planetName: string;
  catName: string;
  presetId: PresetId;
  furColor?: string;
  catMorph?: Partial<CatMorphParams>;
  catPersonality?: string[];
  creator?: string;
  creatorHandle?: string;
  followedByMe?: boolean;
  config: PlanetConfig;
  likes: number;
  liked?: boolean;
  createdAtMs: number;
  isOwn?: boolean;
  isNew?: boolean;
  isSample?: boolean;
}

export interface StarfieldNode {
  item: StarfieldPlanetItem;
  tier: StarfieldTier;
  /** Persistent 3D coordinate in the starfield universe */
  position: [number, number, number];
  /** Mini-planet radius when rendered as LOD 1 (unfocused) */
  miniRadius: number;
  /** 0..1 normalized brightness driven by blessings (likeCount) */
  blessingLuminance: number;
  /** 0..1 recency boost for newly lit memorial stars */
  recencyBoost: number;
  /** Combined priority score controlling foreground proximity */
  proximityScore: number;
  /** Unique deterministic phase for gentle bobbing & twinkle */
  phase: number;
  /** True when the star qualifies as newly lit (within 7 days) */
  isNew: boolean;
}

export interface AmbientStarNode {
  position: [number, number, number];
  color: string;
  size: number;
  phase: number;
  glow: number;
}

export interface StarfieldLayout {
  nodes: StarfieldNode[];
  ambientStars: AmbientStarNode[];
  defaultFocusId: string | null;
}

const DAY_MS = 24 * 60 * 60 * 1000;
/** Stars created within 7 days are honored as "newly lit" and given reserved near slots. */
export const NEW_STAR_WINDOW_MS = 7 * DAY_MS;
/** Smooth exponential half-life (~72h) for recency proximity boost. */
const RECENCY_DECAY_MS = 3 * DAY_MS;
/** Minimum world-space spacing between any two interactive planets so LOD 0 (R=8) never clips. */
export const MIN_PLANET_SPACING = 26;

function hashString(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function dist3(a: readonly [number, number, number], b: readonly [number, number, number]): number {
  const dx = a[0] - b[0];
  const dy = a[1] - b[1];
  const dz = a[2] - b[2];
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

/**
 * Merges the visitor's own local planets, live community stars, and (when sparse/offline)
 * curated sample stars into a clean deduplicated list ready for 3D starfield layout.
 */
export function buildStarfieldItems(params: {
  ownPlanets: readonly CatPlanet[];
  ownCats: readonly Cat[];
  ownerName?: string;
  communityCards: readonly PlanetCardData[];
  themeFilter?: ThemeId | 'all';
  includeSamplesFallback?: boolean;
  nowMs?: number;
}): StarfieldPlanetItem[] {
  const {
    ownPlanets,
    ownCats,
    ownerName,
    communityCards,
    themeFilter = 'all',
    includeSamplesFallback = true,
    nowMs = Date.now(),
  } = params;

  const catMap = new Map(ownCats.map((c) => [c.id, c]));
  const communityMap = new Map(communityCards.map((c) => [c.id, c]));
  const seen = new Set<string>();
  const out: StarfieldPlanetItem[] = [];

  // 1. Visitor's own planets first (never buried, keep rich local morph + live likes if public)
  const sortedOwn = [...ownPlanets]
    .filter((p) => p.origin !== 'imported')
    .filter((p) => themeFilter === 'all' || p.config.theme === themeFilter)
    .sort((a, b) => b.updatedAt - a.updatedAt);

  for (const p of sortedOwn) {
    const cat = catMap.get(p.catId);
    const live = communityMap.get(p.id);
    seen.add(p.id);
    out.push({
      id: p.id,
      planetName: p.name,
      catName: cat?.name ?? live?.catName ?? p.name,
      presetId: cat?.presetId ?? live?.presetId ?? 'orange-tabby',
      furColor: cat?.furColor,
      catMorph: cat?.morph,
      catPersonality: cat?.personality,
      creator: ownerName || live?.creator,
      creatorHandle: live?.creatorHandle,
      followedByMe: live?.followedByMe,
      config: p.config,
      likes: live?.likes ?? 0,
      liked: live?.liked ?? false,
      createdAtMs: p.createdAt,
      isOwn: true,
      isNew: nowMs - p.createdAt <= NEW_STAR_WINDOW_MS,
      isSample: false,
    });
  }

  // 2. Live community planets
  for (const card of communityCards) {
    if (seen.has(card.id)) continue;
    if (themeFilter !== 'all' && card.config.theme !== themeFilter) continue;
    seen.add(card.id);
    const parsedTs = card.createdAt ? Date.parse(card.createdAt) : NaN;
    const createdAtMs = Number.isFinite(parsedTs) ? parsedTs : nowMs - 30 * DAY_MS;
    out.push({
      id: card.id,
      planetName: card.planetName,
      catName: card.catName,
      presetId: card.presetId,
      creator: card.creator,
      creatorHandle: card.creatorHandle,
      followedByMe: card.followedByMe,
      config: card.config,
      likes: card.likes,
      liked: card.liked,
      createdAtMs,
      isOwn: false,
      isNew: nowMs - createdAtMs <= NEW_STAR_WINDOW_MS,
      isSample: false,
    });
  }

  // 3. Curated sample fallback when offline or early cold-start sky has few planets
  if (includeSamplesFallback && out.length < 9) {
    SAMPLE_PLANETS.forEach((sp, idx) => {
      if (seen.has(sp.id)) return;
      if (themeFilter !== 'all' && sp.config.theme !== themeFilter) return;
      seen.add(sp.id);
      out.push({
        id: sp.id,
        planetName: sp.planetName,
        catName: sp.cat.name,
        presetId: sp.cat.presetId,
        creator: sp.creator,
        config: sp.config,
        likes: sp.baseLikes,
        liked: false,
        // Stagger sample ages so only genuine user/community stars get the "new" highlight
        createdAtMs: nowMs - (14 + idx * 5) * DAY_MS,
        isOwn: false,
        isNew: false,
        isSample: true,
      });
    });
  }

  return out;
}

interface ScoredItem {
  item: StarfieldPlanetItem;
  blessingLuminance: number;
  recencyBoost: number;
  proximityScore: number;
  isNew: boolean;
  phase: number;
}

/**
 * Pure, deterministic starfield ranking & 3D spatial layout engine.
 *
 * Principles:
 * 1. Blessings (`likes`) gently scale glow luminance & pull stars closer via log-normalization.
 * 2. The visitor's own planets ALWAYS surface in the closest foreground priority slots.
 * 3. Newly lit community stars receive reserved foreground slots so fresh memorial stars
 *    are never buried behind high-blessing older planets.
 * 4. Every interactive planet keeps >= MIN_PLANET_SPACING separation so clicking any star
 *    can seamlessly bloom it into full LOD 0 detail without clipping neighbors.
 */
export function computeStarfieldLayout(
  items: readonly StarfieldPlanetItem[],
  opts: {
    mode: StarfieldMode;
    qualityTier: GraphicsTier;
    nowMs?: number;
  },
): StarfieldLayout {
  const { mode, qualityTier, nowMs = Date.now() } = opts;

  const midLimit =
    qualityTier === 'high'
      ? mode === 'explore'
        ? 18
        : 14
      : qualityTier === 'medium'
        ? mode === 'explore'
          ? 12
          : 9
        : 5;

  const ambientTarget =
    qualityTier === 'high' ? 120 : qualityTier === 'medium' ? 72 : 34;

  if (items.length === 0) {
    return {
      nodes: [],
      ambientStars: buildAmbientStars(ambientTarget, mode, 20261130),
      defaultFocusId: null,
    };
  }

  const maxLikes = Math.max(12, ...items.map((x) => Math.max(0, x.likes)));
  const logDenom = Math.log1p(maxLikes);

  const scored: ScoredItem[] = items.map((item) => {
    const blessingLuminance = clamp01(Math.log1p(Math.max(0, item.likes)) / logDenom);
    const ageMs = Math.max(0, nowMs - item.createdAtMs);
    const isNew = Boolean(!item.isSample && (item.isNew ?? ageMs <= NEW_STAR_WINDOW_MS));
    const recencyBoost = item.isSample ? 0 : Math.exp(-ageMs / RECENCY_DECAY_MS);
    const rng = mulberry32(hashString(item.id) ^ (item.config.seed >>> 0));
    const stableJitter = rng() * 0.08;
    const phase = rng() * Math.PI * 2;
    const proximityScore =
      (item.isOwn ? 1.5 : 0) +
      blessingLuminance * 0.62 +
      recencyBoost * 0.30 +
      stableJitter;

    return {
      item,
      blessingLuminance,
      recencyBoost,
      proximityScore,
      isNew,
      phase,
    };
  });

  // 1. Pick Slot 0 Anchor (initial focused star):
  //    Own latest planet ALWAYS wins; otherwise highest combined proximity score.
  const ownList = scored
    .filter((s) => s.item.isOwn)
    .sort((a, b) => b.item.createdAtMs - a.item.createdAtMs);

  let anchor: ScoredItem;
  if (ownList.length > 0) {
    anchor = ownList[0]!;
  } else {
    anchor = [...scored].sort(
      (a, b) => b.proximityScore - a.proximityScore || a.item.id.localeCompare(b.item.id),
    )[0]!;
  }

  const rest = scored.filter((s) => s.item.id !== anchor.item.id);

  // 2. Fair midground selection:
  //    (a) Remaining own planets (up to 3) -> inner priority
  //    (b) Guaranteed fresh/newly-lit stars (~30% quota, min 2 if available)
  //    (c) Remaining slots filled by blessing + recency proximity score
  const selectedMid: ScoredItem[] = [];
  const chosenIds = new Set<string>([anchor.item.id]);

  const addMid = (s: ScoredItem) => {
    if (selectedMid.length >= midLimit || chosenIds.has(s.item.id)) return;
    chosenIds.add(s.item.id);
    selectedMid.push(s);
  };

  // (a) Own planets first
  for (const s of ownList.slice(1, 4)) {
    addMid(s);
  }

  // (b) Guaranteed newly lit stars quota
  const freshCandidates = rest
    .filter((s) => s.isNew && !chosenIds.has(s.item.id))
    .sort((a, b) => b.recencyBoost - a.recencyBoost || b.blessingLuminance - a.blessingLuminance);

  const freshQuota = Math.min(
    freshCandidates.length,
    Math.max(2, Math.round(midLimit * 0.3)),
  );
  for (let i = 0; i < freshQuota; i++) {
    addMid(freshCandidates[i]!);
  }

  // (c) Blessing-weighted remaining slots
  const byProximity = rest
    .filter((s) => !chosenIds.has(s.item.id))
    .sort((a, b) => b.proximityScore - a.proximityScore || a.item.id.localeCompare(b.item.id));

  for (const s of byProximity) {
    if (selectedMid.length >= midLimit) break;
    addMid(s);
  }

  // Order midground from closest (highest priority) to furthest:
  // Own planets sit closest, then interleave fresh & high-blessing smoothly by proximityScore
  selectedMid.sort((a, b) => {
    const aOwn = a.item.isOwn ? 1 : 0;
    const bOwn = b.item.isOwn ? 1 : 0;
    if (aOwn !== bOwn) return bOwn - aOwn;
    // Give reserved newly-lit stars a gentle inner boost so they are easy to spot
    const aScore = a.proximityScore + (a.isNew ? 0.14 : 0);
    const bScore = b.proximityScore + (b.isNew ? 0.14 : 0);
    return bScore - aScore || a.item.id.localeCompare(b.item.id);
  });

  // 3. Far-field real community stars (all remaining items)
  const farItems = rest
    .filter((s) => !chosenIds.has(s.item.id))
    .sort((a, b) => b.proximityScore - a.proximityScore || a.item.id.localeCompare(b.item.id));

  // 4. Deterministic 3D spatial placement with strict non-overlap enforcement
  const nodes: StarfieldNode[] = [];
  const occupied: [number, number, number][] = [[0, 0, 0]];

  nodes.push({
    item: anchor.item,
    tier: 'anchor',
    position: [0, 0, 0],
    miniRadius: 3.3,
    blessingLuminance: anchor.blessingLuminance,
    recencyBoost: anchor.recencyBoost,
    proximityScore: anchor.proximityScore,
    phase: anchor.phase,
    isNew: anchor.isNew,
  });

  const placeWithSpacing = (
    candidateGen: (attempt: number) => [number, number, number],
    minSpacing: number,
  ): [number, number, number] => {
    let best: [number, number, number] = candidateGen(0);
    let bestClearance = -1;
    for (let attempt = 0; attempt < 28; attempt++) {
      const pt = candidateGen(attempt);
      let minD = Infinity;
      for (const other of occupied) {
        const d = dist3(pt, other);
        if (d < minD) minD = d;
      }
      if (minD >= minSpacing) {
        occupied.push(pt);
        return pt;
      }
      if (minD > bestClearance) {
        bestClearance = minD;
        best = pt;
      }
    }
    occupied.push(best);
    return best;
  };

  // Place Midground LOD 1 planets
  const midCount = Math.max(1, selectedMid.length);
  selectedMid.forEach((s, idx) => {
    const rankT = midCount === 1 ? 0 : idx / (midCount - 1); // 0 = closest, 1 = furthest mid
    const rng = mulberry32(hashString(s.item.id) ^ 0x45d9f3b);
    const miniRadius = 2.45 + (1 - rankT) * 1.15 + s.blessingLuminance * 0.55;

    const pos = placeWithSpacing((attempt) => {
      if (mode === 'hero') {
        // Sweeping composition-aware cosmic arc framing the hero planet with visible depth on first glance.
        // Inner high-priority stars arc around top-right, far-right, bottom-right & high-center so
        // visitors immediately see a glowing multi-planet sky while left headline copy stays crisp.
        const depth = 16 + rankT * 52 + attempt * 2.2;
        const goldenAngle = idx * 2.399963 + 0.42 + attempt * 0.44;
        const spreadX = Math.cos(goldenAngle);
        const spreadY = Math.sin(goldenAngle);

        const leftAllowance = rankT > 0.28 ? 0.65 : 0.28;
        const rawX =
          spreadX >= 0
            ? 15 + spreadX * (18 + rankT * 24)
            : -12 + spreadX * (18 + rankT * 32) * leftAllowance;
        const y = spreadY * (14 + rankT * 15) + (rng() - 0.5) * 3.5;
        const z = -depth + (rng() - 0.5) * 5;
        return [rawX, y, z];
      }

      // Explore mode: tight, panoramic 360° galactic spiral shells around the center
      const shellR = 28 + rankT * 42 + attempt * 2.4;
      const theta = idx * 2.399963 + 0.35 + attempt * 0.37;
      const elev = Math.sin(idx * 1.618 + attempt * 0.7) * (11 + rankT * 12);
      const x = Math.cos(theta) * shellR;
      const z = Math.sin(theta) * shellR;
      return [x, elev, z];
    }, MIN_PLANET_SPACING);

    nodes.push({
      item: s.item,
      tier: 'mid',
      position: pos,
      miniRadius,
      blessingLuminance: s.blessingLuminance,
      recencyBoost: s.recencyBoost,
      proximityScore: s.proximityScore,
      phase: s.phase,
      isNew: s.isNew,
    });
  });

  // Place Far-Field LOD 2 real planets
  const farCount = Math.max(1, farItems.length);
  farItems.forEach((s, idx) => {
    const rankT = farCount === 1 ? 0 : idx / (farCount - 1);
    const rng = mulberry32(hashString(s.item.id) ^ 0x27d4eb2d);

    const pos = placeWithSpacing((attempt) => {
      if (mode === 'hero') {
        const z = -(86 + rankT * 62 + attempt * 3);
        const angle = idx * 2.399963 + attempt * 0.5;
        const radius = 34 + rng() * 58;
        return [Math.cos(angle) * radius + 6, Math.sin(angle) * radius * 0.62, z];
      }
      const r = 92 + rankT * 56 + attempt * 2.8;
      const theta = idx * 2.399963 + attempt * 0.45;
      const phi = Math.acos(1 - 2 * ((idx + 0.5) / (farCount + 1)));
      const y = Math.cos(phi) * r * 0.46;
      const horiz = Math.sqrt(Math.max(1, r * r - y * y));
      return [Math.cos(theta) * horiz, y, Math.sin(theta) * horiz];
    }, MIN_PLANET_SPACING - 2);

    nodes.push({
      item: s.item,
      tier: 'far',
      position: pos,
      miniRadius: 1.85 + s.blessingLuminance * 0.45,
      blessingLuminance: s.blessingLuminance,
      recencyBoost: s.recencyBoost,
      proximityScore: s.proximityScore,
      phase: s.phase,
      isNew: s.isNew,
    });
  });

  const ambientCount = Math.max(24, ambientTarget - farItems.length);
  const ambientStars = buildAmbientStars(ambientCount, mode, 19880717 ^ items.length);

  return {
    nodes,
    ambientStars,
    defaultFocusId: anchor.item.id,
  };
}

const AMBIENT_PALETTE: string[] = [
  THEMES.forest.atmosphere,
  THEMES.ocean.atmosphere,
  THEMES.sakura.atmosphere,
  THEMES.snow.atmosphere,
  THEMES.galaxy.atmosphere,
  THEMES.dream.atmosphere,
  '#ffe5aa',
  '#f6d8b8',
];

function buildAmbientStars(count: number, mode: StarfieldMode, seed: number): AmbientStarNode[] {
  const rng = mulberry32(seed >>> 0);
  const out: AmbientStarNode[] = [];
  for (let i = 0; i < count; i++) {
    let x: number;
    let y: number;
    let z: number;
    if (mode === 'hero') {
      const angle = rng() * Math.PI * 2;
      const rad = 28 + Math.pow(rng(), 0.7) * 145;
      x = Math.cos(angle) * rad + 8;
      y = Math.sin(angle) * rad * 0.65;
      z = -(78 + rng() * 140);
    } else {
      const theta = rng() * Math.PI * 2;
      const u = rng() * 2 - 1;
      const r = 115 + rng() * 115;
      const s = Math.sqrt(Math.max(0, 1 - u * u));
      x = Math.cos(theta) * s * r;
      y = u * r * 0.58;
      z = Math.sin(theta) * s * r;
    }
    const color = AMBIENT_PALETTE[Math.floor(rng() * AMBIENT_PALETTE.length)] ?? '#ffe5aa';
    out.push({
      position: [x, y, z],
      color,
      size: 0.75 + rng() * 1.45,
      phase: rng() * Math.PI * 2,
      glow: 0.28 + rng() * 0.58,
    });
  }
  return out;
}
