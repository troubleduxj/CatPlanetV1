import { useMemo, useState } from 'react';
import { PlanetCard, type PlanetCardData } from '../components/PlanetCard';
import { PlanetDetailModal, type DetailPayload } from '../components/PlanetDetailModal';
import { useI18n } from '../i18n';
import { useFeed, useLikeMutation, type FeedSort } from '../api/feed';
import { Reveal } from '../components/ui/Reveal';
import { IconSparkles } from '../components/ui/Icons';
import type { ThemeId, TranslationKey } from '../types';

const FILTERS: (ThemeId | 'all')[] = ['all', 'forest', 'ocean', 'sakura', 'snow', 'galaxy', 'dream'];

export function ExplorePage() {
  const { t } = useI18n();
  const [filter, setFilter] = useState<ThemeId | 'all'>('all');
  const [sort, setSort] = useState<FeedSort>('latest');
  const [detail, setDetail] = useState<DetailPayload | null>(null);
  const likeMutation = useLikeMutation();

  const feed = useFeed(sort, filter);
  const cards = useMemo<PlanetCardData[]>(
    () => feed.data?.pages.flatMap((p) => p.items) ?? [],
    [feed.data],
  );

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
        <div className="chip-row mt-3" style={{ marginBottom: 14 }}>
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

        {/* sort */}
        <div className="segmented" style={{ maxWidth: 260, marginBottom: 34 }}>
          {(['latest', 'hot'] as FeedSort[]).map((s) => (
            <button key={s} className={sort === s ? 'active' : ''} onClick={() => setSort(s)}>
              {t(s === 'latest' ? 'explore.sort.latest' : 'explore.sort.hot')}
            </button>
          ))}
        </div>

        {feed.isLoading ? (
          <p className="muted">{t('loading.planet')}…</p>
        ) : feed.isError ? (
          <div className="empty-state" style={{ paddingTop: 40 }}>
            <h2 className="display" style={{ fontSize: 22 }}>
              {t('explore.offline')}
            </h2>
            <p>{t('explore.offlineDesc')}</p>
            <button className="btn btn-ghost" onClick={() => feed.refetch()}>
              {t('explore.retry')}
            </button>
          </div>
        ) : cards.length === 0 ? (
          <div className="empty-state" style={{ paddingTop: 40 }}>
            <h2 className="display" style={{ fontSize: 22 }}>
              {t('explore.emptyFeed')}
            </h2>
            <p>{t('explore.emptyFeedDesc')}</p>
          </div>
        ) : (
          <>
            <div className="card-grid">
              {cards.map((p, i) => (
                <Reveal key={p.id} delay={Math.min(i, 8) * 40}>
                  <PlanetCard
                    data={p}
                    onOpen={openDetail}
                    onLike={
                      likeMutation.isPending
                        ? undefined
                        : (id, like) => likeMutation.mutateAsync({ id, like }).catch(() => undefined)
                    }
                  />
                </Reveal>
              ))}
            </div>
            {feed.hasNextPage && (
              <div className="center mt-3">
                <button
                  className="btn btn-ghost"
                  disabled={feed.isFetchingNextPage}
                  onClick={() => feed.fetchNextPage()}
                >
                  {feed.isFetchingNextPage ? '…' : t('explore.loadMore')}
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {detail && (
        <PlanetDetailModal
          data={detail}
          onClose={() => setDetail(null)}
          onLike={
            likeMutation.isPending
              ? undefined
              : (id, like) => likeMutation.mutateAsync({ id, like }).catch(() => undefined)
          }
        />
      )}
    </main>
  );
}
