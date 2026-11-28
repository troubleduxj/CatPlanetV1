import { describe, expect, it } from 'vitest';
import { slugifyBase } from './handle';

describe('handle slug generation', () => {
  it('slugifies latin names', () => {
    expect(slugifyBase('Yuki')).toMatch(/^yuki(-[a-z0-9]+)?$/);
    expect(slugifyBase('Chen Wei')).toMatch(/^chen-wei/);
  });

  it('falls back to traveler for CJK-only names', () => {
    expect(slugifyBase('小猫')).toBe('traveler');
  });

  it('strips leading/trailing and repeated dashes context safely', () => {
    expect(slugifyBase('  --Mochi--  ')).toMatch(/^mochi(-[a-z0-9]+)?$/);
    expect(slugifyBase('!!!')).toBe('traveler');
  });

  it('caps length at 20 for the base', () => {
    const base = slugifyBase('a-very-long-display-name-for-testing');
    expect(base.replace(/-[a-z0-9]+$/, '').length).toBeLessThanOrEqual(20);
  });
});
