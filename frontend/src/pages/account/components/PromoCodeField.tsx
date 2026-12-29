import { useId, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { useI18n } from '../../../i18n';
import { DEMO_PROMO_CODES } from '../../../lib/demo';
import { formatMoney } from '../../../lib/format';
import { loginPath } from '../../../lib/navigation';
import { systemText } from '../../../lib/systemText';
import { Alert, Button, FormField, Icon, Input } from '../../../ui';
import { PROMO_CODE_MAX, promoErrorMessage, type PromoCodeState } from '../hooks/usePromoCode';
import styles from './PromoCodeField.module.css';

export interface PromoCodeFieldProps {
  promo: PromoCodeState;
  /** Where to come back after logging in (guests). */
  loginNext: string;
}

function DemoCodes({ onPick }: { onPick?: (code: string) => void }) {
  const i18n = useI18n();
  const { t } = i18n;
  return (
    <div className={styles.demo}>
      <p className={styles.demoTitle}>
        <Icon name="info" size={14} />
        {t('cart.promoDemoTitle')}
      </p>
      <ul role="list" className={styles.demoList}>
        {DEMO_PROMO_CODES.map((item) => (
          <li key={item.code}>
            {onPick ? (
              <button
                type="button"
                className={styles.demoCode}
                onClick={() => onPick(item.code)}
                aria-label={t('cart.promoPick', { code: item.code })}
              >
                {item.code}
              </button>
            ) : (
              <code className={styles.demoCode}>{item.code}</code>
            )}{' '}
            <span className="muted">— {item.describe(i18n)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** "Promo code" block for the cart / checkout summaries (Apply / Remove + demo codes hint). */
export function PromoCodeField({ promo, loginNext }: PromoCodeFieldProps) {
  const { t, rich } = useI18n();
  const [value, setValue] = useState('');
  const headingId = useId();

  if (!promo.available) {
    return (
      <section className={styles.block} aria-labelledby={headingId}>
        <h3 id={headingId} className={styles.title}>
          <Icon name="percent" size={16} />
          {t('cart.promo')}
        </h3>
        <p className={styles.hint}>
          {rich('cart.promoLoginHint', {
            link: <Link to={loginPath(loginNext)}>{t('cart.promoLoginLink')}</Link>,
          })}
        </p>
        <DemoCodes />
      </section>
    );
  }

  if (promo.code) {
    const quote = promo.quote;
    return (
      <section className={styles.block} aria-labelledby={headingId}>
        <h3 id={headingId} className={styles.title}>
          <Icon name="percent" size={16} />
          {t('cart.promo')}
        </h3>
        <div className={styles.applied}>
          <div className={styles.appliedInfo}>
            <span className={styles.code}>{promo.code}</span>
            {quote ? (
              <span className={styles.appliedText}>
                {quote.description ? `${systemText(quote.description)}. ` : ''}
                {t('cart.promoDiscountAmount', { amount: formatMoney(quote.discount_amount) })}
              </span>
            ) : promo.isChecking ? (
              <span className={styles.appliedText}>{t('cart.promoRecalculating')}</span>
            ) : null}
          </div>
          <Button variant="ghost" size="sm" iconLeft={<Icon name="close" size={14} />} onClick={promo.remove}>
            {t('common.removeItem')}
          </Button>
        </div>
        {promo.quoteError ? (
          <Alert tone="warning" role="status">
            {t('cart.promoNotApplied', { reason: promoErrorMessage(promo.quoteError).replace(/\.$/, '') })}
          </Alert>
        ) : null}
      </section>
    );
  }

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!value.trim() || promo.isApplying) return;
    promo.apply(value);
  };

  return (
    <section className={styles.block} aria-labelledby={headingId}>
      <h3 id={headingId} className={styles.title}>
        <Icon name="percent" size={16} />
        {t('cart.promo')}
      </h3>
      <form className={styles.form} onSubmit={onSubmit} noValidate aria-labelledby={headingId}>
        <FormField
          label={t('cart.promoCode')}
          hideLabel
          error={promo.applyError ? promoErrorMessage(promo.applyError) : undefined}
        >
          <Input
            name="promo_code"
            value={value}
            maxLength={PROMO_CODE_MAX}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            placeholder={t('cart.promoPlaceholder')}
            onChange={(e) => {
              setValue(e.target.value);
              if (promo.applyError) promo.resetApplyError();
            }}
          />
        </FormField>
        <Button
          type="submit"
          variant="secondary"
          loading={promo.isApplying}
          loadingLabel={t('cart.promoChecking')}
          disabled={!value.trim()}
        >
          {t('common.apply')}
        </Button>
      </form>
      <DemoCodes
        onPick={(code) => {
          setValue(code);
          promo.resetApplyError();
        }}
      />
    </section>
  );
}
