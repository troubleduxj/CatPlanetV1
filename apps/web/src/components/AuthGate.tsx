import { useLocation, useNavigate } from 'react-router-dom';
import { useI18n } from '../i18n';
import { useStore } from '../store/useStore';
import { IconCompass, IconPaw, IconUser } from './ui/Icons';
import type { TranslationKey } from '../types';

/** True only when the visitor is signed into a registered email account. */
export function useIsLoggedIn(): boolean {
  return useStore((s) => Boolean(s.sessionUser?.registered));
}

/** Builds a safe internal `/login?next=...` path (rejecting protocol-relative URLs). */
export function buildLoginPath(nextPath?: string): string {
  if (!nextPath || !nextPath.startsWith('/') || nextPath.startsWith('//') || nextPath.startsWith('/login')) {
    return '/login';
  }
  return `/login?next=${encodeURIComponent(nextPath)}`;
}

/**
 * Full-page warm login prompt shown when unauthenticated guests visit
 * write/creation routes (Create, Studio, Collection).
 */
export function AuthGate({
  titleKey = 'auth.gate.createTitle',
  descKey = 'auth.gate.createDesc',
}: {
  titleKey?: TranslationKey;
  descKey?: TranslationKey;
}) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const location = useLocation();
  const nextPath = `${location.pathname}${location.search}`;

  return (
    <main className="page page-pad">
      <div className="container">
        <div className="empty-state auth-gate-card" style={{ paddingTop: 48 }}>
          <div className="glyph">
            <IconPaw width={38} height={38} />
          </div>
          <div className="kicker no-rule" style={{ marginBottom: 10 }}>
            {t('auth.gate.kicker')}
          </div>
          <h1 className="display" style={{ fontSize: 'clamp(26px, 4vw, 36px)' }}>
            {t(titleKey)}
          </h1>
          <p>{t(descKey)}</p>
          <div className="row" style={{ justifyContent: 'center', flexWrap: 'wrap', gap: 12, marginTop: 8 }}>
            <button
              className="btn btn-primary btn-lg"
              onClick={() => navigate(buildLoginPath(nextPath))}
            >
              <IconUser width={17} height={17} />
              {t('auth.gate.cta')}
            </button>
            <button className="btn btn-ghost btn-lg" onClick={() => navigate('/explore')}>
              <IconCompass width={17} height={17} />
              {t('auth.gate.browse')}
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}
