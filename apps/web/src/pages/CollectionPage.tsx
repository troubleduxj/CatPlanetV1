import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CatAvatar } from '../components/CatAvatar';
import { AuthGate, useIsLoggedIn } from '../components/AuthGate';
import { PlanetThumb } from '../components/PlanetCard';
import { PlanetDetailModal, type DetailPayload } from '../components/PlanetDetailModal';
import { THEMES } from '../data/themes';
import { useI18n } from '../i18n';
import { useStore } from '../store/useStore';
import { removeCatFromServer, removePlanetFromServer } from '../api/sync';
import { Modal } from '../components/ui/Modal';
import {
  IconEdit,
  IconPaw,
  IconPlus,
  IconSparkles,
  IconTrash,
} from '../components/ui/Icons';
import type { TranslationKey } from '../types';

export function CollectionPage() {
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const isLoggedIn = useIsLoggedIn();
  const cats = useStore((s) => s.cats);
  const planets = useStore((s) => s.planets);
  const deleteCat = useStore((s) => s.deleteCat);
  const [detail, setDetail] = useState<DetailPayload | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [confirmPlanetDelete, setConfirmPlanetDelete] = useState<string | null>(null);
  const deletePlanet = useStore((s) => s.deletePlanet);

  if (!isLoggedIn) {
    return (
      <AuthGate
        titleKey="auth.gate.collectionTitle"
        descKey="auth.gate.collectionDesc"
      />
    );
  }

  const targetCat = cats.find((c) => c.id === confirmDelete);
  const targetPlanet = planets.find((p) => p.id === confirmPlanetDelete);

  const openPlanet = (planetId: string) => {
    const p = planets.find((x) => x.id === planetId);
    if (!p) return;
    const c = cats.find((x) => x.id === p.catId);
    setDetail({
      id: p.id,
      planetName: p.name,
      catName: c?.name ?? 'Cat',
      config: p.config,
      presetId: c?.presetId ?? 'orange-tabby',
      likes: 0,
    });
  };

  const startNewPlanet = () => {
    if (cats.length > 0) {
      navigate(`/studio?cat=${cats[0].id}`);
    } else {
      navigate('/create');
    }
  };

  if (cats.length === 0 && planets.length === 0) {
    return (
      <main className="page page-pad">
        <div className="container">
          <div className="empty-state" style={{ paddingTop: 40 }}>
            <div className="glyph">
              <IconPaw width={40} height={40} />
            </div>
            <h2 className="display">{t('collection.empty.title')}</h2>
            <p>{t('collection.empty.desc')}</p>
            <button className="btn btn-primary btn-lg" onClick={() => navigate('/create')}>
              <IconSparkles />
              {t('collection.empty.cta')}
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="page page-pad">
      <div className="container" style={{ paddingBottom: 80 }}>
        <div className="section-head">
          <div>
            <div className="kicker">{t('nav.collection')}</div>
            <h1 className="display" style={{ marginTop: 14, marginBottom: 10 }}>
              {t('collection.title')}
            </h1>
            <p className="subtitle">{t('collection.subtitle')}</p>
          </div>
          <div className="row">
            <button className="btn btn-ghost" onClick={() => navigate('/create')}>
              <IconPlus />
              {t('collection.newCat')}
            </button>
            <button className="btn btn-primary" onClick={startNewPlanet}>
              <IconSparkles />
              {t('collection.newPlanet')}
            </button>
          </div>
        </div>

        {/* cats */}
        <section className="collection-section">
          <h2 className="display" style={{ fontSize: 22, marginBottom: 16 }}>
            {t('collection.cats')}
          </h2>
          <div className="cat-row">
            {cats.map((c) => (
              <div key={c.id} className="cat-card">
                <CatAvatar presetId={c.presetId} size={52} />
                <div className="cat-card-info">
                  <b>{c.name}</b>
                  <span>
                    {t(`create.type.${c.type}.title` as TranslationKey)}
                    {c.breed ? ` · ${c.breed}` : ''}
                    {c.birthday
                      ? ` · ${t('collection.born')} ${new Date(c.birthday).toLocaleDateString(
                          lang === 'zh' ? 'zh-CN' : 'en-US',
                          { year: 'numeric', month: 'short' },
                        )}`
                      : ''}
                  </span>
                </div>
                <div className="cat-card-actions">
                  <button
                    className="mini-icon-btn"
                    onClick={() => navigate(`/studio?cat=${c.id}`)}
                    title={t('collection.newPlanet')}
                  >
                    <IconSparkles />
                  </button>
                  <button
                    className="mini-icon-btn danger"
                    onClick={() => setConfirmDelete(c.id)}
                    title={t('common.delete')}
                  >
                    <IconTrash />
                  </button>
                </div>
              </div>
            ))}
            <button className="add-card" onClick={() => navigate('/create')}>
              <IconPlus />
              {t('collection.newCat')}
            </button>
          </div>
        </section>

        {/* planets */}
        <section className="collection-section">
          <h2 className="display" style={{ fontSize: 22, marginBottom: 16 }}>
            {t('collection.planets')}
          </h2>
          {planets.length === 0 ? (
            <p className="muted">{t('collection.noPlanets')}</p>
          ) : (
            <div className="card-grid">
              {planets.map((p) => {
                const c = cats.find((x) => x.id === p.catId);
                const theme = THEMES[p.config.theme];
                return (
                  <div key={p.id} style={{ position: 'relative' }}>
                    <button
                      className="planet-card"
                      onClick={() => openPlanet(p.id)}
                      aria-label={p.name}
                    >
                      <div className="planet-card-thumb">
                        <div className="stars" />
                        <PlanetThumb
                          config={p.config}
                          presetId={c?.presetId ?? 'orange-tabby'}
                          thumbUrl={p.thumbnail}
                        />
                        {p.visibility && p.visibility !== 'public' && (
                          <span className="visibility-badge">
                            {t(p.visibility === 'private' ? 'share.vis.private' : 'share.vis.link')}
                          </span>
                        )}
                      </div>
                      <div className="planet-card-body">
                        <div className="planet-card-title">
                          <span>{p.name}</span>
                        </div>
                        <div className="planet-card-meta">
                          <span className="theme-dot" style={{ background: theme.thumb.base }} />
                          <span>{t(`theme.${p.config.theme}` as TranslationKey)}</span>
                          <span className="sep">·</span>
                          <span>{c?.name ?? '—'}</span>
                        </div>
                      </div>
                    </button>
                    <div
                      className="row"
                      style={{ position: 'absolute', top: 10, right: 10, gap: 6 }}
                    >
                      <button
                        className="icon-btn"
                        style={{ width: 34, height: 34 }}
                        onClick={() => navigate(`/planet?id=${p.id}`)}
                        title={t('collection.visit')}
                      >
                        <IconPaw width={15} height={15} />
                      </button>
                      <button
                        className="icon-btn"
                        style={{ width: 34, height: 34 }}
                        onClick={() => navigate(`/studio?planet=${p.id}`)}
                        title={t('common.edit')}
                      >
                        <IconEdit width={15} height={15} />
                      </button>
                      <button
                        className="icon-btn"
                        style={{ width: 34, height: 34 }}
                        onClick={() => setConfirmPlanetDelete(p.id)}
                        title={t('common.delete')}
                      >
                        <IconTrash width={15} height={15} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* planet detail (live 3D) */}
      {detail && (
        <PlanetDetailModal data={detail} onClose={() => setDetail(null)} />
      )}

      {/* delete cat confirm */}
      {targetCat && (
        <Modal onClose={() => setConfirmDelete(null)} small title={t('collection.deleteCatTitle', { name: targetCat.name })}>
          <div className="modal-body stack">
            <p className="muted">{t('collection.deleteCatDesc')}</p>
            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <button className="btn btn-ghost" onClick={() => setConfirmDelete(null)}>
                {t('common.cancel')}
              </button>
              <button
                className="btn btn-danger"
                onClick={() => {
                  deleteCat(targetCat.id);
                  removeCatFromServer(targetCat.id).catch(() => undefined);
                  setConfirmDelete(null);
                }}
              >
                <IconTrash />
                {t('common.delete')}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* delete planet confirm */}
      {targetPlanet && (
        <Modal
          onClose={() => setConfirmPlanetDelete(null)}
          small
          title={t('collection.deletePlanetTitle', { name: targetPlanet.name })}
        >
          <div className="modal-body stack">
            <p className="muted">{t('collection.deletePlanetDesc')}</p>
            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <button className="btn btn-ghost" onClick={() => setConfirmPlanetDelete(null)}>
                {t('common.cancel')}
              </button>
              <button
                className="btn btn-danger"
                onClick={() => {
                  deletePlanet(targetPlanet.id);
                  removePlanetFromServer(targetPlanet.id).catch(() => undefined);
                  setConfirmPlanetDelete(null);
                }}
              >
                <IconTrash />
                {t('common.delete')}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </main>
  );
}
