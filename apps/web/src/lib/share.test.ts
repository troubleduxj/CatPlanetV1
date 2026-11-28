import { describe, expect, it } from 'vitest';
import { decodeSharedPlanet, encodeSharedPlanet, buildShareUrl } from './share';
import type { PlanetConfig } from '../types';

const config: PlanetConfig = {
  theme: 'sakura',
  seed: 512003887,
  timeOfDay: 'dusk',
  mood: 'rose-twilight',
  building: 'torii',
  decorations: ['trees', 'flowers', 'pond', 'lanterns', 'catcorner', 'butterflies'],
};

describe('share codec', () => {
  it('round-trips a planet payload', () => {
    const code = encodeSharedPlanet({
      planetName: 'Sakura Hill',
      catName: 'Hinata',
      presetId: 'ragdoll',
      creator: 'Aria',
      config,
    });
    const decoded = decodeSharedPlanet(code);
    expect(decoded).not.toBeNull();
    expect(decoded!.planetName).toBe('Sakura Hill');
    expect(decoded!.catName).toBe('Hinata');
    expect(decoded!.creator).toBe('Aria');
    expect(decoded!.config).toEqual(config);
  });

  it('survives URL-safety transformations', () => {
    const code = encodeSharedPlanet({
      planetName: ' Milk + Tea / 100% ',
      catName: 'Miko',
      presetId: 'white-fluffy',
      config: { ...config, theme: 'dream' },
    });
    // simulate being passed through a URL (query param escaping round trip)
    const encoded = encodeURIComponent(code);
    const decoded = decodeSharedPlanet(decodeURIComponent(encoded));
    expect(decoded).not.toBeNull();
    expect(decoded!.config.theme).toBe('dream');
  });

  it('rejects malformed payloads', () => {
    expect(decodeSharedPlanet('not-a-payload')).toBeNull();
    expect(decodeSharedPlanet('')).toBeNull();
    expect(decodeSharedPlanet(btoa(JSON.stringify({ hello: 1 })))).toBeNull();
  });

  it('buildShareUrl embeds the encoded planet', () => {
    const url = buildShareUrl('Nebula Nap', 'Void', 'black-white', config, 'Sofia');
    expect(url).toContain('#/planet?shared=');
    const code = url.split('shared=')[1];
    const decoded = decodeSharedPlanet(code);
    expect(decoded!.planetName).toBe('Nebula Nap');
    expect(decoded!.creator).toBe('Sofia');
  });
});
