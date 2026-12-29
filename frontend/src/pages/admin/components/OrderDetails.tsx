import { Link } from 'react-router';
import type { OrderRead, UserRead } from '../../../api/types';
import { useI18n } from '../../../i18n/admin';
import { formatDateTime, formatMoney } from '../../../lib/format';
import { systemText } from '../../../lib/systemText';
import { localProductName } from '../../../lib/localized';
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
  const { t, rich } = useI18n();
  return (
    <div className={styles.details}>
      <div className={styles.section}>
        <h3 className={styles.title}>{t('orders.items')}</h3>
        <ul className={styles.items}>
          {order.items.map((item, index) => (
            <li key={`${item.product_id ?? 'deleted'}-${index}`} className={styles.item}>
              <span className={styles.itemName}>
                {item.product_id !== null ? (
                  <Link to={`/admin/products/${item.product_id}`}>{localProductName(item)}</Link>
                ) : (
                  <>
                    {localProductName(item)}{' '}
                    <Badge tone="gray" title={t('adminOrders.deletedItemTitle')}>
                      {t('adminOrders.deletedItem')}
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
          <span>{t('common.total')}</span>
          <Price value={order.total_amount} />
        </p>
      </div>

      <div className={styles.section}>
        <h3 className={styles.title}>{t('adminOrders.data')}</h3>
        <dl className={styles.meta}>
          <div>
            <dt>{t('admin.colCustomer')}</dt>
            <dd>
              {customer ? (
                <>
                  {customer.full_name ? `${systemText(customer.full_name)}, ` : ''}
                  {customer.email}
                </>
              ) : (
                t('adminOrders.unknownCustomer', { id: order.user_id })
              )}
            </dd>
          </div>
          <div>
            <dt>{t('adminOrders.address')}</dt>
            <dd className={styles.preWrap}>{systemText(order.shipping_address)}</dd>
          </div>
          <div>
            <dt>{t('orders.phone')}</dt>
            <dd>
              {order.contact_phone ? (
                systemText(order.contact_phone)
              ) : (
                <span className={styles.muted}>{t('orders.phoneNone')}</span>
              )}
            </dd>
          </div>
          <div>
            <dt>{t('orders.comment')}</dt>
            <dd className={styles.preWrap}>
              {order.comment ? (
                systemText(order.comment)
              ) : (
                <span className={styles.muted}>{t('adminOrders.noComment')}</span>
              )}
            </dd>
          </div>
          <div>
            <dt>{t('adminOrders.created')}</dt>
            <dd>{formatDateTime(order.created_at)}</dd>
          </div>
          <div>
            <dt>{t('orders.updated')}</dt>
            <dd>{formatDateTime(order.updated_at)}</dd>
          </div>
        </dl>
      </div>

      <div className={styles.section}>
        <h3 className={styles.title}>{t('admin.colStatus')}</h3>
        <p className={styles.status}>
          {rich('adminOrders.currentStatus', { status: <OrderStatusBadge status={order.status} size="md" /> })}
        </p>
        <OrderStatusControl order={order} />
        <p className={styles.note}>{t('adminOrders.statusNote')}</p>
      </div>
    </div>
  );
}
