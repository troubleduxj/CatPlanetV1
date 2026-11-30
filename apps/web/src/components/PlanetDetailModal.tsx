import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Modal } from './ui/Modal';
import { PlanetScene } from '../three/PlanetScene';
import { CatAvatar } from './CatAvatar';
import { buildLoginPath, useIsLoggedIn } from './AuthGate';
import { THEMES } from '../data/themes';
import { useI18n } from '../i18n';
import { CommentsPanel } from './CommentsPanel';
import { IconHeart, IconSparkles } from './ui/Icons';
import type { CatBehaviorMode, PlanetConfig, PlanetViewMode, PresetId } from '../types';

export interface DetailPayload {
  id: string;
  planetName: string;
  catName: string;
  creator?: string;
  config: PlanetConfig;
  presetId: PresetId;
  likes: number;
  liked?: boolean;
  origin?: 'own' | 'imported';
}

/**
 * Interactive detail view: a live 3D planet you can orbit,
 * with facts and actions on the side.
 */
export function PlanetDetailModal({
  data,
  onClose,
  onLike,
  shared: _shared = false,
}: {
  data: DetailPayload;
  onClose: () => void;
  onLike?: (id: string, liked: boolean) => Promise<unknown> | void;
  shared?: boolean;
}) {
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const location = useLocation();
  const isLoggedIn = useIsLoggedIn();
  const [isLiked, setIsLiked] = useState(data.liked ?? false);
  const [likeCount, setLikeCount] = useState(data.likes);
  const [rotate, setRotate] = useState(true);
  const [viewMode, setViewMode] = useState<PlanetViewMode>('orbit');
  const [catBehaviorMode, setCatBehaviorMode] = useState<CatBehaviorMode>('roam');

  const theme = THEMES[data.config.theme];
  const isSample = data.id.startsWith('sp-');

  return (
    <Modal onClose={onClose}>
      <div className="modal-head">
        <h3>{data.planetName}</h3>
        <button className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
          ✕
        </button>
      </div>
      <div className="modal-body">
        <div className="modal-detail-grid">
          <div className="modal-canvas-box">
            <PlanetScene
              config={data.config}
              presetId={data.presetId}
              catName={data.catName}
              autoRotate={rotate}
              viewMode={viewMode}
              catBehaviorMode={catBehaviorMode}
              captureId={`detail-${data.id}`}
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
                className={`icon-btn ${rotate ? 'active' : ''}`}
                onClick={() => setRotate((v) => !v)}
                title={t('studio.camera.rotate')}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" width={18} height={18}>
                  <path d="M20 12a8 8 0 1 1-2.3-5.6" />
                  <path d="M20 3.5V7h-3.5" />
                </svg>
              </button>
            </div>
          </div>

          <div className="stack">
            {data.creator && (
              <div className="row">
                <CatAvatar presetId={data.presetId} size={44} />
                <div>
                  <div style={{ fontWeight: 560 }}>{data.catName}</div>
                  <div className="faint small">
                    {t('explore.by')} {data.creator}
                  </div>
                </div>
              </div>
            )}

            <div className="detail-facts">
              <div className="fact-row">
                <span className="fk">{t('explore.theme')}</span>
                <span className="fv">
                  <span className="theme-dot" style={{ background: theme.thumb.base }} />
                  {t(`theme.${data.config.theme}` as never)}
                </span>
              </div>
              <div className="fact-row">
                <span className="fk">{t('explore.resident')}</span>
                <span className="fv">{data.catName}</span>
              </div>
              <div className="fact-row">
                <span className="fk">{t('studio.section.light')}</span>
                <span className="fv">{t(`studio.tod.${data.config.timeOfDay}` as never)}</span>
              </div>
              {data.creator && (
                <div className="fact-row">
                  <span className="fk">{t('explore.like')}</span>
                  <span className="fv">
                    {likeCount.toLocaleString(lang === 'zh' ? 'zh-CN' : 'en-US')}
                  </span>
                </div>
              )}
            </div>

            {!data.origin && !isSample && <CommentsPanel planetId={data.id} compact />}

            <div className="stack mt-1" style={{ gap: 10 }}>
              {data.creator && onLike && (
                isLoggedIn ? (
                  <button
                    className={`btn ${isLiked ? 'btn-primary' : 'btn-ghost'} w-full`}
                    onClick={() => {
                      const next = !isLiked;
                      setIsLiked(next);
                      setLikeCount((n) => Math.max(0, n + (next ? 1 : -1)));
                      Promise.resolve(onLike(data.id, next)).catch(() => {
                        setIsLiked(!next);
                        setLikeCount((n) => Math.max(0, n + (next ? -1 : 1)));
                      });
                    }}
                  >
                    <IconHeart fill={isLiked ? 'currentColor' : 'none'} />
                    {t('explore.like')}
                  </button>
                ) : (
                  <button
                    className="btn btn-ghost w-full"
                    onClick={() => {
                      onClose();
                      navigate(buildLoginPath(`${location.pathname}${location.search}`));
                    }}
                  >
                    <IconHeart fill="none" />
                    {t('auth.cta.loginToBless')}
                  </button>
                )
              )}
              <button
                className="btn btn-ghost w-full"
                onClick={() => {
                  navigate(
                    `/studio?from=${encodeURIComponent(
                      JSON.stringify({ theme: data.config.theme, building: data.config.building }),
                    )}`,
                  );
                }}
              >
                {t('explore.detail.cta')}
              </button>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}
