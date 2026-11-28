import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { PlanetScene } from '../three/PlanetScene';
import { ShareDialog } from '../components/ShareDialog';
import { CommentsPanel } from '../components/CommentsPanel';
import { IconX } from '../components/ui/Icons';
import { THEMES } from '../data/themes';
import { useI18n } from '../i18n';
import { useStore, useUIStore, uid } from '../store/useStore';
import { pushCat, pushPlanet } from '../api/sync';
import { decodeSharedPlanet, readSharedCode } from '../lib/share';
import {
  IconDownload,
  IconEdit,
  IconMaximize,
  IconMinimize,
  IconMinus,
  IconPaw,
  IconPlus,
  IconReset,
  IconRotate,
  IconShare,
  IconSparkles,
} from '../components/ui/Icons';
import type { PlanetSceneHandle } from '../three/PlanetScene';
import type { CatTypeId } from '../types';

export function MyPlanetPage() {
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const [params] = useSearchParams();

  const cats = useStore((s) => s.cats);
  const planets = useStore((s) => s.planets);
  const addCat = useStore((s) => s.addCat);
  const savePlanet = useStore((s) => s.savePlanet);
  const pushToast = useUIStore((s) => s.pushToast);
  const requestCapture = useUIStore((s) => s.requestCapture);
  const [shareOpen, setShareOpen] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [autoRotate, setAutoRotate] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const sceneRef = useRef<PlanetSceneHandle | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  /* ---- resolve which planet to show ---- */
  const sharedCode = params.get('shared') ?? readSharedCode();
  const shared = useMemo(() => (sharedCode ? decodeSharedPlanet(sharedCode) : null), [sharedCode]);
  const idParam = params.get('id');
  const planet = useMemo(() => {
    if (!shared) {
      const found = idParam ? planets.find((p) => p.id === idParam) : undefined;
      return found ?? [...planets].sort((a, b) => b.updatedAt - a.updatedAt)[0];
    }
    return null;
  }, [shared, idParam, planets]);

  const cat = planet ? cats.find((c) => c.id === planet.catId) : undefined;

  const config = shared ? shared.config : planet?.config;
  const presetId = shared ? shared.presetId : cat?.presetId ?? 'orange-tabby';
  const planetName = shared ? shared.planetName : planet?.name;
  const catName = shared ? shared.catName : cat?.name;

  /* ---- fullscreen ---- */
  useEffect(() => {
    const onChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  const toggleFullscreen = () => {
    if (document.fullscreenElement) {
      document.exitFullscreen();
    } else {
      stageRef.current?.requestFullscreen?.();
    }
  };

  const importShared = async () => {
    if (!shared) return;
    const now = Date.now();
    const catId = uid();
    addCat({
      id: catId,
      type: 'virtual' as CatTypeId,
      name: shared.catName,
      personality: [],
      presetId: shared.presetId,
      createdAt: now,
    });

    // the shared planet is on screen right now — grab a real thumbnail
    const t0 = Date.now();
    requestCapture('planet-main', 'data');
    let thumbnail: string | undefined;
    for (let i = 0; i < 20 && !thumbnail; i++) {
      await new Promise((r) => setTimeout(r, 150));
      const cap = useUIStore.getState().lastCapture;
      if (cap && cap.time >= t0) thumbnail = cap.url;
    }

    const planet = {
      id: uid(),
      name: shared.planetName,
      catId,
      config: shared.config,
      visibility: 'link' as const,
      thumbnail,
      createdAt: now,
      updatedAt: now,
    };
    savePlanet(planet);
    pushCat({
      id: catId,
      type: 'virtual' as CatTypeId,
      name: shared.catName,
      personality: [],
      presetId: shared.presetId,
      createdAt: now,
    }).catch(() => undefined);
    pushPlanet(planet, thumbnail).catch(() => undefined);
    pushToast(t('share.imported'));
    navigate(`/planet?id=${planet.id}`);
  };

  if (!config || !planetName) {
    return (
      <main className="page page-pad" style={{ minHeight: '100vh', justifyContent: 'center' }}>
        <div className="empty-state">
          <div className="glyph">
            <IconPaw width={40} height={40} />
          </div>
          <h2 className="display">{t('planet.empty.title')}</h2>
          <p>{t('planet.empty.desc')}</p>
          <button className="btn btn-primary btn-lg" onClick={() => navigate('/create')}>
            <IconSparkles />
            {t('planet.empty.cta')}
          </button>
        </div>
      </main>
    );
  }

  const theme = THEMES[config.theme];

  return (
    <main className="page">
      <div className="planet-stage" ref={stageRef}>
        <PlanetScene
          key={shared ? 'shared' : planet?.id ?? 'none'}
          config={config}
          presetId={presetId}
          autoRotate={autoRotate}
          captureId="planet-main"
          onControls={(h) => (sceneRef.current = h)}
        />

        <div className="planet-overlay">
          <div className="planet-title-block">
            {shared && (
              <div
                className="meta-pill"
                style={{ marginBottom: 10, gap: 6, fontSize: 12 }}
              >
                <IconSparkles width={13} height={13} />
                {t('planet.viewingShared')}
              </div>
            )}
            <div className="kicker no-rule">{t('planet.kicker')}</div>
            <h1 className="display" style={{ marginTop: 10 }}>
              {planetName}
            </h1>
            <div className="planet-meta">
              <span className="meta-pill">
                <span className="theme-dot" style={{ background: theme.thumb.base }} />
                {t('planet.theme')} <b>{t(`theme.${config.theme}` as never)}</b>
              </span>
              {catName && (
                <span className="meta-pill">
                  <IconPaw width={13} height={13} />
                  {t('planet.cat')} <b>{catName}</b>
                </span>
              )}
              {planet && (
                <span className="meta-pill">
                  {t('planet.created')}{' '}
                  <b>
                    {new Date(planet.createdAt).toLocaleDateString(lang === 'zh' ? 'zh-CN' : 'en-US', {
                      year: 'numeric',
                      month: 'short',
                      day: 'numeric',
                    })}
                  </b>
                </span>
              )}
            </div>
          </div>

          <div className="planet-controls">
            <div className="planet-actions">
              <button className="btn btn-ghost" onClick={() => navigate('/collection')}>
                ← {t('planet.back')}
              </button>
            </div>
            <div className="planet-actions">
              <button
                className={`icon-btn ${autoRotate ? 'active' : ''}`}
                onClick={() => setAutoRotate((v) => !v)}
                title={t('planet.rotate')}
              >
                <IconRotate />
              </button>
              <button
                className="icon-btn"
                onClick={() => sceneRef.current?.zoomBy(0.85)}
                title={t('studio.zoomIn')}
              >
                <IconPlus />
              </button>
              <button
                className="icon-btn"
                onClick={() => sceneRef.current?.zoomBy(1.18)}
                title={t('studio.zoomOut')}
              >
                <IconMinus />
              </button>
              <button
                className="icon-btn"
                onClick={() => sceneRef.current?.reset()}
                title={t('planet.reset')}
              >
                <IconReset />
              </button>
              {planet?.visibility === 'public' && (
                <button
                  className="icon-btn"
                  onClick={() => setCommentsOpen((v) => !v)}
                  title={t('planet.comments')}
                >
                  <svg viewBox="0 0 24 24" width={18} height={18} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
                    <path d="M20 12c0 4-3.6 7-8 7-1 0-2-.15-2.9-.45L4 20l1.2-3.3C4.1 15.5 3 14 3 12c0-4 3.6-7 8-7s9 3 9 7z" />
                  </svg>
                </button>
              )}
              <button
                className="icon-btn"
                onClick={toggleFullscreen}
                title={isFullscreen ? t('planet.exitFullscreen') : t('planet.fullscreen')}
              >
                {isFullscreen ? <IconMinimize /> : <IconMaximize />}
              </button>
              <button className="btn btn-ghost" onClick={() => setShareOpen(true)}>
                <IconShare />
                {t('planet.share')}
              </button>
              <button
                className="btn btn-ghost"
                onClick={() => {
                  requestCapture('planet-main');
                  pushToast(t('toast.screenshot'));
                }}
              >
                <IconDownload />
                {t('planet.download')}
              </button>
              {!shared && (
                <button
                  className="btn btn-primary"
                  onClick={() => navigate(`/studio?planet=${planet!.id}`)}
                >
                  <IconEdit />
                  {t('planet.edit')}
                </button>
              )}
              {shared && (
                <button className="btn btn-primary" onClick={importShared}>
                  <IconSparkles />
                  {t('share.import')}
                </button>
              )}
            </div>
          </div>
        </div>

        {commentsOpen && planet?.visibility === 'public' && (
          <div className="comments-drawer">
            <button
              className="icon-btn"
              style={{ position: 'absolute', top: 70, right: 18 }}
              onClick={() => setCommentsOpen(false)}
              aria-label={t('common.close')}
            >
              <IconX />
            </button>
            <CommentsPanel planetId={planet!.id} />
          </div>
        )}
      </div>


      {shareOpen && config && planet && (
        <ShareDialog
          planetId={planet.id}
          visibility={planet.visibility ?? 'private'}
          onVisibilityChange={(v) => {
            useStore.getState().savePlanet({ ...planet, visibility: v });
          }}
          planetName={planetName}
          catName={catName ?? 'Cat'}
          presetId={presetId}
          config={config}
          captureId="planet-main"
          onClose={() => setShareOpen(false)}
        />
      )}
    </main>
  );
}
