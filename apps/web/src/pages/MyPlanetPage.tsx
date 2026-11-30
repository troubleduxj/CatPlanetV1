import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { PlanetScene } from '../three/PlanetScene';
import { ShareDialog } from '../components/ShareDialog';
import { PostcardModal } from '../components/PostcardModal';
import { ModelTransferModal } from '../components/ModelTransferModal';
import { CommentsPanel } from '../components/CommentsPanel';
import { AuthGate, buildLoginPath, useIsLoggedIn } from '../components/AuthGate';
import { PlanetSoundscapeEngine } from '../lib/soundscape';
import { THEMES } from '../data/themes';
import { useI18n } from '../i18n';
import { useStore, useUIStore, uid } from '../store/useStore';
import { pushCat, pushPlanet } from '../api/sync';
import { decodeSharedPlanet, readSharedCode } from '../lib/share';
import {
  IconBox,
  IconDownload,
  IconEdit,
  IconEye,
  IconEyeOff,
  IconMaximize,
  IconMinimize,
  IconMinus,
  IconPaw,
  IconPlus,
  IconPostcard,
  IconReset,
  IconRotate,
  IconShare,
  IconSparkles,
  IconVolume,
  IconVolumeOff,
  IconX,
} from '../components/ui/Icons';
import type { PlanetSceneHandle } from '../three/PlanetScene';
import type { CameraPresetId, CatBehaviorMode, CatTypeId, PlanetViewMode, TranslationKey } from '../types';

