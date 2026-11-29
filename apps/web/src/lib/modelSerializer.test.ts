import { describe, expect, it } from 'vitest';
import { buildCatArchive, buildPlanetArchive, parseArchiveFile } from './modelSerializer';
import type { Cat, CatPlanet } from '../types';

const sampleCat: Cat = {
  id: 'cat-1',
  type: 'real',
  name: 'Mochi',
  breed: 'Ragdoll',
  gender: 'female',
  personality: ['cuddly', 'calm'],
  furColor: '#f1ede4',
  presetId: 'ragdoll',
  morph: {
    earStyle: 'folded',
    leftEyeColor: '#5EA8E6',
    rightEyeColor: '#D69A32',
    headwear: 'halo',
  },
  createdAt: 1700000000000,
};

const samplePlanet: Pick<CatPlanet, 'name' | 'config'> = {
  name: "Mochi's Sanctuary",
  config: {
    theme: 'sakura',
    seed: 123456,
    timeOfDay: 'dusk',
    mood: 'rose-twilight',
    building: 'torii',
    decorations: ['trees', 'flowers', 'pond', 'lanterns'],
  },
};

describe('modelSerializer archive export & import', () => {
  it('round-trips a planet archive including 16-dim cat morph', () => {
    const doc = buildPlanetArchive(samplePlanet, sampleCat, 'Yuki');
    const parsed = parseArchiveFile(JSON.stringify(doc));
    expect(parsed.kind).toBe('planet');
    if (parsed.kind === 'planet') {
      expect(parsed.planetName).toBe("Mochi's Sanctuary");
      expect(parsed.creator).toBe('Yuki');
      expect(parsed.cat.morph?.headwear).toBe('halo');
      expect(parsed.cat.morph?.leftEyeColor).toBe('#5EA8E6');
      expect(parsed.config.theme).toBe('sakura');
    }
  });

  it('round-trips a standalone cat archive', () => {
    const doc = buildCatArchive(sampleCat);
    const parsed = parseArchiveFile(JSON.stringify(doc));
    expect(parsed.kind).toBe('cat');
    if (parsed.kind === 'cat') {
      expect(parsed.cat.name).toBe('Mochi');
      expect(parsed.cat.morph?.earStyle).toBe('folded');
    }
  });

  it('rejects malformed JSON and unsupported schemas', () => {
    expect(parseArchiveFile('{broken')).toEqual({ kind: 'error', reason: 'invalid-json' });
    expect(parseArchiveFile(JSON.stringify({ schema: 'other/v1' }))).toEqual({
      kind: 'error',
      reason: 'unsupported-schema',
    });
    // Invalid hex color in morph is rejected by Zod schema
    const bad = buildCatArchive(sampleCat);
    (bad.cat.morph as Record<string, unknown>).leftEyeColor = 'not-a-color';
    expect(parseArchiveFile(JSON.stringify(bad))).toEqual({
      kind: 'error',
      reason: 'unsupported-schema',
    });
  });
});
