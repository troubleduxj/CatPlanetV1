import { useCallback, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CatStarfieldScene } from '../three/CatStarfieldScene';
import { buildStarfieldItems, type StarfieldPlanetItem } from '../three/starfieldLayout';
import { PlanetCard, type PlanetCardData } from '../components/PlanetCard';
import { PlanetDetailModal, type DetailPayload } from '../components/PlanetDetailModal';
import { buildLoginPath, useIsLoggedIn } from '../components/AuthGate';
import { SAMPLE_PLANETS } from '../data/samplePlanets';
import { THEMES } from '../data/themes';
import { useFeed, useLikeMutation, useStarfield } from '../api/feed';
import { useI18n } from '../i18n';
import { useStore, useUIStore } from '../store/useStore';
import { Reveal } from '../components/ui/Reveal';
import {
  IconBox,
  IconChevronDown,
  IconChevronRight,
  IconCompass,
  IconHeart,
  IconHome,
  IconPaw,
  IconSparkles,
} from '../components/ui/Icons';
import type { TranslationKey } from '../i18n/en';

const PROMISE_ITEMS = [
  { key: 'f1', icon: IconPaw },
  { key: 'f2', icon: IconHome },
  { key: 'f3', icon: IconBox },
] as const;

export function LandingPage() {
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const [detail, setDetail] = useState<DetailPayload | null>(null);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [burstTick, setBurstTick] = useState(0);
  const [sampleLikes, setSampleLikes] = useState<Record<string, boolean>>({});
  const likeMutation = useLikeMutation();
  const isLoggedIn = useIsLoggedIn();
  const planets = useStore((s) => s.planets);
  const cats = useStore((s) => s.cats);
  const userName = useStore((s) => s.userName);
  const pushToast = useUIStore((s) => s.pushToast);

  /* Returning logged-in user's latest planet so they always surface first in the starfield */
  const latestPlanet = useMemo(() => {
    if (!isLoggedIn) return null;
    const own = planets.filter((p) => p.origin !== 'imported');
    if (own.length === 0) return null;
    return [...own].sort((a, b) => b.updatedAt - a.updatedAt)[0] ?? null;
  }, [isLoggedIn, planets]);

  /* Live starfield blend (blessed + newly lit public stars); falls back to samples offline */
  const starfieldQuery = useStarfield('all', 'all', 72);
  const feed = useFeed('hot', 'all');
  const feedCards = useMemo(
    () => feed.data?.pages.flatMap((p) => p.items) ?? [],
    [feed.data],
  );

  const starfieldSource = useMemo(
    () => (starfieldQuery.data && starfieldQuery.data.length > 0 ? starfieldQuery.data : feedCards),
    [starfieldQuery.data, feedCards],
  );

  const starfieldItems = useMemo<StarfieldPlanetItem[]>(() => {
    const base = buildStarfieldItems({
      ownPlanets: isLoggedIn ? planets : [],
      ownCats: isLoggedIn ? cats : [],
      ownerName: isLoggedIn ? userName || undefined : undefined,
      communityCards: starfieldSource,
      themeFilter: 'all',
      includeSamplesFallback: true,
    });
    return base.map((item) => {
      if (!item.isSample || !isLoggedIn) return item;
      const localLiked = Boolean(sampleLikes[item.id]);
      return localLiked ? { ...item, liked: true, likes: item.likes + 1 } : item;
    });
  }, [isLoggedIn, planets, cats, userName, starfieldSource, sampleLikes]);

  const focusedItem = useMemo<StarfieldPlanetItem | null>(() => {
    if (starfieldItems.length === 0) return null;
    if (focusedId) {
      const hit = starfieldItems.find((i) => i.id === focusedId);
      if (hit) return hit;
    }
    if (latestPlanet) {
      const own = starfieldItems.find((i) => i.id === latestPlanet.id);
      if (own) return own;
    }
    return starfieldItems[0] ?? null;
  }, [starfieldItems, focusedId, latestPlanet]);

  const gallery: PlanetCardData[] =
    feedCards.length >= 3
      ? feedCards.slice(0, 6)
      : SAMPLE_PLANETS.slice(0, 6).map((sp) => ({
          id: sp.id,
          planetName: sp.planetName,
          catName: sp.cat.name,
          creator: sp.creator,
          config: sp.config,
          presetId: sp.cat.presetId,
          likes: sp.baseLikes + (sampleLikes[sp.id] ? 1 : 0),
          liked: Boolean(sampleLikes[sp.id]),
        }));

  const openDetail = (d: PlanetCardData) => setDetail(d);

  const like = useCallback(
    (id: string, nextLiked: boolean) => {
      if (!isLoggedIn) {
        pushToast(t('auth.toast.loginToBless'), 'info');
        navigate(buildLoginPath('/'));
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

  const handleFocusChange = useCallback((item: StarfieldPlanetItem) => {
    setFocusedId(item.id);
  }, []);

  const flyNextStar = () => {
    if (starfieldItems.length <= 1 || !focusedItem) return;
    const idx = starfieldItems.findIndex((i) => i.id === focusedItem.id);
    const next = starfieldItems[(idx + 1) % starfieldItems.length];
    if (next) setFocusedId(next.id);
  };

  const openFocusedDetail = () => {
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
  const isViewingOwn = Boolean(focusedItem?.isOwn);
  const showBackToMine = Boolean(latestPlanet && focusedItem && focusedItem.id !== latestPlanet.id);

  return (
    <main className="page">
      {/* ---------- 1. HERO: Living 3D Cat Starfield ---------- */}
      <section className="hero">
        <div className="hero-canvas">
          <CatStarfieldScene
            items={starfieldItems}
            mode="hero"
            focusedId={focusedId}
            onFocusChange={handleFocusChange}
            onSelectPlanet={handleFocusChange}
            blessingBurstTick={burstTick}
            autoRotate
            heroOffset
            onCatClick={(item) => pushToast(t('planet.purrToast', { name: item.catName }), 'info')}
          />
        </div>
        <div className="hero-scrim" />

        {/* Interactive Focused Star Dock — fly across stars, send starlight, or land directly */}
        {focusedItem && focusedTheme && (
          <div className="hero-mode-bar">
            <div className="starfield-focus-pill">
              <div className="starfield-focus-meta">
                <span className="theme-dot" style={{ background: focusedTheme.thumb.base }} />
                <div className="starfield-focus-titles">
                  <div className="starfield-focus-row">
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
                  <span className="starfield-focus-sub">
                    {focusedItem.catName}
                    {focusedItem.creator ? ` · ${focusedItem.creator}` : ''}
                    {' · '}✦ {focusedItem.likes.toLocaleString(lang === 'zh' ? 'zh-CN' : 'en-US')}
                  </span>
                </div>
              </div>

              <div className="starfield-focus-actions">
                {!isViewingOwn && (
                  <button
                    className={`mode-pill ${focusedItem.liked ? 'mode-pill-liked' : ''}`}
                    onClick={() => like(focusedItem.id, !focusedItem.liked)}
                    title={t('starfield.sendLight')}
                  >
                    <IconHeart width={14} height={14} fill={focusedItem.liked ? 'currentColor' : 'none'} />
                    <span>{focusedItem.liked ? t('starfield.sentLight') : t('starfield.sendLight')}</span>
                  </button>
                )}

                <button className="mode-pill mode-pill-accent" onClick={openFocusedDetail}>
                  <IconSparkles width={14} height={14} />
                  <span>
                    {isViewingOwn
                      ? t('landing.hero.visitMine', { name: focusedItem.catName })
                      : t('starfield.inspect')}
                  </span>
                </button>

                {starfieldItems.length > 1 && (
                  <button
                    className="mode-pill"
                    onClick={flyNextStar}
                    title={t('starfield.nextStar')}
                  >
                    <span>{t('starfield.nextStar')}</span>
                    <IconChevronRight width={14} height={14} />
                  </button>
                )}

                {showBackToMine && latestPlanet && (
                  <button
                    className="mode-pill"
                    onClick={() => setFocusedId(latestPlanet.id)}
                  >
                    <IconHome width={14} height={14} />
                    <span>{t('starfield.backToMine')}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        <div className="container hero-container">
          <div className="hero-content">
            <div className="hero-badge">
              <span className="dot" />
              {t('landing.hero.badge')}
            </div>
            <h1 className="display">
              {t('landing.hero.title1')}
              <br />
              <span className="serif-i">{t('landing.hero.title2')}</span>
            </h1>
            <p className="subtitle">{t('landing.hero.subtitle')}</p>
            <div className="hero-actions">
              <button className="btn btn-primary btn-lg" onClick={() => navigate('/create')}>
                <IconPaw />
                {t('landing.hero.cta')}
              </button>
              <button className="btn btn-ghost btn-lg" onClick={() => navigate('/explore')}>
                <IconCompass />
                {t('landing.hero.cta2')}
              </button>
            </div>
            <div className="hero-hint">
              <IconSparkles width={13} height={13} style={{ color: 'var(--accent)' }} />
              <span>{t('starfield.heroHint')}</span>
            </div>
          </div>
        </div>
        <div className="scroll-cue">
          <IconChevronDown width={20} height={20} />
        </div>
      </section>

      {/* ---------- 2. PROMISE & SERVICE PURPOSE ---------- */}
      <section className="section">
        <div className="container">
          <Reveal>
            <div className="promise-head">
              <div className="kicker">{t('landing.promise.kicker')}</div>
              <h2 className="display" style={{ marginTop: 14 }}>
                {t('landing.promise.title')}
              </h2>
              <p className="subtitle" style={{ maxWidth: 660 }}>
                {t('landing.promise.subtitle')}
              </p>
            </div>
          </Reveal>
          <div className="promise-grid">
            {PROMISE_ITEMS.map(({ key, icon: Icon }, idx) => (
              <Reveal key={key} delay={idx * 75}>
                <div className="promise-card">
                  <div className="promise-icon">
                    <Icon width={22} height={22} />
                  </div>
                  <h3>{t(`landing.promise.${key}.title` as TranslationKey)}</h3>
                  <p>{t(`landing.promise.${key}.desc` as TranslationKey)}</p>
                </div>
              </Reveal>
            ))}
          </div>
          <Reveal delay={180}>
            <p className="promise-footnote">{t('landing.promise.note')}</p>
          </Reveal>
        </div>
      </section>

      {/* ---------- 3. HOW IT WORKS (3 GENTLE STEPS) ---------- */}
      <section className="section" style={{ paddingTop: 0 }}>
        <div className="container">
          <Reveal>
            <div className="section-head">
              <div>
                <div className="kicker">{t('landing.how.kicker')}</div>
                <h2 className="display" style={{ marginTop: 14 }}>
                  {t('landing.how.title')}
                </h2>
              </div>
            </div>
          </Reveal>
          <div className="how-grid">
            {[1, 2, 3].map((n) => (
              <Reveal key={n} delay={n * 80}>
                <div className="how-card">
                  <div className="how-num">0{n}</div>
                  <h3>{t(`landing.how.s${n}.title` as TranslationKey)}</h3>
                  <p>{t(`landing.how.s${n}.desc` as TranslationKey)}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- 4. ACROSS THE STARFIELD (COMMUNITY MEMORIAL GALLERY) ---------- */}
      <section className="section" style={{ paddingTop: 0 }}>
        <div className="container">
          <Reveal>
            <div className="section-head">
              <div>
                <div className="kicker">{t('landing.gallery.kicker')}</div>
                <h2 className="display mt-1" style={{ marginTop: 14 }}>
                  {t('landing.gallery.title')}
                </h2>
                <p className="subtitle">{t('landing.gallery.subtitle')}</p>
              </div>
              <button className="btn btn-quiet" onClick={() => navigate('/explore')}>
                {t('common.viewAll')} →
              </button>
            </div>
          </Reveal>
          <div className="card-grid">
            {gallery.map((g, i) => (
              <Reveal key={g.id} delay={i * 60}>
                <PlanetCard data={g} onOpen={openDetail} onLike={like} />
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- 5. WARM CLOSING CTA ---------- */}
      <section className="section" style={{ paddingTop: 0 }}>
        <div className="container cta-band">
          <Reveal>
            <div className="kicker no-rule">{t('landing.cta.kicker')}</div>
            <h2 className="display">{t('landing.cta.title')}</h2>
            <button className="btn btn-primary btn-lg" onClick={() => navigate('/create')}>
              <IconSparkles />
              {t('landing.cta.button')}
            </button>
          </Reveal>
        </div>
      </section>

      {detail && (
        <PlanetDetailModal
          data={detail}
          onClose={() => setDetail(null)}
          onLike={likeMutation.isPending ? undefined : like}
        />
      )}
    </main>
  );
}
