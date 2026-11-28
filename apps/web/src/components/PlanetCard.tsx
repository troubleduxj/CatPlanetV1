import { useEffect, useRef } from 'react';
import { paintPlanetThumb } from '../lib/thumbnail';
import { THEMES } from '../data/themes';
import { useI18n } from '../i18n';
import { useStore } from '../store/useStore';
import { IconHeart } from './ui/Icons';
import type { PlanetConfig, PresetId } from '../types';

export interface PlanetCardData {
  id: string;
  planetName: string;
  catName: string;
  creator?: string;
  config: PlanetConfig;
  presetId: PresetId;
  likes: number;
  liked?: boolean;
  /** shown as a small corner badge when set */
  origin?: 'own' | 'imported';
}

export function PlanetThumb({
  config,
  presetId,
  thumbUrl,
}: {
  config: PlanetConfig;
  presetId: PresetId;
  thumbUrl?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (thumbUrl) return;
    const canvas = ref.current;
    if (!canvas) return;
    const paint = () => {
      if (canvas.clientWidth > 0) paintPlanetThumb(canvas, config, presetId);
    };
    // wait for layout
    const raf = requestAnimationFrame(paint);
    const ro = new ResizeObserver(() => paint());
    ro.observe(canvas);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [config, presetId, thumbUrl]);

  if (thumbUrl) {
    return <img src={thumbUrl} alt="" className="planet-card-real" loading="lazy" />;
  }
  return <canvas ref={ref} />;
}

export function PlanetCard({
  data,
  onOpen,
  onLike,
  thumbUrl,
}: {
  data: PlanetCardData;
  onOpen: (d: PlanetCardData) => void;
  onLike?: (id: string, liked: boolean) => void;
  thumbUrl?: string;
}) {
  const { t } = useI18n();
  const theme = THEMES[data.config.theme];

  return (
    <button
      className="planet-card"
      onClick={() => onOpen(data)}
      aria-label={data.planetName}
    >
      <div className="planet-card-thumb">
        <div className="stars" />
        {thumbUrl ? (
          <img src={thumbUrl} alt="" className="planet-card-real" loading="lazy" />
        ) : (
          <PlanetThumb config={data.config} presetId={data.presetId} />
        )}
        {data.origin && (
          <span className={`planet-card-badge ${data.origin}`}>
            {t(data.origin === 'own' ? 'explore.badge.own' : 'explore.badge.imported')}
          </span>
        )}
      </div>
      <div className="planet-card-body">
        <div className="planet-card-title">
          <span>{data.planetName}</span>
          {onLike && (
            <span
              className={`like-chip ${data.liked ? 'liked' : ''}`}
              role="button"
              onClick={(e) => {
                e.stopPropagation();
                onLike(data.id, !data.liked);
              }}
            >
              <IconHeart fill={data.liked ? 'currentColor' : 'none'} />
              {data.likes.toLocaleString()}
            </span>
          )}
        </div>
        <div className="planet-card-meta">
          <span className="theme-dot" style={{ background: theme.thumb.base }} />
          <span>{t(`theme.${data.config.theme}` as never)}</span>
          <span className="sep">·</span>
          <span>{data.catName}</span>
          {data.creator && (
            <>
              <span className="sep">·</span>
              <span>
                {t('explore.by')} {data.creator}
              </span>
            </>
          )}
        </div>
      </div>
    </button>
  );
}
