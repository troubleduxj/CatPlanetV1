import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useI18n } from '../i18n';
import { useStore } from '../store/useStore';
import { linkEmail, logout, updateHandle, updateProfile } from '../api/auth';
import { CatAvatar } from '../components/CatAvatar';

export function SettingsPage() {
  const { t, lang, setLang } = useI18n();
  const navigate = useNavigate();
  const sessionUser = useStore((s) => s.sessionUser);
  const userName = useStore((s) => s.userName);
  const setUserName = useStore((s) => s.setUserName);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [handle, setHandle] = useState(sessionUser?.handle ?? '');
  const [bio, setBio] = useState('');
  const [savedMsg, setSavedMsg] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const registered = sessionUser?.registered ?? false;
  const flash = (msg: string) => {
    setSavedMsg(msg);
    setTimeout(() => setSavedMsg(''), 2500);
  };

  const errorText = (code: string): string => {
    switch (code) {
      case 'email_taken':
      case 'already_linked':
        return t('login.error.emailTaken');
      case 'handle_taken':
        return t('settings.error.handleTaken');
      case 'handle_locked':
        return t('settings.error.handleLocked');
      case 'rate_limited':
        return t('login.error.rateLimited');
      default:
        return t('login.error.generic');
    }
  };

  const doLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await linkEmail(email.trim(), password);
      flash(t('settings.saved'));
    } catch (err) {
      const m = err instanceof Error ? err.message : '';
      setError(errorText(m.includes('409') ? 'email_taken' : m.includes('429') ? 'rate_limited' : 'generic'));
    } finally {
      setBusy(false);
    }
  };

  const doSaveHandle = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await updateHandle(handle.trim());
      flash(t('settings.saved'));
    } catch (err) {
      const m = err instanceof Error ? err.message : '';
      setError(errorText(m.includes('409') ? 'handle_taken' : m.includes('403') ? 'handle_locked' : 'generic'));
    } finally {
      setBusy(false);
    }
  };

  const doSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await updateProfile({ displayName: userName.trim() || undefined, bio: bio || undefined });
      flash(t('settings.saved'));
    } catch {
      setError(errorText('generic'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="page page-pad">
      <div className="container" style={{ maxWidth: 640, paddingBottom: 80 }}>
        <div className="kicker">{t('settings.title')}</div>
        <h1 className="display" style={{ marginTop: 14, marginBottom: 30 }}>
          {t('settings.title')}
        </h1>

        {savedMsg && (
          <div className="toast ok" style={{ marginBottom: 18 }}>
            {savedMsg}
          </div>
        )}

        {/* ---------- account ---------- */}
        <section className="stack" style={{ marginBottom: 40 }}>
          <span className="control-label">{t('settings.account')}</span>

          {!registered ? (
            !sessionUser ? (
              <div className="stack" style={{ gap: 14 }}>
                <p className="muted small">{t('auth.settings.guestDesc')}</p>
                <div>
                  <button className="btn btn-primary" onClick={() => navigate('/login?next=/settings')}>
                    {t('auth.gate.cta')}
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="meta-pill" style={{ alignSelf: 'flex-start' }}>
                  <IconDot />
                  {t('settings.anonymousBadge')}
                </div>
                <p className="muted small">{t('settings.linkEmailDesc')}</p>
                <form className="stack" onSubmit={doLink} style={{ gap: 14 }}>
                  <div className="field">
                    <label className="field-label">{t('login.email')}</label>
                    <input
                      className="input"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                    />
                  </div>
                  <div className="field">
                    <label className="field-label">{t('login.password')}</label>
                    <input
                      className="input"
                      type="password"
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={t('login.passwordHint')}
                    />
                  </div>
                  {error && <div className="form-error">{error}</div>}
                  <button className="btn btn-primary" type="submit" disabled={busy}>
                    {t('settings.linkEmail')}
                  </button>
                  <span className="faint small">{t('settings.linkEmailSafety')}</span>
                </form>
              </>
            )
          ) : (
            <>
              <div className="row">
                <span className="meta-pill">
                  <IconDot />
                  {sessionUser?.email}
                </span>
              </div>

              <form className="stack" onSubmit={doSaveHandle} style={{ gap: 10 }}>
                <div className="field">
                  <label className="field-label">
                    {t('settings.handle')}
                    {sessionUser?.handleChanged ? (
                      <span className="opt">{t('settings.handleLocked')}</span>
                    ) : (
                      <span className="opt">{t('settings.handleEditable')}</span>
                    )}
                  </label>
                  <input
                    className="input"
                    value={handle}
                    disabled={sessionUser?.handleChanged}
                    pattern="[a-z0-9][a-z0-9-]{2,29}"
                    title={t('settings.handleRules')}
                    onChange={(e) => setHandle(e.target.value.toLowerCase())}
                    placeholder="yuki-8f2a"
                  />
                  <span className="faint small">catplanet.app/u/{handle || '…'}</span>
                </div>
                {!sessionUser?.handleChanged && (
                  <button className="btn btn-ghost" type="submit" disabled={busy}>
                    {t('settings.saveHandle')}
                  </button>
                )}
                {error && <div className="form-error">{error}</div>}
              </form>

              <button
                className="btn btn-danger"
                onClick={() => {
                  logout();
                  navigate('/');
                }}
              >
                {t('settings.logout')}
              </button>
            </>
          )}
        </section>

        {/* ---------- profile (signed-in users only) ---------- */}
        {registered && (
          <section className="stack" style={{ marginBottom: 40 }}>
            <span className="control-label">{t('settings.profile')}</span>
            <div className="row">
              <CatAvatar presetId="orange-tabby" size={52} />
              <form
                className="stack flex-1"
                onSubmit={doSaveProfile}
                style={{ gap: 12 }}
                id="profile-form"
              >
                <div className="field">
                  <label className="field-label">{t('profile.name')}</label>
                  <input
                    className="input"
                    value={userName}
                    maxLength={30}
                    onChange={(e) => setUserName(e.target.value)}
                    placeholder={lang === 'zh' ? '旅行者' : 'Explorer'}
                  />
                </div>
                <div className="field">
                  <label className="field-label">
                    {t('settings.bio')} <span className="opt">({t('common.optional')})</span>
                  </label>
                  <textarea
                    className="textarea"
                    maxLength={200}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder={t('settings.bioPh')}
                  />
                </div>
              </form>
            </div>
            <button className="btn btn-ghost" type="submit" form="profile-form" disabled={busy}>
              {t('common.save')}
            </button>
          </section>
        )}

        {/* ---------- language ---------- */}
        <section className="stack" style={{ marginBottom: 40 }}>
          <span className="control-label">{t('settings.language')}</span>
          <div className="segmented" style={{ maxWidth: 240 }}>
            <button className={lang === 'en' ? 'active' : ''} onClick={() => setLang('en')}>
              English
            </button>
            <button className={lang === 'zh' ? 'active' : ''} onClick={() => setLang('zh')}>
              简体中文
            </button>
          </div>
        </section>

        {/* ---------- data note ---------- */}
        <section className="stack">
          <span className="control-label">{t('settings.data')}</span>
          <p className="muted small">{t('settings.dataNote')}</p>
        </section>
      </div>
    </main>
  );
}

function IconDot() {
  return <span className="theme-dot" style={{ background: 'var(--sage)' }} />;
}
