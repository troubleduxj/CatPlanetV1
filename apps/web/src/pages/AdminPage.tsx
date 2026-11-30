import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { AdminUserItem, AdminUsersFilter } from '@cat-planet/shared';
import { useAdminDeleteUser, useAdminUpdateUser, useAdminUsers } from '../api/admin';
import { AuthGate, useIsLoggedIn } from '../components/AuthGate';
import { Modal } from '../components/ui/Modal';
import {
  IconChevronLeft,
  IconChevronRight,
  IconEdit,
  IconRotate,
  IconTrash,
  IconUser,
} from '../components/ui/Icons';
import { useI18n } from '../i18n';
import { useStore, useUIStore } from '../store/useStore';
import type { TranslationKey } from '../types';

const STATUS_FILTERS: AdminUsersFilter[] = ['all', 'registered', 'anonymous', 'disabled', 'admin'];

export function AdminPage() {
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const isLoggedIn = useIsLoggedIn();
  const sessionUser = useStore((s) => s.sessionUser);
  const pushToast = useUIStore((s) => s.pushToast);

  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [status, setStatus] = useState<AdminUsersFilter>('all');
  const [page, setPage] = useState(1);

  const [editingUser, setEditingUser] = useState<AdminUserItem | null>(null);
  const [editName, setEditName] = useState('');
  const [confirmDeleteUser, setConfirmDeleteUser] = useState<AdminUserItem | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
      setPage(1);
    }, 280);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const isAdmin = Boolean(sessionUser?.registered && sessionUser.role === 'admin');
  const usersQuery = useAdminUsers({
    q: debouncedQuery,
    status,
    page,
    limit: 20,
    enabled: isAdmin,
  });
  const updateMutation = useAdminUpdateUser();
  const deleteMutation = useAdminDeleteUser();

  if (!isLoggedIn) {
    return (
      <AuthGate
        titleKey="admin.gate.loginTitle"
        descKey="admin.gate.loginDesc"
      />
    );
  }

  if (!isAdmin) {
    return (
      <main className="page page-pad">
        <div className="container">
          <div className="empty-state auth-gate-card" style={{ paddingTop: 48 }}>
            <div className="glyph">
              <IconUser width={36} height={36} />
            </div>
            <div className="kicker no-rule" style={{ marginBottom: 10 }}>
              403 · {t('admin.kicker')}
            </div>
            <h1 className="display" style={{ fontSize: 'clamp(24px, 3.6vw, 32px)' }}>
              {t('admin.denied.title')}
            </h1>
            <p>{t('admin.denied.desc')}</p>
            <button className="btn btn-primary" onClick={() => navigate('/')}>
              {t('admin.denied.backHome')}
            </button>
          </div>
        </div>
      </main>
    );
  }

  const data = usersQuery.data;
  const summary = data?.summary;
  const rows = data?.users ?? [];

  const formatDate = (iso: string) =>
    new Date(iso).toLocaleDateString(lang === 'zh' ? 'zh-CN' : 'en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });

  const runUpdate = async (
    user: AdminUserItem,
    patch: Parameters<typeof updateMutation.mutateAsync>[0]['patch'],
    successKey: TranslationKey,
  ) => {
    try {
      await updateMutation.mutateAsync({ id: user.id, patch });
      pushToast(t(successKey));
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('cannot_modify_self')) pushToast(t('admin.err.self'), 'info');
      else if (msg.includes('protected_admin')) pushToast(t('admin.err.protected'), 'info');
      else if (msg.includes('cannot_promote_anonymous')) pushToast(t('admin.err.anonAdmin'), 'info');
      else pushToast(t('admin.err.actionFailed'), 'info');
    }
  };

  const openEditModal = (u: AdminUserItem) => {
    setEditingUser(u);
    setEditName(u.displayName);
  };

  const submitEditName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser || !editName.trim()) return;
    await runUpdate(editingUser, { displayName: editName.trim() }, 'admin.toast.updated');
    setEditingUser(null);
  };

  const confirmDelete = async () => {
    if (!confirmDeleteUser) return;
    try {
      await deleteMutation.mutateAsync(confirmDeleteUser.id);
      pushToast(t('admin.toast.deleted'));
      setConfirmDeleteUser(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('cannot_delete_self')) pushToast(t('admin.err.self'), 'info');
      else if (msg.includes('protected_admin')) pushToast(t('admin.err.protected'), 'info');
      else pushToast(t('admin.err.actionFailed'), 'info');
    }
  };

  const busy = updateMutation.isPending || deleteMutation.isPending;

  return (
    <main className="page page-pad">
      <div className="container" style={{ paddingBottom: 88 }}>
        <div className="section-head" style={{ marginBottom: 24 }}>
          <div>
            <div className="kicker">{t('admin.kicker')}</div>
            <h1 className="display" style={{ marginTop: 12, marginBottom: 8 }}>
              {t('admin.title')}
            </h1>
            <p className="subtitle">{t('admin.subtitle')}</p>
          </div>
          <button
            className="btn btn-ghost"
            onClick={() => usersQuery.refetch()}
            disabled={usersQuery.isFetching}
          >
            <IconRotate width={16} height={16} />
            <span>{t('admin.refresh')}</span>
          </button>
        </div>

        {/* Summary KPI Strip */}
        <div className="admin-stats-grid">
          <div className="admin-stat-card">
            <span className="admin-stat-label">{t('admin.stat.total')}</span>
            <strong className="admin-stat-value">{summary?.totalUsers ?? '—'}</strong>
          </div>
          <div className="admin-stat-card">
            <span className="admin-stat-label">{t('admin.stat.registered')}</span>
            <strong className="admin-stat-value">{summary?.registeredUsers ?? '—'}</strong>
          </div>
          <div className="admin-stat-card">
            <span className="admin-stat-label">{t('admin.stat.anonymous')}</span>
            <strong className="admin-stat-value">{summary?.anonymousUsers ?? '—'}</strong>
          </div>
          <div className="admin-stat-card">
            <span className="admin-stat-label">{t('admin.stat.disabled')}</span>
            <strong className="admin-stat-value is-danger">{summary?.disabledUsers ?? '—'}</strong>
          </div>
          <div className="admin-stat-card">
            <span className="admin-stat-label">{t('admin.stat.admins')}</span>
            <strong className="admin-stat-value is-accent">{summary?.adminUsers ?? '—'}</strong>
          </div>
        </div>

        {/* Search & Status Filters */}
        <div className="admin-toolbar">
          <input
            className="input admin-search"
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder={t('admin.searchPh')}
            aria-label={t('admin.searchPh')}
          />
          <div className="chip-row">
            {STATUS_FILTERS.map((f) => (
              <button
                key={f}
                className={`chip ${status === f ? 'selected' : ''}`}
                onClick={() => {
                  setStatus(f);
                  setPage(1);
                }}
              >
                {t(`admin.filter.${f}` as TranslationKey)}
              </button>
            ))}
          </div>
        </div>

        {/* User Table */}
        {usersQuery.isLoading ? (
          <div className="admin-panel center" style={{ padding: 48 }}>
            <p className="muted">{t('admin.loading')}</p>
          </div>
        ) : usersQuery.isError ? (
          <div className="admin-panel empty-state" style={{ padding: 48 }}>
            <h2 className="display" style={{ fontSize: 22 }}>
              {t('admin.error.loadTitle')}
            </h2>
            <p>{t('admin.error.loadDesc')}</p>
            <button className="btn btn-ghost" onClick={() => usersQuery.refetch()}>
              {t('explore.retry')}
            </button>
          </div>
        ) : rows.length === 0 ? (
          <div className="admin-panel empty-state" style={{ padding: 48 }}>
            <h2 className="display" style={{ fontSize: 20 }}>
              {t('admin.empty')}
            </h2>
          </div>
        ) : (
          <div className="admin-panel">
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>{t('admin.col.user')}</th>
                    <th>{t('admin.col.status')}</th>
                    <th>{t('admin.col.activity')}</th>
                    <th>{t('admin.col.joined')}</th>
                    <th style={{ textAlign: 'right' }}>{t('admin.col.actions')}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((u) => {
                    const isMe = sessionUser?.id === u.id;
                    const locked = isMe || u.isEnvAdmin;

                    return (
                      <tr key={u.id} className={u.disabled ? 'is-disabled-row' : ''}>
                        <td>
                          <div className="admin-user-cell">
                            <div className="admin-user-name-row">
                              <strong>{u.displayName}</strong>
                              {isMe && (
                                <span className="star-badge star-badge-own">{t('admin.badge.you')}</span>
                              )}
                              {u.isEnvAdmin ? (
                                <span className="star-badge star-badge-own">{t('admin.badge.superAdmin')}</span>
                              ) : u.role === 'admin' ? (
                                <span className="star-badge star-badge-own">{t('admin.badge.admin')}</span>
                              ) : null}
                            </div>
                            <div className="admin-user-sub">
                              <span>{u.email ?? t('admin.anonymousEmail')}</span>
                              {u.handle && (
                                <>
                                  <span className="sep">·</span>
                                  <a className="creator-link" href={`#/u/${u.handle}`}>
                                    /u/{u.handle}
                                  </a>
                                </>
                              )}
                            </div>
                            <button
                              type="button"
                              className="admin-user-id"
                              title={u.id}
                              onClick={() => {
                                navigator.clipboard?.writeText(u.id).catch(() => undefined);
                                pushToast(t('admin.toast.idCopied'), 'info');
                              }}
                            >
                              ID: {u.id.slice(0, 12)}…
                            </button>
                          </div>
                        </td>

                        <td>
                          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                            {u.disabled ? (
                              <span className="admin-pill is-danger">{t('admin.status.disabled')}</span>
                            ) : u.registered ? (
                              <span className="admin-pill is-ok">{t('admin.status.active')}</span>
                            ) : (
                              <span className="admin-pill is-muted">{t('admin.status.anonymous')}</span>
                            )}
                          </div>
                        </td>

                        <td>
                          <div className="admin-metrics">
                            <span>{t('admin.metric.cats', { n: u.catCount })}</span>
                            <span>
                              {t('admin.metric.planets', {
                                n: u.planetCount,
                                pub: u.publicPlanetCount,
                              })}
                            </span>
                            <span>{t('admin.metric.comments', { n: u.commentCount })}</span>
                            <span>{t('admin.metric.likes', { n: u.likeCountGiven })}</span>
                          </div>
                        </td>

                        <td className="small muted">{formatDate(u.createdAt)}</td>

                        <td>
                          <div className="admin-actions">
                            <button
                              className="btn btn-ghost btn-sm"
                              disabled={busy}
                              onClick={() => openEditModal(u)}
                              title={t('admin.action.editName')}
                            >
                              <IconEdit width={13} height={13} />
                              <span>{t('admin.action.editName')}</span>
                            </button>

                            <button
                              className="btn btn-ghost btn-sm"
                              disabled={busy || isMe}
                              onClick={() =>
                                runUpdate(u, { revokeSessions: true }, 'admin.toast.revoked')
                              }
                            >
                              {t('admin.action.forceLogout')}
                            </button>

                            {u.registered && !locked && (
                              <button
                                className="btn btn-ghost btn-sm"
                                disabled={busy}
                                onClick={() =>
                                  runUpdate(
                                    u,
                                    { role: u.role === 'admin' ? 'user' : 'admin' },
                                    u.role === 'admin'
                                      ? 'admin.toast.demoted'
                                      : 'admin.toast.promoted',
                                  )
                                }
                              >
                                {u.role === 'admin'
                                  ? t('admin.action.demote')
                                  : t('admin.action.promote')}
                              </button>
                            )}

                            {!locked && (
                              <button
                                className={`btn btn-sm ${u.disabled ? 'btn-ghost' : 'btn-danger'}`}
                                disabled={busy}
                                onClick={() =>
                                  runUpdate(
                                    u,
                                    { disabled: !u.disabled },
                                    u.disabled ? 'admin.toast.enabled' : 'admin.toast.disabled',
                                  )
                                }
                              >
                                {u.disabled ? t('admin.action.enable') : t('admin.action.disable')}
                              </button>
                            )}

                            {!locked && (
                              <button
                                className="btn btn-danger btn-sm"
                                disabled={busy}
                                onClick={() => setConfirmDeleteUser(u)}
                                title={t('admin.action.delete')}
                                aria-label={t('admin.action.delete')}
                              >
                                <IconTrash width={13} height={13} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            {data && data.totalPages > 1 && (
              <div className="admin-pagination">
                <span className="small muted">
                  {t('admin.pageInfo', {
                    page: data.page,
                    totalPages: data.totalPages,
                    total: data.total,
                  })}
                </span>
                <div className="row" style={{ gap: 8 }}>
                  <button
                    className="btn btn-ghost btn-sm"
                    disabled={page <= 1 || usersQuery.isFetching}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    <IconChevronLeft width={14} height={14} />
                    <span>{t('admin.prev')}</span>
                  </button>
                  <button
                    className="btn btn-ghost btn-sm"
                    disabled={page >= data.totalPages || usersQuery.isFetching}
                    onClick={() => setPage((p) => Math.min(data.totalPages, p + 1))}
                  >
                    <span>{t('admin.next')}</span>
                    <IconChevronRight width={14} height={14} />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Edit Display Name Modal */}
      {editingUser && (
        <Modal small title={t('admin.modal.editTitle')} onClose={() => setEditingUser(null)}>
          <form className="modal-body stack" onSubmit={submitEditName}>
            <p className="muted small">
              {editingUser.email ?? editingUser.id}
            </p>
            <div className="field">
              <label className="field-label">{t('profile.name')}</label>
              <input
                className="input"
                required
                maxLength={30}
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                autoFocus
              />
            </div>
            <div className="row" style={{ justifyContent: 'flex-end', gap: 10 }}>
              <button type="button" className="btn btn-ghost" onClick={() => setEditingUser(null)}>
                {t('common.cancel')}
              </button>
              <button type="submit" className="btn btn-primary" disabled={busy || !editName.trim()}>
                {t('common.save')}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Permanent Delete Confirmation Modal */}
      {confirmDeleteUser && (
        <Modal
          small
          title={t('admin.modal.deleteTitle', { name: confirmDeleteUser.displayName })}
          onClose={() => setConfirmDeleteUser(null)}
        >
          <div className="modal-body stack">
            <p className="muted">
              {t('admin.modal.deleteDesc', {
                email: confirmDeleteUser.email ?? confirmDeleteUser.id,
                planets: confirmDeleteUser.planetCount,
              })}
            </p>
            <div className="row" style={{ justifyContent: 'flex-end', gap: 10 }}>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setConfirmDeleteUser(null)}
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                className="btn btn-danger"
                disabled={busy}
                onClick={confirmDelete}
              >
                {t('admin.action.delete')}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </main>
  );
}
