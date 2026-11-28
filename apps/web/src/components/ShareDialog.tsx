import { useState } from 'react';
import { Modal } from './ui/Modal';
import { useI18n } from '../i18n';
import { useStore, useUIStore } from '../store/useStore';
import { buildShareUrl } from '../lib/share';
import { setPlanetVisibility } from '../api/sync';
import type { Visibility } from '../types';
import { IconCamera, IconDownload, IconLink, IconShare } from './ui/Icons';
import type { PlanetConfig, PresetId } from '../types';

/**
 * Share dialog — builds a real shareable URL that encodes the planet,
 * offers copy-to-clipboard, native share and screenshot download.
 */
export function ShareDialog({
  planetId,
  visibility = 'private',
  onVisibilityChange,
  planetName,
  catName,
  presetId,
  config,
  captureId = 'main',
  onClose,
}: {
  planetId?: string;
  visibility?: Visibility;
  onVisibilityChange?: (v: Visibility) => void;
  planetName: string;
  catName: string;
  presetId: PresetId;
  config: PlanetConfig;
  captureId?: string;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const pushToast = useUIStore((s) => s.pushToast);
  const requestCapture = useUIStore((s) => s.requestCapture);
  const userName = useStore((s) => s.userName);
  const [vis, setVis] = useState<Visibility>(visibility);
  const [copied, setCopied] = useState(false);

  const shareable = vis === 'link' || vis === 'public';
  const url = shareable
    ? buildShareUrl(planetName, catName, presetId, config, userName || undefined)
    : '';

  const changeVisibility = (v: Visibility) => {
    setVis(v);
    if (planetId) {
      setPlanetVisibility(planetId, v).catch(() => pushToast(`@toast.syncFailed`));
      onVisibilityChange?.(v);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // clipboard API may be unavailable; fall back
      const ta = document.createElement('textarea');
      ta.value = url;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    setCopied(true);
    pushToast(`@toast.linkCopied`);
    setTimeout(() => setCopied(false), 2200);
  };

  const nativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: `${planetName} · Cat Planet`, text: t('share.desc', { name: catName }), url });
      } catch {
        /* user cancelled */
      }
    }
  };

  return (
    <Modal onClose={onClose} small title={t('share.title')}>
      <div className="modal-body stack">
        <p className="muted" style={{ marginTop: -6 }}>
          {t('share.desc', { name: catName })}
        </p>

        <label className="field-label">{t('share.visibility')}</label>
        <div className="segmented">
          {(['private', 'link', 'public'] as Visibility[]).map((v) => (
            <button key={v} className={vis === v ? 'active' : ''} onClick={() => changeVisibility(v)}>
              {t(`share.vis.${v}`)}
            </button>
          ))}
        </div>
        <p className="faint small" style={{ marginTop: -6 }}>{t(`share.vis.${vis}Desc`)}</p>

        <label className="field-label">{t('share.link')}</label>
        {shareable ? (
          <div className="row" style={{ gap: 8 }}>
            <input className="input flex-1" readOnly value={url} onFocus={(e) => e.currentTarget.select()} />
            <button className={`btn ${copied ? 'btn-primary' : 'btn-ghost'}`} onClick={copy}>
              <IconLink />
              {copied ? t('share.copied') : t('share.copy')}
            </button>
          </div>
        ) : (
          <p className="muted small">{t('share.privateHint')}</p>
        )}

        <div className="row mt-1" style={{ gap: 10, flexWrap: 'wrap' }}>
          <button
            className="btn btn-ghost"
            onClick={() => {
              requestCapture(captureId);
              pushToast(`@toast.screenshot`);
            }}
          >
            <IconDownload />
            {t('share.download')}
          </button>
          {typeof navigator.share !== 'undefined' && (
            <button className="btn btn-ghost" onClick={nativeShare}>
              <IconShare />
              {t('share.native')}
            </button>
          )}
        </div>

        <div className="faint small row" style={{ gap: 6 }}>
          <IconCamera width={14} height={14} />
          {t('landing.hero.hint')}
        </div>
      </div>
    </Modal>
  );
}
