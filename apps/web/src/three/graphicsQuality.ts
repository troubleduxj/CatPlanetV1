import { useMemo } from 'react';

export type GraphicsTier = 'low' | 'medium' | 'high';

export interface GraphicsQuality {
  tier: GraphicsTier;
  shadows: boolean;
  shadowMapSize: [number, number];
  dpr: [number, number];
  starCount: number;
  particleScale: number;
  antialias: boolean;
}

export interface DeviceSignals {
  /** Navigator.deviceMemory (GB), if exposed by browser */
  deviceMemory?: number;
  /** Navigator.hardwareConcurrency, if exposed */
  hardwareConcurrency?: number;
  /** True on touch-primary devices (phones/tablets) */
  coarsePointer?: boolean;
  /** True when user prefers reduced motion */
  prefersReducedMotion?: boolean;
}

const PROFILES: Record<GraphicsTier, GraphicsQuality> = {
  low: {
    tier: 'low',
    shadows: false,
    shadowMapSize: [512, 512],
    dpr: [1, 1.25],
    starCount: 1000,
    particleScale: 0.45,
    antialias: false,
  },
  medium: {
    tier: 'medium',
    shadows: true,
    shadowMapSize: [512, 512],
    dpr: [1, 1.5],
    starCount: 1600,
    particleScale: 0.7,
    antialias: true,
  },
  high: {
    tier: 'high',
    shadows: true,
    shadowMapSize: [1024, 1024],
    dpr: [1, 2],
    starCount: 2600,
    particleScale: 1,
    antialias: true,
  },
};

/**
 * Pick a graphics profile based on device hardware and accessibility signals.
 * Pure & deterministic so it can be unit-tested without a real browser.
 */
export function detectGraphicsQuality(signals: DeviceSignals): GraphicsQuality {
  const lowMemory =
    typeof signals.deviceMemory === 'number' && signals.deviceMemory > 0 && signals.deviceMemory < 4;
  const weakMobileCpu =
    Boolean(signals.coarsePointer) &&
    typeof signals.hardwareConcurrency === 'number' &&
    signals.hardwareConcurrency > 0 &&
    signals.hardwareConcurrency <= 4;

  if (lowMemory || weakMobileCpu || signals.prefersReducedMotion) {
    return PROFILES.low;
  }

  if (signals.coarsePointer) {
    return PROFILES.medium;
  }

  return PROFILES.high;
}

export function readBrowserSignals(): DeviceSignals {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {};
  }
  const nav = navigator as Navigator & { deviceMemory?: number };
  const match = typeof window.matchMedia === 'function' ? window.matchMedia.bind(window) : null;
  return {
    deviceMemory: nav.deviceMemory,
    hardwareConcurrency: nav.hardwareConcurrency,
    coarsePointer: match ? match('(pointer: coarse)').matches : false,
    prefersReducedMotion: match ? match('(prefers-reduced-motion: reduce)').matches : false,
  };
}

export function useGraphicsQuality(): GraphicsQuality {
  return useMemo(() => detectGraphicsQuality(readBrowserSignals()), []);
}
