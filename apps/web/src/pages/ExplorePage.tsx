import { useMemo, useState } from 'react';
import { PlanetCard, type PlanetCardData } from '../components/PlanetCard';
import { PlanetDetailModal, type DetailPayload } from '../components/PlanetDetailModal';
import { SAMPLE_PLANETS } from '../data/samplePlanets';
import { useI18n } from '../i18n';
import { useStore } from '../store/useStore';
import { Reveal } from '../components/ui/Reveal';
import type { ThemeId, TranslationKey } from '../types';
import type { PresetId } from '../types';

const FILTERS: (ThemeId | 'all')[] = ['all', 'forest', 'ocean', 'sakura', 'snow', 'galaxy', 'dream'];

export function ExplorePage() {
  const { t, lang } = useI18n();
  const liked = useStore((s) => s.liked);
  const toggleLike = useStore((s) => s.toggleLike);
  const userName = useStore((s) => s.userName);
  const myPlanets = useStore((s) => s.planets);
  const cats = useStore((s) => s.cats);
  const [filter, setFilter] = useState<ThemeId | 'all'>('all');
  const [detail, setDetail] = useState<DetailPayload | null>(null);

  const planets = useMemo(() => {
    /* planets that live in this browser: own creations + imported shares */
    const mine = myPlanets
      .filter((p) => filter === 'all' || p.config.theme === filter)
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .map<PlanetCardData>((p) => {
        const cat = cats.find((c) => c.id === p.catId);
        return {
          id: p.id,
          planetName: p.name,
          catName: cat?.name ?? '—',
          creator:
            p.origin === 'imported'
              ? p.creator ?? (lang === 'zh' ? '分享的朋友' : 'A friend')
              : userName || (lang === 'zh' ? '旅行者' : 'Explorer'),
          config: p.config,
          presetId: cat?.presetId ?? 'orange-tabby',
          likes: 0,
          origin: p.origin ?? 'own',
        };
      });

    /* the built-in community samples */
    const samples = SAMPLE_PLANETS.filter((sp) => filter === 'all' || sp.config.theme === filter).map<
      PlanetCardData
    >((sp) => ({
      id: sp.id,
      planetName: sp.planetName,
      catName: sp.cat.name,
      creator: sp.creator,
      config: sp.config,
      presetId: sp.cat.presetId,
      likes: sp.baseLikes + (liked[sp.id] ? 1 : 0),
      liked: liked[sp.id],
    }));

    return [...mine, ...samples];
  }, [filter, liked, myPlanets, cats, userName, lang]);

  const openDetail = (d: PlanetCardData) => setDetail({ ...d });

  return (
    <main className="page page-pad">
      <div className="container" style={{ paddingBottom: 80 }}>
        <div className="kicker">{t('nav.explore')}</div>
        <h1 className="display" style={{ marginTop: 14, marginBottom: 10 }}>
          {t('explore.title')}
        </h1>
        <p className="subtitle">{t('explore.subtitle')}</p>

        {/* theme filters */}
        <div className="chip-row mt-3" style={{ marginBottom: 34 }}>
          {FILTERS.map((f) => (
            <button
              key={f}
              className={`chip ${filter === f ? 'selected' : ''}`}
              onClick={() => setFilter(f)}
            >
              {f === 'all' ? t('explore.filter.all') : t(`theme.${f}` as TranslationKey)}
            </button>
          ))}
        </div>

        {planets.length === 0 ? (
          <p className="muted">{t('explore.empty')}</p>
        ) : (
          <div className="card-grid">
            {planets.map((p, i) => (
              <Reveal key={p.id} delay={Math.min(i, 8) * 50}>
                <PlanetCard
                  data={p}
                  onOpen={openDetail}
                  onLike={p.origin ? undefined : toggleLike}
                  thumbUrl={
                    p.origin
                      ? myPlanets.find((mp) => mp.id === p.id)?.thumbnail
                      : undefined
                  }
                />
              </Reveal>
            ))}
          </div>
        )}
      </div>

      {detail && (
        <PlanetDetailModal
          data={detail}
          onClose={() => setDetail(null)}
          onLike={detail.origin ? undefined : toggleLike}
        />
      )}
    </main>
  );
}
