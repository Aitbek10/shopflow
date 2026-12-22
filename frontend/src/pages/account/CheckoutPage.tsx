import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { ApiError, ordersApi, type CartRead, type OrderCreate } from '../../api';
import { useAuth } from '../../auth/AuthContext';
import { useCart } from '../../cart/CartContext';
import { msg, useI18n, type Message } from '../../i18n';
import { orderUrl } from '../../lib/catalogUrl';
import { queryKeys } from '../../lib/queryKeys';
import { useDocumentTitle } from '../../lib/useDocumentTitle';
import {
  Alert,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Icon,
  Input,
  FormField,
  LinkButton,
  PageHeader,
  Skeleton,
  Spinner,
  Textarea,
  useToast,
} from '../../ui';
import styles from './CheckoutPage.module.css';
import { CheckoutSummary } from './components/CheckoutSummary';
import { PromoCodeField } from './components/PromoCodeField';
import { useCartLineChecks } from './hooks/useCartLineChecks';
import { isPromoError, promoErrorMessage, usePromoCode } from './hooks/usePromoCode';
import type { JustPlacedState } from './links';
import {
  ADDRESS_MAX,
  COMMENT_MAX,
  PHONE_MAX,
  charLength,
  hasErrors,
  optionalText,
  validateAddress,
  validateComment,
  validatePhone,
  type FieldErrors,
} from './validation';

type Field = 'address' | 'phone' | 'comment';
const FIELD_ORDER: Field[] = ['address', 'phone', 'comment'];

const VALIDATORS: Record<Field, (value: string) => Message | undefined> = {
  address: validateAddress,
  phone: validatePhone,
  comment: validateComment,
};

const EMPTY_CART: CartRead = { items: [], total_quantity: 0, total_amount: '0.00' };

