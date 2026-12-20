import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { errorMessage } from '../../api';
import { useCart, type CartLine } from '../../cart/CartContext';
import { DEMO_ORDER_NOTICE } from '../../lib/demo';
import { formatCount, formatMoney } from '../../lib/format';
import { loginPath } from '../../lib/navigation';
import { queryKeys } from '../../lib/queryKeys';
import { useDocumentTitle } from '../../lib/useDocumentTitle';
import {
  Alert,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Icon,
  LinkButton,
  PageHeader,
  Price,
  Skeleton,
  Spinner,
  useToast,
} from '../../ui';
import styles from './CartPage.module.css';
import { CartLineItem } from './components/CartLineItem';
import { PromoCodeField } from './components/PromoCodeField';
import { useCartLineChecks } from './hooks/useCartLineChecks';
import { usePromoCode } from './hooks/usePromoCode';
import { withNext } from './links';

const BREADCRUMBS = [{ label: 'Главная', to: '/' }, { label: 'Корзина' }];
const CHECKOUT_PATH = '/checkout';

function CartSkeleton() {
  return (
    <div className={styles.layout}>
      <Card padding="none" className={styles.linesCard}>
        <span className="visually-hidden" role="status">
          Загружаем корзину…
        </span>
        {[0, 1, 2].map((i) => (
          <div key={i} className={styles.skeletonLine}>
            <Skeleton width={72} height={72} radius="var(--radius-sm)" />
            <div className={styles.skeletonText}>
              <Skeleton variant="text" width="70%" />
              <Skeleton variant="text" width="35%" />
            </div>
          </div>
        ))}
      </Card>
      <Card>
        <Skeleton lines={4} />
      </Card>
    </div>
  );
}

