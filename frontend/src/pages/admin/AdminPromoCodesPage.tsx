import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { errorMessage, isApiError, promoCodesApi } from '../../api';
import type { PromoCodeListParams, PromoCodeRead } from '../../api/types';
import { cn } from '../../lib/cn';
import { formatCount, formatDateTime, formatMoney, toNumber } from '../../lib/format';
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
  Icon,
  IconButton,
  Modal,
  PageHeader,
  Pagination,
  Table,
  tableCell,
  useToast,
  type BadgeTone,
} from '../../ui';
import { PromoCodeForm } from './components/PromoCodeForm';
import {
  PROMO_DELETE_USED_DETAIL,
  PROMO_STATUS_LABELS,
  formatDiscount,
  formatUsage,
  promoStatus,
  type PromoStatus,
} from './components/promoCodeFormModel';
import { TableSkeletonRows } from './components/TableSkeletonRows';
import { useListParams } from './hooks/useListParams';
import shared from './admin.module.css';
import styles from './AdminPromoCodesPage.module.css';

export const ADMIN_PROMO_PAGE_SIZE = 20;
const COLUMNS = 7;
const PROMO_FORMS = ['промокод', 'промокода', 'промокодов'] as const;

const STATUS_TONES: Record<PromoStatus, BadgeTone> = {
  active: 'green',
  inactive: 'gray',
  scheduled: 'blue',
  expired: 'amber',
  used_up: 'warning',
};

type Editor = { mode: 'create' } | { mode: 'edit'; promo: PromoCodeRead };

function validityText(promo: PromoCodeRead): string {
  if (promo.valid_from && promo.valid_until) {
    return `${formatDateTime(promo.valid_from)} — ${formatDateTime(promo.valid_until)}`;
  }
  if (promo.valid_from) return `с ${formatDateTime(promo.valid_from)}`;
  if (promo.valid_until) return `до ${formatDateTime(promo.valid_until)}`;
  return 'Бессрочно';
}

