import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { errorMessage, isApiError, ordersApi } from '../../../api';
import type { OrderRead, OrderStatus, Page } from '../../../api/types';
import { formatOrderNumber } from '../../../lib/format';
import { ORDER_STATUS_ACTION_LABELS, ORDER_STATUS_LABELS, allowedTransitions } from '../../../lib/orderStatus';
import { queryKeys } from '../../../lib/queryKeys';
import { Button, ConfirmDialog, Icon, useToast } from '../../../ui';
import styles from './OrderStatusControl.module.css';

export interface OrderStatusControlProps {
  order: OrderRead;
}

/**
 * Admin status change: offers ONLY the transitions allowed from the current status
 * (lib/orderStatus mirrors the backend). Cancelling asks for confirmation (stock is returned).
 */
export function OrderStatusControl({ order }: OrderStatusControlProps) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [confirmCancel, setConfirmCancel] = useState(false);
  const next = allowedTransitions(order.status);
  const number = formatOrderNumber(order.id);

  const mutation = useMutation({
    mutationFn: (status: OrderStatus) => ordersApi.updateOrderStatus(order.id, status),
    onSuccess: (updated) => {
      setConfirmCancel(false);
      queryClient.setQueryData(queryKeys.orders.detail(updated.id), updated);
      // Show the new status right away in every cached admin list, then refetch.
      queryClient.setQueriesData<Page<OrderRead>>({ queryKey: queryKeys.orders.admin() }, (old) =>
        old ? { ...old, items: old.items.map((o) => (o.id === updated.id ? updated : o)) } : old,
      );
      void queryClient.invalidateQueries({ queryKey: queryKeys.orders.all });
      if (updated.status === 'cancelled') {
        void queryClient.invalidateQueries({ queryKey: queryKeys.products.all });
      }
      toast.success(`Заказ ${formatOrderNumber(updated.id)}: статус «${ORDER_STATUS_LABELS[updated.status]}»`);
    },
    onError: (error) => {
      setConfirmCancel(false);
      toast.error(errorMessage(error));
      // 409: the status was changed elsewhere (or the transition is no longer allowed) -> reload.
      if (isApiError(error) && (error.status === 409 || error.status === 404)) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.orders.all });
      }
    },
  });

  if (next.length === 0) {
    return (
      <p className={styles.final}>
        <Icon name="info" size={16} />
        Статус «{ORDER_STATUS_LABELS[order.status]}» финальный — изменить его нельзя.
      </p>
    );
  }

  return (
    <div className={styles.control}>
      <div className={styles.buttons} role="group" aria-label={`Сменить статус заказа ${number}`}>
        {next.map((status) =>
          status === 'cancelled' ? (
            <Button
              key={status}
              variant="danger"
              size="sm"
              iconLeft={<Icon name="close" size={16} />}
              disabled={mutation.isPending}
              onClick={() => setConfirmCancel(true)}
            >
              {ORDER_STATUS_ACTION_LABELS.cancelled}
            </Button>
          ) : (
            <Button
              key={status}
              size="sm"
              iconLeft={<Icon name="check" size={16} />}
              loading={mutation.isPending && mutation.variables === status}
              disabled={mutation.isPending}
              onClick={() => mutation.mutate(status)}
            >
              {ORDER_STATUS_ACTION_LABELS[status]}
            </Button>
          ),
        )}
      </div>
      <ConfirmDialog
        open={confirmCancel}
        tone="danger"
        title={`Отменить заказ ${number}?`}
        message="Товары из заказа вернутся на склад. Отменённый заказ нельзя вернуть в работу."
        confirmLabel="Отменить заказ"
        cancelLabel="Не отменять"
        loading={mutation.isPending}
        onConfirm={() => mutation.mutate('cancelled')}
        onCancel={() => setConfirmCancel(false)}
      />
    </div>
  );
}
