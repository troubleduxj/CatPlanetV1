import { useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useI18n } from '../i18n';
import { useStore } from '../store/useStore';
import { api } from '../api/client';
import { buildLoginPath } from './AuthGate';
import type { Comment } from '@cat-planet/shared';

/**
 * Comment thread for a PUBLIC planet. Registered users can post; the author
 * of a comment and the planet owner can soft-delete entries.
 */
export function CommentsPanel({
  planetId,
  compact = false,
}: {
  planetId: string;
  compact?: boolean;
}) {
  const { t, lang } = useI18n();
  const location = useLocation();
  const queryClient = useQueryClient();
  const sessionUser = useStore((s) => s.sessionUser);
  const registered = sessionUser?.registered ?? false;
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const isSample = planetId.startsWith('sp-');

  const feed = useQuery({
    queryKey: ['comments', planetId],
    enabled: !isSample,
    queryFn: async () => {
      const res = await api<{ comments: Comment[]; nextCursor?: string }>(
        `/planets/${planetId}/comments?limit=${compact ? 10 : 30}`,
      );
      return res;
    },
    staleTime: 10_000,
  });

  const postMutation = useMutation({
    mutationFn: (body: string) =>
      api<Comment>(`/planets/${planetId}/comments`, {
        method: 'POST',
        body: JSON.stringify({ body }),
      }),
    onSuccess: (created) => {
      setDraft('');
      queryClient.setQueryData<{ comments: Comment[]; nextCursor?: string }>(
        ['comments', planetId],
        (old) => (old ? { ...old, comments: [created, ...old.comments] } : { comments: [created] }),
      );
    },
    onError: (e) => {
      const m = e instanceof Error ? e.message : '';
      setError(m.includes('429') ? t('comments.error.rate') : t('comments.error.generic'));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api<{ ok: boolean }>(`/comments/${id}`, { method: 'DELETE' }),
    onSuccess: (_data, id) => {
      queryClient.setQueryData<{ comments: Comment[]; nextCursor?: string }>(
        ['comments', planetId],
        (old) =>
          old
            ? {
                ...old,
                comments: old.comments.map((c) => (c.id === id ? { ...c, deleted: true, body: '' } : c)),
              }
            : old,
      );
    },
  });

  const comments = useMemo(() => feed.data?.comments ?? [], [feed.data]);
  const dateFmt = (iso: string) =>
    new Date(iso).toLocaleDateString(lang === 'zh' ? 'zh-CN' : 'en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    setError('');
    postMutation.mutate(draft.trim());
  };

  return (
    <div className="comments-panel" data-compact={compact}>
      {!compact && <h3 className="display" style={{ fontSize: 20 }}>{t('comments.title')}</h3>}

      {registered ? (
        <form className="comments-form stack" onSubmit={submit} style={{ gap: 10 }}>
          <textarea
            className="textarea"
            value={draft}
            maxLength={500}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={t('comments.placeholder')}
            rows={compact ? 2 : 3}
          />
          {error && <div className="form-error">{error}</div>}
          <div className="row-between">
            <span className="faint small">{draft.length}/500</span>
            <button className="btn btn-primary btn-sm" type="submit" disabled={postMutation.isPending || !draft.trim()}>
              {t('comments.send')}
            </button>
          </div>
        </form>
      ) : (
        <div className="comments-upgrade">
          <p className="small">{t('comments.upgradeDesc')}</p>
          <a className="btn btn-ghost btn-sm" href={`#${buildLoginPath(`${location.pathname}${location.search}`)}`}>
            {t('comments.upgradeCta')}
          </a>
        </div>
      )}

      <div className="comments-list">
        {feed.isLoading ? (
          <p className="faint small">…</p>
        ) : comments.length === 0 ? (
          <p className="faint small">{t('comments.empty')}</p>
        ) : (
          comments.map((c) => (
            <div key={c.id} className={`comment-item ${c.deleted ? 'deleted' : ''}`}>
              <div className="row-between">
                <span className="comment-author">
                  {c.deleted ? (
                    <span className="faint">{t('comments.deleted')}</span>
                  ) : (
                    <>
                      <b>{c.author.displayName}</b>
                      {c.author.handle && <span className="faint small"> · /u/{c.author.handle}</span>}
                    </>
                  )}
                </span>
                <span className="faint small">{dateFmt(c.createdAt)}</span>
              </div>
              <div className="comment-body">{c.deleted ? <span className="faint">{t('comments.deleted')}</span> : c.body}</div>
              {!compact && c.canDelete && (
                <button
                  className="mini-icon-btn danger"
                  title={t('common.delete')}
                  onClick={() => deleteMutation.mutate(c.id)}
                >
                  <svg viewBox="0 0 24 24" width={14} height={14} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round">
                    <path d="M4.5 6.5h15M9.5 6.5V5a1.5 1.5 0 0 1 1.5-1.5h2A1.5 1.5 0 0 1 14.5 5v1.5M6.5 6.5 7.3 19a1.5 1.5 0 0 0 1.5 1.4h6.4a1.5 1.5 0 0 0 1.5-1.4l.8-12.5" />
                  </svg>
                </button>
              )}
            </div>
          ))
        )}
      </div>

      {compact && comments.length > 0 && (
        <a className="faint small" href={`#/planet?id=${planetId}`}>
          {t('comments.viewAll')}
        </a>
      )}
    </div>
  );
}
