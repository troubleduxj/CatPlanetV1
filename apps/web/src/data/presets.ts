import type { PresetId } from '../types';

export interface CatPresetDef {
  id: PresetId;
  body: string;
  belly?: string;
  /** body patch color (stripes / points) */
  patch?: string;
  /** secondary patch color (calico) */
  patch2?: string;
  earInner: string;
  nose: string;
  eye: string;
  fluffy?: boolean;
}

export const CAT_PRESETS: Record<PresetId, CatPresetDef> = {
  'orange-tabby': {
    id: 'orange-tabby',
    body: '#e8955a',
    belly: '#f5d9b8',
    patch: '#c9753d',
    earInner: '#d98a8f',
    nose: '#d9707f',
    eye: '#4a2e1e',
  },
  'gray-white': {
    id: 'gray-white',
    body: '#9aa0ab',
    belly: '#f2f2f4',
    patch: '#7f8590',
    earInner: '#c9a0a8',
    nose: '#d98f98',
    eye: '#3a4a5e',
  },
  'black-white': {
    id: 'black-white',
    body: '#33333c',
    belly: '#f2f0ea',
    patch: '#26262e',
    earInner: '#b08a90',
    nose: '#c9858f',
    eye: '#2e4a3a',
  },
  'white-fluffy': {
    id: 'white-fluffy',
    body: '#f1ede4',
    belly: '#f8f6f1',
    patch: '#e5dfd2',
    earInner: '#e0a8b0',
    nose: '#e0a0a8',
    eye: '#5e6a8a',
    fluffy: true,
  },
  calico: {
    id: 'calico',
    body: '#f1ede4',
    belly: '#f8f5ef',
    patch: '#e8955a',
    patch2: '#3d3d46',
    earInner: '#d99098',
    nose: '#d9707f',
    eye: '#4a3a1e',
  },
  ragdoll: {
    id: 'ragdoll',
    body: '#e9e3ee',
    belly: '#f2eef4',
    patch: '#9d8fae',
    earInner: '#c0a8c8',
    nose: '#c9909c',
    eye: '#6a8ab8',
  },
};

export const PERSONALITIES = [
  'affectionate',
  'playful',
  'curious',
  'calm',
  'mischievous',
  'shy',
  'chatty',
  'cuddly',
  'independent',
  'energetic',
  'sleepy',
  'brave',
] as const;

export const FUR_COLORS = [
  { value: '#e8955a', key: 'preset.orange-tabby' },
  { value: '#9aa0ab', key: 'preset.gray-white' },
  { value: '#33333c', key: 'preset.black-white' },
  { value: '#f1ede4', key: 'preset.white-fluffy' },
  { value: '#c9753d', key: 'preset.calico' },
  { value: '#9d8fae', key: 'preset.ragdoll' },
] as const;

export const R3F_THEME_OPTIONS = ['forest', 'ocean', 'sakura', 'snow', 'galaxy', 'dream'] as const;
