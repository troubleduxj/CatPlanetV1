import { useState } from 'react';
import { useI18n } from '../i18n';
import {
  COLLAR_COLOR_SWATCHES,
  EYE_COLOR_SWATCHES,
  NOSE_COLOR_SWATCHES,
  resolveCatMorph,
} from '../lib/catMorph';
import { IconSparkles } from './ui/Icons';
import type { CatMorphParams, PresetId, TranslationKey } from '../types';

type Tab = 'body' | 'face' | 'accessories';

const EAR_STYLES: CatMorphParams['earStyle'][] = ['pointed', 'rounded', 'folded'];
const TAIL_STYLES: CatMorphParams['tailStyle'][] = ['curved', 'fluffy', 'bobtail'];
const COAT_PATTERNS: CatMorphParams['coatPattern'][] = [
  'preset',
  'solid',
  'tabby',
  'bicolor',
  'calico',
  'pointed',
];
const FUR_FLUFFS: CatMorphParams['furFluff'][] = ['short', 'plush', 'long'];
const FACE_MARKINGS: CatMorphParams['faceMarking'][] = [
  'none',
  'blaze',
  'forehead-m',
  'beauty-mark',
  'cheeks-blush',
];
const EYE_STYLES: CatMorphParams['eyeStyle'][] = ['round', 'almond', 'sleepy', 'starry'];
const HEADWEARS: CatMorphParams['headwear'][] = ['none', 'flower', 'beret', 'crown', 'leaf', 'halo'];
const NECK_ACCESSORIES: CatMorphParams['neckAccessory'][] = ['collar', 'scarf', 'bowtie', 'none'];

