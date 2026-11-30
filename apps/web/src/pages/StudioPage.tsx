import { useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { PlanetScene } from '../three/PlanetScene';
import { THEMES, TIME_OF_DAY } from '../data/themes';
import { CatAvatar } from '../components/CatAvatar';
import { AuthGate, useIsLoggedIn } from '../components/AuthGate';
import { useI18n } from '../i18n';
import { useStore, useUIStore, newPlanetConfig, uid } from '../store/useStore';
import { pushPlanet } from '../api/sync';
import { IconPaw, IconReset, IconRotate, IconSparkles, IconPlus, IconMinus } from '../components/ui/Icons';
import type { PlanetSceneHandle } from '../three/PlanetScene';
import type {
  BuildingId,
  CatBehaviorMode,
  CatPlanet,
  DecorationId,
  LightingMood,
  PlanetConfig,
  PlanetViewMode,
  ThemeId,
  TimeOfDay,
  TranslationKey,
  Visibility,
} from '../types';

const THEME_IDS: ThemeId[] = ['forest', 'ocean', 'sakura', 'snow', 'galaxy', 'dream'];
const TODS: TimeOfDay[] = ['dawn', 'day', 'dusk', 'night'];
const MOODS: LightingMood[] = ['warm-golden', 'soft-moonlight', 'rose-twilight', 'crisp-aurora'];
const BUILDINGS: BuildingId[] = ['none', 'cottage', 'cabin', 'lighthouse', 'torii', 'observatory', 'mushroom'];
const DECORS: DecorationId[] = [
  'trees',
  'flowers',
  'grass',
  'pond',
  'catcorner',
  'butterflies',
  'lanterns',
  'mushrooms',
  'rocks',
  'clouds',
];

export function StudioPage() {
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const isLoggedIn = useIsLoggedIn();

  const cats = useStore((s) => s.cats);
  const planets = useStore((s) => s.planets);
  const savePlanet = useStore((s) => s.savePlanet);
  const requestCapture = useUIStore((s) => s.requestCapture);

  const editPlanetId = params.get('planet');
  const presetCatId = params.get('cat');
  const fromRaw = params.get('from');

  const editing = editPlanetId ? planets.find((p) => p.id === editPlanetId) : undefined;

  const [catId, setCatId] = useState<string | undefined>(
    editing?.catId ?? presetCatId ?? cats[0]?.id,
  );
  const cat = cats.find((c) => c.id === catId);

  const [name, setName] = useState(editing?.name ?? '');
  const [config, setConfig] = useState<PlanetConfig>(() => {
    if (editing) return editing.config;
    const base = newPlanetConfig('forest');
    if (fromRaw) {
      try {
        const from = JSON.parse(fromRaw) as { theme?: ThemeId; building?: BuildingId };
        if (from.theme && THEMES[from.theme]) {
          base.theme = from.theme;
          base.building = from.building ?? THEMES[from.theme].defaultBuilding;
          base.decorations = [...THEMES[from.theme].defaultDecorations];
        }
      } catch {
        /* ignore malformed preset */
      }
    }
    return base;
  });
  const [visibility, setVisibility] = useState<Visibility>(editing?.visibility ?? 'private');
  const [autoRotate, setAutoRotate] = useState(true);
  const [viewMode, setViewMode] = useState<PlanetViewMode>('orbit');
  const [catBehaviorMode, setCatBehaviorMode] = useState<CatBehaviorMode>('roam');
  const [envIntensity, setEnvIntensity] = useState(1);
  const resetRef = useRef<PlanetSceneHandle | null>(null);

  const theme = THEMES[config.theme];

  if (!isLoggedIn) {
    return <AuthGate />;
  }

  /* keep decorations/building curated when theme changes */
  const changeTheme = (id: ThemeId) => {
    if (id === config.theme) return;
    const th = THEMES[id];
    setConfig((c) => ({
      ...c,
      theme: id,
      building: th.defaultBuilding,
      decorations: [...th.defaultDecorations],
      terrainColor: undefined,
      seed: Math.floor(Math.random() * 1e9),
    }));
  };

  const toggleDecor = (id: DecorationId) => {
    setConfig((c) => ({
      ...c,
      decorations: c.decorations.includes(id)
        ? c.decorations.filter((x) => x !== id)
        : [...c.decorations, id],
    }));
  };

  const surprise = () => {
    const th = THEME_IDS[Math.floor(Math.random() * THEME_IDS.length)];
    const swatches = THEMES[th].terrainSwatches;
    const sw = swatches[Math.floor(Math.random() * swatches.length)];
    setConfig((c) => ({
      ...c,
      theme: th,
      seed: Math.floor(Math.random() * 1e9),
      terrainColor: sw.value,
      timeOfDay: TODS[Math.floor(Math.random() * TODS.length)],
      building: Math.random() > 0.2 ? THEMES[th].defaultBuilding : BUILDINGS[Math.floor(Math.random() * BUILDINGS.length)],
      decorations: [...THEMES[th].defaultDecorations],
    }));
  };

  const save = async (andVisit: boolean) => {
    if (!cat) return;
    const finalName =
      name.trim() ||
      (lang === 'zh' ? `${cat.name}的世界` : `${cat.name}'s World`);
    const now = Date.now();

    // capture a real 3D thumbnail from the live viewport before leaving
    const t0 = Date.now();
    const thumbnail = await new Promise<string | null>((resolve) => {
      let done = false;
      const unsub = useUIStore.subscribe((s) => {
        if (s.lastCapture && s.lastCapture.time >= t0 && !done) {
          done = true;
          unsub();
          resolve(s.lastCapture.url);
        }
      });
      requestCapture('studio', 'data');
      setTimeout(() => {
        if (!done) {
          done = true;
          unsub();
          resolve(null);
        }
      }, 900);
    });

    const planet: CatPlanet = {
      id: editing?.id ?? uid(),
      name: finalName,
      catId: cat.id,
      config,
      visibility,
      thumbnail: thumbnail ?? editing?.thumbnail,
      origin: editing?.origin ?? 'own',
      creator: editing?.creator,
      createdAt: editing?.createdAt ?? now,
      updatedAt: now,
    };
    savePlanet(planet);
    try {
      await pushPlanet(planet, thumbnail ?? undefined);
    } catch {
      useUIStore.getState().pushToast(`@toast.syncFailed`);
    }
    navigate(andVisit ? `/planet?id=${planet.id}` : '/collection');
  };

  const themeThumb = (id: ThemeId) => THEMES[id];

  if (cats.length === 0) {
    return (
      <main className="page page-pad">
        <div className="container">
          <div className="empty-state" style={{ paddingTop: 60 }}>
            <div className="glyph">
              <IconPaw width={40} height={40} />
            </div>
            <h2 className="display">{t('studio.needsCat.title')}</h2>
            <p>{t('studio.needsCat.desc')}</p>
            <button className="btn btn-primary btn-lg" onClick={() => navigate('/create')}>
              <IconSparkles />
              {t('studio.needsCat.create')}
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="page page-pad">
      <div className="container" style={{ paddingBottom: 40 }}>
        <div className="section-head" style={{ marginBottom: 26 }}>
          <div>
            <div className="kicker">{t('studio.title')}</div>
            <h1 className="display" style={{ marginTop: 12, fontSize: 'clamp(30px, 4vw, 44px)' }}>
              {t('studio.subtitle', { name: cat?.name ?? '…' })}
            </h1>
          </div>
          {editing && <span className="faint small">{t('planet.edit')} · {editing.name}</span>}
        </div>

        <div className="studio-layout">
          {/* ---------------- live viewport ---------------- */}
          <div className="studio-viewport">
            <PlanetScene
              config={config}
              presetId={cat?.presetId ?? 'orange-tabby'}
              furColor={cat?.furColor}
              catMorph={cat?.morph}
              catName={cat?.name}
              catPersonality={cat?.personality}
              autoRotate={autoRotate}
              envIntensity={envIntensity}
              viewMode={viewMode}
              catBehaviorMode={catBehaviorMode}
              captureId="studio"
              onControls={(h) => (resetRef.current = h)}
              onCatClick={() => {}}
            />
            <div className="viewport-mode-bar">
              <button
                className={`mode-pill ${viewMode === 'orbit' ? 'mode-pill-accent' : ''}`}
                onClick={() => setViewMode((m) => (m === 'orbit' ? 'courtyard' : 'orbit'))}
              >
                <IconSparkles width={14} height={14} />
                {viewMode === 'orbit' ? t('planet.mode.landShort') : t('planet.mode.orbitShort')}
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
            </div>
            <div className="viewport-hud">
              <button
                className={`icon-btn ${autoRotate ? 'active' : ''}`}
                onClick={() => setAutoRotate((v) => !v)}
                title={t('studio.camera.rotate')}
              >
                <IconRotate />
              </button>
              <button
                className="icon-btn"
                onClick={() => resetRef.current?.zoomBy(0.85)}
                title={t('studio.zoomIn')}
              >
                <IconPlus />
              </button>
              <button
                className="icon-btn"
                onClick={() => resetRef.current?.zoomBy(1.18)}
                title={t('studio.zoomOut')}
              >
                <IconMinus />
              </button>
              <button
                className="icon-btn"
                onClick={() => resetRef.current?.reset()}
                title={t('studio.camera.reset')}
              >
                <IconReset />
              </button>
            </div>
            <div className="viewport-hint">
              {viewMode === 'courtyard' ? t('planet.courtyardHint') : t('landing.hero.hint')}
            </div>
          </div>

          {/* ---------------- control panel ---------------- */}
          <aside className="studio-panel">
            {/* cat picker */}
            <div className="control-group">
              <span className="control-label">{t('studio.chooseCat')}</span>
              <div className="cat-pick">
                {cats.map((c) => (
                  <button
                    key={c.id}
                    className={`cat-pick-item ${catId === c.id ? 'selected' : ''}`}
                    onClick={() => setCatId(c.id)}
                  >
                    <CatAvatar presetId={c.presetId} size={34} ring={false} />
                    <span>{c.name}</span>
                  </button>
                ))}
                <button className="cat-pick-item" onClick={() => navigate('/create')}>
                  + <span>{t('collection.newCat')}</span>
                </button>
              </div>
            </div>

            {/* planet name */}
            <div className="control-group">
              <span className="control-label">{t('studio.planetName')}</span>
              <input
                className="input"
                value={name}
                placeholder={
                  cat
                    ? lang === 'zh'
                      ? `${cat.name}的世界`
                      : `${cat.name}'s World`
                    : t('studio.planetName.ph')
                }
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            {/* theme */}
            <div className="control-group">
              <span className="control-label">{t('studio.section.theme')}</span>
              <div className="theme-grid">
                {THEME_IDS.map((id) => {
                  const th = themeThumb(id);
                  const [deep, base, high] = th.terrain;
                  return (
                    <button
                      key={id}
                      className={`theme-card ${config.theme === id ? 'selected' : ''}`}
                      onClick={() => changeTheme(id)}
                    >
                      <span
                        className="tc-ball"
                        style={{
                          background: `radial-gradient(circle at 32% 28%, ${high}, ${base} 55%, ${deep})`,
                        }}
                      />
                      {t(`theme.${id}` as TranslationKey)}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* terrain color */}
            <div className="control-group">
              <span className="control-label">{t('studio.section.terrain')}</span>
              <div className="swatch-row">
                {theme.terrainSwatches.map((sw) => (
                  <button
                    key={sw.key}
                    className={`swatch ${
                      (sw.value ?? undefined) === (config.terrainColor ?? undefined) ? 'selected' : ''
                    }`}
                    style={{
                      background: sw.value ?? `radial-gradient(circle at 32% 28%, ${theme.terrain[2]}, ${theme.terrain[1]})`,
                    }}
                    title={t(sw.key as TranslationKey)}
                    onClick={() => setConfig((c) => ({ ...c, terrainColor: sw.value }))}
                  />
                ))}
              </div>
            </div>

            {/* time of day */}
            <div className="control-group">
              <span className="control-label">{t('studio.section.light')}</span>
              <div className="segmented">
                {TODS.map((id) => (
                  <button
                    key={id}
                    className={config.timeOfDay === id ? 'active' : ''}
                    onClick={() => setConfig((c) => ({ ...c, timeOfDay: id }))}
                  >
                    {t(`studio.tod.${id}` as TranslationKey)}
                  </button>
                ))}
              </div>
              <div className="slider-row mt-1">
                <span className="faint small" style={{ whiteSpace: 'nowrap' }}>
                  {t('studio.light.env')}
                </span>
                <input
                  type="range"
                  min={0.4}
                  max={1.6}
                  step={0.05}
                  value={envIntensity}
                  onChange={(e) => setEnvIntensity(Number(e.target.value))}
                />
              </div>
              <span className="control-label mt-1">{t('studio.mood.label')}</span>
              <div className="segmented">
                {MOODS.map((m) => (
                  <button
                    key={m}
                    className={(config.mood ?? 'warm-golden') === m ? 'active' : ''}
                    onClick={() => setConfig((c) => ({ ...c, mood: m }))}
                  >
                    {t(`studio.mood.${m}` as TranslationKey)}
                  </button>
                ))}
              </div>
            </div>

            {/* building */}
            <div className="control-group">
              <span className="control-label">{t('studio.section.building')}</span>
              <div className="chip-row">
                {BUILDINGS.map((b) => (
                  <button
                    key={b}
                    className={`chip ${config.building === b ? 'selected' : ''}`}
                    onClick={() => setConfig((c) => ({ ...c, building: b }))}
                  >
                    {t(`studio.building.${b}` as TranslationKey)}
                  </button>
                ))}
              </div>
            </div>

            {/* decorations */}
            <div className="control-group">
              <span className="control-label">{t('studio.section.decor')}</span>
              <div className="decor-grid">
                {DECORS.map((d) => (
                  <button
                    key={d}
                    className={`decor-pill ${config.decorations.includes(d) ? 'selected' : ''}`}
                    onClick={() => toggleDecor(d)}
                  >
                    <span className="dp-dot" />
                    {t(`studio.decor.${d}` as TranslationKey)}
                  </button>
                ))}
              </div>
            </div>

            {/* visibility */}
            <div className="control-group">
              <span className="control-label">{t('share.visibility')}</span>
              <div className="segmented">
                {(['private', 'link', 'public'] as Visibility[]).map((v) => (
                  <button
                    key={v}
                    className={visibility === v ? 'active' : ''}
                    onClick={() => setVisibility(v)}
                  >
                    {t(`share.vis.${v}`)}
                  </button>
                ))}
              </div>
              <span className="faint small">{t(`share.vis.${visibility}Desc`)}</span>
            </div>

            {/* camera */}
            <div className="control-group">
              <span className="control-label">{t('studio.section.camera')}</span>
              <div className="toggle-row">
                {t('studio.camera.rotate')}
                <button
                  className={`toggle ${autoRotate ? 'on' : ''}`}
                  onClick={() => setAutoRotate((v) => !v)}
                  aria-label={t('studio.camera.rotate')}
                />
              </div>
            </div>

            {/* actions */}
            <div className="studio-actions">
              <button className="btn btn-ghost" onClick={surprise}>
                <IconSparkles />
                {t('studio.random')}
              </button>
              <button className="btn btn-ghost" onClick={() => save(false)} disabled={!cat}>
                {t('studio.save')}
              </button>
              <button className="btn btn-primary btn-lg" onClick={() => save(true)} disabled={!cat}>
                <IconPaw />
                {t('studio.enter')}
              </button>
            </div>
          </aside>
        </div>
      </div>
    </main>
  );
}

// referenced to keep TIME_OF_DAY tree-shaken only where used
void TIME_OF_DAY;