export default function CheckoutPage() {
  const { t, tm, rich } = useI18n();
  useDocumentTitle(t('checkout.title'));
  const { user } = useAuth();
  const cart = useCart();
  const toast = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { problemLines, hasProblems, checks } = useCartLineChecks(cart.items, cart.mode);
  const promo = usePromoCode();
  /** The promo code was rejected when placing the order. */
  const [promoFailure, setPromoFailure] = useState<{ code: string; error: ApiError } | null>(null);

  const [values, setValues] = useState<Record<Field, string>>({ address: '', phone: '', comment: '' });
  const [errors, setErrors] = useState<FieldErrors<Field>>({});
  const [formError, setFormError] = useState<ApiError | null>(null);
  const submittingRef = useRef(false);
  const formErrorRef = useRef<HTMLDivElement>(null);
  const addressRef = useRef<HTMLTextAreaElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);
  const commentRef = useRef<HTMLTextAreaElement>(null);
  const focusField = (field: Field) => {
    const target = field === 'address' ? addressRef : field === 'phone' ? phoneRef : commentRef;
    target.current?.focus();
  };

  // Re-check stock before checkout (the cart may have been loaded a while ago).
  useEffect(() => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.cart });
  }, [queryClient]);

  const placeOrder = useMutation({
    mutationFn: (data: OrderCreate) => ordersApi.createOrder(data),
    onSuccess: (order) => {
      if (order.promo_code) promo.remove();
      queryClient.setQueryData(queryKeys.orders.detail(order.id), order);
      // Stale, but not refetched now: the cart is already empty and the check would answer 400.
      void queryClient.invalidateQueries({ queryKey: queryKeys.promoCodes.all, refetchType: 'none' });
      // The backend empties the cart on checkout.
      queryClient.setQueryData(queryKeys.cart, EMPTY_CART);
      void queryClient.invalidateQueries({ queryKey: queryKeys.cart });
      void queryClient.invalidateQueries({ queryKey: queryKeys.orders.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.products.all });
      const state: JustPlacedState = { justPlaced: true };
      navigate(orderUrl(order.id), { replace: true, state });
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 400 && error.detailText === 'Cart is empty') {
        toast.info(t('checkout.cartEmptyToast'));
        void queryClient.invalidateQueries({ queryKey: queryKeys.cart });
        navigate('/cart', { replace: true });
        return;
      }
      if (isPromoError(error)) {
        // The code stopped working (expired, limit reached, ...): nothing was ordered.
        setPromoFailure({ code: promo.code ?? '', error });
        void queryClient.invalidateQueries({ queryKey: queryKeys.promoCodes.all });
        requestAnimationFrame(() => formErrorRef.current?.focus());
        return;
      }
      setFormError(error instanceof ApiError ? error : new ApiError({ status: 0, message: msg('errors.generic') }));
      if (error instanceof ApiError && error.status === 409) {
        // Stock changed or a product was deactivated: show the fresh cart.
        cart.refetch();
        void queryClient.invalidateQueries({ queryKey: queryKeys.products.all });
      }
      if (error instanceof ApiError && error.hasFieldErrors) {
        const fromServer: FieldErrors<Field> = {
          address: error.fieldMessages.shipping_address,
          phone: error.fieldMessages.contact_phone,
          comment: error.fieldMessages.comment,
        };
        setErrors(fromServer);
        const first = FIELD_ORDER.find((f) => fromServer[f]);
        if (first) {
          focusField(first);
          return;
        }
      }
      requestAnimationFrame(() => formErrorRef.current?.focus());
    },
    onSettled: () => {
      submittingRef.current = false;
    },
  });

  const onFieldChange = (field: Field, value: string) => {
    setValues((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: VALIDATORS[field](value) }));
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submittingRef.current || placeOrder.isPending || hasProblems || cart.isEmpty) return;
    const found: FieldErrors<Field> = {};
    for (const f of FIELD_ORDER) found[f] = VALIDATORS[f](values[f]);
    setErrors(found);
    if (hasErrors(found)) {
      const first = FIELD_ORDER.find((f) => found[f]);
      if (first) focusField(first);
      return;
    }
    submittingRef.current = true;
    setFormError(null);
    setPromoFailure(null);
    placeOrder.mutate({
      shipping_address: values.address.trim(),
      contact_phone: optionalText(values.phone),
      comment: optionalText(values.comment),
      ...(promo.code ? { promo_code: promo.code } : {}),
    });
  };

  const header = (
    <PageHeader
      title={t('checkout.title')}
      breadcrumbs={[
        { label: t('common.home'), to: '/' },
        { label: t('common.cart'), to: '/cart' },
        { label: t('checkout.title') },
      ]}
      description={t('checkout.description')}
    />
  );

  // While the order is being created / we are navigating away, keep the form on screen.
  const placing = placeOrder.isPending || placeOrder.isSuccess;

  let content;
  if (cart.mode !== 'server' || cart.isMerging) {
    content = (
      <Card padding="lg">
        <Spinner centered showLabel label={t('checkout.preparing')} />
      </Card>
    );
  } else if (cart.isLoading) {
    content = (
      <div className={styles.layout}>
        <Card padding="lg">
          <span className="visually-hidden" role="status">
            {t('cart.loading')}
          </span>
          <Skeleton lines={6} />
        </Card>
        <Card padding="lg">
          <Skeleton lines={5} />
        </Card>
      </div>
    );
  } else if (cart.isError) {
    content = <ErrorState title={t('cart.loadError')} error={cart.error} onRetry={cart.refetch} />;
  } else if (cart.isEmpty && !placing) {
    content = (
      <EmptyState
        icon="cart"
        title={t('common.cartEmpty')}
        description={t('checkout.emptyText')}
        action={
          <>
            <LinkButton to="/catalog">{t('common.goToCatalog')}</LinkButton>
            <LinkButton to="/account/orders" variant="secondary">
              {t('common.myOrders')}
            </LinkButton>
          </>
        }
      />
    );
  } else {
    const limitReached = formError?.status === 409 && /unpaid order/i.test(formError.detailText ?? '');
    content = (
      <div className={styles.layout}>
        <form className={styles.form} onSubmit={onSubmit} noValidate aria-labelledby="checkout-form-title">
          <Card padding="lg" className={styles.formCard}>
            <h2 id="checkout-form-title" className={styles.sectionTitle}>
              {t('checkout.details')}
            </h2>
            {user ? (
              <p className={styles.account}>
                <Icon name="user" size={16} />
                <span>{rich('checkout.account', { email: <strong>{user.email}</strong> })}</span>
              </p>
            ) : null}

            <FormField
              label={t('checkout.address')}
              required
              error={tm(errors.address)}
              hint={t('checkout.addressHint')}
            >
              <Textarea
                ref={addressRef}
                name="shipping_address"
                autoComplete="street-address"
                rows={3}
                maxLength={ADDRESS_MAX}
                value={values.address}
                onChange={(e) => onFieldChange('address', e.target.value)}
                placeholder={t('checkout.addressPlaceholder')}
              />
            </FormField>

            <FormField
              label={t('checkout.phone')}
              optional
              error={tm(errors.phone)}
              hint={t('checkout.phoneHint')}
            >
              <Input
                ref={phoneRef}
                name="contact_phone"
                type="tel"
                autoComplete="tel"
                inputMode="tel"
                maxLength={PHONE_MAX}
                value={values.phone}
                onChange={(e) => onFieldChange('phone', e.target.value)}
                placeholder="+7 900 000-00-00"
              />
            </FormField>

            <FormField
              label={t('checkout.comment')}
              optional
              error={tm(errors.comment)}
              hint={`${charLength(values.comment)} / ${COMMENT_MAX}`}
            >
              <Textarea
                ref={commentRef}
                name="comment"
                rows={3}
                maxLength={COMMENT_MAX}
                value={values.comment}
                onChange={(e) => onFieldChange('comment', e.target.value)}
              />
            </FormField>
          </Card>

          {hasProblems ? (
            <Alert tone="warning" role="status" title={t('cart.problemsTitle')}>
              <ul className={styles.problemList}>
                {problemLines.map((line) => {
                  const check = checks.get(line.productId);
                  let problem = '';
                  if (check?.problem === 'insufficient') {
                    problem = t('checkout.problemInsufficient', { count: check.stock });
                  } else if (check?.problem) {
                    problem = t(
                      check.problem === 'unavailable' ? 'checkout.problemUnavailable' : 'checkout.problemOutOfStock',
                    );
                  }
                  return (
                    <li key={line.productId}>
                      {t('checkout.problemLine', { name: line.product.name, problem })}
                    </li>
                  );
                })}
              </ul>
              <Link to="/cart">{t('checkout.backToCart')}</Link>
            </Alert>
          ) : null}

          {promoFailure ? (
            <div ref={formErrorRef} tabIndex={-1} className={styles.formError}>
              <Alert tone="warning" role="alert" title={t('checkout.promoFailedTitle', { code: promoFailure.code })}>
                {t('checkout.promoFailedText', { reason: promoErrorMessage(promoFailure.error) })}{' '}
                {promo.code ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      promo.remove();
                      setPromoFailure(null);
                    }}
                  >
                    {t('checkout.removePromo')}
                  </Button>
                ) : (
                  t('checkout.promoRemoved')
                )}
              </Alert>
            </div>
          ) : null}

          {formError ? (
            <div ref={formErrorRef} tabIndex={-1} className={styles.formError}>
              <Alert tone="danger" role="alert" title={t('checkout.errorTitle')}>
                {formError.message}{' '}
                {limitReached ? (
                  <Link to="/account/orders?status=pending">{t('checkout.toUnpaid')}</Link>
                ) : formError.status === 409 ? (
                  <Link to="/cart">{t('checkout.checkCart')}</Link>
                ) : null}
              </Alert>
            </div>
          ) : null}

          <div className={styles.submitBlock}>
            <Alert tone="warning" title={t('demo.mode')}>
              {t('demo.orderNotice')}
            </Alert>
            <Button
              type="submit"
              size="lg"
              fullWidth
              loading={placing}
              loadingLabel={t('checkout.placing')}
              disabled={hasProblems}
              iconLeft={<Icon name="check" size={18} />}
            >
              {t('checkout.submit')}
            </Button>
            <p className={styles.terms}>{t('checkout.terms')}</p>
          </div>
        </form>

        <aside aria-labelledby="checkout-summary-title" className={styles.aside}>
          <CheckoutSummary
            items={cart.items}
            totalQuantity={cart.totalQuantity}
            totalAmount={cart.totalAmount}
            quote={promo.quote}
          >
            <PromoCodeField promo={promo} loginNext="/checkout" />
          </CheckoutSummary>
        </aside>
      </div>
    );
  }

  return (
    <div className="container page">
      {header}
      {content}
    </div>
  );
}
