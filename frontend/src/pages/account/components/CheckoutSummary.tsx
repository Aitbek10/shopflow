import type { ReactNode } from 'react';
import { Link } from 'react-router';
import type { PromoCodeQuote } from '../../../api/types';
import type { CartLine } from '../../../cart/CartContext';
import { useI18n } from '../../../i18n';
import { productUrl } from '../../../lib/catalogUrl';
import { formatMoney } from '../../../lib/format';
import { localName } from '../../../lib/localized';
import { Card, Price, ProductImage } from '../../../ui';
import styles from './CheckoutSummary.module.css';

export interface CheckoutSummaryProps {
  items: CartLine[];
  totalQuantity: number;
  totalAmount: number;
  /** Applied promo code quote (discount line + new total). */
  quote?: PromoCodeQuote;
  /** Extra block under the totals (the promo code field). */
  children?: ReactNode;
}

/** Read-only order summary on the checkout page (data of the server cart). */
export function CheckoutSummary({ items, totalQuantity, totalAmount, quote, children }: CheckoutSummaryProps) {
  const { t } = useI18n();
  return (
    <Card padding="lg" className={styles.card}>
      <div className={styles.head}>
        <h2 id="checkout-summary-title" className={styles.title}>
          {t('cart.yourOrder')}
        </h2>
        <Link to="/cart" className={styles.edit}>
          {t('common.edit')}
        </Link>
      </div>
      <ul role="list" className={styles.list} aria-labelledby="checkout-summary-title">
        {items.map((line) => (
          <li key={line.productId} className={styles.item}>
            <span className={styles.thumb}>
              <ProductImage
                src={line.product.image_url}
                alt=""
                categorySlug={line.product.category_slug}
                size="sm"
                rounded="sm"
              />
            </span>
            <span className={styles.info}>
              <Link to={productUrl(line.product.slug)} className={styles.name}>
                {localName(line.product)}
              </Link>
              <span className={styles.qty}>
                {line.quantity} × {formatMoney(line.product.price)}
              </span>
            </span>
            <Price value={line.subtotal} size="sm" className={styles.subtotal} />
          </li>
        ))}
      </ul>
      <dl className={styles.totals}>
        <div className={styles.row}>
          <dt>{t('cart.itemsRow', { items: t('common.productCount', { count: totalQuantity }) })}</dt>
          <dd>
            <Price value={quote ? quote.subtotal : totalAmount} size="sm" />
          </dd>
        </div>
        {quote ? (
          <div className={`${styles.row} ${styles.discount}`}>
            <dt>{t('cart.promoDiscount', { code: quote.code })}</dt>
            <dd>−{formatMoney(quote.discount_amount)}</dd>
          </div>
        ) : null}
        <div className={styles.row}>
          <dt>{t('checkout.delivery')}</dt>
          <dd>{t('checkout.deliveryNone')}</dd>
        </div>
        <div className={`${styles.row} ${styles.total}`}>
          <dt>{t('common.total')}</dt>
          <dd>
            <Price value={quote ? quote.total : totalAmount} size="lg" />
          </dd>
        </div>
      </dl>
      {children}
    </Card>
  );
}
