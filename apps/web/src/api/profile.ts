import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  FollowListResponse,
  FollowResponse,
  ProfileResponse,
} from '@cat-planet/shared';
import { api } from './client';

export function useProfile(handle: string | undefined) {
  return useQuery({
    queryKey: ['profile', handle],
    queryFn: () => api<ProfileResponse>(`/u/${handle}`),
    enabled: !!handle,
    staleTime: 15_000,
  });
}

export function useFollowMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ handle, follow }: { handle: string; follow: boolean }): Promise<FollowResponse> =>
      follow
        ? api<FollowResponse>(`/u/${handle}/follow`, { method: 'POST' })
        : api<FollowResponse>(`/u/${handle}/follow`, { method: 'DELETE' }),
    onSuccess: (data) => {
      // reconcile the profile cache
      queryClient.setQueryData<ProfileResponse>(['profile', data.handle], (old) => {
        if (!old) return old;
        return {
          ...old,
          profile: { ...old.profile, followers: data.followers, followedByMe: data.following },
        };
      });
      // the following-scope feed & starfield change with every follow
      queryClient.invalidateQueries({ queryKey: ['feed', 'latest', 'all'] });
      queryClient.invalidateQueries({ queryKey: ['feed'] });
      queryClient.invalidateQueries({ queryKey: ['starfield'] });
    },
  });
}

export function useFollowList(kind: 'following' | 'followers', enabled = true) {
  return useQuery({
    queryKey: ['follow-list', kind],
    queryFn: () => api<FollowListResponse>(`/me/${kind}`),
    enabled,
    staleTime: 15_000,
  });
}
