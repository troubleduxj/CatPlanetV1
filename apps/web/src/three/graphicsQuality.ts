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
  /** True when WebGL reports a software rasterizer (SwiftShader / llvmpipe) */
  softwareGl?: boolean;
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

  if (lowMemory || weakMobileCpu || signals.prefersReducedMotion || signals.softwareGl) {
    return PROFILES.low;
  }

  if (signals.coarsePointer) {
    return PROFILES.medium;
  }

  return PROFILES.high;
}

let cachedSoftwareGl: boolean | null = null;

/** Detect software WebGL renderers (SwiftShader, llvmpipe, Microsoft Basic Render Driver). */
export function detectSoftwareGl(): boolean {
  if (cachedSoftwareGl !== null) return cachedSoftwareGl;
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) {
      cachedSoftwareGl = true;
      return true;
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = ext
      ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) ?? '')
      : String(gl.getParameter(gl.RENDERER) ?? '');
    cachedSoftwareGl = /swiftshader|llvmpipe|software|basic render driver/i.test(renderer);
    return cachedSoftwareGl;
  } catch {
    cachedSoftwareGl = false;
    return false;
  }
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
    softwareGl: detectSoftwareGl(),
  };
}

export function useGraphicsQuality(): GraphicsQuality {
  return useMemo(() => detectGraphicsQuality(readBrowserSignals()), []);
}
