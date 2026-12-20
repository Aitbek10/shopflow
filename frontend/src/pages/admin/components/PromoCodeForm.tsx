import { useMutation } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { flushSync } from 'react-dom';
import { promoCodesApi } from '../../../api';
import type { DiscountType, PromoCodeRead } from '../../../api/types';
import { formatMoney, formatNumber } from '../../../lib/format';
import { Alert, Button, FormField, Icon, Input, SegmentedControl, Switch, Textarea, useToast } from '../../../ui';
import { focusFirstError, mapApiError } from './apiFormErrors';
import {
  EMPTY_PROMO_VALUES,
  PERCENT_MAX,
  PERCENT_MIN,
  PROMO_API_DETAILS,
  PROMO_API_FIELDS,
  PROMO_CODE_MAX,
  PROMO_DESCRIPTION_MAX,
  PROMO_FIELD_ORDER,
  buildPromoCreate,
  buildPromoUpdate,
  formatDiscount,
  parseDecimal,
  promoToValues,
  validatePromoCode,
  type PromoCodeField,
  type PromoCodeFormErrors,
  type PromoCodeFormValues,
} from './promoCodeFormModel';
import styles from './PromoCodeForm.module.css';

const FIELD_IDS: Record<PromoCodeField, string> = {
  code: 'promo-code',
  description: 'promo-description',
  discountType: 'promo-discount-type',
  value: 'promo-value',
  minOrderTotal: 'promo-min-total',
  maxUses: 'promo-max-uses',
  validFrom: 'promo-valid-from',
  validUntil: 'promo-valid-until',
  isActive: 'promo-active',
};

const DISCOUNT_OPTIONS: { value: DiscountType; label: string }[] = [
  { value: 'percent', label: 'Процент' },
  { value: 'fixed', label: 'Сумма' },
];

export interface PromoCodeFormProps {
  /** Edit mode when set (PATCH with only the changed fields; the code itself cannot be renamed). */
  promo?: PromoCodeRead;
  onSaved: (promo: PromoCodeRead, mode: 'create' | 'update') => void;
  onCancel: () => void;
}

function omit(errors: PromoCodeFormErrors, keys: string[]): PromoCodeFormErrors {
  const next = { ...errors };
  for (const key of keys) delete next[key as PromoCodeField];
  return next;
}

