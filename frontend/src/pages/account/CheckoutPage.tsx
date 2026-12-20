import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { ApiError, errorMessage, ordersApi, type CartRead, type OrderCreate } from '../../api';
import { useAuth } from '../../auth/AuthContext';
import { useCart } from '../../cart/CartContext';
import { orderUrl } from '../../lib/catalogUrl';
import { DEMO_ORDER_NOTICE } from '../../lib/demo';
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
import { LINE_PROBLEM_TEXT, useCartLineChecks } from './hooks/useCartLineChecks';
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

const VALIDATORS: Record<Field, (value: string) => string | undefined> = {
  address: validateAddress,
  phone: validatePhone,
  comment: validateComment,
};

const BREADCRUMBS = [
  { label: 'Главная', to: '/' },
  { label: 'Корзина', to: '/cart' },
  { label: 'Оформление заказа' },
];

const EMPTY_CART: CartRead = { items: [], total_quantity: 0, total_amount: '0.00' };

export default function CheckoutPage() {
  useDocumentTitle('Оформление заказа');
  const { user } = useAuth();
  const cart = useCart();
  const toast = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { problemLines, hasProblems, checks } = useCartLineChecks(cart.items, cart.mode);
  const promo = usePromoCode();
  /** The promo code was rejected when placing the order. */
  const [promoFailure, setPromoFailure] = useState<{ code: string; message: string } | null>(null);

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
      void queryClient.invalidateQueries({ queryKey: queryKeys.promoCodes.all });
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
        toast.info('Корзина пуста — добавьте товары, чтобы оформить заказ.');
        void queryClient.invalidateQueries({ queryKey: queryKeys.cart });
        navigate('/cart', { replace: true });
        return;
      }
      if (isPromoError(error)) {
        // The code stopped working (expired, limit reached, ...): nothing was ordered.
        setPromoFailure({ code: promo.code ?? '', message: promoErrorMessage(error) });
        void queryClient.invalidateQueries({ queryKey: queryKeys.promoCodes.all });
        requestAnimationFrame(() => formErrorRef.current?.focus());
        return;
      }
      setFormError(error instanceof ApiError ? error : new ApiError({ status: 0, message: errorMessage(error) }));
      if (error instanceof ApiError && error.status === 409) {
        // Stock changed or a product was deactivated: show the fresh cart.
        cart.refetch();
        void queryClient.invalidateQueries({ queryKey: queryKeys.products.all });
      }
      if (error instanceof ApiError && error.hasFieldErrors) {
        const fromServer: FieldErrors<Field> = {
          address: error.fieldErrors.shipping_address,
          phone: error.fieldErrors.contact_phone,
          comment: error.fieldErrors.comment,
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
      title="Оформление заказа"
      breadcrumbs={BREADCRUMBS}
      description="Демо-оформление: заказ сохранится в личном кабинете, но не будет доставлен и не потребует оплаты."
    />
  );

  // While the order is being created / we are navigating away, keep the form on screen.
  const placing = placeOrder.isPending || placeOrder.isSuccess;

  let content;
  if (cart.mode !== 'server' || cart.isMerging) {
    content = (
      <Card padding="lg">
        <Spinner centered showLabel label="Готовим корзину к оформлению…" />
      </Card>
    );
  } else if (cart.isLoading) {
    content = (
      <div className={styles.layout}>
        <Card padding="lg">
          <span className="visually-hidden" role="status">
            Загружаем корзину…
          </span>
          <Skeleton lines={6} />
        </Card>
        <Card padding="lg">
          <Skeleton lines={5} />
        </Card>
      </div>
    );
  } else if (cart.isError) {
    content = <ErrorState title="Не удалось загрузить корзину" error={cart.error} onRetry={cart.refetch} />;
  } else if (cart.isEmpty && !placing) {
    content = (
      <EmptyState
        icon="cart"
        title="Корзина пуста"
        description="Чтобы оформить демо-заказ, сначала добавьте товары из каталога."
        action={
          <>
            <LinkButton to="/catalog">Перейти в каталог</LinkButton>
            <LinkButton to="/account/orders" variant="secondary">
              Мои заказы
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
              Данные заказа
            </h2>
            {user ? (
              <p className={styles.account}>
                <Icon name="user" size={16} />
                <span>
                  Заказ оформляется на аккаунт <strong>{user.email}</strong>
                </span>
              </p>
            ) : null}

            <FormField
              label="Адрес доставки"
              required
              error={errors.address}
              hint="Город, улица, дом, квартира. Для демо подойдёт вымышленный адрес."
            >
              <Textarea
                ref={addressRef}
                name="shipping_address"
                autoComplete="street-address"
                rows={3}
                maxLength={ADDRESS_MAX}
                value={values.address}
                onChange={(e) => onFieldChange('address', e.target.value)}
                placeholder="г. Демоград, ул. Примерная, д. 1, кв. 1"
              />
            </FormField>

            <FormField
              label="Телефон"
              optional
              error={errors.phone}
              hint="В демо-проекте никто не позвонит — поле можно оставить пустым."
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
              label="Комментарий к заказу"
              optional
              error={errors.comment}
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
            <Alert tone="warning" role="status" title="Некоторые товары нельзя заказать">
              <ul className={styles.problemList}>
                {problemLines.map((line) => {
                  const check = checks.get(line.productId);
                  return (
                    <li key={line.productId}>
                      «{line.product.name}»:{' '}
                      {check?.problem === 'insufficient'
                        ? `в наличии только ${check.stock} шт.`
                        : check?.problem
                          ? LINE_PROBLEM_TEXT[check.problem].toLowerCase()
                          : ''}
                    </li>
                  );
                })}
              </ul>
              <Link to="/cart">Вернуться в корзину и исправить</Link>
            </Alert>
          ) : null}

          {promoFailure ? (
            <div ref={formErrorRef} tabIndex={-1} className={styles.formError}>
              <Alert tone="warning" role="alert" title={`Промокод ${promoFailure.code} не сработал`}>
                {promoFailure.message} Заказ не оформлен.{' '}
                {promo.code ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      promo.remove();
                      setPromoFailure(null);
                    }}
                  >
                    Убрать промокод
                  </Button>
                ) : (
                  'Промокод убран — можно оформить заказ без скидки.'
                )}
              </Alert>
            </div>
          ) : null}

          {formError ? (
            <div ref={formErrorRef} tabIndex={-1} className={styles.formError}>
              <Alert tone="danger" role="alert" title="Не удалось оформить заказ">
                {formError.message}{' '}
                {limitReached ? (
                  <Link to="/account/orders?status=pending">Перейти к неоплаченным заказам</Link>
                ) : formError.status === 409 ? (
                  <Link to="/cart">Проверить корзину</Link>
                ) : null}
              </Alert>
            </div>
          ) : null}

          <div className={styles.submitBlock}>
            <Alert tone="warning" title="Демо-режим">
              {DEMO_ORDER_NOTICE}
            </Alert>
            <Button
              type="submit"
              size="lg"
              fullWidth
              loading={placing}
              loadingLabel="Оформляем заказ…"
              disabled={hasProblems}
              iconLeft={<Icon name="check" size={18} />}
            >
              Оформить демо-заказ
            </Button>
            <p className={styles.terms}>Данные карты не нужны: оплата в демо-проекте не предусмотрена.</p>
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
