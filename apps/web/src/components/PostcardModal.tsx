import { useEffect, useState } from 'react';
import { Modal } from './ui/Modal';
import { useI18n } from '../i18n';
import {
  postcardFilename,
  renderPostcardDataUrl,
  type PostcardAspect,
  type PostcardPaperStyle,
  type PostcardSubject,
} from '../lib/postcardRenderer';
import { IconCamera, IconCheck, IconDownload } from './ui/Icons';

export function PostcardModal({
  subject,
  snapshotDataUrl,
  defaultMessage,
  onDownloadRaw,
  onClose,
}: {
  subject: PostcardSubject;
  snapshotDataUrl: string;
  defaultMessage?: string;
  onDownloadRaw: () => void;
  onClose: () => void;
}) {
  const { t, lang } = useI18n();
  const fallbackMsg =
    defaultMessage?.trim() ||
    (lang === 'zh'
      ? `愿 ${subject.catName} 在这座小小星球上，永远拥有温柔的风与微光。`
      : `May ${subject.catName} always have warm sunbeams and quiet starlight in this little universe.`);

  const [aspect, setAspect] = useState<PostcardAspect>('landscape');
  const [paperStyle, setPaperStyle] = useState<PostcardPaperStyle>('cosmic');
  const [message, setMessage] = useState(fallbackMsg);
  const [showDate, setShowDate] = useState(Boolean(subject.createdDateLabel));
  const [showCatPhoto, setShowCatPhoto] = useState(Boolean(subject.catPhoto));
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [downloaded, setDownloaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(() => {
      renderPostcardDataUrl(snapshotDataUrl, subject, {
        aspect,
        paperStyle,
        message,
        showDate,
        showCatPhoto,
      })
        .then((url) => {
          if (!cancelled) setPreviewUrl(url);
        })
        .catch(() => {});
    }, 60);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [snapshotDataUrl, subject, aspect, paperStyle, message, showDate, showCatPhoto]);

  const downloadPostcard = () => {
    if (!previewUrl) return;
    const link = document.createElement('a');
    link.download = postcardFilename(subject.planetName, aspect);
    link.href = previewUrl;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setDownloaded(true);
    window.setTimeout(() => setDownloaded(false), 2000);
  };

  return (
    <Modal onClose={onClose} title={t('postcard.title')}>
      <div className="modal-body">
        <p className="muted" style={{ marginTop: -8, marginBottom: 18 }}>
          {t('postcard.subtitle')}
        </p>

        <div className="modal-detail-grid" style={{ alignItems: 'start' }}>
          {/* Live rendered postcard preview */}
          <div
            style={{
              background: 'rgba(6, 9, 16, 0.7)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius-md)',
              padding: 16,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              minHeight: 280,
            }}
          >
            {previewUrl ? (
              <img
                src={previewUrl}
                alt={subject.planetName}
                style={{
                  borderRadius: 8,
                  boxShadow: '0 18px 44px rgba(0, 0, 0, 0.55)',
                  maxHeight: aspect === 'portrait' ? 420 : 340,
                  maxWidth: '100%',
                  objectFit: 'contain',
                }}
              />
            ) : (
              <span className="faint small">{t('postcard.rendering')}</span>
            )}
          </div>

          {/* Controls */}
          <div className="stack" style={{ gap: 14 }}>
            <div className="field">
              <span className="field-label">{t('postcard.format')}</span>
              <div className="segmented">
                <button
                  type="button"
                  className={aspect === 'landscape' ? 'active' : ''}
                  onClick={() => setAspect('landscape')}
                >
                  {t('postcard.landscape')}
                </button>
                <button
                  type="button"
                  className={aspect === 'portrait' ? 'active' : ''}
                  onClick={() => setAspect('portrait')}
                >
                  {t('postcard.portrait')}
                </button>
              </div>
            </div>

            <div className="field">
              <span className="field-label">{t('postcard.paper')}</span>
              <div className="segmented">
                <button
                  type="button"
                  className={paperStyle === 'cosmic' ? 'active' : ''}
                  onClick={() => setPaperStyle('cosmic')}
                >
                  {t('postcard.cosmic')}
                </button>
                <button
                  type="button"
                  className={paperStyle === 'ivory' ? 'active' : ''}
                  onClick={() => setPaperStyle('ivory')}
                >
                  {t('postcard.ivory')}
                </button>
              </div>
            </div>

            <div className="field">
              <label className="field-label">{t('postcard.message')}</label>
              <textarea
                className="input"
                rows={3}
                maxLength={160}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder={t('postcard.messagePh')}
              />
            </div>

            {subject.createdDateLabel && (
              <div className="toggle-row">
                <span className="small muted">{t('postcard.showDate')}</span>
                <button
                  type="button"
                  className={`toggle ${showDate ? 'on' : ''}`}
                  onClick={() => setShowDate((v) => !v)}
                  aria-label={t('postcard.showDate')}
                />
              </div>
            )}

            {subject.catPhoto && (
              <div className="toggle-row">
                <span className="small muted">{t('postcard.showCatPhoto')}</span>
                <button
                  type="button"
                  className={`toggle ${showCatPhoto ? 'on' : ''}`}
                  onClick={() => setShowCatPhoto((v) => !v)}
                  aria-label={t('postcard.showCatPhoto')}
                />
              </div>
            )}

            <div className="stack mt-1" style={{ gap: 8 }}>
              <button
                type="button"
                className="btn btn-primary w-full"
                onClick={downloadPostcard}
                disabled={!previewUrl}
              >
                {downloaded ? <IconCheck /> : <IconDownload />}
                {downloaded ? t('postcard.saved') : t('postcard.download')}
              </button>
              <button type="button" className="btn btn-ghost w-full" onClick={onDownloadRaw}>
                <IconCamera />
                {t('postcard.rawSnapshot')}
              </button>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}
