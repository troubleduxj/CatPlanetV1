import { describe, expect, it } from 'vitest';
import {
  generateHarmoniousCatLook,
  getDefaultCatMorph,
  resolveCatMorph,
} from './catMorph';

describe('catMorph helpers', () => {
  it('provides preset-specific defaults and clamps out-of-range overrides', () => {
    const ragdoll = getDefaultCatMorph('ragdoll');
    expect(ragdoll.furFluff).toBe('long');
    expect(ragdoll.eyeStyle).toBe('starry');

    const resolved = resolveCatMorph('orange-tabby', {
      chubbiness: 9.9,
      earScale: 0.1,
      leftEyeColor: '#5EA8E6',
      rightEyeColor: 'not-a-hex',
      headwear: 'halo',
    });

    expect(resolved.chubbiness).toBe(1.22);
    expect(resolved.earScale).toBe(0.84);
    expect(resolved.leftEyeColor).toBe('#5EA8E6');
    expect(resolved.rightEyeColor).toBe(getDefaultCatMorph('orange-tabby').rightEyeColor);
    expect(resolved.headwear).toBe('halo');
  });

  it('generates valid harmonious random looks deterministically with a seeded rng', () => {
    let i = 0;
    const seq = [0.2, 0.7, 0.3, 0.1, 0.5, 0.4, 0.6, 0.8, 0.2, 0.9, 0.1, 0.5, 0.4, 0.3, 0.6, 0.2, 0.8];
    const look = generateHarmoniousCatLook(() => seq[i++ % seq.length]!);

    expect(look.furColor).toMatch(/^#[0-9a-fA-F]{6}$/);
    expect(look.morph.chubbiness).toBeGreaterThanOrEqual(0.85);
    expect(look.morph.chubbiness).toBeLessThanOrEqual(1.22);
    expect(look.morph.leftEyeColor).toMatch(/^#[0-9a-fA-F]{6}$/);
    expect(look.morph.rightEyeColor).toMatch(/^#[0-9a-fA-F]{6}$/);
  });
});
