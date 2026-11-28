
def patch(path, pairs):
    s = open(path, encoding='utf-8').read()
    for old, new in pairs:
        assert old in s, f"NOT FOUND in {path}: {old[:80]!r}"
        s = s.replace(old, new)
    open(path, 'w', encoding='utf-8', newline='\n').write(s)
    print('OK', path)

# ---------- App route ----------
patch('App.tsx', [
  ("const SettingsPage = lazy(() => import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })));",
   "const SettingsPage = lazy(() => import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })));\nconst ProfilePage = lazy(() => import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage })));"),
  ("            <Route path=\"/settings\" element={<SettingsPage />} />",
   "            <Route path=\"/settings\" element={<SettingsPage />} />\n            <Route path=\"/u/:handle\" element={<ProfilePage />} />"),
])

# ---------- PlanetCard: creator link + follow ----------
patch('components/PlanetCard.tsx', [
  ("""export interface PlanetCardData {
  id: string;
  planetName: string;
  catName: string;
  creator?: string;
  config: PlanetConfig;
  presetId: PresetId;
  likes: number;
  liked?: boolean;
  /** shown as a small corner badge when set */
  origin?: 'own' | 'imported';
}""",
   """export interface PlanetCardData {
  id: string;
  planetName: string;
  catName: string;
  creator?: string;
  /** creator's profile handle — enables the follow button and profile link */
  creatorHandle?: string;
  followedByMe?: boolean;
  config: PlanetConfig;
  presetId: PresetId;
  likes: number;
  liked?: boolean;
  /** shown as a small corner badge when set */
  origin?: 'own' | 'imported';
}"""),
  ("""  onOpen: (d: PlanetCardData) => void;
  onLike?: (id: string, liked: boolean) => void;
}) {""",
   """  onOpen: (d: PlanetCardData) => void;
  onLike?: (id: string, liked: boolean) => void;
  onFollow?: (handle: string, follow: boolean) => void;
}) {"""),
  ("""        <div className="planet-card-meta">
          <span className="theme-dot" style={{ background: theme.thumb.base }} />
          <span>{t(`theme.${data.config.theme}` as never)}</span>
          <span className="sep">·</span>
          <span>{data.catName}</span>
          {data.creator && (
            <>
              <span className="sep">·</span>
              <span>
                {t('explore.by')} {data.creator}
              </span>
            </>
          )}
        </div>""",
   """        <div className="planet-card-meta">
          <span className="theme-dot" style={{ background: theme.thumb.base }} />
          <span>{t(`theme.${data.config.theme}` as never)}</span>
          <span className="sep">·</span>
          <span>{data.catName}</span>
          {data.creator && (
            <>
              <span className="sep">·</span>
              {data.creatorHandle ? (
                <a
                  className="creator-link"
                  href={`#/u/${data.creatorHandle}`}
                  onClick={(e) => e.stopPropagation()}
                >
                  {data.creator}
                </a>
              ) : (
                <span>{data.creator}</span>
              )}
            </>
          )}
        </div>
        {onFollow && data.creatorHandle && data.creator !== undefined && (
          <button
            className={`follow-btn ${data.followedByMe ? 'following' : ''}`}
            onClick={(e) => {
              e.stopPropagation();
              onFollow(data.creatorHandle, !data.followedByMe);
            }}
          >
            {data.followedByMe ? t('profile.following') : t('profile.follow')}
          </button>
        )}"""),
])

# ---------- feed.ts: toCard carries creator handle/followedByMe ----------
patch('api/feed.ts', [
  ("""function toCard(p: FeedPlanet): PlanetCardData {
  return {
    id: p.id,
    planetName: p.name,
    catName: p.cat.name,
    creator: p.creator.displayName,
    config: p.config,
    presetId: p.cat.presetId as PlanetCardData['presetId'],
    likes: p.likeCount,
    liked: p.likedByMe,
  };
}""",
   """function toCard(p: FeedPlanet): PlanetCardData {
  return {
    id: p.id,
    planetName: p.name,
    catName: p.cat.name,
    creator: p.creator.displayName,
    creatorHandle: p.creator.handle ?? undefined,
    followedByMe: p.creator.followedByMe,
    config: p.config,
    presetId: p.cat.presetId as PlanetCardData['presetId'],
    likes: p.likeCount,
    liked: p.likedByMe,
  };
}"""),
  ("import type { FeedPlanet, FeedResponse, LikeResponse } from '@cat-planet/shared';",
   "import type { FeedPlanet, FeedResponse, LikeResponse } from '@cat-planet/shared';\nimport type { FeedSort } from './feed';\nvoid 0 as never;"),
])
