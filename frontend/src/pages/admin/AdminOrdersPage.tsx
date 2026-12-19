import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Fragment, useState, type FormEvent } from 'react';
import { ordersApi, usersApi } from '../../api';
import type { AdminOrderListParams, OrderStatus, UserRead } from '../../api/types';
import { formatCount, formatDateTime, formatOrderNumber } from '../../lib/format';
import { ORDER_STATUS_OPTIONS, isOrderStatus } from '../../lib/orderStatus';
import { pageCount, pageToOffset } from '../../lib/pagination';
import { queryKeys } from '../../lib/queryKeys';
import { useDocumentTitle } from '../../lib/useDocumentTitle';
import {
  Button,
  EmptyState,
  ErrorState,
  FormField,
  Icon,
  IconButton,
  Input,
  OrderStatusBadge,
  PageHeader,
  Pagination,
  Price,
  SegmentedControl,
  Table,
  tableCell,
} from '../../ui';
import { OrderDetails } from './components/OrderDetails';
import { TableSkeletonRows } from './components/TableSkeletonRows';
import { parseId, useListParams } from './hooks/useListParams';
import shared from './admin.module.css';
import styles from './AdminOrdersPage.module.css';

export const ADMIN_ORDERS_PAGE_SIZE = 20;
const COLUMNS = 7;
/** One request for the customer emails shown in the table (demo data has few users). */
const USERS_LOOKUP_PARAMS = { limit: 100, offset: 0 } as const;

type StatusFilter = OrderStatus | 'all';
const STATUS_FILTER_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'Все' },
  ...ORDER_STATUS_OPTIONS,
];

const ORDER_FORMS = ['заказ', 'заказа', 'заказов'] as const;

function UserFilter({ value, onApply }: { value: number | null; onApply: (id: number | null) => void }) {
  const [text, setText] = useState(value ? String(value) : '');
  const [error, setError] = useState<string | null>(null);

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) {
      setError(null);
      onApply(null);
      return;
    }
    const id = parseId(trimmed);
    if (id === null) {
      setError('Введите ID пользователя — целое число больше нуля.');
      return;
    }
    setError(null);
    onApply(id);
  };

  return (
    <form className={styles.userFilter} onSubmit={onSubmit} noValidate aria-label="Фильтр по покупателю">
      <FormField label="ID покупателя" error={error}>
        <Input
          inputMode="numeric"
          autoComplete="off"
          value={text}
          placeholder="Например, 2"
          onChange={(e) => {
            setText(e.target.value);
            setError(null);
          }}
          endAdornment={
            <IconButton type="submit" label="Показать заказы покупателя" icon={<Icon name="search" size={16} />} size="sm" />
          }
        />
      </FormField>
    </form>
  );
}

function customerLabel(user: UserRead | undefined, userId: number): string {
  return user ? user.email : `Пользователь ID ${userId}`;
}

