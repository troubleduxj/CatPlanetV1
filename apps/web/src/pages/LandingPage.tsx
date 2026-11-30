import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PlanetScene } from '../three/PlanetScene';
import { PlanetCard, type PlanetCardData } from '../components/PlanetCard';
import { PlanetDetailModal, type DetailPayload } from '../components/PlanetDetailModal';
import { SAMPLE_PLANETS } from '../data/samplePlanets';
import { useFeed, useLikeMutation } from '../api/feed';
import { useI18n } from '../i18n';
import { useStore } from '../store/useStore';
import { Reveal } from '../components/ui/Reveal';
import {
  IconBox,
  IconChevronDown,
  IconCompass,
  IconHome,
  IconPaw,
  IconSparkles,
} from '../components/ui/Icons';
import type { PlanetConfig } from '../types';
import type { TranslationKey } from '../i18n/en';

const HERO_CONFIG: PlanetConfig = {
  theme: 'forest',
  seed: 305118472,
  timeOfDay: 'dawn',
  building: 'cottage',
  decorations: ['trees', 'flowers', 'grass', 'pond', 'lanterns', 'rocks', 'clouds', 'catcorner', 'butterflies'],
};

const PROMISE_ITEMS = [
  { key: 'f1', icon: IconPaw },
  { key: 'f2', icon: IconHome },
  { key: 'f3', icon: IconBox },
] as const;

export function LandingPage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [detail, setDetail] = useState<DetailPayload | null>(null);
  const likeMutation = useLikeMutation();
  const planets = useStore((s) => s.planets);
  const cats = useStore((s) => s.cats);

  /* Returning user's latest planet so they can visit their own cat in 1 click.
     First-time visitors (planets.length === 0) are never shown an illogical "Enter Home" CTA! */
  const latestPlanet = useMemo(() => {
    if (planets.length === 0) return null;
    return [...planets].sort((a, b) => b.updatedAt - a.updatedAt)[0] ?? null;
  }, [planets]);
  const latestCat = latestPlanet ? cats.find((c) => c.id === latestPlanet.catId) : undefined;

  /* live community feed (hot first); graceful fallback to demo fixtures offline */
  const feed = useFeed('hot', 'all');
  const feedCards = feed.data?.pages.flatMap((p) => p.items) ?? [];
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
          likes: sp.baseLikes,
          liked: false,
        }));

  const openDetail = (d: PlanetCardData) => setDetail(d);

  const like = (id: string, like: boolean) =>
    likeMutation.mutateAsync({ id, like }).catch(() => undefined);

  return (
    <main className="page">
      {/* ---------- 1. HERO: Warm Memorial Core ---------- */}
      <section className="hero">
        <div className="hero-canvas">
          <PlanetScene
            config={HERO_CONFIG}
            presetId="orange-tabby"
            catName="Mochi"
            catPersonality={['playful', 'affectionate']}
            autoRotate
            heroOffset
            viewMode="orbit"
            onCatClick={() => {}}
          />
        </div>
        <div className="hero-scrim" />

        {/* Quiet honest caption for first-time visitors; direct return pill only if user owns a planet */}
        <div className="hero-mode-bar">
          {latestPlanet ? (
            <button
              className="mode-pill mode-pill-accent"
              onClick={() => navigate(`/planet?id=${latestPlanet.id}`)}
            >
              <IconSparkles width={15} height={15} />
              {t('landing.hero.visitMine', { name: latestCat?.name ?? latestPlanet.name })}
            </button>
          ) : (
            <span className="hero-sample-tag">
              <span className="dot" />
              {t('landing.hero.sampleCaption')}
            </span>
          )}
        </div>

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
            <div className="hero-hint">{t('landing.hero.hint')}</div>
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