export function PromoCodeForm({ promo, onSaved, onCancel }: PromoCodeFormProps) {
  const toast = useToast();
  const isEdit = promo !== undefined;
  const [initialValues] = useState<PromoCodeFormValues>(() => (promo ? promoToValues(promo) : EMPTY_PROMO_VALUES));
  const [values, setValues] = useState<PromoCodeFormValues>(initialValues);
  const [submitted, setSubmitted] = useState(false);
  const [clientErrors, setClientErrors] = useState<PromoCodeFormErrors>({});
  const [serverErrors, setServerErrors] = useState<PromoCodeFormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: (v: PromoCodeFormValues) =>
      promo
        ? promoCodesApi.updatePromoCode(promo.id, buildPromoUpdate(v, initialValues))
        : promoCodesApi.createPromoCode(buildPromoCreate(v)),
    onSuccess: (saved) => onSaved(saved, promo ? 'update' : 'create'),
    onError: (error) => {
      const mapped = mapApiError(error, PROMO_API_FIELDS, PROMO_API_DETAILS);
      flushSync(() => {
        setServerErrors(mapped.fieldErrors);
        setFormError(mapped.formError ?? 'Не удалось сохранить промокод: исправьте ошибки в форме.');
      });
      focusFirstError(PROMO_FIELD_ORDER, mapped.fieldErrors, (f) => FIELD_IDS[f]);
    },
  });

  const change = (patch: Partial<PromoCodeFormValues>) => {
    const next = { ...values, ...patch };
    setValues(next);
    setServerErrors((prev) => omit(prev, Object.keys(patch)));
    if (submitted) setClientErrors(validatePromoCode(next, isEdit));
  };

  const errorFor = (field: PromoCodeField) => clientErrors[field] ?? serverErrors[field];

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (mutation.isPending) return;
    const errors = validatePromoCode(values, isEdit);
    setSubmitted(true);
    setServerErrors({});
    if (Object.keys(errors).length > 0) {
      flushSync(() => {
        setClientErrors(errors);
        setFormError('Проверьте выделенные поля.');
      });
      focusFirstError(PROMO_FIELD_ORDER, errors, (f) => FIELD_IDS[f]);
      return;
    }
    setClientErrors({});
    setFormError(null);
    if (promo && Object.keys(buildPromoUpdate(values, initialValues)).length === 0) {
      toast.info('Изменений нет — сохранять нечего.');
      return;
    }
    mutation.mutate(values);
  };

  const isPercent = values.discountType === 'percent';
  const parsedValue = parseDecimal(values.value, 8, '');
  const parsedMin = parseDecimal(values.minOrderTotal || '0', 12, '');
  const summary = parsedValue.value
    ? `Скидка ${formatDiscount(values.discountType, parsedValue.value)}${
        parsedMin.value && Number(parsedMin.value) > 0 ? ` на заказ от ${formatMoney(parsedMin.value)}` : ' на любой заказ'
      }.`
    : null;

  return (
    <form className={styles.form} onSubmit={onSubmit} noValidate aria-label={isEdit ? 'Изменение промокода' : 'Новый промокод'}>
      <FormField
        label="Код"
        id={FIELD_IDS.code}
        required={!isEdit}
        error={errorFor('code')}
        hint={
          isEdit
            ? 'Код нельзя изменить: он сохранён в оформленных заказах.'
            : `От 3 до ${PROMO_CODE_MAX} символов: латинские буквы, цифры, «-» и «_». Регистр не важен.`
        }
      >
        <Input
          value={values.code}
          maxLength={PROMO_CODE_MAX}
          autoComplete="off"
          spellCheck={false}
          autoCapitalize="characters"
          placeholder="SALE-15"
          readOnly={isEdit}
          className={styles.mono}
          onChange={(e) => change({ code: e.target.value.toUpperCase() })}
        />
      </FormField>

      <FormField label="Описание" id={FIELD_IDS.description} optional error={errorFor('description')}>
        <Textarea
          value={values.description}
          rows={2}
          maxLength={PROMO_DESCRIPTION_MAX}
          placeholder="Например, скидка для демонстрации оформления заказа"
          onChange={(e) => change({ description: e.target.value })}
        />
      </FormField>

      <div className={styles.row}>
        <div className={styles.typeField}>
          <span className={styles.groupLabel} aria-hidden="true">
            Тип скидки
          </span>
          <SegmentedControl
            label="Тип скидки"
            options={DISCOUNT_OPTIONS}
            value={values.discountType}
            onChange={(discountType) => change({ discountType })}
          />
        </div>
        <FormField
          label={isPercent ? 'Скидка, %' : 'Скидка, ₽'}
          id={FIELD_IDS.value}
          required
          error={errorFor('value')}
          hint={isPercent ? `От ${PERCENT_MIN} до ${PERCENT_MAX} %.` : 'Больше нуля. Скидка не больше суммы заказа.'}
        >
          <Input
            value={values.value}
            inputMode="decimal"
            autoComplete="off"
            placeholder={isPercent ? '10' : '500'}
            onChange={(e) => change({ value: e.target.value })}
          />
        </FormField>
      </div>

      <div className={styles.row}>
        <FormField
          label="Минимальная сумма заказа, ₽"
          id={FIELD_IDS.minOrderTotal}
          error={errorFor('minOrderTotal')}
          hint="0 — без ограничения."
        >
          <Input
            value={values.minOrderTotal}
            inputMode="decimal"
            autoComplete="off"
            placeholder="0"
            onChange={(e) => change({ minOrderTotal: e.target.value })}
          />
        </FormField>
        <FormField
          label="Лимит использований"
          id={FIELD_IDS.maxUses}
          optional
          error={errorFor('maxUses')}
          hint={
            promo && promo.used_count > 0
              ? `Пусто — без ограничений. Уже использован: ${formatNumber(promo.used_count)}.`
              : 'Пусто — без ограничений.'
          }
        >
          <Input
            type="number"
            min={1}
            step={1}
            inputMode="numeric"
            value={values.maxUses}
            onChange={(e) => change({ maxUses: e.target.value })}
          />
        </FormField>
      </div>

      <div className={styles.row}>
        <FormField label="Действует с" id={FIELD_IDS.validFrom} optional error={errorFor('validFrom')}>
          <Input
            type="datetime-local"
            value={values.validFrom}
            onChange={(e) => change({ validFrom: e.target.value })}
          />
        </FormField>
        <FormField
          label="Действует до"
          id={FIELD_IDS.validUntil}
          optional
          error={errorFor('validUntil')}
          hint="Время вашего часового пояса."
        >
          <Input
            type="datetime-local"
            value={values.validUntil}
            onChange={(e) => change({ validUntil: e.target.value })}
          />
        </FormField>
      </div>

      <Switch
        id={FIELD_IDS.isActive}
        label="Промокод включён"
        description="Выключенный промокод нельзя применить на витрине."
        checked={values.isActive}
        onCheckedChange={(isActive) => change({ isActive })}
      />

      {summary ? (
        <p className={styles.summary} aria-live="polite">
          <Icon name="percent" size={16} />
          {summary}
        </p>
      ) : null}

      {formError ? (
        <Alert tone="danger" role="alert">
          {formError}
        </Alert>
      ) : null}

      <div className={styles.actions}>
        <Button variant="secondary" onClick={onCancel} disabled={mutation.isPending}>
          Отмена
        </Button>
        <Button type="submit" loading={mutation.isPending} iconLeft={<Icon name={isEdit ? 'check' : 'plus'} size={18} />}>
          {isEdit ? 'Сохранить' : 'Создать промокод'}
        </Button>
      </div>
    </form>
  );
}
