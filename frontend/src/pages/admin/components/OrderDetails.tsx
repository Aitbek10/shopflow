import { Link } from 'react-router';
import type { OrderRead, UserRead } from '../../../api/types';
import { formatDateTime, formatMoney } from '../../../lib/format';
import { Badge, OrderStatusBadge, Price } from '../../../ui';
import { OrderStatusControl } from './OrderStatusControl';
import styles from './OrderDetails.module.css';

export interface OrderDetailsProps {
  order: OrderRead;
  /** The customer, when known (from the users list). */
  customer?: UserRead | null;
}

/** Expanded admin view of an order: items, contact data (demo), timestamps and the status control. */
export function OrderDetails({ order, customer }: OrderDetailsProps) {
  return (
    <div className={styles.details}>
      <div className={styles.section}>
        <h3 className={styles.title}>Состав заказа</h3>
        <ul className={styles.items}>
          {order.items.map((item, index) => (
            <li key={`${item.product_id ?? 'deleted'}-${index}`} className={styles.item}>
              <span className={styles.itemName}>
                {item.product_id !== null ? (
                  <Link to={`/admin/products/${item.product_id}`}>{item.product_name}</Link>
                ) : (
                  <>
                    {item.product_name}{' '}
                    <Badge tone="gray" title="Товар удалён из каталога, название и цена сохранены в заказе">
                      удалён
                    </Badge>
                  </>
                )}
              </span>
              <span className={styles.itemQty}>
                {item.quantity} × {formatMoney(item.unit_price)}
              </span>
              <Price value={item.subtotal} size="sm" className={styles.itemSum} />
            </li>
          ))}
        </ul>
        <p className={styles.total}>
          <span>Итого</span>
          <Price value={order.total_amount} />
        </p>
      </div>

      <div className={styles.section}>
        <h3 className={styles.title}>Данные заказа</h3>
        <dl className={styles.meta}>
          <div>
            <dt>Покупатель</dt>
            <dd>
              {customer ? (
                <>
                  {customer.full_name ? `${customer.full_name}, ` : ''}
                  {customer.email}
                </>
              ) : (
                `Пользователь ID ${order.user_id}`
              )}
            </dd>
          </div>
          <div>
            <dt>Адрес (демо)</dt>
            <dd className={styles.preWrap}>{order.shipping_address}</dd>
          </div>
          <div>
            <dt>Телефон</dt>
            <dd>{order.contact_phone || <span className={styles.muted}>не указан</span>}</dd>
          </div>
          <div>
            <dt>Комментарий</dt>
            <dd className={styles.preWrap}>{order.comment || <span className={styles.muted}>нет</span>}</dd>
          </div>
          <div>
            <dt>Создан</dt>
            <dd>{formatDateTime(order.created_at)}</dd>
          </div>
          <div>
            <dt>Обновлён</dt>
            <dd>{formatDateTime(order.updated_at)}</dd>
          </div>
        </dl>
      </div>

      <div className={styles.section}>
        <h3 className={styles.title}>Статус</h3>
        <p className={styles.status}>
          Сейчас: <OrderStatusBadge status={order.status} size="md" />
        </p>
        <OrderStatusControl order={order} />
        <p className={styles.note}>Демо-режим: оплата и доставка не выполняются, статус меняется вручную.</p>
      </div>
    </div>
  );
}
