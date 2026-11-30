import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useI18n } from '../i18n';
import { useStore, useUIStore, uid } from '../store/useStore';
import { pushCat } from '../api/sync';
import { CAT_PRESETS, FUR_COLORS, PERSONALITIES } from '../data/presets';
import { CatAvatar } from '../components/CatAvatar';
import { CatMorphEditor } from '../components/CatMorphEditor';
import { AuthGate, useIsLoggedIn } from '../components/AuthGate';
import { CatTurntable } from '../three/CatTurntable';
import { generateHarmoniousCatLook } from '../lib/catMorph';
import {
  IconCheck,
  IconChevronLeft,
  IconPaw,
  IconSparkles,
  IconTrash,
  IconUpload,
} from '../components/ui/Icons';
import type { Cat, CatTypeId, Gender, PresetId, TranslationKey } from '../types';

const STEPS: { key: TranslationKey }[] = [
  { key: 'create.step.type' },
  { key: 'create.step.details' },
  { key: 'create.step.photo' },
  { key: 'create.step.look' },
];

/** Downscale an uploaded image to a small data URL for localStorage. */
function compressImage(file: File, maxDim = 512): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('read failed'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('image failed'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        canvas.getContext('2d')!.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

export function CreatePage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const isLoggedIn = useIsLoggedIn();
  const draft = useStore((s) => s.draft);
  const setDraft = useStore((s) => s.setDraft);
  const addCat = useStore((s) => s.addCat);
  const [step, setStep] = useState(0);
  const [error, setError] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  if (!isLoggedIn) {
    return <AuthGate />;
  }

  const d = draft ?? { type: 'real' as CatTypeId, personality: [], presetId: 'orange-tabby' as PresetId };

  const update = (patch: Partial<Cat>) => setDraft({ ...d, ...patch });

  const finish = () => {
    if (!d.presetId) {
      setError(t('create.err.preset'));
      return;
    }
    const cat: Cat = {
      id: uid(),
      type: d.type ?? 'real',
      name: d.name ?? 'Cat',
      breed: d.breed,
      gender: d.gender,
      birthday: d.birthday,
      personality: d.personality ?? [],
      furColor: d.furColor,
      description: d.description,
      photo: d.photo,
      presetId: d.presetId ?? 'orange-tabby',
      morph: d.morph,
      createdAt: Date.now(),
    };
    addCat(cat);
    setDraft(null);
    pushCat(cat).catch(() => useUIStore.getState().pushToast(`@toast.syncFailed`));
    navigate(`/studio?cat=${cat.id}&new=1`);
  };

  const next = () => {
    setError('');
    if (step === 1 && !d.name?.trim()) {
      setError(t('create.err.name'));
      return;
    }
    if (step === 1 && d.type === 'virtual') {
      setStep(3); // virtual cats skip photo upload
      return;
    }
    if (step === 2 && d.type === 'virtual') {
      setStep(3);
      return;
    }
    setStep((s) => Math.min(3, s + 1));
  };

  const back = () => {
    setError('');
    setStep((s) => Math.max(0, s - 1));
  };

  const handleFile = async (file: File | undefined) => {
    if (!file || !file.type.startsWith('image/')) return;
    try {
      const dataUrl = await compressImage(file);
      update({ photo: dataUrl });
    } catch {
      setError(t('toast.photoError'));
    }
  };

  const stepVisible = (i: number) => {
    if (i === 2 && d.type === 'virtual') return false;
    return true;
  };
  const visibleSteps = STEPS.filter((_, i) => stepVisible(i));

  return (
    <main className="page page-pad">
      <div className="container" style={{ maxWidth: 780, paddingBottom: 80 }}>
        <div className="kicker">{t('create.subtitle')}</div>
        <h1 className="display" style={{ marginTop: 14 }}>
          {t('create.title')}
        </h1>

        {/* steps indicator */}
        <div className="wizard-steps">
          {visibleSteps.map((s, i) => {
            const realIdx = STEPS.indexOf(s);
            const isCurrent = realIdx === step;
            const isDone = realIdx < step;
            return (
              <span key={s.key} style={{ display: 'flex', alignItems: 'center' }}>
                {i > 0 && <span className="wstep-line" />}
                <span className={`wstep ${isCurrent ? 'current' : ''} ${isDone ? 'done' : ''}`}>
                  <span className="wstep-dot">{isDone ? <IconCheck width={13} height={13} /> : i + 1}</span>
                  <span className="wstep-label">{t(s.key)}</span>
                </span>
              </span>
            );
          })}
        </div>

        {/* ---------------- step 0: type ---------------- */}
        {step === 0 && (
          <section>
            <h2 className="display" style={{ fontSize: 26, marginBottom: 22 }}>
              {t('create.type.title')}
            </h2>
            <div className="option-cards">
              {(['real', 'virtual'] as CatTypeId[]).map((type) => (
                <button
                  key={type}
                  className={`option-card ${d.type === type ? 'selected' : ''}`}
                  onClick={() => update({ type })}
                >
                  <span className="oc-check">
                    <IconCheck />
                  </span>
                  <span className="oc-icon">
                    {type === 'real' ? <IconPaw width={24} height={24} /> : <IconSparkles width={24} height={24} />}
                  </span>
                  <h3>{t(`create.type.${type}.title` as TranslationKey)}</h3>
                  <p>{t(`create.type.${type}.desc` as TranslationKey)}</p>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* ---------------- step 1: details ---------------- */}
        {step === 1 && (
          <section className="stack">
            <div className="form-grid">
              <div className="field">
                <label className="field-label">
                  {t('create.field.name')} <span style={{ color: 'var(--danger)' }}>*</span>
                </label>
                <input
                  className="input"
                  value={d.name ?? ''}
                  placeholder={t('create.field.name.ph')}
                  onChange={(e) => update({ name: e.target.value })}
                  autoFocus
                />
              </div>
              <div className="field">
                <label className="field-label">
                  {t('create.field.breed')} <span className="opt">({t('common.optional')})</span>
                </label>
                <input
                  className="input"
                  value={d.breed ?? ''}
                  placeholder={t('create.field.breed.ph')}
                  onChange={(e) => update({ breed: e.target.value })}
                />
              </div>
              <div className="field">
                <label className="field-label">
                  {t('create.field.gender')} <span className="opt">({t('common.optional')})</span>
                </label>
                <select
                  className="select"
                  value={d.gender ?? ''}
                  onChange={(e) => update({ gender: (e.target.value || undefined) as Gender })}
                >
                  <option value="">—</option>
                  <option value="male">{t('create.gender.male')}</option>
                  <option value="female">{t('create.gender.female')}</option>
                  <option value="unknown">{t('create.gender.unknown')}</option>
                </select>
              </div>
              <div className="field">
                <label className="field-label">
                  {t('create.field.birthday')} <span className="opt">({t('common.optional')})</span>
                </label>
                <input
                  className="input"
                  type="date"
                  value={d.birthday ?? ''}
                  onChange={(e) => update({ birthday: e.target.value })}
                />
              </div>
            </div>

            <div className="field">
              <label className="field-label">{t('create.field.personality')}</label>
              <div className="chip-row">
                {PERSONALITIES.map((p) => (
                  <button
                    key={p}
                    className={`chip ${(d.personality ?? []).includes(p) ? 'selected' : ''}`}
                    onClick={() => {
                      const cur = d.personality ?? [];
                      update({
                        personality: cur.includes(p) ? cur.filter((x) => x !== p) : [...cur, p],
                      });
                    }}
                  >
                    {t(`p.${p}` as TranslationKey)}
                  </button>
                ))}
              </div>
              <span className="faint small">{t('create.field.personality.hint')}</span>
            </div>

            <div className="field">
              <label className="field-label">
                {t('create.field.fur')} <span className="opt">({t('common.optional')})</span>
              </label>
              <div className="swatch-row">
                {FUR_COLORS.map((c) => (
                  <button
                    key={c.value}
                    className={`swatch ${d.furColor === c.value ? 'selected' : ''}`}
                    style={{ background: c.value }}
                    title={t(c.key as TranslationKey)}
                    onClick={() => update({ furColor: c.value })}
                  />
                ))}
              </div>
            </div>

            <div className="field">
              <label className="field-label">
                {t('create.field.description')} <span className="opt">({t('common.optional')})</span>
              </label>
              <textarea
                className="textarea"
                value={d.description ?? ''}
                placeholder={t('create.field.description.ph')}
                onChange={(e) => update({ description: e.target.value })}
              />
            </div>
          </section>
        )}

        {/* ---------------- step 2: photo ---------------- */}
        {step === 2 && (
          <section className="stack">
            <h2 className="display" style={{ fontSize: 26 }}>
              {t('create.photo.title')}
            </h2>
            <p className="muted" style={{ marginTop: -8 }}>
              {t('create.photo.desc')}
            </p>

            {d.photo ? (
              <div className="upload-preview">
                <img src={d.photo} alt="cat" />
                <div className="upload-actions">
                  <button className="btn btn-ghost btn-sm" onClick={() => fileRef.current?.click()}>
                    {t('create.photo.change')}
                  </button>
                  <button
                    className="btn btn-ghost btn-sm"
                    onClick={() => update({ photo: undefined })}
                    aria-label={t('create.photo.remove')}
                  >
                    <IconTrash />
                  </button>
                </div>
              </div>
            ) : (
              <div
                className={`upload-box ${dragOver ? 'dragover' : ''}`}
                onClick={() => fileRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(false);
                  handleFile(e.dataTransfer.files?.[0]);
                }}
              >
                <IconUpload width={30} height={30} />
                <span>{t('create.photo.drop')}</span>
                <span className="faint small">{t('create.photo.hint')}</span>
              </div>
            )}

            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => handleFile(e.target.files?.[0])}
            />

            <button className="btn btn-quiet" onClick={() => setStep(3)}>
              {t('create.photo.skip')} →
            </button>
          </section>
        )}

        {/* ---------------- step 3: preset look ---------------- */}
        {step === 3 && (
          <section>
            <h2 className="display" style={{ fontSize: 26 }}>
              {t('create.look.title')}
            </h2>
            <p className="muted" style={{ margin: '8px 0 24px' }}>
              {t('create.look.desc')}
            </p>
            <div className="look-layout">
              <div className="look-preview">
                <CatTurntable
                  presetId={d.presetId ?? 'orange-tabby'}
                  furColor={d.furColor}
                  morph={d.morph}
                  catName={d.name}
                  personality={d.personality}
                />
                <span className="look-preview-hint">{t('create.look.hint')}</span>
              </div>
              <div className="preset-grid look-grid">
                {(Object.keys(CAT_PRESETS) as PresetId[]).map((id) => (
                  <button
                    key={id}
                    className={`preset-card ${d.presetId === id ? 'selected' : ''}`}
                    onClick={() => update({ presetId: id, morph: undefined })}
                  >
                    <span className="oc-check">
                      <IconCheck />
                    </span>
                    <CatAvatar presetId={id} size={70} />
                    <span className="preset-name">{t(`preset.${id}` as TranslationKey)}</span>
                  </button>
                ))}
              </div>
            </div>

            <CatMorphEditor
              presetId={d.presetId ?? 'orange-tabby'}
              value={d.morph}
              onChange={(morph) => update({ morph })}
              onRandomize={() => {
                const look = generateHarmoniousCatLook();
                update({ presetId: look.presetId, furColor: look.furColor, morph: look.morph });
              }}
            />
          </section>
        )}

        {error && <div className="form-error">{error}</div>}

        {/* footer */}
        <div className="wizard-footer">
          <button className="btn btn-ghost" onClick={back} disabled={step === 0}>
            <IconChevronLeft />
            {t('common.back')}
          </button>
          {step < 3 ? (
            <button className="btn btn-primary" onClick={next}>
              {t('common.continue')}
              <IconChevronLeft style={{ transform: 'rotate(180deg)' }} />
            </button>
          ) : (
            <button className="btn btn-primary btn-lg" onClick={finish}>
              <IconSparkles />
              {t('create.finish')}
            </button>
          )}
        </div>
      </div>
    </main>
  );
}
