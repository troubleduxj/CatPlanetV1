import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useI18n } from '../i18n';
import { useProfile, useFollowMutation } from '../api/profile';
import { useLikeMutation } from '../api/feed';
import { useUIStore } from '../store/useStore';
import { CatAvatar } from '../components/CatAvatar';
import { PlanetCard, type PlanetCardData } from '../components/PlanetCard';
import { buildLoginPath, useIsLoggedIn } from '../components/AuthGate';
import { ErrorBoundary } from '../app/ErrorBoundary';
import { IconChevronLeft } from '../components/ui/Icons';

export function ProfilePage() {
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const { handle = '' } = useParams();
  const isLoggedIn = useIsLoggedIn();
  const pushToast = useUIStore((s) => s.pushToast);
  const profile = useProfile(handle);
  const followMutation = useFollowMutation();
  const likeMutation = useLikeMutation();
  const [likeState, setLikeState] = useState<Record<string, boolean>>({});

  if (profile.isLoading) {
    return (
      <main className="page page-pad">
        <div className="container" style={{ minHeight: '50vh' }}>
          <div className="loader-orbit" style={{ margin: '120px auto' }} />
        </div>
      </main>
    );
  }

  if (profile.isError || !profile.data) {
    return (
      <main className="page page-pad">
        <div className="container">
          <div className="empty-state">
            <div className="glyph">
              <IconChevronLeft />
            </div>
            <h2 className="display">{t('profile.notFound')}</h2>
            <button className="btn btn-ghost" onClick={() => navigate(-1)}>
              {t('common.back')}
            </button>
          </div>
        </div>
      </main>
    );
  }

  const { profile: pr, planets } = profile.data;
  const dateFmt = new Date(pr.createdAt).toLocaleDateString(lang === 'zh' ? 'zh-CN' : 'en-US', {
    year: 'numeric',
    month: 'long',
  });

  const openPlanet = (d: PlanetCardData) => navigate(`/planet?id=${d.id}`);
  const like = (id: string, nextLiked: boolean) => {
    if (!isLoggedIn) {
      pushToast(t('auth.toast.loginToBless'), 'info');
      navigate(buildLoginPath(`/u/${handle}`));
      return Promise.resolve();
    }
    setLikeState((s) => ({ ...s, [id]: nextLiked }));
    return likeMutation.mutateAsync({ id, like: nextLiked }).catch(() => {
      setLikeState((s) => ({ ...s, [id]: !nextLiked }));
    });
  };
  const toggleFollow = () => {
    if (!isLoggedIn) {
      pushToast(t('auth.toast.loginToFollow'), 'info');
      navigate(buildLoginPath(`/u/${handle}`));
      return;
    }
    followMutation.mutateAsync({ handle: pr.handle, follow: !pr.followedByMe }).catch(() => undefined);
  };

  return (
    <main className="page page-pad">
      <div className="container" style={{ maxWidth: 980, paddingBottom: 80 }}>
        <button className="btn btn-quiet" onClick={() => navigate(-1)}>
          ← {t('common.back')}
        </button>

        <div className="profile-head">
          <CatAvatar presetId={(planets[0]?.cat.presetId as never) ?? 'orange-tabby'} size={88} />
          <div className="profile-head-info">
            <h1 className="display" style={{ fontSize: 34 }}>
              {pr.displayName}
            </h1>
            <div className="faint small">/u/{pr.handle}</div>
            {pr.bio && <p className="muted small" style={{ marginTop: 8 }}>{pr.bio}</p>}
            <div className="row profile-stats">
              <span>
                <b>{pr.planetCount}</b> {t('profile.stats.planets')}
              </span>
              <span>
                <b>{pr.followers}</b> {t('profile.stats.followers')}
              </span>
              <span>
                <b>{pr.following}</b> {t('profile.stats.following')}
              </span>
              <span className="faint">{t('profile.joined')} {dateFmt}</span>
            </div>
          </div>
          <div className="profile-head-action">
            {pr.isMe ? (
              <span className="meta-pill">{t('profile.thisIsYou')}</span>
            ) : (
              <button
                className={`btn ${pr.followedByMe ? 'btn-ghost' : 'btn-primary'}`}
                disabled={followMutation.isPending}
                onClick={toggleFollow}
              >
                {pr.followedByMe ? t('profile.unfollow') : t('profile.follow')}
              </button>
            )}
          </div>
        </div>

        <h2 className="display" style={{ fontSize: 22, margin: '34px 0 18px' }}>
          {t('profile.planetsTitle')}
        </h2>
        {planets.length === 0 ? (
          <p className="muted">{t('profile.noPublicPlanets')}</p>
        ) : (
          <ErrorBoundary>
            <div className="card-grid">
              {planets.map((p) => {
                const card: PlanetCardData = {
                  id: p.id,
                  planetName: p.name,
                  catName: p.cat.name,
                  creator: p.creator.displayName,
                  config: p.config,
                  presetId: p.cat.presetId as PlanetCardData['presetId'],
                  likes: p.likeCount + (likeState[p.id] ? 1 : 0),
                  liked: Boolean(likeState[p.id]),
                };
                return (
                  <PlanetCard
                    key={p.id}
                    data={card}
                    onOpen={openPlanet}
                    onLike={like}
                    thumbUrl={p.thumbnailUrl || undefined}
                  />
                );
              })}
            </div>
          </ErrorBoundary>
        )}
        {likeState && null /* optimistic like state consumed above */}
      </div>
    </main>
  );
}
