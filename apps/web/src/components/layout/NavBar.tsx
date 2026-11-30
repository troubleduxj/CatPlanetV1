import { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useI18n } from '../../i18n';
import { useStore } from '../../store/useStore';
import { pushDisplayName } from '../../api/sync';
import { CatAvatar } from '../CatAvatar';
import { buildLoginPath, useIsLoggedIn } from '../AuthGate';
import { IconHome, IconCompass, IconLayers, IconMenu, IconPaw, IconUser, IconX } from '../ui/Icons';

function Logo() {
  return (
    <span className="logo-mark">
      <IconPaw style={{ color: '#e3b04b' }} />
    </span>
  );
}

export function NavBar() {
  const { t, lang, setLang } = useI18n();
  const location = useLocation();
  const navigate = useNavigate();
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const cats = useStore((s) => s.cats);
  const planets = useStore((s) => s.planets);
  const userName = useStore((s) => s.userName);
  const setUserName = useStore((s) => s.setUserName);
  const sessionUser = useStore((s) => s.sessionUser);
  const isLoggedIn = useIsLoggedIn();
  const isAdmin = Boolean(sessionUser?.registered && sessionUser.role === 'admin');
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setMenuOpen(false);
    setProfileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!profileOpen) return;
    const onDown = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) setProfileOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [profileOpen]);

  const links = [
    { to: '/', label: t('nav.home'), icon: IconHome },
    { to: '/explore', label: t('nav.explore'), icon: IconCompass },
    { to: '/collection', label: t('nav.collection'), icon: IconLayers },
  ];

  return (
    <header className={`nav ${scrolled ? 'scrolled' : ''}`}>
      <div className="container nav-inner">
        <NavLink to="/" className="logo" aria-label="Cat Planet">
          <Logo />
          <span>Cat Planet</span>
        </NavLink>

        <nav className="nav-links">
          {links.map((l) => (
            <NavLink key={l.to} to={l.to} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`} end={l.to === '/'}>
              {l.label}
            </NavLink>
          ))}
        </nav>

        <div className="nav-right">
          <div className="lang-switch" role="group" aria-label="Language">
            <button
              className={lang === 'en' ? 'active' : ''}
              onClick={() => setLang('en')}
            >
              EN
            </button>
            <button
              className={lang === 'zh' ? 'active' : ''}
              onClick={() => setLang('zh')}
            >
              中文
            </button>
          </div>

          {isLoggedIn ? (
            <div style={{ position: 'relative' }} ref={profileRef}>
              <button
                className="icon-btn profile-btn"
                onClick={() => setProfileOpen((v) => !v)}
                aria-label={t('nav.profile')}
                style={{ padding: 0, overflow: 'hidden' }}
              >
                <CatAvatar presetId={cats[0]?.presetId ?? 'orange-tabby'} size={40} ring={false} />
              </button>

              {profileOpen && (
                <div className="popover">
                  <div className="popover-row">
                    <CatAvatar presetId={cats[0]?.presetId ?? 'orange-tabby'} size={44} />
                    <div>
                      <div style={{ fontFamily: 'var(--font-display)', fontSize: 16 }}>
                        {userName || (lang === 'zh' ? '旅行者' : 'Explorer')}
                      </div>
                      <div className="faint small">{t('profile.title')}</div>
                    </div>
                  </div>
                  <div className="popover-stats">
                    <div className="stat-chip">
                      <b>{planets.length}</b>
                      <span>{t('profile.stats.planets')}</span>
                    </div>
                    <div className="stat-chip">
                      <b>{cats.length}</b>
                      <span>{t('profile.stats.cats')}</span>
                    </div>
                  </div>
                  <label className="field-label">{t('profile.name')}</label>
                  <input
                    className="input"
                    value={userName}
                    placeholder={lang === 'zh' ? '旅行者' : 'Explorer'}
                    onChange={(e) => {
                      setUserName(e.target.value);
                      if (e.target.value.trim()) pushDisplayName(e.target.value).catch(() => undefined);
                    }}
                  />
                  <div className="faint small mt-1">{t('profile.hint')}</div>
                  <button
                    className="btn btn-ghost w-full mt-2"
                    onClick={() => {
                      setProfileOpen(false);
                      navigate('/settings');
                    }}
                  >
                    {t('settings.title')}
                  </button>
                  {isAdmin && (
                    <button
                      className="btn btn-primary w-full mt-1"
                      onClick={() => {
                        setProfileOpen(false);
                        navigate('/admin');
                      }}
                    >
                      {t('nav.admin')}
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : (
            <button
              className="btn btn-ghost btn-sm nav-login-btn"
              onClick={() => navigate(buildLoginPath(`${location.pathname}${location.search}`))}
            >
              <IconUser width={15} height={15} />
              <span>{t('nav.login')}</span>
            </button>
          )}

          <button
            className="icon-btn nav-burger"
            onClick={() => setMenuOpen((v) => !v)}
            aria-label="Menu"
          >
            {menuOpen ? <IconX /> : <IconMenu />}
          </button>
        </div>
      </div>

      {menuOpen && (
        <nav className="mobile-menu">
          {links.map((l) => (
            <NavLink key={l.to} to={l.to} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`} end={l.to === '/'}>
              {l.label}
            </NavLink>
          ))}
        </nav>
      )}
    </header>
  );
}
