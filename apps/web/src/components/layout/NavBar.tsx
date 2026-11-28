import { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useI18n } from '../../i18n';
import { useStore } from '../../store/useStore';
import { CatAvatar } from '../CatAvatar';
import { IconHome, IconCompass, IconLayers, IconMenu, IconPaw, IconX } from '../ui/Icons';
import type { TranslationKey } from '../../i18n/en';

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
  const liked = useStore((s) => s.liked);
  const userName = useStore((s) => s.userName);
  const setUserName = useStore((s) => s.setUserName);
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
    { to: '/create', label: t('nav.create'), icon: IconPaw },
    { to: '/explore', label: t('nav.explore'), icon: IconCompass },
    { to: '/collection', label: t('nav.collection'), icon: IconLayers },
  ];

  const likeCount = Object.values(liked).filter(Boolean).length;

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
                  <div className="stat-chip">
                    <b>{likeCount}</b>
                    <span>{t('profile.stats.likes')}</span>
                  </div>
                </div>
                <label className="field-label">{t('profile.name')}</label>
                <input
                  className="input"
                  value={userName}
                  placeholder={lang === 'zh' ? '旅行者' : 'Explorer'}
                  onChange={(e) => setUserName(e.target.value)}
                />
                <div className="faint small mt-1">{t('profile.hint')}</div>
                <button
                  className="btn btn-ghost w-full mt-2"
                  onClick={() => {
                    setProfileOpen(false);
                    navigate('/collection');
                  }}
                >
                  <IconLayers />
                  {t('nav.collection')}
                </button>
              </div>
            )}
          </div>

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
