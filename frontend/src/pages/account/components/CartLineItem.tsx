import { Link } from 'react-router';
import type { CartLine } from '../../../cart/CartContext';
import { cn } from '../../../lib/cn';
import { productUrl } from '../../../lib/catalogUrl';
import { formatMoney } from '../../../lib/format';
import { Button, Icon, IconButton, Price, ProductImage, QuantityStepper } from '../../../ui';
import { LINE_PROBLEM_TEXT, type LineCheck } from '../hooks/useCartLineChecks';
import styles from './CartLineItem.module.css';

export interface CartLineItemProps {
  line: CartLine;
  check: LineCheck | undefined;
  pending: boolean;
  onQuantityChange: (line: CartLine, quantity: number) => void;
  onRemove: (line: CartLine) => void;
}

export function CartLineItem({ line, check, pending, onQuantityChange, onRemove }: CartLineItemProps) {
  const { product } = line;
  const problem = check?.problem ?? null;
  const blocked = problem === 'unavailable' || problem === 'out_of_stock';
  const max = check?.maxQuantity ?? line.maxQuantity;
  const nameId = `cart-line-${line.productId}`;

  return (
    <li className={cn(styles.line, problem && styles.hasProblem)} aria-labelledby={nameId} aria-busy={pending || undefined}>
      <Link to={productUrl(product.slug)} className={styles.thumb} tabIndex={-1} aria-hidden="true">
        <ProductImage
          src={product.image_url}
          alt=""
          categorySlug={product.category_slug}
          size="sm"
          rounded="sm"
        />
      </Link>

      <div className={styles.info}>
        <h3 className={styles.name} id={nameId}>
          <Link to={productUrl(product.slug)}>{product.name}</Link>
        </h3>
        <p className={styles.unitPrice}>
          <Price value={product.price} size="sm" muted /> <span className="muted">за шт.</span>
        </p>
        {check?.priceChanged ? (
          <p className={styles.note}>Цена в каталоге изменилась: теперь {formatMoney(check.price)}.</p>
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
          label={`Количество: ${product.name}`}
        />
        {!blocked && line.quantity >= max ? (
          <span className={styles.limit}>Максимум {max} шт.</span>
        ) : null}
      </div>

      <div className={styles.subtotal}>
        <span className="visually-hidden">Сумма: </span>
        <Price value={line.subtotal} size="md" muted={blocked} />
      </div>

      <div className={styles.remove}>
        <IconButton
          label={`Удалить «${product.name}» из корзины`}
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
              ? `В наличии только ${check.stock} шт.`
              : LINE_PROBLEM_TEXT[problem]}
          </span>
          {problem === 'insufficient' && check ? (
            <Button size="sm" variant="secondary" onClick={() => onQuantityChange(line, check.stock)}>
              Уменьшить до {check.stock} шт.
            </Button>
          ) : (
            <Button size="sm" variant="secondary" onClick={() => onRemove(line)}>
              Удалить
            </Button>
          )}
        </div>
      ) : null}
    </li>
  );
}