export function MyPlanetPage() {
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const isLoggedIn = useIsLoggedIn();

  const cats = useStore((s) => s.cats);
  const planets = useStore((s) => s.planets);
  const userName = useStore((s) => s.userName);
  const addCat = useStore((s) => s.addCat);
  const savePlanet = useStore((s) => s.savePlanet);
  const pushToast = useUIStore((s) => s.pushToast);
  const requestCapture = useUIStore((s) => s.requestCapture);
  const [shareOpen, setShareOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [postcardSnapshot, setPostcardSnapshot] = useState<string | null>(null);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [autoRotate, setAutoRotate] = useState(true);
  const [viewMode, setViewMode] = useState<PlanetViewMode>('orbit');
  const [catBehaviorMode, setCatBehaviorMode] = useState<CatBehaviorMode>('roam');
  const [activeCamera, setActiveCamera] = useState<CameraPresetId>('overview');
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [hudVisible, setHudVisible] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const sceneRef = useRef<PlanetSceneHandle | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const soundEngineRef = useRef<PlanetSoundscapeEngine | null>(null);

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

  /* ---- procedural ambient soundscape lifecycle ---- */
  useEffect(() => {
    const engine = new PlanetSoundscapeEngine();
    soundEngineRef.current = engine;
    return () => {
      engine.dispose();
      soundEngineRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (config) soundEngineRef.current?.setTheme(config.theme);
  }, [config]);

  /* ---- fullscreen + Zen Mode ('H' key) ---- */
  useEffect(() => {
    const onChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key.toLowerCase() === 'h' &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLTextAreaElement)
      ) {
        setHudVisible((v) => !v);
      }
    };
    document.addEventListener('fullscreenchange', onChange);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const toggleSound = () => {
    const engine = soundEngineRef.current;
    if (!engine || !config) return;
    if (soundEnabled) {
      engine.stop();
      setSoundEnabled(false);
    } else {
      engine.start(config.theme);
      setSoundEnabled(true);
      pushToast(t('planet.soundActive'), 'info');
    }
  };

  const selectCameraPreset = (preset: CameraPresetId) => {
    setActiveCamera(preset);
    setAutoRotate(viewMode === 'orbit' && preset === 'overview');
    sceneRef.current?.setCameraPreset(preset);
  };

  const toggleViewMode = () => {
    const next: PlanetViewMode = viewMode === 'orbit' ? 'courtyard' : 'orbit';
    setViewMode(next);
    setActiveCamera('overview');
    if (next === 'courtyard') {
      setAutoRotate(false);
      pushToast(t('planet.landToast', { name: catName ?? planetName ?? 'Cat' }), 'info');
    } else {
      pushToast(t('planet.orbitToast'), 'info');
    }
  };

  const handleCatPet = () => {
    pushToast(t('planet.purrToast', { name: catName ?? 'Cat' }), 'info');
  };

  const openPostcard = async () => {
    const t0 = Date.now();
    const raw = await new Promise<string | null>((resolve) => {
      let done = false;
      const unsub = useUIStore.subscribe((s) => {
        if (s.lastCapture && s.lastCapture.time >= t0 && !done) {
          done = true;
          unsub();
          resolve(s.lastCapture.url);
        }
      });
      requestCapture('planet-main', 'raw');
      window.setTimeout(() => {
        if (!done) {
          done = true;
          unsub();
          resolve(null);
        }
      }, 1200);
    });
    if (raw) {
      setPostcardSnapshot(raw);
    } else {
      requestCapture('planet-main');
      pushToast(t('toast.screenshot'));
    }
  };

  const toggleFullscreen = () => {
    if (document.fullscreenElement) {
      document.exitFullscreen();
    } else {
      stageRef.current?.requestFullscreen?.();
    }
  };

  const importShared = async () => {
    if (!shared) return;
    if (!isLoggedIn) {
      pushToast(t('auth.toast.loginToCreate'), 'info');
      navigate(buildLoginPath(`/planet?shared=${encodeURIComponent(sharedCode ?? '')}`));
      return;
    }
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

  if (!shared && !isLoggedIn) {
    return (
      <AuthGate
        titleKey="auth.gate.collectionTitle"
        descKey="auth.gate.collectionDesc"
      />
    );
  }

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
          config={config}
          presetId={presetId}
          furColor={cat?.furColor}
          catMorph={cat?.morph}
          catName={catName}
          catPersonality={cat?.personality}
          autoRotate={autoRotate}
          viewMode={viewMode}
          catBehaviorMode={catBehaviorMode}
          captureId="planet-main"
          onControls={(h) => (sceneRef.current = h)}
          onCatClick={handleCatPet}
        />

        {hudVisible ? (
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
              <button
                className={`mode-pill ${viewMode === 'orbit' ? 'mode-pill-accent' : ''}`}
                onClick={toggleViewMode}
              >
                <IconSparkles width={15} height={15} />
                {viewMode === 'orbit' ? t('planet.mode.land') : t('planet.mode.orbit')}
              </button>
              {viewMode === 'courtyard' && (
                <div className="behavior-switch" role="group" aria-label="Cat behavior mode">
                  <button
                    className={catBehaviorMode === 'roam' ? 'active' : ''}
                    onClick={() => setCatBehaviorMode('roam')}
                  >
                    🐾 {t('planet.catMode.roam')}
                  </button>
                  <button
                    className={catBehaviorMode === 'stay' ? 'active' : ''}
                    onClick={() => setCatBehaviorMode('stay')}
                  >
                    💛 {t('planet.catMode.stay')}
                  </button>
                </div>
              )}
              <div className="segmented" style={{ width: 'auto' }}>
                {(['overview', 'cat', 'building', ...(config.decorations.includes('pond') && theme.water ? ['pond'] : [])] as CameraPresetId[]).map(
                  (preset) => (
                    <button
                      key={preset}
                      className={activeCamera === preset ? 'active' : ''}
                      onClick={() => selectCameraPreset(preset)}
                    >
                      {t(`planet.cam.${preset}` as TranslationKey)}
                    </button>
                  ),
                )}
              </div>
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
                className={`icon-btn ${soundEnabled ? 'active' : ''}`}
                onClick={toggleSound}
                title={soundEnabled ? t('planet.soundOn') : t('planet.soundOff')}
              >
                {soundEnabled ? <IconVolume /> : <IconVolumeOff />}
              </button>
              <button
                className="icon-btn"
                onClick={() => setHudVisible(false)}
                title={t('planet.zenHide')}
              >
                <IconEyeOff />
              </button>
              <button
                className="icon-btn"
                onClick={toggleFullscreen}
                title={isFullscreen ? t('planet.exitFullscreen') : t('planet.fullscreen')}
              >
                {isFullscreen ? <IconMinimize /> : <IconMaximize />}
              </button>
              <button className="btn btn-ghost" onClick={openPostcard}>
                <IconPostcard />
                {t('planet.postcard')}
              </button>
              <button className="btn btn-ghost" onClick={() => setTransferOpen(true)}>
                <IconBox />
                {t('planet.export3d')}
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
        ) : (
          <div style={{ position: 'absolute', bottom: 24, right: 24, zIndex: 20 }}>
            <button
              className="btn btn-ghost"
              onClick={() => setHudVisible(true)}
              title={t('planet.zenShow')}
            >
              <IconEye />
              {t('planet.zenShow')}
            </button>
          </div>
        )}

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


      {postcardSnapshot && config && planetName && (
        <PostcardModal
          subject={{
            planetName,
            catName: catName ?? 'Cat',
            themeLabel: t(`theme.${config.theme}` as never),
            creatorName: shared?.creator || userName || 'Cat Planet',
            createdDateLabel: planet
              ? new Date(planet.createdAt).toLocaleDateString(lang === 'zh' ? 'zh-CN' : 'en-US', {
                  year: 'numeric',
                  month: 'short',
                  day: 'numeric',
                })
              : '',
            catPhoto: cat?.photo,
          }}
          snapshotDataUrl={postcardSnapshot}
          defaultMessage={cat?.description}
          onDownloadRaw={() => {
            requestCapture('planet-main');
            pushToast(t('toast.screenshot'));
          }}
          onClose={() => setPostcardSnapshot(null)}
        />
      )}

      {transferOpen && config && planetName && (
        <ModelTransferModal
          planetName={planetName}
          config={config}
          cat={cat}
          creator={shared?.creator || userName || undefined}
          onExportGlb={async () => {
            await sceneRef.current?.exportGlb(planetName);
            pushToast(t('transfer.glbSaved'));
          }}
          onImport={(res) => {
            const now = Date.now();
            const newCatId = uid();
            const importedCat = {
              id: newCatId,
              type: res.cat.type,
              name: res.cat.name,
              breed: res.cat.breed,
              gender: res.cat.gender,
              birthday: res.cat.birthday,
              personality: res.cat.personality ?? [],
              furColor: res.cat.furColor,
              description: res.cat.description,
              presetId: res.cat.presetId,
              morph: res.cat.morph,
              createdAt: now,
            };
            addCat(importedCat);
            pushCat(importedCat).catch(() => undefined);

            if (res.kind === 'planet') {
              const importedPlanet = {
                id: uid(),
                name: res.planetName,
                catId: newCatId,
                config: res.config,
                visibility: 'private' as const,
                origin: 'imported' as const,
                creator: res.creator,
                createdAt: now,
                updatedAt: now,
              };
              savePlanet(importedPlanet);
              pushPlanet(importedPlanet).catch(() => undefined);
              pushToast(t('transfer.importedPlanet'));
              navigate(`/planet?id=${importedPlanet.id}`);
            } else {
              pushToast(t('transfer.importedCat'));
              navigate(`/studio?cat=${newCatId}`);
            }
          }}
          onClose={() => setTransferOpen(false)}
        />
      )}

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
