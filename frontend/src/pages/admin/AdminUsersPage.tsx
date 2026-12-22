import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { errorMessage, usersApi } from '../../api';
import type { Page, UserAdminUpdate, UserRead } from '../../api/types';
import { useAuth } from '../../auth/AuthContext';
import { translate, useI18n, type I18nValue } from '../../i18n/admin';
import { cn } from '../../lib/cn';
import { formatDate } from '../../lib/format';
import { pageCount, pageToOffset } from '../../lib/pagination';
import { queryKeys } from '../../lib/queryKeys';
import { systemText } from '../../lib/systemText';
import { useDocumentTitle } from '../../lib/useDocumentTitle';
import {
  Alert,
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  PageHeader,
  Pagination,
  Switch,
  Table,
  tableCell,
  useToast,
} from '../../ui';
import { TableSkeletonRows } from './components/TableSkeletonRows';
import { useAdminReadOnly } from './hooks/useAdminReadOnly';
import { useListParams } from './hooks/useListParams';
import shared from './admin.module.css';
import styles from './AdminUsersPage.module.css';

export const ADMIN_USERS_PAGE_SIZE = 20;
const COLUMNS = 6;
const SELF_HINT_ID = 'admin-users-self-hint';

interface PendingChange {
  user: UserRead;
  data: UserAdminUpdate;
}

function confirmCopy(t: I18nValue['t'], { user, data }: PendingChange) {
  const { email } = user;
  if (data.is_active === false) {
    return {
      title: t('adminUsers.blockTitle'),
      message: t('adminUsers.blockText', { email }),
      confirmLabel: t('adminUsers.block'),
      tone: 'danger' as const,
    };
  }
  if (data.is_admin === true) {
    return {
      title: t('adminUsers.grantTitle'),
      message: t('adminUsers.grantText', { email }),
      confirmLabel: t('adminUsers.grant'),
      tone: 'primary' as const,
    };
  }
  return {
    title: t('adminUsers.revokeTitle'),
    message: t('adminUsers.revokeText', { email }),
    confirmLabel: t('adminUsers.revoke'),
    tone: 'danger' as const,
  };
}

function successMessage({ email, is_active, is_admin }: UserRead, data: UserAdminUpdate): string {
  if (data.is_active !== undefined) {
    return translate(is_active ? 'adminUsers.unblockedDone' : 'adminUsers.blockedDone', { email });
  }
  return translate(is_admin ? 'adminUsers.grantedDone' : 'adminUsers.revokedDone', { email });
}

