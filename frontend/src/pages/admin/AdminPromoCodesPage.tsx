import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { errorMessage, isApiError, promoCodesApi } from '../../api';
import type { PromoCodeListParams, PromoCodeRead } from '../../api/types';
import { translate, useI18n, type I18nValue } from '../../i18n/admin';
import { cn } from '../../lib/cn';
import { formatDateTime, formatMoney, toNumber } from '../../lib/format';
import { pageCount, pageToOffset } from '../../lib/pagination';
import { queryKeys } from '../../lib/queryKeys';
import { useDocumentTitle } from '../../lib/useDocumentTitle';
import { systemText } from '../../lib/systemText';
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
  PROMO_STATUS_KEYS,
  formatDiscount,
  formatUsage,
  promoStatus,
  type PromoStatus,
} from './components/promoCodeFormModel';
import { TableSkeletonRows } from './components/TableSkeletonRows';
import { useAdminReadOnly } from './hooks/useAdminReadOnly';
import { useListParams } from './hooks/useListParams';
import shared from './admin.module.css';
import styles from './AdminPromoCodesPage.module.css';

export const ADMIN_PROMO_PAGE_SIZE = 20;
const COLUMNS = 7;

const STATUS_TONES: Record<PromoStatus, BadgeTone> = {
  active: 'green',
  inactive: 'gray',
  scheduled: 'blue',
  expired: 'amber',
  used_up: 'warning',
};

type Editor = { mode: 'create' } | { mode: 'edit'; promo: PromoCodeRead };

function validityText(t: I18nValue['t'], promo: PromoCodeRead): string {
  if (promo.valid_from && promo.valid_until) {
    return t('adminPromos.validBetween', {
      from: formatDateTime(promo.valid_from),
      until: formatDateTime(promo.valid_until),
    });
  }
  if (promo.valid_from) return t('adminPromos.validFrom', { date: formatDateTime(promo.valid_from) });
  if (promo.valid_until) return t('adminPromos.validUntil', { date: formatDateTime(promo.valid_until) });
  return t('adminPromos.validAlways');
}

