import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { errorMessage, usersApi } from '../../api';
import type { Page, UserAdminUpdate, UserRead } from '../../api/types';
import { useAuth } from '../../auth/AuthContext';
import { cn } from '../../lib/cn';
import { formatCount, formatDate } from '../../lib/format';
import { pageCount, pageToOffset } from '../../lib/pagination';
import { queryKeys } from '../../lib/queryKeys';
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
import { useListParams } from './hooks/useListParams';
import shared from './admin.module.css';
import styles from './AdminUsersPage.module.css';

export const ADMIN_USERS_PAGE_SIZE = 20;
const COLUMNS = 6;
const USER_FORMS = ['пользователь', 'пользователя', 'пользователей'] as const;
const SELF_HINT_ID = 'admin-users-self-hint';

interface PendingChange {
  user: UserRead;
  data: UserAdminUpdate;
}

function confirmCopy(change: PendingChange) {
  const { user, data } = change;
  if (data.is_active === false) {
    return {
      title: 'Заблокировать пользователя?',
      message: `${user.email} не сможет войти в аккаунт и оформлять демо-заказы. Его заказы сохранятся, разблокировать можно в любой момент.`,
      confirmLabel: 'Заблокировать',
      tone: 'danger' as const,
    };
  }
  if (data.is_admin === true) {
    return {
      title: 'Выдать права администратора?',
      message: `${user.email} получит доступ к админ-панели: товарам, категориям, заказам и пользователям.`,
      confirmLabel: 'Выдать права',
      tone: 'primary' as const,
    };
  }
  return {
    title: 'Снять права администратора?',
    message: `${user.email} потеряет доступ к админ-панели.`,
    confirmLabel: 'Снять права',
    tone: 'danger' as const,
  };
}

function successMessage(updated: UserRead, data: UserAdminUpdate): string {
  if (data.is_active !== undefined) {
    return updated.is_active ? `${updated.email} разблокирован` : `${updated.email} заблокирован`;
  }
  return updated.is_admin
    ? `${updated.email} теперь администратор`
    : `${updated.email} больше не администратор`;
}

export default function AdminUsersPage() {
  useDocumentTitle('Пользователи — админ-панель');
  const toast = useToast();
  const queryClient = useQueryClient();
  const { user: me, refreshUser } = useAuth();
  const { page, setPage } = useListParams();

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
  const dialog = confirm ? confirmCopy(confirm) : null;

  let content;
  if (usersQuery.isError && !data) {
    content = (
      <ErrorState
        title="Не удалось загрузить пользователей"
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
          title="На этой странице ничего нет"
          description="Вернитесь на первую страницу списка."
          action={<Button onClick={() => setPage(1)}>На первую страницу</Button>}
        />
      ) : (
        <EmptyState icon="users" title="Пользователей пока нет" />
      );
  } else {
    content = (
      <Table
        caption="Пользователи"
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
            <th scope="col">Email</th>
            <th scope="col">Имя</th>
            <th scope="col">Регистрация</th>
            <th scope="col">Активен</th>
            <th scope="col">Администратор</th>
          </tr>
        </thead>
        <tbody>
          {!data ? (
            <TableSkeletonRows columns={COLUMNS} />
          ) : (
            data.items.map((user) => {
              const isSelf = me?.id === user.id;
              const busy = pendingUserId === user.id;
              const lockTitle = isSelf ? 'Свою учётную запись изменить нельзя' : undefined;
              return (
                <tr key={user.id} className={isSelf ? styles.selfRow : undefined}>
                  <td className={cn(tableCell.num, tableCell.muted)}>{user.id}</td>
                  <td>
                    <span className={styles.email}>
                      {user.email}
                      {isSelf ? <Badge tone="teal">Вы</Badge> : null}
                      {!user.is_active ? <Badge tone="danger">Заблокирован</Badge> : null}
                    </span>
                  </td>
                  <td>{user.full_name || <span className={tableCell.muted}>—</span>}</td>
                  <td className={tableCell.nowrap}>{formatDate(user.created_at)}</td>
                  <td>
                    <span className={styles.switchCell} title={lockTitle}>
                      <Switch
                        label={<span className="visually-hidden">Учётная запись активна: {user.email}</span>}
                        checked={user.is_active}
                        disabled={isSelf || busy}
                        aria-describedby={isSelf ? SELF_HINT_ID : undefined}
                        onCheckedChange={(checked) => requestChange({ user, data: { is_active: checked } })}
                      />
                    </span>
                  </td>
                  <td>
                    <span className={styles.switchCell} title={lockTitle}>
                      <Switch
                        label={<span className="visually-hidden">Права администратора: {user.email}</span>}
                        checked={user.is_admin}
                        disabled={isSelf || busy}
                        aria-describedby={isSelf ? SELF_HINT_ID : undefined}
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
        title="Пользователи"
        description="Учётные записи демо-проекта: блокировка и права администратора."
        breadcrumbs={[{ label: 'Админ-панель', to: '/admin' }, { label: 'Пользователи' }]}
      />

      <Alert tone="info" className={styles.hint}>
        <span id={SELF_HINT_ID}>
          Свою учётную запись нельзя заблокировать или лишить прав администратора — так вы не потеряете доступ к
          админ-панели.
        </span>
      </Alert>

      <div className={shared.summary}>
        <p role="status">
          {data ? `Всего: ${formatCount(data.total, USER_FORMS)}` : usersQuery.isPending ? 'Загрузка пользователей…' : ''}
        </p>
      </div>

      {content}

      {data && data.total > ADMIN_USERS_PAGE_SIZE ? (
        <div className={shared.footer}>
          <Pagination
            page={page}
            pageCount={pageCount(data.total, ADMIN_USERS_PAGE_SIZE)}
            onPageChange={setPage}
            label="Страницы списка пользователей"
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