export default function AdminOrdersPage() {
  useDocumentTitle('Заказы — админ-панель');
  const { searchParams, page, update, setPage } = useListParams();

  const statusParam = searchParams.get('status');
  const status: OrderStatus | undefined = isOrderStatus(statusParam) ? statusParam : undefined;
  const userId = parseId(searchParams.get('user'));
  const expandedId = parseId(searchParams.get('open'));
  const hasFilters = Boolean(status || userId);

  const params: AdminOrderListParams = {
    status,
    user_id: userId ?? undefined,
    limit: ADMIN_ORDERS_PAGE_SIZE,
    offset: pageToOffset(page, ADMIN_ORDERS_PAGE_SIZE),
  };
  const ordersQuery = useQuery({
    queryKey: queryKeys.orders.admin(params),
    queryFn: ({ signal }) => ordersApi.listAllOrders(params, signal),
    placeholderData: keepPreviousData,
  });
  const data = ordersQuery.data;

  const usersQuery = useQuery({
    queryKey: queryKeys.users.list(USERS_LOOKUP_PARAMS),
    queryFn: ({ signal }) => usersApi.listUsers(USERS_LOOKUP_PARAMS, signal),
    staleTime: 60_000,
  });
  const usersById = new Map((usersQuery.data?.items ?? []).map((u) => [u.id, u]));
  const filterUser = userId ? usersById.get(userId) : undefined;

  const toggle = (id: number) =>
    update({ open: expandedId === id ? null : id }, { resetPage: false, replace: true });

  const resetFilters = () => update({ status: null, user: null, open: null });

  let content;
  if (ordersQuery.isError && !data) {
    content = (
      <ErrorState
        title="Не удалось загрузить заказы"
        error={ordersQuery.error}
        onRetry={() => void ordersQuery.refetch()}
        retrying={ordersQuery.isFetching}
      />
    );
  } else if (data && data.items.length === 0) {
    content =
      data.total > 0 ? (
        <EmptyState
          icon="package"
          title="На этой странице ничего нет"
          description="Похоже, список изменился. Вернитесь на первую страницу."
          action={<Button onClick={() => setPage(1)}>На первую страницу</Button>}
        />
      ) : hasFilters ? (
        <EmptyState
          icon="search"
          title="Заказов не найдено"
          description="С такими фильтрами заказов нет. Попробуйте другой статус или сбросьте фильтры."
          action={
            <Button variant="secondary" onClick={resetFilters}>
              Сбросить фильтры
            </Button>
          }
        />
      ) : (
        <EmptyState
          icon="package"
          title="Заказов пока нет"
          description="Демо-заказы появятся здесь, когда покупатели оформят их на витрине."
        />
      );
  } else {
    content = (
      <Table
        caption="Заказы"
        captionHidden
        minWidth={820}
        aria-busy={ordersQuery.isFetching || undefined}
        className={ordersQuery.isPlaceholderData ? shared.tableBusy : undefined}
      >
        <thead>
          <tr>
            <th scope="col">Заказ</th>
            <th scope="col">Дата</th>
            <th scope="col">Покупатель</th>
            <th scope="col" className={tableCell.num}>
              Товаров
            </th>
            <th scope="col" className={tableCell.num}>
              Сумма
            </th>
            <th scope="col">Статус</th>
            <th scope="col" className={tableCell.actions}>
              <span className="visually-hidden">Детали</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {!data ? (
            <TableSkeletonRows columns={COLUMNS} />
          ) : (
            data.items.map((order) => {
              const open = expandedId === order.id;
              const detailsId = `order-${order.id}-details`;
              const quantity = order.items.reduce((sum, item) => sum + item.quantity, 0);
              const customer = usersById.get(order.user_id);
              const number = formatOrderNumber(order.id);
              return (
                <Fragment key={order.id}>
                  <tr className={open ? styles.openRow : undefined}>
                    <th scope="row" className={styles.number}>
                      {number}
                    </th>
                    <td className={tableCell.nowrap}>{formatDateTime(order.created_at)}</td>
                    <td>
                      <button
                        type="button"
                        className={shared.linkButton}
                        title="Показать все заказы этого покупателя"
                        aria-label={`Показать заказы покупателя ${customerLabel(customer, order.user_id)}`}
                        onClick={() => update({ user: order.user_id, open: null })}
                      >
                        {customerLabel(customer, order.user_id)}
                      </button>
                    </td>
                    <td className={tableCell.num}>{quantity}</td>
                    <td className={tableCell.num}>
                      <Price value={order.total_amount} size="sm" />
                    </td>
                    <td>
                      <OrderStatusBadge status={order.status} />
                    </td>
                    <td className={tableCell.actions}>
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-expanded={open}
                        aria-controls={open ? detailsId : undefined}
                        aria-label={`Детали заказа ${number}`}
                        iconRight={<Icon name={open ? 'chevronUp' : 'chevronDown'} size={16} />}
                        onClick={() => toggle(order.id)}
                      >
                        Детали
                      </Button>
                    </td>
                  </tr>
                  {open ? (
                    <tr id={detailsId} className={styles.detailsRow}>
                      <td colSpan={COLUMNS} className={styles.detailsCell}>
                        <div className={styles.detailsPanel}>
                          <OrderDetails order={order} customer={customer} />
                        </div>
                      </td>
                    </tr>
                  ) : null}
                </Fragment>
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
        title="Заказы"
        description="Демо-заказы всех покупателей: оплата и доставка не выполняются, статус меняется вручную."
        breadcrumbs={[{ label: 'Админ-панель', to: '/admin' }, { label: 'Заказы' }]}
      />

      <div className={styles.filters}>
        <div className={styles.statusFilter}>
          <SegmentedControl
            label="Статус заказа"
            options={STATUS_FILTER_OPTIONS}
            value={status ?? 'all'}
            onChange={(value) => update({ status: value === 'all' ? null : value, open: null })}
            scrollable
          />
        </div>
        <UserFilter key={userId ?? 'none'} value={userId} onApply={(id) => update({ user: id, open: null })} />
      </div>

      <div className={shared.summary}>
        <p role="status">
          {data
            ? `Найдено: ${formatCount(data.total, ORDER_FORMS)}`
            : ordersQuery.isPending
              ? 'Загрузка заказов…'
              : ''}
        </p>
        <div className={styles.activeFilters}>
          {userId ? (
            <span className={shared.chip}>
              Покупатель: {filterUser ? `${filterUser.email} (ID ${userId})` : `ID ${userId}`}
              <IconButton
                label="Сбросить фильтр по покупателю"
                icon={<Icon name="close" size={14} />}
                size="sm"
                round
                onClick={() => update({ user: null, open: null })}
              />
            </span>
          ) : null}
          {hasFilters ? (
            <Button variant="ghost" size="sm" iconLeft={<Icon name="close" size={16} />} onClick={resetFilters}>
              Сбросить фильтры
            </Button>
          ) : null}
        </div>
      </div>

      <h2 className="visually-hidden">Список заказов</h2>
      {content}

      {data && data.total > ADMIN_ORDERS_PAGE_SIZE ? (
        <div className={shared.footer}>
          <Pagination
            page={page}
            pageCount={pageCount(data.total, ADMIN_ORDERS_PAGE_SIZE)}
            onPageChange={setPage}
            label="Страницы списка заказов"
          />
        </div>
      ) : null}
    </>
  );
}