export default function AdminPromoCodesPage() {
  const { t } = useI18n();
  useDocumentTitle(t('admin.pageTitle', { section: t('layout.adminPromoCodes') }));
  const toast = useToast();
  const queryClient = useQueryClient();
  const { page, setPage } = useListParams();
  const { lock } = useAdminReadOnly();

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
      toast.success(
        translate(saved.is_active ? 'adminPromos.enabledDone' : 'adminPromos.disabledDone', { code: saved.code }),
      );
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  const remove = useMutation({
    mutationFn: (promo: PromoCodeRead) => promoCodesApi.deletePromoCode(promo.id),
    onSuccess: (_data, promo) => {
      setToDelete(null);
      invalidate();
      toast.success(translate('adminPromos.deletedDone', { code: promo.code }));
      if (data && data.items.length === 1 && page > 1) setPage(page - 1);
    },
    onError: (error, promo) => {
      setToDelete(null);
      if (isApiError(error) && error.status === 409 && error.detailText === PROMO_DELETE_USED_DETAIL) {
        invalidate();
        toast.show({
          tone: 'warning',
          title: translate('adminPromos.usedTitle', { code: promo.code }),
          message: translate('adminPromos.usedText'),
          action: promo.is_active
            ? { label: translate('adminPromos.disable'), onClick: () => toggle.mutate(promo) }
            : undefined,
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
    toast.success(
      translate(mode === 'create' ? 'adminPromos.createdDone' : 'adminPromos.savedDone', { code: saved.code }),
    );
    if (mode === 'create' && page > 1) setPage(1);
  };

  let content;
  if (promoQuery.isError && !data) {
    content = (
      <ErrorState
        title={t('adminPromos.loadError')}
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
          title={t('admin.emptyPage')}
          description={t('admin.emptyPageText')}
          action={<Button onClick={() => setPage(1)}>{t('admin.toFirstPage')}</Button>}
        />
      ) : (
        <EmptyState
          icon="percent"
          title={t('adminPromos.empty')}
          description={t('adminPromos.emptyText')}
          action={
            <Button iconLeft={<Icon name="plus" size={18} />} onClick={() => setEditor({ mode: 'create' })}>
              {t('adminPromos.newTitle')}
            </Button>
          }
        />
      );
  } else {
    content = (
      <Table
        caption={t('layout.adminPromoCodes')}
        captionHidden
        minWidth={900}
        aria-busy={promoQuery.isFetching || undefined}
        className={promoQuery.isPlaceholderData ? shared.tableBusy : undefined}
      >
        <thead>
          <tr>
            <th scope="col">{t('adminPromos.colCode')}</th>
            <th scope="col" className={tableCell.num}>
              {t('adminPromos.colDiscount')}
            </th>
            <th scope="col" className={tableCell.num}>
              {t('adminPromos.colMinTotal')}
            </th>
            <th scope="col" className={tableCell.num}>
              {t('adminPromos.colUsed')}
            </th>
            <th scope="col">{t('adminPromos.colValidity')}</th>
            <th scope="col">{t('admin.colStatus')}</th>
            <th scope="col" className={tableCell.actions}>
              <span className="visually-hidden">{t('admin.colActions')}</span>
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
                    {promo.description ? (
                      <span className={styles.description}>{systemText(promo.description)}</span>
                    ) : null}
                  </th>
                  <td className={cn(tableCell.num, tableCell.nowrap)}>
                    {formatDiscount(promo.discount_type, promo.value)}
                  </td>
                  <td className={cn(tableCell.num, tableCell.nowrap)}>
                    {toNumber(promo.min_order_total) > 0 ? (
                      formatMoney(promo.min_order_total)
                    ) : (
                      <span className={tableCell.muted}>{t('adminPromos.noMinTotal')}</span>
                    )}
                  </td>
                  <td className={cn(tableCell.num, tableCell.nowrap)}>
                    <span
                      aria-label={
                        promo.max_uses === null
                          ? t('adminPromos.usedUnlimited', { used: promo.used_count })
                          : t('adminPromos.usedOf', { used: promo.used_count, max: promo.max_uses })
                      }
                    >
                      {formatUsage(promo)}
                    </span>
                  </td>
                  <td className={styles.validity}>{validityText(t, promo)}</td>
                  <td>
                    <Badge tone={STATUS_TONES[status]} dot>
                      {t(PROMO_STATUS_KEYS[status])}
                    </Badge>
                  </td>
                  <td className={tableCell.actions}>
                    <Button
                      variant="secondary"
                      size="sm"
                      iconLeft={<Icon name="edit" size={16} />}
                      aria-label={t('adminPromos.editNamed', { code: promo.code })}
                      onClick={() => setEditor({ mode: 'edit', promo })}
                    >
                      {t('common.edit')}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      loading={togglingThis}
                      aria-label={t(promo.is_active ? 'adminPromos.disableNamed' : 'adminPromos.enableNamed', {
                        code: promo.code,
                      })}
                      onClick={() => toggle.mutate(promo)}
                      {...lock}
                    >
                      {promo.is_active ? t('adminPromos.disable') : t('adminPromos.enable')}
                    </Button>
                    <IconButton
                      label={t('adminPromos.deleteNamed', { code: promo.code })}
                      icon={<Icon name="trash" size={18} />}
                      size="sm"
                      onClick={() => setToDelete(promo)}
                      {...lock}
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
        title={t('layout.adminPromoCodes')}
        description={t('adminPromos.description')}
        breadcrumbs={[{ label: t('common.adminPanel'), to: '/admin' }, { label: t('layout.adminPromoCodes') }]}
        actions={
          <Button iconLeft={<Icon name="plus" size={18} />} onClick={() => setEditor({ mode: 'create' })}>
            {t('adminPromos.newTitle')}
          </Button>
        }
      />

      <div className={shared.summary}>
        <p role="status">
          {data
            ? t('admin.total', { items: t('common.promoCodeCount', { count: data.total }) })
            : promoQuery.isPending
              ? t('adminPromos.loading')
              : ''}
        </p>
      </div>

      {content}

      {data && data.total > ADMIN_PROMO_PAGE_SIZE ? (
        <div className={shared.footer}>
          <Pagination
            page={page}
            pageCount={pageCount(data.total, ADMIN_PROMO_PAGE_SIZE)}
            onPageChange={setPage}
            label={t('adminPromos.pages')}
          />
        </div>
      ) : null}

      <Modal
        open={editor !== null}
        onClose={() => setEditor(null)}
        closeOnOverlayClick={false}
        size="lg"
        title={
          editor?.mode === 'edit' ? t('adminPromos.editTitle', { code: editor.promo.code }) : t('adminPromos.newTitle')
        }
        description={editor?.mode === 'edit' ? t('adminPromos.editText') : t('adminPromos.newText')}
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
          title={t('adminPromos.blockedTitle', { code: toDelete.code })}
          footer={
            <>
              <Button variant="secondary" onClick={() => setToDelete(null)}>
                {t('ui.close')}
              </Button>
              {toDelete.is_active ? (
                <Button
                  loading={toggle.isPending}
                  onClick={() => {
                    const promo = toDelete;
                    toggle.mutate(promo, { onSettled: () => setToDelete(null) });
                  }}
                  {...lock}
                >
                  {t('adminPromos.blockedDisable')}
                </Button>
              ) : null}
            </>
          }
        >
          <Alert tone="warning">{t('adminPromos.blockedText', { count: toDelete.used_count })}</Alert>
        </Modal>
      ) : (
        <ConfirmDialog
          open={toDelete !== null}
          tone="danger"
          title={toDelete ? t('adminPromos.deleteTitle', { code: toDelete.code }) : ''}
          message={t('adminPromos.deleteText')}
          confirmLabel={t('common.delete')}
          loading={remove.isPending}
          onConfirm={() => toDelete && remove.mutate(toDelete)}
          onCancel={() => setToDelete(null)}
        />
      )}
    </>
  );
}
