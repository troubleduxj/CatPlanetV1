import { describe, expect, it } from 'vitest';
import {
  COURTYARD_BUILDING_XZ,
  COURTYARD_CAT_HOME_XZ,
  COURTYARD_POND_XZ,
  ISLAND_RADIUS,
  getCourtyardData,
} from './courtyardData';
import type { PlanetConfig } from '../types';

function makeConfig(overrides?: Partial<PlanetConfig>): PlanetConfig {
  return {
    theme: 'forest',
    seed: 305118472,
    timeOfDay: 'day',
    mood: 'warm-golden',
    building: 'cottage',
    decorations: ['trees', 'flowers', 'grass', 'pond', 'lanterns', 'rocks', 'clouds', 'catcorner'],
    ...overrides,
  };
}

describe('micro-curved courtyard engine (Phase 2B)', () => {
  it('is deterministic: same seed yields identical terrain and prop layout', () => {
    const a = getCourtyardData(makeConfig());
    const b = getCourtyardData(makeConfig());
    expect(a.catHouse.pos.toArray()).toEqual(b.catHouse.pos.toArray());
    expect(a.trees.length).toBe(b.trees.length);
    expect(a.terrain.getAttribute('position').count).toBe(b.terrain.getAttribute('position').count);
  });

  it('creates micro-curved horizon: center plaza is higher than outer island edge', () => {
    const data = getCourtyardData(makeConfig());
    const centerY = data.heightAt(COURTYARD_CAT_HOME_XZ[0], COURTYARD_CAT_HOME_XZ[1]);
    const edgeY = data.heightAt(ISLAND_RADIUS - 0.2, 0);
    expect(centerY).toBeGreaterThan(edgeY + 1.5);
  });

  it('levels the North Landmark Terrace flat under the main building', () => {
    const data = getCourtyardData(makeConfig());
    const [bx, bz] = COURTYARD_BUILDING_XZ;
    const hCenter = data.heightAt(bx, bz);
    const hOffset = data.heightAt(bx + 1.8, bz - 1.2);
    expect(Math.abs(hCenter - hOffset)).toBeLessThan(0.08);
  });

  it('carves a submerged pond basin with aDepth attribute when pond is enabled, and omits for galaxy', () => {
    const ocean = getCourtyardData(makeConfig({ theme: 'ocean', building: 'lighthouse' }));
    expect(ocean.pondWater).not.toBeNull();
    expect(ocean.oceanHalo).not.toBeNull();
    expect(ocean.pondWater!.getAttribute('aDepth')).toBeDefined();
    const [px, pz] = COURTYARD_POND_XZ;
    expect(ocean.heightAt(px, pz)).toBeLessThan(ocean.waterYAt(px, pz) - 0.4);

    const galaxy = getCourtyardData(makeConfig({ theme: 'galaxy', building: 'observatory' }));
    expect(galaxy.pondWater).toBeNull();
    expect(galaxy.oceanHalo).toBeNull();
  });

  it('keeps cat roaming waypoints dry and inside safe island bounds', () => {
    const data = getCourtyardData(makeConfig({ theme: 'sakura', building: 'torii' }));
    expect(data.roamPoints.length).toBeGreaterThanOrEqual(6);
    for (const pt of data.roamPoints) {
      expect(Math.hypot(pt.x, pt.z)).toBeLessThan(ISLAND_RADIUS - 2);
      expect(data.heightAt(pt.x, pt.z)).toBeGreaterThan(data.waterYAt(pt.x, pt.z));
    }
  });
});
