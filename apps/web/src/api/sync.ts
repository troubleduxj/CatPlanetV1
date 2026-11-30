import { ensureSession, api, clearToken, getMyCats, getMyPlanets, getToken } from './client';
import { useStore } from '../store/useStore';
import type { Cat, CatPlanet } from '../types';
import type { MyCat, MyPlanet } from '@cat-planet/shared';

/* ---------- server DTO → client model ---------- */

function mapCat(dto: MyCat, photo?: string): Cat {
  return {
    id: dto.id,
    type: dto.type,
    name: dto.name,
    breed: dto.breed,
    gender: dto.gender,
    birthday: dto.birthday,
    personality: dto.personality ?? [],
    furColor: dto.furColor,
    description: dto.description,
    photo,
    presetId: dto.presetId,
    morph: dto.morph,
    createdAt: Date.parse(dto.createdAt),
  };
}

function mapPlanet(dto: MyPlanet): CatPlanet {
  return {
    id: dto.id,
    name: dto.name,
    catId: dto.catId,
    config: dto.config,
    visibility: dto.visibility,
    thumbnail: dto.thumbnailUrl,
    createdAt: Date.parse(dto.createdAt),
    updatedAt: Date.parse(dto.updatedAt),
  };
}

/* ---------- client model → server DTO ---------- */

function catPayload(cat: Cat) {
  return {
    name: cat.name,
    type: cat.type,
    breed: cat.breed,
    gender: cat.gender,
    birthday: cat.birthday,
    personality: cat.personality,
    furColor: cat.furColor,
    description: cat.description,
    presetId: cat.presetId,
    morph: cat.morph,
  };
}

/* ---------- public sync API ---------- */

export async function pushCat(cat: Cat): Promise<void> {
  await api(`/me/cats/${cat.id}`, { method: 'PUT', body: JSON.stringify(catPayload(cat)) });
}

export async function pushPlanet(planet: CatPlanet, thumbnailDataUrl?: string): Promise<void> {
  await api(`/me/planets/${planet.id}`, {
    method: 'PUT',
    body: JSON.stringify({
      name: planet.name,
      catId: planet.catId,
      config: planet.config,
      // legacy local planets pre-date the visibility model — they were public
      visibility: planet.visibility ?? 'public',
      ...(thumbnailDataUrl ? { thumbnailDataUrl } : {}),
    }),
  });
}

export async function setPlanetVisibility(id: string, visibility: CatPlanet['visibility']): Promise<void> {
  await api(`/me/planets/${id}/visibility`, {
    method: 'PATCH',
    body: JSON.stringify({ visibility }),
  });
}

export async function removeCatFromServer(id: string): Promise<void> {
  await api(`/me/cats/${id}`, { method: 'DELETE' });
}

export async function removePlanetFromServer(id: string): Promise<void> {
  await api(`/me/planets/${id}`, { method: 'DELETE' });
}

export async function pushDisplayName(name: string): Promise<void> {
  await api('/me', { method: 'PATCH', body: JSON.stringify({ displayName: name }) });
}

/**
 * Boot-time sync for signed-in users ONLY.
 * Unauthenticated guests stay purely read-only (zero anonymous account creation,
 * zero D1/R2 writes, zero unnecessary boot traffic).
 */
export async function syncOnBoot(): Promise<{ ok: boolean }> {
  if (!getToken()) {
    useStore.getState().setSessionUser(null);
    return { ok: true };
  }
  try {
    const store = useStore.getState();
    const user = await ensureSession();
    if (!user) {
      store.setSessionUser(null);
      return { ok: true };
    }
    store.setUserName(user.displayName);
    store.setSessionUser(user);

    // Legacy anonymous tokens cannot read/write /me/cats or /me/planets until email-linked
    if (!user.registered) {
      return { ok: true };
    }

    const server = await Promise.all([getMyCats(), getMyPlanets()]);
    const serverCatIds = new Set(server[0].cats.map((c) => c.id));
    const serverPlanetIds = new Set(server[1].planets.map((p) => p.id));

    // push offline-created items the server has never seen.
    // per-item tolerance: one failure (e.g. id already owned by another
    // account on this device) must never abort the whole merge.
    for (const local of store.cats) {
      if (!serverCatIds.has(local.id)) {
        try {
          await pushCat(local);
        } catch (e) {
          console.warn('[sync] cat push skipped', local.id, e);
        }
      }
    }
    for (const local of store.planets) {
      if (!serverPlanetIds.has(local.id)) {
        try {
          await pushPlanet(local, local.thumbnail);
        } catch (e) {
          console.warn('[sync] planet push skipped', local.id, e);
        }
      }
    }

    // hydrate: server truth + any local-only items kept for the session
    const localOnlyCats = store.cats.filter((c) => !serverCatIds.has(c.id));
    const localOnlyPlanets = store.planets.filter((p) => !serverPlanetIds.has(p.id));

    // preserve local-only photos (photos stay device-side)
    const photosById = new Map(store.cats.map((c) => [c.id, c.photo]));
    const mergedCats: Cat[] = [
      ...localOnlyCats,
      ...server[0].cats.map((dto) => mapCat(dto, photosById.get(dto.id))),
    ];
    const mergedPlanets: CatPlanet[] = [
      ...localOnlyPlanets,
      ...server[1].planets.map(mapPlanet),
    ].map((p) => ({ ...p, visibility: p.visibility ?? 'public' }));

    useStore.setState({ cats: mergedCats, planets: mergedPlanets });
    return { ok: true };
  } catch (e) {
    if (!getToken()) {
      clearToken();
      useStore.getState().setSessionUser(null);
    }
    console.warn('[sync] boot sync failed — running in read-only/offline mode', e);
    return { ok: false };
  }
}
