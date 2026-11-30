import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useI18n } from '../i18n';
import { login, register } from '../api/auth';
import { IconPaw } from '../components/ui/Icons';

type Mode = 'login' | 'register';

export function LoginPage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const nextRaw = params.get('next');
  const safeNext =
    nextRaw && nextRaw.startsWith('/') && !nextRaw.startsWith('//') && !nextRaw.startsWith('/login')
      ? nextRaw
      : '/';
  const [mode, setMode] = useState<Mode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const errorText = (code: string): string => {
    switch (code) {
      case 'email_taken':
        return t('login.error.emailTaken');
      case 'invalid_credentials':
        return t('login.error.invalidCredentials');
      case 'rate_limited':
        return t('login.error.rateLimited');
      case 'account_disabled':
        return t('login.error.disabled');
      default:
        return t('login.error.generic');
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (mode === 'login') await login(email.trim(), password);
      else await register(email.trim(), password);
      navigate(safeNext, { replace: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      const code = msg.includes('account_disabled')
        ? 'account_disabled'
        : msg.includes('409')
          ? 'email_taken'
          : msg.includes('401')
            ? 'invalid_credentials'
            : msg.includes('429')
              ? 'rate_limited'
              : 'generic';
      setError(errorText(code));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="page page-pad">
      <div className="container" style={{ maxWidth: 460, paddingBottom: 80 }}>
        <div className="center" style={{ marginBottom: 26 }}>
          <span className="logo-mark" style={{ width: 52, height: 52, margin: '0 auto 16px' }}>
            <IconPaw style={{ color: '#e3b04b', width: 30, height: 30 }} />
          </span>
          <h1 className="display" style={{ fontSize: 32 }}>
            {mode === 'login' ? t('login.title') : t('login.registerTitle')}
          </h1>
          <p className="muted mt-1">{t('login.subtitle')}</p>
        </div>

        <div className="segmented" style={{ marginBottom: 22 }}>
          <button className={mode === 'login' ? 'active' : ''} onClick={() => setMode('login')}>
            {t('login.tabLogin')}
          </button>
          <button className={mode === 'register' ? 'active' : ''} onClick={() => setMode('register')}>
            {t('login.tabRegister')}
          </button>
        </div>

        <form className="stack" onSubmit={submit}>
          <div className="field">
            <label className="field-label">{t('login.email')}</label>
            <input
              className="input"
              type="email"
              required
              autoComplete="email"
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
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={t('login.passwordHint')}
            />
          </div>

          {error && <div className="form-error">{error}</div>}

          <button className="btn btn-primary btn-lg w-full" type="submit" disabled={busy}>
            {busy ? '…' : mode === 'login' ? t('login.submitLogin') : t('login.submitRegister')}
          </button>
          <p className="faint small center">{t('login.note')}</p>
        </form>
      </div>
    </main>
  );
}
