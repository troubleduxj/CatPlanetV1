import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from './useStore';
import type { Cat, CatPlanet } from '../types';

function makeCat(id: string): Cat {
  return {
    id,
    type: 'virtual',
    name: `Cat ${id}`,
    personality: [],
    presetId: 'orange-tabby',
    createdAt: Date.now(),
  };
}

function makePlanet(id: string, catId: string): CatPlanet {
  return {
    id,
    name: `Planet ${id}`,
    catId,
    config: {
      theme: 'forest',
      seed: 42,
      timeOfDay: 'day',
      building: 'cottage',
      decorations: ['trees'],
    },
    visibility: 'public',
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

describe('app store', () => {
  beforeEach(() => {
    useStore.setState({ cats: [], planets: [], draft: null });
  });

  it('adds cats', () => {
    useStore.getState().addCat(makeCat('a'));
    expect(useStore.getState().cats).toHaveLength(1);
  });

  it('deleting a cat cascades to its planets but keeps strangers', () => {
    const s = useStore.getState();
    s.addCat(makeCat('a'));
    s.addCat(makeCat('b'));
    s.savePlanet(makePlanet('p1', 'a'));
    s.savePlanet(makePlanet('p2', 'a'));
    s.savePlanet(makePlanet('p3', 'b'));

    useStore.getState().deleteCat('a');

    const { cats, planets } = useStore.getState();
    expect(cats.map((c) => c.id)).toEqual(['b']);
    expect(planets.map((p) => p.id)).toEqual(['p3']);
  });

  it('savePlanet upserts by id without duplicating and updates visibility', () => {
    const s = useStore.getState();
    s.addCat(makeCat('a'));
    const planet = makePlanet('p1', 'a');
    s.savePlanet(planet);
    s.savePlanet({ ...planet, name: 'Renamed', visibility: 'private' });

    const { planets } = useStore.getState();
    expect(planets).toHaveLength(1);
    expect(planets[0].name).toBe('Renamed');
    expect(planets[0].visibility).toBe('private');
  });
});
