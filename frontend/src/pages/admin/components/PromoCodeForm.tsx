import { useMutation } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { flushSync } from 'react-dom';
import { promoCodesApi } from '../../../api';
import type { DiscountType, PromoCodeRead } from '../../../api/types';
import { msg, translate, useI18n, type PlainKey } from '../../../i18n/admin';
import { formatMoney, formatNumber } from '../../../lib/format';
import { Alert, Button, FormField, Icon, Input, SegmentedControl, Switch, Textarea, useToast } from '../../../ui';
import { useAdminReadOnly } from '../hooks/useAdminReadOnly';
import { ReadOnlyFormNote } from './ReadOnlyFormNote';
import { failureText, focusFirstError, mapApiError, type FormFailure } from './apiFormErrors';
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

const DISCOUNT_OPTIONS: { value: DiscountType; label: PlainKey }[] = [
  { value: 'percent', label: 'adminPromos.typePercent' },
  { value: 'fixed', label: 'adminPromos.typeFixed' },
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
  const { t, tm } = useI18n();
  const toast = useToast();
  const { readOnly, lock } = useAdminReadOnly();
  const isEdit = promo !== undefined;
  const [initialValues] = useState<PromoCodeFormValues>(() => (promo ? promoToValues(promo) : EMPTY_PROMO_VALUES));
  const [values, setValues] = useState<PromoCodeFormValues>(initialValues);
  const [submitted, setSubmitted] = useState(false);
  const [clientErrors, setClientErrors] = useState<PromoCodeFormErrors>({});
  const [serverErrors, setServerErrors] = useState<PromoCodeFormErrors>({});
  const [formError, setFormError] = useState<FormFailure | null>(null);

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
        setFormError(mapped.formError ?? { message: msg('adminPromos.saveError') });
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
    if (mutation.isPending || readOnly) return;
    const errors = validatePromoCode(values, isEdit);
    setSubmitted(true);
    setServerErrors({});
    if (Object.keys(errors).length > 0) {
      flushSync(() => {
        setClientErrors(errors);
        setFormError({ message: msg('admin.checkFields') });
      });
      focusFirstError(PROMO_FIELD_ORDER, errors, (f) => FIELD_IDS[f]);
      return;
    }
    setClientErrors({});
    setFormError(null);
    if (promo && Object.keys(buildPromoUpdate(values, initialValues)).length === 0) {
      toast.info(translate('admin.noChanges'));
      return;
    }
    mutation.mutate(values);
  };

  const isPercent = values.discountType === 'percent';
  const parsedValue = parseDecimal(values.value, 8);
  const parsedMin = parseDecimal(values.minOrderTotal || '0', 12);
  let summary: string | null = null;
  if (parsedValue.value) {
    const discount = formatDiscount(values.discountType, parsedValue.value);
    summary =
      parsedMin.value && Number(parsedMin.value) > 0
        ? t('adminPromos.summaryMin', { discount, min: formatMoney(parsedMin.value) })
        : t('adminPromos.summaryAny', { discount });
  }

  return (
    <form
      className={styles.form}
      onSubmit={onSubmit}
      noValidate
      aria-label={isEdit ? t('adminPromos.editForm') : t('adminPromos.newTitle')}
    >
      <FormField
        label={t('adminPromos.colCode')}
        id={FIELD_IDS.code}
        required={!isEdit}
        error={tm(errorFor('code'))}
        hint={isEdit ? t('adminPromos.codeLocked') : t('adminPromos.codeHint', { max: PROMO_CODE_MAX })}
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

      <FormField
        label={t('product.description')}
        id={FIELD_IDS.description}
        optional
        error={tm(errorFor('description'))}
      >
        <Textarea
          value={values.description}
          rows={2}
          maxLength={PROMO_DESCRIPTION_MAX}
          placeholder={t('adminPromos.descriptionPlaceholder')}
          onChange={(e) => change({ description: e.target.value })}
        />
      </FormField>

      <div className={styles.row}>
        <div className={styles.typeField}>
          <span className={styles.groupLabel} aria-hidden="true">
            {t('adminPromos.discountType')}
          </span>
          <SegmentedControl
            label={t('adminPromos.discountType')}
            options={DISCOUNT_OPTIONS.map((o) => ({ value: o.value, label: t(o.label) }))}
            value={values.discountType}
            onChange={(discountType) => change({ discountType })}
          />
        </div>
        <FormField
          label={isPercent ? t('adminPromos.valuePercent') : t('adminPromos.valueFixed')}
          id={FIELD_IDS.value}
          required
          error={tm(errorFor('value'))}
          hint={
            isPercent
              ? t('adminPromos.valuePercentHint', { min: PERCENT_MIN, max: PERCENT_MAX })
              : t('adminPromos.valueFixedHint')
          }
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
          label={t('adminPromos.minTotal')}
          id={FIELD_IDS.minOrderTotal}
          error={tm(errorFor('minOrderTotal'))}
          hint={t('adminPromos.minTotalHint')}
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
          label={t('adminPromos.maxUses')}
          id={FIELD_IDS.maxUses}
          optional
          error={tm(errorFor('maxUses'))}
          hint={
            promo && promo.used_count > 0
              ? t('adminPromos.maxUsesUsedHint', { used: formatNumber(promo.used_count) })
              : t('adminPromos.maxUsesHint')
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
        <FormField
          label={t('adminPromos.from')}
          id={FIELD_IDS.validFrom}
          optional
          error={tm(errorFor('validFrom'))}
        >
          <Input
            type="datetime-local"
            value={values.validFrom}
            onChange={(e) => change({ validFrom: e.target.value })}
          />
        </FormField>
        <FormField
          label={t('adminPromos.until')}
          id={FIELD_IDS.validUntil}
          optional
          error={tm(errorFor('validUntil'))}
          hint={t('adminPromos.timeZoneHint')}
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
        label={t('adminPromos.active')}
        description={t('adminPromos.activeHint')}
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
          {failureText(formError)}
        </Alert>
      ) : null}

      {readOnly ? <ReadOnlyFormNote /> : null}

      <div className={styles.actions}>
        <Button variant="secondary" onClick={onCancel} disabled={mutation.isPending}>
          {t('common.cancel')}
        </Button>
        <Button
          type="submit"
          loading={mutation.isPending}
          iconLeft={<Icon name={isEdit ? 'check' : 'plus'} size={18} />}
          {...lock}
        >
          {isEdit ? t('common.save') : t('adminPromos.create')}
        </Button>
      </div>
    </form>
  );
}
