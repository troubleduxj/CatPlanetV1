import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PlanetScene } from '../three/PlanetScene';
import { PlanetCard, type PlanetCardData } from '../components/PlanetCard';
import { PlanetDetailModal, type DetailPayload } from '../components/PlanetDetailModal';
import { SAMPLE_PLANETS } from '../data/samplePlanets';
import { useFeed, useLikeMutation } from '../api/feed';
import { useI18n } from '../i18n';
import { Reveal } from '../components/ui/Reveal';
import { IconChevronDown, IconPaw, IconSparkles, IconCompass } from '../components/ui/Icons';
import type { CatBehaviorMode, PlanetConfig, PlanetViewMode } from '../types';
import type { TranslationKey } from '../i18n/en';

const HERO_CONFIG: PlanetConfig = {
  theme: 'forest',
  seed: 305118472,
  timeOfDay: 'dawn',
  building: 'cottage',
  decorations: ['trees', 'flowers', 'grass', 'pond', 'rocks', 'clouds', 'catcorner', 'butterflies'],
};

export function LandingPage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [detail, setDetail] = useState<DetailPayload | null>(null);
  const [heroViewMode, setHeroViewMode] = useState<PlanetViewMode>('orbit');
  const [heroCatMode, setHeroCatMode] = useState<CatBehaviorMode>('roam');
  const likeMutation = useLikeMutation();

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
      {/* ---------- HERO ---------- */}
      <section className="hero">
        <div className="hero-canvas">
          <PlanetScene
            config={HERO_CONFIG}
            presetId="orange-tabby"
            catName="Mochi"
            catPersonality={['playful', 'affectionate']}
            autoRotate
            heroOffset
            viewMode={heroViewMode}
            catBehaviorMode={heroCatMode}
            onCatClick={() => {}}
          />
        </div>
        <div
          className="hero-scrim"
          style={{
            opacity: heroViewMode === 'courtyard' ? 0 : 1,
            transition: 'opacity 0.45s ease',
          }}
        />

        <div className="hero-mode-bar">
          {heroViewMode === 'courtyard' && (
            <div className="behavior-switch" role="group" aria-label="Cat behavior mode">
              <button
                className={heroCatMode === 'roam' ? 'active' : ''}
                onClick={() => setHeroCatMode('roam')}
              >
                🐾 {t('planet.catMode.roam')}
              </button>
              <button
                className={heroCatMode === 'stay' ? 'active' : ''}
                onClick={() => setHeroCatMode('stay')}
              >
                💛 {t('planet.catMode.stay')}
              </button>
            </div>
          )}
          <button
            className={`mode-pill ${heroViewMode === 'orbit' ? 'mode-pill-accent' : ''}`}
            onClick={() => setHeroViewMode((m) => (m === 'orbit' ? 'courtyard' : 'orbit'))}
          >
            <IconSparkles width={15} height={15} />
            {heroViewMode === 'orbit' ? t('planet.mode.land') : t('planet.mode.orbit')}
          </button>
        </div>

        <div
          className="container hero-container"
          style={{
            opacity: heroViewMode === 'courtyard' ? 0 : 1,
            pointerEvents: heroViewMode === 'courtyard' ? 'none' : undefined,
            transition: 'opacity 0.35s ease',
          }}
        >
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

      {/* ---------- GALLERY ---------- */}
      <section className="section">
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

      {/* ---------- HOW IT WORKS ---------- */}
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

      {/* ---------- CTA ---------- */}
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
