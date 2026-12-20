import { useId, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { DEMO_PROMO_CODES } from '../../../lib/demo';
import { formatMoney } from '../../../lib/format';
import { loginPath } from '../../../lib/navigation';
import { Alert, Button, FormField, Icon, Input } from '../../../ui';
import { PROMO_CODE_MAX, promoErrorMessage, type PromoCodeState } from '../hooks/usePromoCode';
import styles from './PromoCodeField.module.css';

export interface PromoCodeFieldProps {
  promo: PromoCodeState;
  /** Where to come back after logging in (guests). */
  loginNext: string;
}

function DemoCodes({ onPick }: { onPick?: (code: string) => void }) {
  return (
    <div className={styles.demo}>
      <p className={styles.demoTitle}>
        <Icon name="info" size={14} />
        Демо-промокоды для проверки:
      </p>
      <ul role="list" className={styles.demoList}>
        {DEMO_PROMO_CODES.map((item) => (
          <li key={item.code}>
            {onPick ? (
              <button
                type="button"
                className={styles.demoCode}
                onClick={() => onPick(item.code)}
                aria-label={`Подставить промокод ${item.code}`}
              >
                {item.code}
              </button>
            ) : (
              <code className={styles.demoCode}>{item.code}</code>
            )}{' '}
            <span className="muted">— {item.text}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** "Промокод" block for the cart / checkout summaries (Apply / Remove + demo codes hint). */
export function PromoCodeField({ promo, loginNext }: PromoCodeFieldProps) {
  const [value, setValue] = useState('');
  const headingId = useId();

  if (!promo.available) {
    return (
      <section className={styles.block} aria-labelledby={headingId}>
        <h3 id={headingId} className={styles.title}>
          <Icon name="percent" size={16} />
          Промокод
        </h3>
        <p className={styles.hint}>
          Промокоды работают после входа: <Link to={loginPath(loginNext)}>войдите</Link>, чтобы применить скидку.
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
          Промокод
        </h3>
        <div className={styles.applied}>
          <div className={styles.appliedInfo}>
            <span className={styles.code}>{promo.code}</span>
            {quote ? (
              <span className={styles.appliedText}>
                {quote.description ? `${quote.description}. ` : ''}Скидка {formatMoney(quote.discount_amount)}
              </span>
            ) : promo.isChecking ? (
              <span className={styles.appliedText}>Пересчитываем скидку…</span>
            ) : null}
          </div>
          <Button variant="ghost" size="sm" iconLeft={<Icon name="close" size={14} />} onClick={promo.remove}>
            Убрать
          </Button>
        </div>
        {promo.quoteError ? (
          <Alert tone="warning" role="status">
            Промокод не применяется: {promoErrorMessage(promo.quoteError).replace(/\.$/, '')}. Уберите его или
            измените корзину.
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
        Промокод
      </h3>
      <form className={styles.form} onSubmit={onSubmit} noValidate aria-labelledby={headingId}>
        <FormField
          label="Код промокода"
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
            placeholder="Введите промокод"
            onChange={(e) => {
              setValue(e.target.value);
              if (promo.applyError) promo.resetApplyError();
            }}
          />
        </FormField>
        <Button type="submit" variant="secondary" loading={promo.isApplying} loadingLabel="Проверяем…" disabled={!value.trim()}>
          Применить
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