export default function AdminPromoCodesPage() {
  useDocumentTitle('Промокоды — админ-панель');
  const toast = useToast();
  const queryClient = useQueryClient();
  const { page, setPage } = useListParams();

  const params: PromoCodeListParams = {
    limit: ADMIN_PROMO_PAGE_SIZE,
    offset: pageToOffset(page, ADMIN_PROMO_PAGE_SIZE),
  };
  const promoQuery = useQuery({
    queryKey: queryKeys.promoCodes.list(params),
    queryFn: ({ signal }) => promoCodesApi.listPromoCodes(params, signal),
    placeholderData: keepPreviousData,
  });
  const data = promoQuery.data;
  const now = new Date();

  const [editor, setEditor] = useState<Editor | null>(null);
  const [toDelete, setToDelete] = useState<PromoCodeRead | null>(null);

  const invalidate = () => void queryClient.invalidateQueries({ queryKey: queryKeys.promoCodes.all });

  const toggle = useMutation({
    mutationFn: (promo: PromoCodeRead) => promoCodesApi.updatePromoCode(promo.id, { is_active: !promo.is_active }),
    onSuccess: (saved) => {
      invalidate();
      toast.success(saved.is_active ? `Промокод ${saved.code} включён` : `Промокод ${saved.code} выключен`);
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  const remove = useMutation({
    mutationFn: (promo: PromoCodeRead) => promoCodesApi.deletePromoCode(promo.id),
    onSuccess: (_data, promo) => {
      setToDelete(null);
      invalidate();
      toast.success(`Промокод ${promo.code} удалён`);
      if (data && data.items.length === 1 && page > 1) setPage(page - 1);
    },
    onError: (error, promo) => {
      setToDelete(null);
      if (isApiError(error) && error.status === 409 && error.detailText === PROMO_DELETE_USED_DETAIL) {
        invalidate();
        toast.show({
          tone: 'warning',
          title: `Промокод ${promo.code} уже использован`,
          message: 'Его нельзя удалить: он сохранён в оформленных заказах. Выключите его, чтобы его больше нельзя было применить.',
          action: promo.is_active ? { label: 'Выключить', onClick: () => toggle.mutate(promo) } : undefined,
        });
        return;
      }
      toast.error(errorMessage(error));
    },
  });

  const onSaved = (saved: PromoCodeRead, mode: 'create' | 'update') => {
    setEditor(null);
    queryClient.setQueryData(queryKeys.promoCodes.detail(saved.id), saved);
    invalidate();
    toast.success(mode === 'create' ? `Промокод ${saved.code} создан` : `Промокод ${saved.code} сохранён`);
    if (mode === 'create' && page > 1) setPage(1);
  };

  let content;
  if (promoQuery.isError && !data) {
    content = (
      <ErrorState
        title="Не удалось загрузить промокоды"
        error={promoQuery.error}
        onRetry={() => void promoQuery.refetch()}
        retrying={promoQuery.isFetching}
      />
    );
  } else if (data && data.items.length === 0) {
    content =
      data.total > 0 ? (
        <EmptyState
          icon="percent"
          title="На этой странице ничего нет"
          description="Похоже, список изменился. Вернитесь на первую страницу."
          action={<Button onClick={() => setPage(1)}>На первую страницу</Button>}
        />
      ) : (
        <EmptyState
          icon="percent"
          title="Промокодов пока нет"
          description="Создайте промокод, чтобы показать, как скидка работает в корзине и при оформлении демо-заказа."
          action={
            <Button iconLeft={<Icon name="plus" size={18} />} onClick={() => setEditor({ mode: 'create' })}>
              Новый промокод
            </Button>
          }
        />
      );
  } else {
    content = (
      <Table
        caption="Промокоды"
        captionHidden
        minWidth={900}
        aria-busy={promoQuery.isFetching || undefined}
        className={promoQuery.isPlaceholderData ? shared.tableBusy : undefined}
      >
        <thead>
          <tr>
            <th scope="col">Код</th>
            <th scope="col" className={tableCell.num}>
              Скидка
            </th>
            <th scope="col" className={tableCell.num}>
              Мин. сумма
            </th>
            <th scope="col" className={tableCell.num}>
              Использован
            </th>
            <th scope="col">Срок действия</th>
            <th scope="col">Статус</th>
            <th scope="col" className={tableCell.actions}>
              <span className="visually-hidden">Действия</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {!data ? (
            <TableSkeletonRows columns={COLUMNS} />
          ) : (
            data.items.map((promo) => {
              const status = promoStatus(promo, now);
              const togglingThis = toggle.isPending && toggle.variables?.id === promo.id;
              return (
                <tr key={promo.id}>
                  <th scope="row" className={styles.codeCell}>
                    <span className={styles.code}>{promo.code}</span>
                    {promo.description ? <span className={styles.description}>{promo.description}</span> : null}
                  </th>
                  <td className={cn(tableCell.num, tableCell.nowrap)}>
                    {formatDiscount(promo.discount_type, promo.value)}
                  </td>
                  <td className={cn(tableCell.num, tableCell.nowrap)}>
                    {toNumber(promo.min_order_total) > 0 ? (
                      formatMoney(promo.min_order_total)
                    ) : (
                      <span className={tableCell.muted}>нет</span>
                    )}
                  </td>
                  <td className={cn(tableCell.num, tableCell.nowrap)}>
                    <span
                      aria-label={
                        promo.max_uses === null
                          ? `${promo.used_count} без ограничения`
                          : `${promo.used_count} из ${promo.max_uses}`
                      }
                    >
                      {formatUsage(promo)}
                    </span>
                  </td>
                  <td className={styles.validity}>{validityText(promo)}</td>
                  <td>
                    <Badge tone={STATUS_TONES[status]} dot>
                      {PROMO_STATUS_LABELS[status]}
                    </Badge>
                  </td>
                  <td className={tableCell.actions}>
                    <Button
                      variant="secondary"
                      size="sm"
                      iconLeft={<Icon name="edit" size={16} />}
                      aria-label={`Изменить промокод ${promo.code}`}
                      onClick={() => setEditor({ mode: 'edit', promo })}
                    >
                      Изменить
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      loading={togglingThis}
                      aria-label={promo.is_active ? `Выключить промокод ${promo.code}` : `Включить промокод ${promo.code}`}
                      onClick={() => toggle.mutate(promo)}
                    >
                      {promo.is_active ? 'Выключить' : 'Включить'}
                    </Button>
                    <IconButton
                      label={`Удалить промокод ${promo.code}`}
                      icon={<Icon name="trash" size={18} />}
                      size="sm"
                      onClick={() => setToDelete(promo)}
                    />
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </Table>
    );
  }

  const deleteBlocked = toDelete !== null && toDelete.used_count > 0;

  return (
    <>
      <PageHeader
        title="Промокоды"
        description="Скидки для демо-заказов: реальная оплата не проводится, промокоды нужны только для демонстрации."
        breadcrumbs={[{ label: 'Админ-панель', to: '/admin' }, { label: 'Промокоды' }]}
        actions={
          <Button iconLeft={<Icon name="plus" size={18} />} onClick={() => setEditor({ mode: 'create' })}>
            Новый промокод
          </Button>
        }
      />

      <div className={shared.summary}>
        <p role="status">
          {data ? `Всего: ${formatCount(data.total, PROMO_FORMS)}` : promoQuery.isPending ? 'Загрузка промокодов…' : ''}
        </p>
      </div>

      {content}

      {data && data.total > ADMIN_PROMO_PAGE_SIZE ? (
        <div className={shared.footer}>
          <Pagination
            page={page}
            pageCount={pageCount(data.total, ADMIN_PROMO_PAGE_SIZE)}
            onPageChange={setPage}
            label="Страницы списка промокодов"
          />
        </div>
      ) : null}

      <Modal
        open={editor !== null}
        onClose={() => setEditor(null)}
        closeOnOverlayClick={false}
        size="lg"
        title={editor?.mode === 'edit' ? `Промокод ${editor.promo.code}` : 'Новый промокод'}
        description={
          editor?.mode === 'edit'
            ? 'Изменения применяются к новым демо-заказам; оформленные заказы не меняются.'
            : 'Промокод можно применить в корзине и при оформлении демо-заказа.'
        }
      >
        {editor ? (
          <PromoCodeForm
            key={editor.mode === 'edit' ? `edit-${editor.promo.id}` : 'create'}
            promo={editor.mode === 'edit' ? editor.promo : undefined}
            onSaved={onSaved}
            onCancel={() => setEditor(null)}
          />
        ) : null}
      </Modal>

      {deleteBlocked && toDelete ? (
        <Modal
          open
          role="alertdialog"
          onClose={() => setToDelete(null)}
          title={`Промокод ${toDelete.code} нельзя удалить`}
          footer={
            <>
              <Button variant="secondary" onClick={() => setToDelete(null)}>
                Закрыть
              </Button>
              {toDelete.is_active ? (
                <Button
                  loading={toggle.isPending}
                  onClick={() => {
                    const promo = toDelete;
                    toggle.mutate(promo, { onSettled: () => setToDelete(null) });
                  }}
                >
                  Выключить промокод
                </Button>
              ) : null}
            </>
          }
        >
          <Alert tone="warning">
            Промокод уже использован в {formatCount(toDelete.used_count, ['заказе', 'заказах', 'заказах'])} и сохранён в
            них. Чтобы его больше нельзя было применить, выключите его — история заказов останется прежней.
          </Alert>
        </Modal>
      ) : (
        <ConfirmDialog
          open={toDelete !== null}
          tone="danger"
          title={toDelete ? `Удалить промокод ${toDelete.code}?` : 'Удалить промокод?'}
          message="Промокод не применён ни в одном действующем заказе. Если он остался в отменённом заказе, удалить его не получится — тогда просто выключите его. Удаление нельзя отменить."
          confirmLabel="Удалить"
          loading={remove.isPending}
          onConfirm={() => toDelete && remove.mutate(toDelete)}
          onCancel={() => setToDelete(null)}
        />
      )}
    </>
  );
}