export function CatMorphEditor({
  presetId,
  value,
  onChange,
  onRandomize,
}: {
  presetId: PresetId;
  value?: Partial<CatMorphParams>;
  onChange: (next: Partial<CatMorphParams>) => void;
  onRandomize: () => void;
}) {
  const { t } = useI18n();
  const [tab, setTab] = useState<Tab>('body');
  const m = resolveCatMorph(presetId, value);

  const patch = (p: Partial<CatMorphParams>) => onChange({ ...m, ...p });

  return (
    <div
      className="stack"
      style={{
        marginTop: 22,
        padding: 18,
        borderRadius: 'var(--radius-md)',
        border: '1px solid var(--border)',
        background: 'rgba(12, 16, 28, 0.55)',
        gap: 16,
      }}
    >
      <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <div className="control-label" style={{ marginBottom: 2 }}>
            {t('morph.title')}
          </div>
          <span className="faint small">{t('morph.subtitle')}</span>
        </div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onRandomize}>
          <IconSparkles width={14} height={14} />
          {t('morph.randomize')}
        </button>
      </div>

      <div className="segmented">
        {(['body', 'face', 'accessories'] as Tab[]).map((id) => (
          <button
            key={id}
            type="button"
            className={tab === id ? 'active' : ''}
            onClick={() => setTab(id)}
          >
            {t(`morph.tab.${id}` as TranslationKey)}
          </button>
        ))}
      </div>

      {tab === 'body' && (
        <div className="stack" style={{ gap: 14 }}>
          <div className="slider-row">
            <span className="small muted" style={{ minWidth: 88 }}>
              {t('morph.chubbiness')}
            </span>
            <input
              type="range"
              min={0.85}
              max={1.22}
              step={0.01}
              value={m.chubbiness}
              onChange={(e) => patch({ chubbiness: Number(e.target.value) })}
            />
          </div>
          <div className="slider-row">
            <span className="small muted" style={{ minWidth: 88 }}>
              {t('morph.earScale')}
            </span>
            <input
              type="range"
              min={0.84}
              max={1.24}
              step={0.02}
              value={m.earScale}
              onChange={(e) => patch({ earScale: Number(e.target.value) })}
            />
          </div>

          <div className="field">
            <span className="field-label">{t('morph.earStyle')}</span>
            <div className="chip-row">
              {EAR_STYLES.map((s) => (
                <button
                  key={s}
                  type="button"
                  className={`chip ${m.earStyle === s ? 'selected' : ''}`}
                  onClick={() => patch({ earStyle: s })}
                >
                  {t(`morph.ear.${s}` as TranslationKey)}
                </button>
              ))}
            </div>
          </div>

          <div className="field">
            <span className="field-label">{t('morph.tailStyle')}</span>
            <div className="chip-row">
              {TAIL_STYLES.map((s) => (
                <button
                  key={s}
                  type="button"
                  className={`chip ${m.tailStyle === s ? 'selected' : ''}`}
                  onClick={() => patch({ tailStyle: s })}
                >
                  {t(`morph.tail.${s}` as TranslationKey)}
                </button>
              ))}
            </div>
          </div>

          <div className="field">
            <span className="field-label">{t('morph.coatPattern')}</span>
            <div className="chip-row">
              {COAT_PATTERNS.map((s) => (
                <button
                  key={s}
                  type="button"
                  className={`chip ${m.coatPattern === s ? 'selected' : ''}`}
                  onClick={() => patch({ coatPattern: s })}
                >
                  {t(`morph.coat.${s}` as TranslationKey)}
                </button>
              ))}
            </div>
          </div>

          <div className="field">
            <span className="field-label">{t('morph.furFluff')}</span>
            <div className="chip-row">
              {FUR_FLUFFS.map((s) => (
                <button
                  key={s}
                  type="button"
                  className={`chip ${m.furFluff === s ? 'selected' : ''}`}
                  onClick={() => patch({ furFluff: s })}
                >
                  {t(`morph.fluff.${s}` as TranslationKey)}
                </button>
              ))}
            </div>
          </div>

          <div className="toggle-row">
            <span className="small muted">{t('morph.pawSocks')}</span>
            <button
              type="button"
              className={`toggle ${m.pawSocks ? 'on' : ''}`}
              onClick={() => patch({ pawSocks: !m.pawSocks })}
              aria-label={t('morph.pawSocks')}
            />
          </div>
        </div>
      )}

      {tab === 'face' && (
        <div className="stack" style={{ gap: 14 }}>
          <div className="field">
            <span className="field-label">{t('morph.eyeStyle')}</span>
            <div className="chip-row">
              {EYE_STYLES.map((s) => (
                <button
                  key={s}
                  type="button"
                  className={`chip ${m.eyeStyle === s ? 'selected' : ''}`}
                  onClick={() => patch({ eyeStyle: s })}
                >
                  {t(`morph.eye.${s}` as TranslationKey)}
                </button>
              ))}
            </div>
          </div>

          <div className="field">
            <span className="field-label">{t('morph.leftEye')}</span>
            <div className="swatch-row">
              {EYE_COLOR_SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  className={`swatch ${m.leftEyeColor.toLowerCase() === hex.toLowerCase() ? 'selected' : ''}`}
                  style={{ background: hex }}
                  onClick={() => patch({ leftEyeColor: hex })}
                  aria-label={hex}
                />
              ))}
            </div>
          </div>

          <div className="field">
            <span className="field-label">{t('morph.rightEye')}</span>
            <div className="swatch-row">
              {EYE_COLOR_SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  className={`swatch ${m.rightEyeColor.toLowerCase() === hex.toLowerCase() ? 'selected' : ''}`}
                  style={{ background: hex }}
                  onClick={() => patch({ rightEyeColor: hex })}
                  aria-label={hex}
                />
              ))}
            </div>
          </div>

          <div className="field">
            <span className="field-label">{t('morph.noseColor')}</span>
            <div className="swatch-row">
              {NOSE_COLOR_SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  className={`swatch ${m.noseColor.toLowerCase() === hex.toLowerCase() ? 'selected' : ''}`}
                  style={{ background: hex }}
                  onClick={() => patch({ noseColor: hex })}
                  aria-label={hex}
                />
              ))}
            </div>
          </div>

          <div className="field">
            <span className="field-label">{t('morph.faceMarking')}</span>
            <div className="chip-row">
              {FACE_MARKINGS.map((s) => (
                <button
                  key={s}
                  type="button"
                  className={`chip ${m.faceMarking === s ? 'selected' : ''}`}
                  onClick={() => patch({ faceMarking: s })}
                >
                  {t(`morph.marking.${s}` as TranslationKey)}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'accessories' && (
        <div className="stack" style={{ gap: 14 }}>
          <div className="field">
            <span className="field-label">{t('morph.headwear')}</span>
            <div className="chip-row">
              {HEADWEARS.map((s) => (
                <button
                  key={s}
                  type="button"
                  className={`chip ${m.headwear === s ? 'selected' : ''}`}
                  onClick={() => patch({ headwear: s })}
                >
                  {t(`morph.head.${s}` as TranslationKey)}
                </button>
              ))}
            </div>
          </div>

          <div className="field">
            <span className="field-label">{t('morph.neckAccessory')}</span>
            <div className="chip-row">
              {NECK_ACCESSORIES.map((s) => (
                <button
                  key={s}
                  type="button"
                  className={`chip ${m.neckAccessory === s ? 'selected' : ''}`}
                  onClick={() => patch({ neckAccessory: s })}
                >
                  {t(`morph.neck.${s}` as TranslationKey)}
                </button>
              ))}
            </div>
          </div>

          <div className="field">
            <span className="field-label">{t('morph.collarColor')}</span>
            <div className="swatch-row">
              {COLLAR_COLOR_SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  className={`swatch ${m.collarColor.toLowerCase() === hex.toLowerCase() ? 'selected' : ''}`}
                  style={{ background: hex }}
                  onClick={() => patch({ collarColor: hex })}
                  aria-label={hex}
                />
              ))}
            </div>
          </div>

          {m.neckAccessory === 'collar' && (
            <div className="toggle-row">
              <span className="small muted">{t('morph.hasBell')}</span>
              <button
                type="button"
                className={`toggle ${m.hasBell ? 'on' : ''}`}
                onClick={() => patch({ hasBell: !m.hasBell })}
                aria-label={t('morph.hasBell')}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
