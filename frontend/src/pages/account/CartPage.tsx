import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { errorMessage } from '../../api';
import { useCart, type CartLine } from '../../cart/CartContext';
import { useI18n } from '../../i18n';
import { formatMoney } from '../../lib/format';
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

const CHECKOUT_PATH = '/checkout';

function CartSkeleton() {
  const { t } = useI18n();
  return (
    <div className={styles.layout}>
      <Card padding="none" className={styles.linesCard}>
        <span className="visually-hidden" role="status">
          {t('cart.loading')}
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
  const { t, rich } = useI18n();
  useDocumentTitle(t('common.cart'));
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
      .then(() => toast.success(t('cart.removed', { name: line.product.name })))
      .catch((e: unknown) => toast.error(errorMessage(e)));
  };

  const clearCart = async () => {
    setClearing(true);
    try {
      await cart.clear();
      toast.success(t('cart.cleared'));
      setConfirmClear(false);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setClearing(false);
    }
  };

  const header = (
    <PageHeader
      title={t('common.cart')}
      breadcrumbs={[{ label: t('common.home'), to: '/' }, { label: t('common.cart') }]}
      description={
        cart.isEmpty || cart.isLoading
          ? undefined
          : t('cart.description', { items: t('common.productCount', { count: cart.totalQuantity }) })
      }
      actions={
        !cart.isEmpty && !cart.isLoading ? (
          <Button
            variant="ghost"
            iconLeft={<Icon name="trash" size={16} />}
            onClick={() => setConfirmClear(true)}
          >
            {t('cart.clear')}
          </Button>
        ) : null
      }
    />
  );

  let content;
  if (cart.isMerging) {
    content = (
      <Card padding="lg">
        <Spinner centered showLabel label={t('cart.merging')} />
      </Card>
    );
  } else if (cart.isLoading) {
    content = <CartSkeleton />;
  } else if (cart.isError) {
    content = <ErrorState title={t('cart.loadError')} error={cart.error} onRetry={cart.refetch} />;
  } else if (cart.isEmpty) {
    content = (
      <EmptyState
        icon="cart"
        title={t('common.cartEmpty')}
        description={t('cart.emptyText')}
        action={
          <LinkButton to="/catalog" iconRight={<Icon name="arrowRight" size={16} />}>
            {t('common.goToCatalog')}
          </LinkButton>
        }
      />
    );
  } else {
    content = (
      <div className={styles.layout}>
        <section aria-labelledby="cart-items-title" className={styles.main}>
          <h2 id="cart-items-title" className="visually-hidden">
            {t('cart.itemsTitle')}
          </h2>
          {hasProblems ? (
            <Alert tone="warning" role="status" title={t('cart.problemsTitle')}>
              {problemLines.length === 1
                ? t('cart.problemsOne')
                : t('cart.problemsMany', { items: t('common.productCount', { count: problemLines.length }) })}{' '}
              {t('cart.problemsHint')}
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
            {t('cart.continueShopping')}
          </Link>
        </section>

        <aside aria-labelledby="cart-summary-title" className={styles.aside}>
          <Card padding="lg" className={styles.summary}>
            <h2 id="cart-summary-title" className={styles.summaryTitle}>
              {t('cart.yourOrder')}
            </h2>
            <dl className={styles.totals}>
              <div className={styles.totalRow}>
                <dt>{t('cart.itemsRow', { items: t('common.productCount', { count: cart.totalQuantity }) })}</dt>
                <dd>
                  <Price value={quote ? quote.subtotal : cart.totalAmount} size="sm" />
                </dd>
              </div>
              {quote ? (
                <div className={`${styles.totalRow} ${styles.discount}`}>
                  <dt>{t('cart.promoDiscount', { code: quote.code })}</dt>
                  <dd>−{formatMoney(quote.discount_amount)}</dd>
                </div>
              ) : null}
              <div className={`${styles.totalRow} ${styles.grandTotal}`}>
                <dt>{t('common.total')}</dt>
                <dd>
                  <Price value={quote ? quote.total : cart.totalAmount} size="lg" />
                </dd>
              </div>
            </dl>

            <PromoCodeField promo={promo} loginNext="/cart" />
            {isGuest && anyPriceChanged ? (
              <p className={styles.hint}>{t('cart.pricesChanged')}</p>
            ) : null}

            {hasProblems ? (
              <Button size="lg" fullWidth disabled>
                {t('cart.checkout')}
              </Button>
            ) : isGuest ? (
              <LinkButton to={loginPath(CHECKOUT_PATH)} size="lg" fullWidth>
                {t('cart.checkout')}
              </LinkButton>
            ) : (
              <LinkButton to={CHECKOUT_PATH} size="lg" fullWidth>
                {t('cart.checkout')}
              </LinkButton>
            )}

            {isGuest ? (
              <p className={styles.hint}>
                {rich('cart.guestHint', {
                  link: <Link to={withNext('/register', CHECKOUT_PATH)}>{t('cart.guestLink')}</Link>,
                })}
              </p>
            ) : null}
            {hasProblems ? (
              <p className={styles.hint}>{t('cart.fixFirst')}</p>
            ) : null}

            <p className={styles.demo}>
              <Icon name="info" size={16} />
              <span>{t('demo.orderNotice')}</span>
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
        title={t('cart.clearTitle')}
        message={t('cart.clearText')}
        confirmLabel={t('cart.clearConfirm')}
        tone="danger"
        loading={clearing}
        onConfirm={() => void clearCart()}
        onCancel={() => setConfirmClear(false)}
      />
    </div>
  );
}
