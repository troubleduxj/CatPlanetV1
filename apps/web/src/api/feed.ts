import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import type {
  FeedPlanet,
  FeedResponse,
  LikeResponse,
  StarfieldResponse,
} from '@cat-planet/shared';
import { api } from './client';
import type { PlanetCardData } from '../components/PlanetCard';
import type { ThemeId } from '../types';

export interface FeedPage {
  items: PlanetCardData[];
  nextCursor?: string;
}

function toCard(p: FeedPlanet): PlanetCardData {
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
    createdAt: p.createdAt,
  };
}

export type FeedSort = 'latest' | 'hot';

async function fetchFeed(params: {
  sort: FeedSort;
  theme: ThemeId | 'all';
  scope?: 'all' | 'following';
  cursor?: string;
}): Promise<FeedPage> {
  const search = new URLSearchParams({ sort: params.sort, theme: params.theme });
  if (params.scope && params.scope !== 'all') search.set('scope', params.scope);
  if (params.cursor) search.set('cursor', params.cursor);
  const res = await api<FeedResponse>(`/planets/feed?${search.toString()}`);
  return { items: res.planets.map(toCard), nextCursor: res.nextCursor };
}

export function useFeed(sort: FeedSort, theme: ThemeId | 'all', scope: 'all' | 'following' = 'all') {
  return useInfiniteQuery({
    queryKey: ['feed', sort, theme, scope],
    queryFn: ({ pageParam }) => fetchFeed({ sort, theme, scope, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor,
    staleTime: 30_000,
  });
}

async function fetchStarfield(params: {
  theme: ThemeId | 'all';
  scope: 'all' | 'following';
  limit: number;
}): Promise<PlanetCardData[]> {
  const search = new URLSearchParams({
    theme: params.theme,
    scope: params.scope,
    limit: String(params.limit),
  });
  const res = await api<StarfieldResponse>(`/planets/starfield?${search.toString()}`);
  return res.planets.map(toCard);
}

/** Curated blend of popular & newly lit public planets for the 3D Cat Starfield. */
export function useStarfield(
  theme: ThemeId | 'all' = 'all',
  scope: 'all' | 'following' = 'all',
  limit = 80,
) {
  return useQuery({
    queryKey: ['starfield', theme, scope, limit],
    queryFn: () => fetchStarfield({ theme, scope, limit }),
    staleTime: 45_000,
    retry: 1,
  });
}

/** Flattens every cached feed page into one card list. */
export function flattenFeed(
  data:
    | { pages: FeedPage[] }
    | undefined,
): PlanetCardData[] {
  return data?.pages.flatMap((p) => p.items) ?? [];
}

/** Optimistic like/unlike — `like` is the TARGET state. Reconciles with the server. */
export function useLikeMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, like }: { id: string; like: boolean }): Promise<LikeResponse> =>
      like
        ? api<LikeResponse>(`/planets/${id}/like`, { method: 'POST' })
        : api<LikeResponse>(`/planets/${id}/like`, { method: 'DELETE' }),
    onMutate: async ({ id, like }) => {
      queryClient.setQueriesData<{ pages: FeedPage[] }>({ queryKey: ['feed'] }, (old) => {
        if (!old) return old;
        return {
          ...old,
          pages: old.pages.map((page) => ({
            ...page,
            items: page.items.map((item) =>
              item.id === id
                ? {
                    ...item,
                    liked: like,
                    likes: Math.max(0, item.likes + (like ? 1 : -1)),
                  }
                : item,
            ),
          })),
        };
      });
      queryClient.setQueriesData<PlanetCardData[]>({ queryKey: ['starfield'] }, (old) => {
        if (!old) return old;
        return old.map((item) =>
          item.id === id
            ? { ...item, liked: like, likes: Math.max(0, item.likes + (like ? 1 : -1)) }
            : item,
        );
      });
    },
    onSuccess: (data) => {
      // server truth wins (handles races / dedup)
      queryClient.setQueriesData<{ pages: FeedPage[] }>({ queryKey: ['feed'] }, (old) => {
        if (!old) return old;
        return {
          ...old,
          pages: old.pages.map((page) => ({
            ...page,
            items: page.items.map((item) =>
              item.id === data.planetId
                ? { ...item, liked: data.likedByMe, likes: data.likeCount }
                : item,
            ),
          })),
        };
      });
      queryClient.setQueriesData<PlanetCardData[]>({ queryKey: ['starfield'] }, (old) => {
        if (!old) return old;
        return old.map((item) =>
          item.id === data.planetId
            ? { ...item, liked: data.likedByMe, likes: data.likeCount }
            : item,
        );
      });
    },
    onError: () => {
      queryClient.invalidateQueries({ queryKey: ['feed'] });
      queryClient.invalidateQueries({ queryKey: ['starfield'] });
    },
  });
}
