import { describe, expect, it } from 'vitest';
import { mergeStarfieldRows } from './starfieldMix';

describe('mergeStarfieldRows', () => {
  it('blends popular and newly lit planets without duplicates', () => {
    const popular = [
      { id: 'pop-1' },
      { id: 'pop-2' },
      { id: 'shared-1' },
      { id: 'pop-3' },
      { id: 'pop-4' },
      { id: 'pop-5' },
    ];
    const recent = [
      { id: 'new-1' },
      { id: 'shared-1' },
      { id: 'new-2' },
      { id: 'new-3' },
    ];

    const merged = mergeStarfieldRows(popular, recent, 6);
    expect(merged).toHaveLength(6);
    const ids = merged.map((r) => r.id);
    expect(new Set(ids).size).toBe(6);
    // Both high-blessing stars and freshly lit stars must be represented
    expect(ids).toContain('pop-1');
    expect(ids).toContain('new-1');
    expect(ids).toContain('new-2');
  });

  it('backfills cleanly when one side is smaller than its quota', () => {
    const popular = [{ id: 'p1' }, { id: 'p2' }, { id: 'p3' }, { id: 'p4' }];
    const recent = [{ id: 'p1' }];
    const merged = mergeStarfieldRows(popular, recent, 10);
    expect(merged.map((r) => r.id)).toEqual(['p1', 'p2', 'p3', 'p4']);
  });
});
