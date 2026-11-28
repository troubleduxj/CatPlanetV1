import { useState } from 'react';
import { Modal } from './ui/Modal';
import { useI18n } from '../i18n';
import { useStore, useUIStore } from '../store/useStore';
import { buildShareUrl } from '../lib/share';
import { IconCamera, IconDownload, IconLink, IconShare } from './ui/Icons';
import type { PlanetConfig, PresetId } from '../types';

/**
 * Share dialog — builds a real shareable URL that encodes the planet,
 * offers copy-to-clipboard, native share and screenshot download.
 */
export function ShareDialog({
  planetName,
  catName,
  presetId,
  config,
  captureId = 'main',
  onClose,
}: {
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
  const [copied, setCopied] = useState(false);

  const url = buildShareUrl(planetName, catName, presetId, config, userName || undefined);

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

        <label className="field-label">{t('share.link')}</label>
        <div className="row" style={{ gap: 8 }}>
          <input className="input flex-1" readOnly value={url} onFocus={(e) => e.currentTarget.select()} />
          <button className={`btn ${copied ? 'btn-primary' : 'btn-ghost'}`} onClick={copy}>
            <IconLink />
            {copied ? t('share.copied') : t('share.copy')}
          </button>
        </div>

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
