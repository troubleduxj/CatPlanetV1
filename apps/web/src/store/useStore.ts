import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { THEMES } from '../data/themes';
import type { SessionUser } from '@cat-planet/shared';
import type { Cat, CatPlanet, Lang, PlanetConfig, PresetId } from '../types';

export interface Toast {
  id: number;
  message: string;
  tone: 'ok' | 'info';
}

interface AppState {
  lang: Lang;
  userName: string;
  cats: Cat[];
  planets: CatPlanet[];
  draft: Partial<Cat> | null;
  /** identity attached to the current token (not persisted; refreshed on boot) */
  sessionUser: SessionUser | null;

  setSessionUser: (u: SessionUser | null) => void;
  /** sign out: token cleared by caller; local cache wiped (data lives in cloud) */
  logout: () => void;

  setLang: (l: Lang) => void;
  setUserName: (n: string) => void;
  setDraft: (d: Partial<Cat> | null) => void;
  addCat: (cat: Cat) => void;
  deleteCat: (id: string) => void;
  savePlanet: (planet: CatPlanet) => void;
  deletePlanet: (id: string) => void;
}

let toastSeq = 1;

export const useStore = create<AppState>()(
  persist(
    (set) => ({
      lang: 'en',
      userName: '',
      cats: [],
      planets: [],
      draft: null,

      sessionUser: null,

      setLang: (l) => set({ lang: l }),
      setUserName: (n) => set({ userName: n }),
      setDraft: (d) => set({ draft: d }),
      setSessionUser: (u) => set({ sessionUser: u }),
      /** sign out: token cleared by caller; local cache wiped (data lives in cloud) */
      logout: () => set({ sessionUser: null, cats: [], planets: [], draft: null }),
      addCat: (cat) => set((s) => ({ cats: [...s.cats, cat] })),
      deleteCat: (id) =>
        set((s) => ({
          cats: s.cats.filter((c) => c.id !== id),
          planets: s.planets.filter((p) => p.catId !== id),
        })),
      savePlanet: (planet) =>
        set((s) => {
          const idx = s.planets.findIndex((p) => p.id === planet.id);
          if (idx >= 0) {
            const next = [...s.planets];
            next[idx] = planet;
            return { planets: next };
          }
          return { planets: [...s.planets, planet] };
        }),
      deletePlanet: (id) => set((s) => ({ planets: s.planets.filter((p) => p.id !== id) })),
    }),
    {
      name: 'cat-planet-v1',
      partialize: (s) => ({
        lang: s.lang,
        userName: s.userName,
        cats: s.cats,
        planets: s.planets,
        draft: s.draft,
      }),
    },
  ),
);

// --- Ephemeral UI state (not persisted) ---
export interface CaptureRequest {
  id: string;
  time: number;
  mode: 'download' | 'data' | 'raw';
}

interface UIState {
  toasts: Toast[];
  pushToast: (message: string, tone?: 'ok' | 'info') => void;
  clearToast: (id: number) => void;
  captureRequest: CaptureRequest | null;
  requestCapture: (id?: string, mode?: 'download' | 'data' | 'raw') => void;
  lastCapture: { time: number; url: string } | null;
}

export const useUIStore = create<UIState>()((set) => ({
  toasts: [],
  pushToast: (message, tone = 'ok') =>
    set((s) => ({ toasts: [...s.toasts, { id: toastSeq++, message, tone }] })),
  clearToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  captureRequest: null,
  requestCapture: (id = 'main', mode: 'download' | 'data' | 'raw' = 'download') =>
    set({ captureRequest: { id, time: Date.now(), mode } }),
  lastCapture: null,
}));

export function uid(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

export function newPlanetConfig(theme: PlanetConfig['theme'] = 'forest'): PlanetConfig {
  return {
    theme,
    seed: Math.floor(Math.random() * 1e9),
    timeOfDay: 'day',
    mood: 'warm-golden',
    building: THEMES[theme].defaultBuilding,
    decorations: [...THEMES[theme].defaultDecorations],
  };
}

export function presetLabelKey(presetId: PresetId) {
  return `preset.${presetId}` as const;
}
