import { useId, useState } from 'react';
import { useI18n } from '../../../i18n';
import { cn } from '../../../lib/cn';
import { Icon } from '../../../ui';
import styles from './StarRatingInput.module.css';

export interface StarRatingInputProps {
  /** 0 = not chosen yet. */
  value: number;
  onChange: (value: number) => void;
  /** Group name (default "Rating"). */
  legend?: string;
  error?: string;
  disabled?: boolean;
}

const STARS = [1, 2, 3, 4, 5] as const;

/**
 * Star picker built on a native radio group: Tab focuses it, arrow keys change the rating,
 * every option has a text label for screen readers.
 */
export function StarRatingInput({ value, onChange, legend, error, disabled }: StarRatingInputProps) {
  const { t } = useI18n();
  const name = useId();
  const errorId = useId();
  const [hover, setHover] = useState(0);
  const shown = hover || value;
  const shownStar = STARS.find((n) => n === shown);

  return (
    <fieldset
      className={styles.fieldset}
      disabled={disabled}
      aria-describedby={error ? errorId : undefined}
    >
      <legend className={styles.legend}>
        {legend ?? t('reviews.rating')} <span className={styles.required} aria-hidden="true">*</span>
      </legend>
      <div className={styles.row}>
        <div className={styles.stars} onMouseLeave={() => setHover(0)}>
          {STARS.map((n) => {
            const id = `${name}-${n}`;
            return (
              <span key={n} className={styles.option}>
                <input
                  id={id}
                  className={styles.input}
                  type="radio"
                  name={name}
                  value={n}
                  checked={value === n}
                  onChange={() => onChange(n)}
                  required
                />
                <label
                  htmlFor={id}
                  className={cn(styles.star, n <= shown && styles.on)}
                  onMouseEnter={() => setHover(n)}
                >
                  <Icon name="star" size={30} strokeWidth={1.5} fill={n <= shown ? 'currentColor' : 'none'} />
                  <span className="visually-hidden">{t('reviews.starOption', { count: n, label: t(`reviews.star${n}`) })}</span>
                </label>
              </span>
            );
          })}
        </div>
        <span className={styles.caption} aria-hidden="true">
          {t(shownStar ? `reviews.star${shownStar}` : 'reviews.chooseRating')}
        </span>
      </div>
      {error ? (
        <p id={errorId} className={styles.error}>
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
