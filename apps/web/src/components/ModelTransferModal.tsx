import { useRef, useState } from 'react';
import { Modal } from './ui/Modal';
import { useI18n } from '../i18n';
import {
  downloadCatArchive,
  downloadPlanetArchive,
  parseArchiveFile,
  type ArchiveImportResult,
} from '../lib/modelSerializer';
import { IconBox, IconDownload, IconUpload } from './ui/Icons';
import type { Cat, PlanetConfig } from '../types';

export function ModelTransferModal({
  planetName,
  config,
  cat,
  creator,
  onExportGlb,
  onImport,
  onClose,
}: {
  planetName: string;
  config: PlanetConfig;
  cat?: Cat;
  creator?: string;
  onExportGlb: () => Promise<void>;
  onImport: (res: Extract<ArchiveImportResult, { kind: 'planet' | 'cat' }>) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const fileRef = useRef<HTMLInputElement>(null);
  const [glbBusy, setGlbBusy] = useState(false);
  const [error, setError] = useState('');

  const handleGlb = async () => {
    setError('');
    setGlbBusy(true);
    try {
      await onExportGlb();
    } catch {
      setError(t('transfer.glbError'));
    } finally {
      setGlbBusy(false);
    }
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    try {
      const text = await file.text();
      const parsed = parseArchiveFile(text);
      if (parsed.kind === 'error') {
        setError(
          parsed.reason === 'invalid-json'
            ? t('transfer.errJson')
            : t('transfer.errSchema'),
        );
        return;
      }
      onImport(parsed);
      onClose();
    } catch {
      setError(t('transfer.errJson'));
    }
  };

  return (
    <Modal onClose={onClose} small title={t('transfer.title')}>
      <div className="modal-body stack" style={{ gap: 18 }}>
        <p className="muted" style={{ marginTop: -6 }}>
          {t('transfer.subtitle')}
        </p>

        {/* 3D GLB Export */}
        <div className="stack" style={{ gap: 8 }}>
          <span className="field-label">{t('transfer.glbTitle')}</span>
          <p className="faint small" style={{ marginTop: -4 }}>
            {t('transfer.glbDesc')}
          </p>
          <button
            type="button"
            className="btn btn-primary w-full"
            onClick={handleGlb}
            disabled={glbBusy}
          >
            <IconBox />
            {glbBusy ? t('transfer.glbBusy') : t('transfer.glbBtn')}
          </button>
        </div>

        {/* Structured JSON Archive Export */}
        {cat && (
          <div className="stack" style={{ gap: 8 }}>
            <span className="field-label">{t('transfer.jsonTitle')}</span>
            <p className="faint small" style={{ marginTop: -4 }}>
              {t('transfer.jsonDesc')}
            </p>
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-ghost flex-1"
                onClick={() => downloadPlanetArchive({ name: planetName, config }, cat, creator)}
              >
                <IconDownload />
                {t('transfer.exportPlanet')}
              </button>
              <button
                type="button"
                className="btn btn-ghost flex-1"
                onClick={() => downloadCatArchive(cat)}
              >
                <IconDownload />
                {t('transfer.exportCat')}
              </button>
            </div>
          </div>
        )}

        {/* Import JSON Archive */}
        <div className="stack" style={{ gap: 8 }}>
          <span className="field-label">{t('transfer.importTitle')}</span>
          <p className="faint small" style={{ marginTop: -4 }}>
            {t('transfer.importDesc')}
          </p>
          <button
            type="button"
            className="btn btn-ghost w-full"
            onClick={() => fileRef.current?.click()}
          >
            <IconUpload />
            {t('transfer.importBtn')}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={(e) => {
              void handleFile(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </div>

        {error && <div className="form-error">{error}</div>}
      </div>
    </Modal>
  );
}
