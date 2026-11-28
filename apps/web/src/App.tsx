import { useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { NavBar } from './components/layout/NavBar';
import { Toasts } from './components/ui/Toasts';
import { LandingPage } from './pages/LandingPage';
import { CreatePage } from './pages/CreatePage';
import { StudioPage } from './pages/StudioPage';
import { MyPlanetPage } from './pages/MyPlanetPage';
import { ExplorePage } from './pages/ExplorePage';
import { CollectionPage } from './pages/CollectionPage';
import { useI18n } from './i18n';
import { IconPaw } from './components/ui/Icons';

function Footer() {
  const { t } = useI18n();
  return (
    <footer className="footer">
      <div className="container footer-inner">
        <div className="row">
          <span className="logo-mark" style={{ width: 28, height: 28 }}>
            <IconPaw style={{ color: '#e3b04b', width: 17, height: 17 }} />
          </span>
          <span className="muted">{t('landing.footer.note')}</span>
        </div>
        <span className="faint small">{t('landing.footer.rights')}</span>
      </div>
    </footer>
  );
}

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [pathname]);
  return null;
}

export default function App() {
  const { pathname } = useLocation();
  const immersive = pathname.startsWith('/planet');

  return (
    <>
      <ScrollToTop />
      {!immersive && <NavBar />}
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/create" element={<CreatePage />} />
        <Route path="/studio" element={<StudioPage />} />
        <Route path="/planet" element={<MyPlanetPage />} />
        <Route path="/explore" element={<ExplorePage />} />
        <Route path="/collection" element={<CollectionPage />} />
        <Route path="*" element={<LandingPage />} />
      </Routes>
      {!immersive && <Footer />}
      <Toasts />
    </>
  );
}
