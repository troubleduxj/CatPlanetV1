import { Suspense, lazy, useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { NavBar } from './components/layout/NavBar';
import { Toasts } from './components/ui/Toasts';
import { ErrorBoundary } from './app/ErrorBoundary';
import { PageLoader } from './app/PageLoader';
import { useI18n } from './i18n';
import { IconPaw } from './components/ui/Icons';

/* route-level code splitting: three.js lands in the page chunks that need it */
const LandingPage = lazy(() => import('./pages/LandingPage').then((m) => ({ default: m.LandingPage })));
const CreatePage = lazy(() => import('./pages/CreatePage').then((m) => ({ default: m.CreatePage })));
const StudioPage = lazy(() => import('./pages/StudioPage').then((m) => ({ default: m.StudioPage })));
const MyPlanetPage = lazy(() => import('./pages/MyPlanetPage').then((m) => ({ default: m.MyPlanetPage })));
const ExplorePage = lazy(() => import('./pages/ExplorePage').then((m) => ({ default: m.ExplorePage })));
const CollectionPage = lazy(() => import('./pages/CollectionPage').then((m) => ({ default: m.CollectionPage })));
const LoginPage = lazy(() => import('./pages/LoginPage').then((m) => ({ default: m.LoginPage })));
const SettingsPage = lazy(() => import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })));
const ProfilePage = lazy(() => import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage })));
const AdminPage = lazy(() => import('./pages/AdminPage').then((m) => ({ default: m.AdminPage })));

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
      <ErrorBoundary>
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/create" element={<CreatePage />} />
            <Route path="/studio" element={<StudioPage />} />
            <Route path="/planet" element={<MyPlanetPage />} />
            <Route path="/explore" element={<ExplorePage />} />
            <Route path="/collection" element={<CollectionPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/u/:handle" element={<ProfilePage />} />
            <Route path="/admin" element={<AdminPage />} />
            <Route path="*" element={<LandingPage />} />
          </Routes>
        </Suspense>
      </ErrorBoundary>
      {!immersive && <Footer />}
      <Toasts />
    </>
  );
}
