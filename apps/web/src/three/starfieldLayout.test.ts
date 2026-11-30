import { describe, expect, it } from 'vitest';
import {
  buildStarfieldItems,
  computeStarfieldLayout,
  MIN_PLANET_SPACING,
  NEW_STAR_WINDOW_MS,
  type StarfieldPlanetItem,
} from './starfieldLayout';
import type { Cat, CatPlanet, PlanetConfig } from '../types';

const NOW = 1_796_000_000_000;
const DAY = 24 * 60 * 60 * 1000;

function cfg(seed: number, theme: PlanetConfig['theme'] = 'forest'): PlanetConfig {
  return {
    theme,
    seed,
    timeOfDay: 'dawn',
    mood: 'warm-golden',
    building: 'cottage',
    decorations: ['trees', 'flowers', 'pond', 'catcorner'],
  };
}

function makeItem(
  id: string,
  overrides: Partial<StarfieldPlanetItem> = {},
): StarfieldPlanetItem {
  return {
    id,
    planetName: `Planet ${id}`,
    catName: `Cat ${id}`,
    presetId: 'orange-tabby',
    config: cfg(1000 + id.length * 7919),
    likes: 10,
    createdAtMs: NOW - 40 * DAY,
    ...overrides,
  };
}

function dist(a: [number, number, number], b: [number, number, number]): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