export default function CartPage() {
  useDocumentTitle('Корзина');
  const cart = useCart();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);
  const { checks, problemLines, hasProblems, anyPriceChanged } = useCartLineChecks(cart.items, cart.mode);
  const isGuest = cart.mode === 'guest';
  const promo = usePromoCode();
  const quote = promo.quote;

  // Fresh stock / availability for the server cart every time the page is opened.
  useEffect(() => {
    if (cart.mode === 'server') void queryClient.invalidateQueries({ queryKey: queryKeys.cart });
  }, [cart.mode, queryClient]);

  const changeQuantity = (line: CartLine, quantity: number) => {
    cart.setQuantity(line.productId, quantity).catch((e: unknown) => toast.error(errorMessage(e)));
  };

  const removeLine = (line: CartLine) => {
    cart
      .remove(line.productId)
      .then(() => toast.success(`«${line.product.name}» удалён из корзины`))
      .catch((e: unknown) => toast.error(errorMessage(e)));
  };

  const clearCart = async () => {
    setClearing(true);
    try {
      await cart.clear();
      toast.success('Корзина очищена');
      setConfirmClear(false);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setClearing(false);
    }
  };

  const header = (
    <PageHeader
      title="Корзина"
      breadcrumbs={BREADCRUMBS}
      description={
        cart.isEmpty || cart.isLoading
          ? undefined
          : `${formatCount(cart.totalQuantity)} в корзине. Это демо-витрина: товары вымышленные.`
      }
      actions={
        !cart.isEmpty && !cart.isLoading ? (
          <Button
            variant="ghost"
            iconLeft={<Icon name="trash" size={16} />}
            onClick={() => setConfirmClear(true)}
          >
            Очистить корзину
          </Button>
        ) : null
      }
    />
  );

  let content;
  if (cart.isMerging) {
    content = (
      <Card padding="lg">
        <Spinner centered showLabel label="Переносим товары из гостевой корзины в ваш аккаунт…" />
      </Card>
    );
  } else if (cart.isLoading) {
    content = <CartSkeleton />;
  } else if (cart.isError) {
    content = <ErrorState title="Не удалось загрузить корзину" error={cart.error} onRetry={cart.refetch} />;
  } else if (cart.isEmpty) {
    content = (
      <EmptyState
        icon="cart"
        title="Корзина пуста"
        description="Добавьте товары из каталога — это демо-витрина, ничего по-настоящему покупать не придётся."
        action={
          <LinkButton to="/catalog" iconRight={<Icon name="arrowRight" size={16} />}>
            Перейти в каталог
          </LinkButton>
        }
      />
    );
  } else {
    content = (
      <div className={styles.layout}>
        <section aria-labelledby="cart-items-title" className={styles.main}>
          <h2 id="cart-items-title" className="visually-hidden">
            Товары в корзине
          </h2>
          {hasProblems ? (
            <Alert tone="warning" role="status" title="Некоторые товары нельзя заказать">
              {problemLines.length === 1
                ? 'Один товар недоступен или его меньше, чем в корзине.'
                : `${formatCount(problemLines.length)} недоступны или их меньше, чем в корзине.`}{' '}
              Удалите их или уменьшите количество, чтобы оформить заказ.
            </Alert>
          ) : null}
          <Card padding="none" className={styles.linesCard}>
            <ul role="list" className={styles.lines}>
              {cart.items.map((line) => (
                <CartLineItem
                  key={line.productId}
                  line={line}
                  check={checks.get(line.productId)}
                  pending={cart.isPending(line.productId)}
                  onQuantityChange={changeQuantity}
                  onRemove={removeLine}
                />
              ))}
            </ul>
          </Card>
          <Link to="/catalog" className={styles.continue}>
            <Icon name="arrowLeft" size={16} />
            Продолжить покупки
          </Link>
        </section>

        <aside aria-labelledby="cart-summary-title" className={styles.aside}>
          <Card padding="lg" className={styles.summary}>
            <h2 id="cart-summary-title" className={styles.summaryTitle}>
              Ваш заказ
            </h2>
            <dl className={styles.totals}>
              <div className={styles.totalRow}>
                <dt>Товары, {formatCount(cart.totalQuantity)}</dt>
                <dd>
                  <Price value={quote ? quote.subtotal : cart.totalAmount} size="sm" />
                </dd>
              </div>
              {quote ? (
                <div className={`${styles.totalRow} ${styles.discount}`}>
                  <dt>Скидка по промокоду {quote.code}</dt>
                  <dd>−{formatMoney(quote.discount_amount)}</dd>
                </div>
              ) : null}
              <div className={`${styles.totalRow} ${styles.grandTotal}`}>
                <dt>Итого</dt>
                <dd>
                  <Price value={quote ? quote.total : cart.totalAmount} size="lg" />
                </dd>
              </div>
            </dl>

            <PromoCodeField promo={promo} loginNext="/cart" />
            {isGuest && anyPriceChanged ? (
              <p className={styles.hint}>Цены некоторых товаров изменились — сумма пересчитается после входа.</p>
            ) : null}

            {hasProblems ? (
              <Button size="lg" fullWidth disabled>
                Оформить заказ
              </Button>
            ) : isGuest ? (
              <LinkButton to={loginPath(CHECKOUT_PATH)} size="lg" fullWidth>
                Оформить заказ
              </LinkButton>
            ) : (
              <LinkButton to={CHECKOUT_PATH} size="lg" fullWidth>
                Оформить заказ
              </LinkButton>
            )}

            {isGuest ? (
              <p className={styles.hint}>
                Чтобы оформить заказ, войдите или{' '}
                <Link to={withNext('/register', CHECKOUT_PATH)}>зарегистрируйтесь</Link> — товары из корзины
                сохранятся.
              </p>
            ) : null}
            {hasProblems ? (
              <p className={styles.hint}>Сначала исправьте товары, отмеченные в списке.</p>
            ) : null}

            <p className={styles.demo}>
              <Icon name="info" size={16} />
              <span>{DEMO_ORDER_NOTICE}</span>
            </p>
          </Card>
        </aside>
      </div>
    );
  }

  return (
    <div className="container page">
      {header}
      {content}
      <ConfirmDialog
        open={confirmClear}
        title="Очистить корзину?"
        message="Все товары будут удалены из корзины."
        confirmLabel="Очистить"
        tone="danger"
        loading={clearing}
        onConfirm={() => void clearCart()}
        onCancel={() => setConfirmClear(false)}
      />
    </div>
  );
}