export default function AdminUsersPage() {
  const { t } = useI18n();
  useDocumentTitle(t('admin.pageTitle', { section: t('layout.adminUsers') }));
  const toast = useToast();
  const queryClient = useQueryClient();
  const { user: me, refreshUser } = useAuth();
  const { page, setPage } = useListParams();
  const { readOnly, disabledProps } = useAdminReadOnly();

  const params = { limit: ADMIN_USERS_PAGE_SIZE, offset: pageToOffset(page, ADMIN_USERS_PAGE_SIZE) };
  const usersQuery = useQuery({
    queryKey: queryKeys.users.list(params),
    queryFn: ({ signal }) => usersApi.listUsers(params, signal),
    placeholderData: keepPreviousData,
  });
  const data = usersQuery.data;

  const [confirm, setConfirm] = useState<PendingChange | null>(null);

  const mutation = useMutation({
    mutationFn: ({ user, data: body }: PendingChange) => usersApi.updateUser(user.id, body),
    onSuccess: (updated, { data: body }) => {
      setConfirm(null);
      queryClient.setQueryData(queryKeys.users.detail(updated.id), updated);
      queryClient.setQueriesData<Page<UserRead>>({ queryKey: queryKeys.users.list() }, (old) =>
        old ? { ...old, items: old.items.map((u) => (u.id === updated.id ? updated : u)) } : old,
      );
      void queryClient.invalidateQueries({ queryKey: queryKeys.users.all });
      if (me && updated.id === me.id) void refreshUser();
      toast.success(successMessage(updated, body));
    },
    onError: (error) => {
      setConfirm(null);
      toast.error(errorMessage(error));
    },
  });

  const requestChange = (change: PendingChange) => {
    // Unblocking needs no confirmation; blocking and admin-rights changes do.
    if (change.data.is_active === true) mutation.mutate(change);
    else setConfirm(change);
  };

  const pendingUserId = mutation.isPending ? mutation.variables.user.id : null;
  const dialog = confirm ? confirmCopy(t, confirm) : null;

  let content;
  if (usersQuery.isError && !data) {
    content = (
      <ErrorState
        title={t('adminUsers.loadError')}
        error={usersQuery.error}
        onRetry={() => void usersQuery.refetch()}
        retrying={usersQuery.isFetching}
      />
    );
  } else if (data && data.items.length === 0) {
    content =
      data.total > 0 ? (
        <EmptyState
          icon="users"
          title={t('admin.emptyPage')}
          description={t('adminUsers.emptyPageText')}
          action={<Button onClick={() => setPage(1)}>{t('admin.toFirstPage')}</Button>}
        />
      ) : (
        <EmptyState icon="users" title={t('adminUsers.empty')} />
      );
  } else {
    content = (
      <Table
        caption={t('layout.adminUsers')}
        captionHidden
        minWidth={760}
        aria-busy={usersQuery.isFetching || undefined}
        className={usersQuery.isPlaceholderData ? shared.tableBusy : undefined}
      >
        <thead>
          <tr>
            <th scope="col" className={tableCell.num}>
              ID
            </th>
            <th scope="col">{t('common.email')}</th>
            <th scope="col">{t('common.name')}</th>
            <th scope="col">{t('adminUsers.colRegistered')}</th>
            <th scope="col">{t('adminUsers.colActive')}</th>
            <th scope="col">{t('adminUsers.colAdmin')}</th>
          </tr>
        </thead>
        <tbody>
          {!data ? (
            <TableSkeletonRows columns={COLUMNS} />
          ) : (
            data.items.map((user) => {
              const isSelf = me?.id === user.id;
              const busy = pendingUserId === user.id;
              const lockTitle = readOnly
                ? disabledProps.title
                : isSelf
                  ? t('adminUsers.selfLocked')
                  : undefined;
              const describedBy = readOnly ? disabledProps['aria-describedby'] : isSelf ? SELF_HINT_ID : undefined;
              return (
                <tr key={user.id} className={isSelf ? styles.selfRow : undefined}>
                  <td className={cn(tableCell.num, tableCell.muted)}>{user.id}</td>
                  <td>
                    <span className={styles.email}>
                      {user.email}
                      {isSelf ? <Badge tone="teal">{t('adminUsers.you')}</Badge> : null}
                      {!user.is_active ? <Badge tone="danger">{t('adminUsers.blocked')}</Badge> : null}
                    </span>
                  </td>
                  <td>{user.full_name ? systemText(user.full_name) : <span className={tableCell.muted}>—</span>}</td>
                  <td className={tableCell.nowrap}>{formatDate(user.created_at)}</td>
                  <td>
                    <span className={styles.switchCell} title={lockTitle}>
                      <Switch
                        label={
                          <span className="visually-hidden">{t('adminUsers.activeSwitch', { email: user.email })}</span>
                        }
                        checked={user.is_active}
                        disabled={readOnly || isSelf || busy}
                        aria-describedby={describedBy}
                        onCheckedChange={(checked) => requestChange({ user, data: { is_active: checked } })}
                      />
                    </span>
                  </td>
                  <td>
                    <span className={styles.switchCell} title={lockTitle}>
                      <Switch
                        label={
                          <span className="visually-hidden">{t('adminUsers.adminSwitch', { email: user.email })}</span>
                        }
                        checked={user.is_admin}
                        disabled={readOnly || isSelf || busy}
                        aria-describedby={describedBy}
                        onCheckedChange={(checked) => requestChange({ user, data: { is_admin: checked } })}
                      />
                    </span>
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </Table>
    );
  }

  return (
    <>
      <PageHeader
        title={t('layout.adminUsers')}
        description={t('adminUsers.description')}
        breadcrumbs={[{ label: t('common.adminPanel'), to: '/admin' }, { label: t('layout.adminUsers') }]}
      />

      {readOnly ? null : (
        <Alert tone="info" className={styles.hint}>
          <span id={SELF_HINT_ID}>{t('adminUsers.selfHint')}</span>
        </Alert>
      )}

      <div className={shared.summary}>
        <p role="status">
          {data
            ? t('admin.total', { items: t('common.userCount', { count: data.total }) })
            : usersQuery.isPending
              ? t('adminUsers.loading')
              : ''}
        </p>
      </div>

      {content}

      {data && data.total > ADMIN_USERS_PAGE_SIZE ? (
        <div className={shared.footer}>
          <Pagination
            page={page}
            pageCount={pageCount(data.total, ADMIN_USERS_PAGE_SIZE)}
            onPageChange={setPage}
            label={t('adminUsers.pages')}
          />
        </div>
      ) : null}

      <ConfirmDialog
        open={confirm !== null}
        tone={dialog?.tone ?? 'primary'}
        title={dialog?.title ?? ''}
        message={dialog?.message}
        confirmLabel={dialog?.confirmLabel}
        loading={mutation.isPending}
        onConfirm={() => confirm && mutation.mutate(confirm)}
        onCancel={() => setConfirm(null)}
      />
    </>
  );
}