describe('starfieldLayout', () => {
  it('places the visitor own latest planet as the default foreground anchor and keeps other own planets in closest midground', () => {
    const items: StarfieldPlanetItem[] = [
      makeItem('mega-hot', { likes: 9999, createdAtMs: NOW - 20 * DAY }),
      makeItem('own-older', { likes: 0, createdAtMs: NOW - 15 * DAY, isOwn: true, config: cfg(201, 'sakura') }),
      makeItem('own-latest', { likes: 0, createdAtMs: NOW - 2 * DAY, isOwn: true, config: cfg(202, 'ocean') }),
      ...Array.from({ length: 18 }, (_, i) =>
        makeItem(`c-${i}`, { likes: 200 + i * 35, createdAtMs: NOW - (30 + i) * DAY, config: cfg(300 + i) }),
      ),
    ];

    const layout = computeStarfieldLayout(items, {
      mode: 'hero',
      qualityTier: 'high',
      nowMs: NOW,
    });

    expect(layout.defaultFocusId).toBe('own-latest');
    const anchor = layout.nodes.find((n) => n.item.id === 'own-latest');
    expect(anchor?.tier).toBe('anchor');
    expect(anchor?.position).toEqual([0, 0, 0]);

    const midNodes = layout.nodes.filter((n) => n.tier === 'mid');
    // Second own planet (with 0 likes!) must still be first in midground
    expect(midNodes[0]?.item.id).toBe('own-older');
  });

  it('guarantees newly lit stars appear in midground even with 0 blessings against high-blessing stars', () => {
    const items: StarfieldPlanetItem[] = [
      ...Array.from({ length: 24 }, (_, i) =>
        makeItem(`old-hot-${i}`, {
          likes: 500 + i * 100,
          createdAtMs: NOW - (45 + i) * DAY,
          config: cfg(500 + i),
        }),
      ),
      makeItem('fresh-zero-1', { likes: 0, createdAtMs: NOW - 2 * 3600 * 1000, config: cfg(901, 'dream') }),
      makeItem('fresh-zero-2', { likes: 0, createdAtMs: NOW - 12 * 3600 * 1000, config: cfg(902, 'sakura') }),
      makeItem('fresh-zero-3', { likes: 1, createdAtMs: NOW - 2 * DAY, config: cfg(903, 'snow') }),
    ];

    const layout = computeStarfieldLayout(items, {
      mode: 'explore',
      qualityTier: 'medium',
      nowMs: NOW,
    });

    const visibleCloseIds = layout.nodes
      .filter((n) => n.tier === 'anchor' || n.tier === 'mid')
      .map((n) => n.item.id);

    expect(visibleCloseIds).toContain('fresh-zero-1');
    expect(visibleCloseIds).toContain('fresh-zero-2');
    expect(visibleCloseIds).toContain('fresh-zero-3');
  });

  it('maps more blessings to strictly higher luminance and stronger proximity weight among equal-age stars', () => {
    const low = makeItem('low', { likes: 2, createdAtMs: NOW - 30 * DAY, config: cfg(11) });
    const mid = makeItem('mid', { likes: 80, createdAtMs: NOW - 30 * DAY, config: cfg(22) });
    const high = makeItem('high', { likes: 1500, createdAtMs: NOW - 30 * DAY, config: cfg(33) });

    const layout = computeStarfieldLayout([low, mid, high], {
      mode: 'explore',
      qualityTier: 'high',
      nowMs: NOW,
    });

    const byId = new Map(layout.nodes.map((n) => [n.item.id, n]));
    expect(byId.get('high')!.blessingLuminance).toBeGreaterThan(byId.get('mid')!.blessingLuminance);
    expect(byId.get('mid')!.blessingLuminance).toBeGreaterThan(byId.get('low')!.blessingLuminance);
    expect(byId.get('high')!.proximityScore).toBeGreaterThan(byId.get('low')!.proximityScore);
    expect(layout.defaultFocusId).toBe('high');
  });

  it('enforces safe non-overlapping 3D separation across anchor, midground, and far nodes', () => {
    const items = Array.from({ length: 28 }, (_, i) =>
      makeItem(`p-${i}`, {
        likes: i * 40,
        createdAtMs: NOW - (i < 4 ? i * DAY : (20 + i) * DAY),
        config: cfg(1000 + i),
      }),
    );

    const layout = computeStarfieldLayout(items, {
      mode: 'explore',
      qualityTier: 'high',
      nowMs: NOW,
    });

    for (let i = 0; i < layout.nodes.length; i++) {
      for (let j = i + 1; j < layout.nodes.length; j++) {
        const d = dist(layout.nodes[i]!.position, layout.nodes[j]!.position);
        expect(d).toBeGreaterThanOrEqual(MIN_PLANET_SPACING - 2.01);
      }
    }
  });

  it('buildStarfieldItems merges own planets with live community likes and preserves local cat morph', () => {
    const ownCats: Cat[] = [
      {
        id: 'cat-1',
        type: 'real',
        name: '年糕',
        personality: ['affectionate'],
        presetId: 'calico',
        morph: { headwear: 'halo', chubbiness: 1.15 },
        createdAt: NOW - DAY,
      },
    ];
    const ownPlanets: CatPlanet[] = [
      {
        id: 'pl-own',
        name: '年糕的小院',
        catId: 'cat-1',
        config: cfg(777, 'sakura'),
        visibility: 'public',
        origin: 'own',
        createdAt: NOW - DAY,
        updatedAt: NOW - 1000,
      },
    ];

    const items = buildStarfieldItems({
      ownPlanets,
      ownCats,
      ownerName: 'Yuki',
      communityCards: [
        {
          id: 'pl-own',
          planetName: '年糕的小院',
          catName: '年糕',
          creator: 'Yuki',
          creatorHandle: 'yuki-1234',
          config: cfg(777, 'sakura'),
          presetId: 'calico',
          likes: 42,
          liked: true,
          createdAt: new Date(NOW - DAY).toISOString(),
        },
      ],
      includeSamplesFallback: true,
      nowMs: NOW,
    });

    const own = items.find((i) => i.id === 'pl-own');
    expect(own).toBeDefined();
    expect(own?.isOwn).toBe(true);
    expect(own?.isNew).toBe(true);
    expect(own?.likes).toBe(42);
    expect(own?.catMorph?.headwear).toBe('halo');
    // Fallback samples top up sparse sky to >= 9
    expect(items.length).toBeGreaterThanOrEqual(9);
    expect(NOW - own!.createdAtMs).toBeLessThanOrEqual(NEW_STAR_WINDOW_MS);
  });
});
