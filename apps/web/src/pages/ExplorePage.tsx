import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CatStarfieldScene, type StarfieldCameraView } from '../three/CatStarfieldScene';
import { buildStarfieldItems, type StarfieldPlanetItem } from '../three/starfieldLayout';
import { PlanetCard, type PlanetCardData } from '../components/PlanetCard';
import { PlanetDetailModal, type DetailPayload } from '../components/PlanetDetailModal';
import { CatAvatar } from '../components/CatAvatar';
import { buildLoginPath, useIsLoggedIn } from '../components/AuthGate';
import { useI18n } from '../i18n';
import { useFeed, useLikeMutation, useStarfield, type FeedSort } from '../api/feed';
import { useFollowMutation } from '../api/profile';
import { useStore, useUIStore } from '../store/useStore';
import { Reveal } from '../components/ui/Reveal';
import { THEMES } from '../data/themes';
import {
  IconChevronLeft,
  IconChevronRight,
  IconCompass,
  IconGlobe,
  IconHeart,
  IconHome,
  IconLayers,
  IconMaximize,
  IconMinimize,
  IconRotate,
  IconSparkles,
} from '../components/ui/Icons';
import type { ThemeId, TranslationKey } from '../types';

const FILTERS: (ThemeId | 'all')[] = ['all', 'forest', 'ocean', 'sakura', 'snow', 'galaxy', 'dream'];
type ExploreView = 'starfield' | 'grid';

