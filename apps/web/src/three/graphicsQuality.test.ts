import { describe, expect, it } from 'vitest';
import { detectGraphicsQuality } from './graphicsQuality';

describe('detectGraphicsQuality', () => {
  it('selects high profile on standard desktop hardware', () => {
    const q = detectGraphicsQuality({
      deviceMemory: 8,
      hardwareConcurrency: 8,
      coarsePointer: false,
      prefersReducedMotion: false,
    });
    expect(q.tier).toBe('high');
    expect(q.shadows).toBe(true);
    expect(q.dpr).toEqual([1, 2]);
    expect(q.shadowMapSize).toEqual([1024, 1024]);
    expect(q.particleScale).toBe(1);
  });

  it('selects medium profile on capable touch/mobile devices', () => {
    const q = detectGraphicsQuality({
      deviceMemory: 6,
      hardwareConcurrency: 6,
      coarsePointer: true,
      prefersReducedMotion: false,
    });
    expect(q.tier).toBe('medium');
    expect(q.shadows).toBe(true);
    expect(q.dpr).toEqual([1, 1.5]);
    expect(q.shadowMapSize).toEqual([512, 512]);
    expect(q.particleScale).toBeLessThan(1);
  });

  it('drops to low profile when deviceMemory < 4GB', () => {
    const q = detectGraphicsQuality({
      deviceMemory: 2,
      hardwareConcurrency: 8,
      coarsePointer: false,
    });
    expect(q.tier).toBe('low');
    expect(q.shadows).toBe(false);
    expect(q.antialias).toBe(false);
    expect(q.dpr[1]).toBeLessThanOrEqual(1.25);
  });

  it('drops to low profile on low-core mobile devices', () => {
    const q = detectGraphicsQuality({
      hardwareConcurrency: 4,
      coarsePointer: true,
    });
    expect(q.tier).toBe('low');
    expect(q.shadows).toBe(false);
  });

  it('drops to low profile when prefers-reduced-motion is enabled', () => {
    const q = detectGraphicsQuality({
      deviceMemory: 16,
      hardwareConcurrency: 12,
      prefersReducedMotion: true,
    });
    expect(q.tier).toBe('low');
    expect(q.shadows).toBe(false);
  });

  it('drops to low profile when software WebGL renderer is detected', () => {
    const q = detectGraphicsQuality({
      deviceMemory: 16,
      hardwareConcurrency: 12,
      coarsePointer: false,
      softwareGl: true,
    });
    expect(q.tier).toBe('low');
    expect(q.shadows).toBe(false);
    expect(q.antialias).toBe(false);
  });
});
