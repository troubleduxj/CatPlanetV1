import { describe, expect, it } from 'vitest';
import { getPlanetData } from './planetData';
import type { PlanetConfig } from '../types';

function configWith(seed: number, theme: PlanetConfig['theme'] = 'forest'): PlanetConfig {
  return {
    theme,
    seed,
    timeOfDay: 'day',
    mood: 'warm-golden',
    building: 'cottage',
    decorations: ['trees', 'flowers', 'grass', 'pond', 'rocks', 'clouds', 'catcorner'],
  };
}

describe('procedural planet engine', () => {
  it('is deterministic: same seed → identical cat position and terrain signature', () => {
    const a = getPlanetData(configWith(305118472));
    const b = getPlanetData(configWith(305118472));
    expect(a.cat.pos.toArray()).toEqual(b.cat.pos.toArray());
    expect(a.building.pos.toArray()).toEqual(b.building.pos.toArray());
    expect(a.trees.length).toBe(b.trees.length);
    expect(a.terrain.getAttribute('position').count).toBe(
      b.terrain.getAttribute('position').count,
    );
  });

  it('varies by seed', () => {
    const a = getPlanetData(configWith(111111111));
    const b = getPlanetData(configWith(222222222));
    const d = a.cat.pos.distanceTo(b.cat.pos);
    expect(d).toBeGreaterThan(0.001);
  });

  it('keeps the cat above the water level when the pond is on', () => {
    const data = getPlanetData(configWith(412889301, 'ocean'));
    // water sphere radius for ocean theme is PLANET_RADIUS - 0.12
    expect(data.water).not.toBeNull();
    expect(data.cat.height).toBeGreaterThan(-0.1);
  });

  it('scales amenities around the cat (cat corner ring)', () => {
    const data = getPlanetData(configWith(843141691));
    expect(data.catCorner).not.toBeNull();
    const cc = data.catCorner!;
    for (const item of [cc.house, cc.tower, cc.bed, cc.bowls, cc.yarn, cc.box]) {
      const angle = item.dir.angleTo(data.cat.dir);
      expect(angle).toBeGreaterThan(0.05);
      expect(angle).toBeLessThan(0.45);
    }
  });

  it('invalidates cache when decorations change for the same seed', () => {
    const withTrees = getPlanetData(configWith(555666777));
    const withoutTrees = getPlanetData({
      ...configWith(555666777),
      decorations: ['pond'],
    });
    expect(withTrees.trees.length).toBeGreaterThan(0);
    expect(withoutTrees.trees.length).toBe(0);
    expect(withoutTrees.catCorner).toBeNull();
  });
});
