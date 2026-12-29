import { Link } from 'react-router';
import type { CartLine } from '../../../cart/CartContext';
import { useI18n } from '../../../i18n';
import { cn } from '../../../lib/cn';
import { productUrl } from '../../../lib/catalogUrl';
import { formatMoney } from '../../../lib/format';
import { localName } from '../../../lib/localized';
import { Button, Icon, IconButton, Price, ProductImage, QuantityStepper } from '../../../ui';
import { LINE_PROBLEM_KEYS, type LineCheck } from '../hooks/useCartLineChecks';
import styles from './CartLineItem.module.css';

export interface CartLineItemProps {
  line: CartLine;
  check: LineCheck | undefined;
  pending: boolean;
  onQuantityChange: (line: CartLine, quantity: number) => void;
  onRemove: (line: CartLine) => void;
}

export function CartLineItem({ line, check, pending, onQuantityChange, onRemove }: CartLineItemProps) {
  const { t } = useI18n();
  const { product } = line;
  const problem = check?.problem ?? null;
  const blocked = problem === 'unavailable' || problem === 'out_of_stock';
  const max = check?.maxQuantity ?? line.maxQuantity;
  const nameId = `cart-line-${line.productId}`;

  return (
    <li
      className={cn(styles.line, problem && styles.hasProblem)}
      aria-labelledby={nameId}
      aria-busy={pending || undefined}
    >
      <Link to={productUrl(product.slug)} className={styles.thumb} tabIndex={-1} aria-hidden="true">
        <ProductImage src={product.image_url} alt="" categorySlug={product.category_slug} size="sm" rounded="sm" />
      </Link>

      <div className={styles.info}>
        <h3 className={styles.name} id={nameId}>
          <Link to={productUrl(product.slug)}>{localName(product)}</Link>
        </h3>
        <p className={styles.unitPrice}>
          <Price value={product.price} size="sm" muted /> <span className="muted">{t('cart.perPiece')}</span>
        </p>
        {check?.priceChanged ? (
          <p className={styles.note}>{t('cart.priceChanged', { price: formatMoney(check.price) })}</p>
        ) : null}
      </div>

      <div className={styles.controls}>
        <QuantityStepper
          size="sm"
          value={line.quantity}
          min={1}
          max={max}
          onChange={(q) => onQuantityChange(line, q)}
          disabled={blocked}
          label={t('cart.quantityNamed', { name: localName(product) })}
        />
        {!blocked && line.quantity >= max ? (
          <span className={styles.limit}>{t('cart.maxPieces', { count: max })}</span>
        ) : null}
      </div>

      <div className={styles.subtotal}>
        <span className="visually-hidden">{t('cart.subtotal')} </span>
        <Price value={line.subtotal} size="md" muted={blocked} />
      </div>

      <div className={styles.remove}>
        <IconButton
          label={t('cart.removeNamed', { name: localName(product) })}
          icon={<Icon name="trash" size={18} />}
          size="sm"
          onClick={() => onRemove(line)}
        />
      </div>

      {problem ? (
        <div className={styles.problem}>
          <Icon name="alert" size={16} />
          <span>
            {problem === 'insufficient' && check
              ? t('cart.onlyLeft', { count: check.stock })
              : t(LINE_PROBLEM_KEYS[problem])}
          </span>
          {problem === 'insufficient' && check ? (
            <Button size="sm" variant="secondary" onClick={() => onQuantityChange(line, check.stock)}>
              {t('cart.reduceTo', { count: check.stock })}
            </Button>
          ) : (
            <Button size="sm" variant="secondary" onClick={() => onRemove(line)}>
              {t('common.delete')}
            </Button>
          )}
        </div>
      ) : null}
    </li>
  );
}
