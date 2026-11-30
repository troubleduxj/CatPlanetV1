import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  AdminUpdateUserRequest,
  AdminUsersFilter,
  AdminUsersResponse,
} from '@cat-planet/shared';
import { api } from './client';

export function useAdminUsers(params: {
  q: string;
  status: AdminUsersFilter;
  page: number;
  limit?: number;
  enabled?: boolean;
}) {
  const { q, status, page, limit = 25, enabled = true } = params;
  return useQuery({
    queryKey: ['admin-users', q.trim(), status, page, limit],
    enabled,
    queryFn: () => {
      const sp = new URLSearchParams({
        status,
        page: String(page),
        limit: String(limit),
      });
      if (q.trim()) sp.set('q', q.trim());
      return api<AdminUsersResponse>(`/admin/users?${sp.toString()}`);
    },
    staleTime: 10_000,
    retry: 0,
  });
}

export function useAdminUpdateUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: AdminUpdateUserRequest }) =>
      api<{ ok: boolean }>(`/admin/users/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
    },
  });
}

export function useAdminDeleteUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      api<{ ok: boolean; id: string }>(`/admin/users/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
    },
  });
}
