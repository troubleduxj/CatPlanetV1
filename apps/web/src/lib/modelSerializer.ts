import {
  CatArchiveSchema,
  CatProfileSchema,
  PlanetArchiveSchema,
  PlanetConfigSchema,
  type CatArchiveDocument,
  type CatProfile,
  type PlanetArchiveDocument,
} from '@cat-planet/shared';
import type { Cat, CatPlanet, PlanetConfig } from '../types';

export { CatArchiveSchema, PlanetArchiveSchema };
export type { CatArchiveDocument, PlanetArchiveDocument };

export type ArchiveImportResult =
  | {
      kind: 'planet';
      planetName: string;
      creator?: string;
      cat: CatProfile;
      config: PlanetConfig;
    }
  | {
      kind: 'cat';
      cat: CatProfile;
    }
  | {
      kind: 'error';
      reason: 'invalid-json' | 'unsupported-schema';
    };

function safeSlug(str: string, fallback: string): string {
  const s = str
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, '-')
    .replace(/(^-|-$)/g, '');
  return s || fallback;
}

function toCatProfileDto(cat: Cat): CatProfile {
  return CatProfileSchema.parse({
    name: cat.name,
    type: cat.type,
    breed: cat.breed,
    gender: cat.gender,
    birthday: cat.birthday,
    personality: cat.personality ?? [],
    furColor: cat.furColor,
    description: cat.description,
    presetId: cat.presetId,
    morph: cat.morph,
  });
}

export function buildCatArchive(cat: Cat): CatArchiveDocument {
  return {
    schema: 'cat-planet/cat-model',
    version: '1.0',
    exportedAt: new Date().toISOString(),
    cat: toCatProfileDto(cat),
  };
}

export function buildPlanetArchive(
  planet: Pick<CatPlanet, 'name' | 'config'>,
  cat: Cat,
  creator?: string,
): PlanetArchiveDocument {
  return {
    schema: 'cat-planet/planet-model',
    version: '1.0',
    exportedAt: new Date().toISOString(),
    planet: {
      name: planet.name,
      creator: creator?.trim() || undefined,
      cat: toCatProfileDto(cat),
      config: PlanetConfigSchema.parse(planet.config),
    },
  };
}

export function parseArchiveFile(rawText: string): ArchiveImportResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { kind: 'error', reason: 'invalid-json' };
  }

  const planetRes = PlanetArchiveSchema.safeParse(parsed);
  if (planetRes.success) {
    return {
      kind: 'planet',
      planetName: planetRes.data.planet.name,
      creator: planetRes.data.planet.creator,
      cat: planetRes.data.planet.cat,
      config: planetRes.data.planet.config,
    };
  }

  const catRes = CatArchiveSchema.safeParse(parsed);
  if (catRes.success) {
    return {
      kind: 'cat',
      cat: catRes.data.cat,
    };
  }

  return { kind: 'error', reason: 'unsupported-schema' };
}

function triggerJsonDownload(data: unknown, filename: string): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadCatArchive(cat: Cat): void {
  triggerJsonDownload(buildCatArchive(cat), `${safeSlug(cat.name, 'cat')}.cat.json`);
}

export function downloadPlanetArchive(
  planet: Pick<CatPlanet, 'name' | 'config'>,
  cat: Cat,
  creator?: string,
): void {
  triggerJsonDownload(
    buildPlanetArchive(planet, cat, creator),
    `${safeSlug(planet.name, 'planet')}.planet.json`,
  );
}