export function ExplorePage() {
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const [view, setView] = useState<ExploreView>('starfield');
  const [filter, setFilter] = useState<ThemeId | 'all'>('all');
  const [sort, setSort] = useState<FeedSort>('latest');
  const [scope, setScope] = useState<'all' | 'following'>('all');
  const [cameraView, setCameraView] = useState<StarfieldCameraView>('focus');
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [autoRotate, setAutoRotate] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);
  const [burstTick, setBurstTick] = useState(0);
  const [sampleLikes, setSampleLikes] = useState<Record<string, boolean>>({});
  const [detail, setDetail] = useState<DetailPayload | null>(null);

  const likeMutation = useLikeMutation();
  const followMutation = useFollowMutation();
  const isLoggedIn = useIsLoggedIn();
  const ownPlanets = useStore((s) => s.planets);
  const ownCats = useStore((s) => s.cats);
  const userName = useStore((s) => s.userName);
  const pushToast = useUIStore((s) => s.pushToast);

  const feed = useFeed(sort, filter, scope);
  const starfieldQuery = useStarfield(filter, scope, 96);

  const cards = useMemo<PlanetCardData[]>(
    () => feed.data?.pages.flatMap((p) => p.items) ?? [],
    [feed.data],
  );

  // Escape exits immersive fullscreen smoothly
  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFullscreen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fullscreen]);

  const starfieldCommunity = useMemo(
    () => (starfieldQuery.data && starfieldQuery.data.length > 0 ? starfieldQuery.data : cards),
    [starfieldQuery.data, cards],
  );

  const starfieldItems = useMemo<StarfieldPlanetItem[]>(() => {
    const base = buildStarfieldItems({
      ownPlanets: !isLoggedIn || scope === 'following' ? [] : ownPlanets,
      ownCats: isLoggedIn ? ownCats : [],
      ownerName: isLoggedIn ? userName || undefined : undefined,
      communityCards: starfieldCommunity,
      themeFilter: filter,
      includeSamplesFallback: scope === 'all',
    });
    return base.map((item) => {
      if (!item.isSample || !isLoggedIn) return item;
      const localLiked = Boolean(sampleLikes[item.id]);
      return localLiked ? { ...item, liked: true, likes: item.likes + 1 } : item;
    });
  }, [isLoggedIn, scope, ownPlanets, ownCats, userName, starfieldCommunity, filter, sampleLikes]);

  const ownInConstellation = useMemo(
    () => starfieldItems.find((i) => i.isOwn) ?? null,
    [starfieldItems],
  );

  const focusedItem = useMemo<StarfieldPlanetItem | null>(() => {
    if (starfieldItems.length === 0) return null;
    if (focusedId) {
      const hit = starfieldItems.find((i) => i.id === focusedId);
      if (hit) return hit;
    }
    return ownInConstellation ?? starfieldItems[0] ?? null;
  }, [starfieldItems, focusedId, ownInConstellation]);

  const handleFocusChange = useCallback((item: StarfieldPlanetItem) => {
    setFocusedId(item.id);
  }, []);

  const handleSelectStar = useCallback((item: StarfieldPlanetItem) => {
    setFocusedId(item.id);
    setCameraView('focus');
  }, []);

  const stepStar = (delta: number) => {
    if (starfieldItems.length <= 1 || !focusedItem) return;
    const idx = starfieldItems.findIndex((i) => i.id === focusedItem.id);
    const nextIdx = (idx + delta + starfieldItems.length) % starfieldItems.length;
    const target = starfieldItems[nextIdx];
    if (target) {
      setFocusedId(target.id);
      setCameraView('focus');
    }
  };

  const driftRandomStar = () => {
    if (starfieldItems.length <= 1) return;
    const candidates = starfieldItems.filter((i) => i.id !== focusedItem?.id);
    const pick = candidates[Math.floor(Math.random() * candidates.length)];
    if (pick) {
      setFocusedId(pick.id);
      setCameraView('focus');
    }
  };

  const handleLike = useCallback(
    (id: string, nextLiked: boolean) => {
      if (!isLoggedIn) {
        pushToast(t('auth.toast.loginToBless'), 'info');
        navigate(buildLoginPath('/explore'));
        return Promise.resolve();
      }
      const target = starfieldItems.find((i) => i.id === id);
      if (nextLiked) setBurstTick((n) => n + 1);
      if (target?.isSample || id.startsWith('sp-')) {
        setSampleLikes((prev) => ({ ...prev, [id]: nextLiked }));
        return Promise.resolve();
      }
      return likeMutation.mutateAsync({ id, like: nextLiked }).catch(() => undefined);
    },
    [isLoggedIn, pushToast, t, navigate, likeMutation, starfieldItems],
  );

  const handleFollow = useCallback(
    (handle: string, follow: boolean) => {
      if (!isLoggedIn) {
        pushToast(t('auth.toast.loginToFollow'), 'info');
        navigate(buildLoginPath('/explore'));
        return Promise.resolve();
      }
      return followMutation.mutateAsync({ handle, follow }).catch(() => undefined);
    },
    [isLoggedIn, pushToast, t, navigate, followMutation],
  );

  const openDetail = (d: PlanetCardData) => setDetail({ ...d });

  const openFocusedModal = () => {
    if (!focusedItem) return;
    if (focusedItem.isOwn) {
      navigate(`/planet?id=${focusedItem.id}`);
      return;
    }
    setDetail({
      id: focusedItem.id,
      planetName: focusedItem.planetName,
      catName: focusedItem.catName,
      creator: focusedItem.creator,
      config: focusedItem.config,
      presetId: focusedItem.presetId,
      likes: focusedItem.likes,
      liked: focusedItem.liked,
    });
  };

  const focusedTheme = focusedItem ? THEMES[focusedItem.config.theme] : null;
  const isOfflineFallback =
    view === 'starfield' &&
    scope === 'all' &&
    starfieldQuery.isError &&
    feed.isError &&
    starfieldItems.length > 0;

  return (
    <main className="page page-pad">
      <div className="container" style={{ paddingBottom: 80 }}>
        <div className="section-head" style={{ marginBottom: 18 }}>
          <div>
            <div className="kicker">{t('nav.explore')}</div>
            <h1 className="display" style={{ marginTop: 14, marginBottom: 10 }}>
              {t('explore.title')}
            </h1>
            <p className="subtitle">{t('explore.subtitle')}</p>
          </div>
          <button className="btn btn-primary" onClick={() => navigate('/create')}>
            <IconSparkles />
            {t('explore.createCta')}
          </button>
        </div>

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

        {/* view mode + sort + scope */}
        <div className="explore-toolbar" style={{ marginBottom: 24 }}>
          <div className="row" style={{ flexWrap: 'wrap', gap: 12 }}>
            <div className="segmented explore-view-switch" role="group" aria-label="Explore view">
              <button
                className={view === 'starfield' ? 'active' : ''}
                onClick={() => setView('starfield')}
              >
                <IconCompass width={14} height={14} />
                <span>{t('starfield.view.starfield')}</span>
              </button>
              <button
                className={view === 'grid' ? 'active' : ''}
                onClick={() => setView('grid')}
              >
                <IconLayers width={14} height={14} />
                <span>{t('starfield.view.grid')}</span>
              </button>
            </div>

            {view === 'grid' && (
              <div className="segmented" style={{ maxWidth: 220 }}>
                {(['latest', 'hot'] as FeedSort[]).map((s) => (
                  <button key={s} className={sort === s ? 'active' : ''} onClick={() => setSort(s)}>
                    {t(s === 'latest' ? 'explore.sort.latest' : 'explore.sort.hot')}
                  </button>
                ))}
              </div>
            )}

            <button
              className={`chip ${scope === 'following' ? 'selected' : ''}`}
              onClick={() => {
                if (!isLoggedIn && scope !== 'following') {
                  pushToast(t('auth.toast.loginToFollow'), 'info');
                  navigate(buildLoginPath('/explore'));
                  return;
                }
                setScope(scope === 'following' ? 'all' : 'following');
              }}
              title={t('explore.scopeHint')}
            >
              {t('explore.scopeFollowing')}
            </button>
          </div>

          {view === 'starfield' && starfieldItems.length > 0 && (
            <div className="explore-star-count">
              <span className="dot" />
              <span>
                {isOfflineFallback
                  ? t('starfield.offlineNotice')
                  : t('starfield.starCount', { n: starfieldItems.length })}
              </span>
            </div>
          )}
        </div>

        {/* ---------- MODE A: INTERACTIVE 3D CAT STARFIELD ---------- */}
        {view === 'starfield' ? (
          starfieldItems.length === 0 ? (
            <div className="empty-state" style={{ paddingTop: 40 }}>
              <h2 className="display" style={{ fontSize: 22 }}>
                {t('explore.emptyFeed')}
              </h2>
              <p>{t('explore.emptyFeedDesc')}</p>
            </div>
          ) : (
            <section className={`explore-starfield-stage ${fullscreen ? 'is-fullscreen' : ''}`}>
              <CatStarfieldScene
                items={starfieldItems}
                mode="explore"
                focusedId={focusedId}
                onFocusChange={handleFocusChange}
                onSelectPlanet={handleSelectStar}
                cameraView={cameraView}
                blessingBurstTick={burstTick}
                autoRotate={autoRotate}
                onCatClick={(item) => pushToast(t('planet.purrToast', { name: item.catName }), 'info')}
              />

              {/* Top-left navigation pills */}
              <div className="starfield-hud-tl">
                <div className="behavior-switch" role="group" aria-label="Starfield camera">
                  <button
                    className={cameraView === 'focus' ? 'active' : ''}
                    onClick={() => setCameraView('focus')}
                  >
                    {t('starfield.camera.focus')}
                  </button>
                  <button
                    className={cameraView === 'galaxy' ? 'active' : ''}
                    onClick={() => setCameraView('galaxy')}
                  >
                    <IconGlobe width={13} height={13} style={{ marginRight: 5, verticalAlign: '-2px' }} />
                    {t('starfield.camera.galaxy')}
                  </button>
                </div>

                {starfieldItems.length > 1 && (
                  <button className="mode-pill" onClick={driftRandomStar}>
                    <IconSparkles width={14} height={14} />
                    <span>{t('starfield.randomStar')}</span>
                  </button>
                )}

                {ownInConstellation && focusedItem?.id !== ownInConstellation.id && (
                  <button
                    className="mode-pill mode-pill-accent"
                    onClick={() => {
                      setFocusedId(ownInConstellation.id);
                      setCameraView('focus');
                    }}
                  >
                    <IconHome width={14} height={14} />
                    <span>{t('starfield.backToMine')}</span>
                  </button>
                )}
              </div>

              {/* Top-right viewport utility icons */}
              <div className="starfield-hud-tr">
                <button
                  className={`icon-btn ${autoRotate ? 'active' : ''}`}
                  onClick={() => setAutoRotate((v) => !v)}
                  title={t('planet.rotate')}
                  aria-label={t('planet.rotate')}
                >
                  <IconRotate width={17} height={17} />
                </button>
                <button
                  className="icon-btn"
                  onClick={() => setFullscreen((v) => !v)}
                  title={fullscreen ? t('planet.exitFullscreen') : t('planet.fullscreen')}
                  aria-label={fullscreen ? t('planet.exitFullscreen') : t('planet.fullscreen')}
                >
                  {fullscreen ? <IconMinimize width={17} height={17} /> : <IconMaximize width={17} height={17} />}
                </button>
              </div>

              {/* Bottom poetic legend + focused planet dock */}
              <div className="starfield-hud-bottom">
                <p className="starfield-legend">{t('starfield.legend')}</p>

                {focusedItem && focusedTheme && (
                  <div className="explore-focus-dock">
                    <div className="explore-focus-info">
                      <CatAvatar presetId={focusedItem.presetId} size={42} />
                      <div className="explore-focus-text">
                        <div className="starfield-focus-row">
                          <span className="theme-dot" style={{ background: focusedTheme.thumb.base }} />
                          <strong>{focusedItem.planetName}</strong>
                          {focusedItem.isOwn && (
                            <span className="star-badge star-badge-own">{t('starfield.badge.own')}</span>
                          )}
                          {!focusedItem.isOwn && focusedItem.isNew && (
                            <span className="star-badge star-badge-new">{t('starfield.badge.new')}</span>
                          )}
                          {focusedItem.isSample && (
                            <span className="star-badge star-badge-sample">{t('starfield.badge.sample')}</span>
                          )}
                        </div>
                        <div className="explore-focus-meta">
                          <span>{focusedItem.catName}</span>
                          {focusedItem.creator && (
                            <>
                              <span className="sep">·</span>
                              {focusedItem.creatorHandle ? (
                                <a
                                  className="creator-link"
                                  href={`#/u/${focusedItem.creatorHandle}`}
                                >
                                  {focusedItem.creator}
                                </a>
                              ) : (
                                <span>{focusedItem.creator}</span>
                              )}
                            </>
                          )}
                          <span className="sep">·</span>
                          <span className="star-hover-likes">
                            ✦ {focusedItem.likes.toLocaleString(lang === 'zh' ? 'zh-CN' : 'en-US')}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="explore-focus-controls">
                      {starfieldItems.length > 1 && (
                        <div className="row" style={{ gap: 6 }}>
                          <button
                            className="icon-btn icon-btn-sm"
                            onClick={() => stepStar(-1)}
                            title={t('starfield.prevStar')}
                            aria-label={t('starfield.prevStar')}
                          >
                            <IconChevronLeft width={16} height={16} />
                          </button>
                          <button
                            className="icon-btn icon-btn-sm"
                            onClick={() => stepStar(1)}
                            title={t('starfield.nextStar')}
                            aria-label={t('starfield.nextStar')}
                          >
                            <IconChevronRight width={16} height={16} />
                          </button>
                        </div>
                      )}

                      {!focusedItem.isOwn && focusedItem.creatorHandle && (
                        <button
                          className={`follow-btn ${focusedItem.followedByMe ? 'following' : ''}`}
                          style={{ marginTop: 0 }}
                          disabled={followMutation.isPending}
                          onClick={() =>
                            handleFollow(focusedItem.creatorHandle!, !focusedItem.followedByMe)
                          }
                        >
                          {focusedItem.followedByMe ? t('profile.following') : t('profile.follow')}
                        </button>
                      )}

                      {!focusedItem.isOwn && (
                        <button
                          className={`mode-pill ${focusedItem.liked ? 'mode-pill-liked' : ''}`}
                          onClick={() => handleLike(focusedItem.id, !focusedItem.liked)}
                        >
                          <IconHeart
                            width={14}
                            height={14}
                            fill={focusedItem.liked ? 'currentColor' : 'none'}
                          />
                          <span>
                            {focusedItem.liked ? t('starfield.sentLight') : t('starfield.sendLight')}
                          </span>
                        </button>
                      )}

                      <button className="mode-pill mode-pill-accent" onClick={openFocusedModal}>
                        <IconSparkles width={14} height={14} />
                        <span>
                          {focusedItem.isOwn ? t('starfield.visitOwn') : t('starfield.inspect')}
                        </span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </section>
          )
        ) : (
          /* ---------- MODE B: CLASSIC CARD GALLERY GRID ---------- */
          <>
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
                            : (id, liked) => handleLike(id, liked)
                        }
                        onFollow={
                          followMutation.isPending
                            ? undefined
                            : (handle, follow) => handleFollow(handle, follow)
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
          </>
        )}
      </div>

      {detail && (
        <PlanetDetailModal
          data={detail}
          onClose={() => setDetail(null)}
          onLike={likeMutation.isPending ? undefined : handleLike}
        />
      )}
    </main>
  );
}
