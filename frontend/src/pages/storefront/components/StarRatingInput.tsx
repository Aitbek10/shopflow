import { useId, useState } from 'react';
import { cn } from '../../../lib/cn';
import { plural } from '../../../lib/format';
import { Icon } from '../../../ui';
import styles from './StarRatingInput.module.css';

const RATING_LABELS: Record<number, string> = {
  1: 'ужасно',
  2: 'плохо',
  3: 'нормально',
  4: 'хорошо',
  5: 'отлично',
};

function ratingText(n: number): string {
  return `${n} ${plural(n, ['звезда', 'звезды', 'звёзд'])} — ${RATING_LABELS[n] ?? ''}`;
}

export interface StarRatingInputProps {
  /** 0 = not chosen yet. */
  value: number;
  onChange: (value: number) => void;
  legend?: string;
  error?: string;
  disabled?: boolean;
}

const STARS = [1, 2, 3, 4, 5];

/**
 * Star picker built on a native radio group: Tab focuses it, arrow keys change the rating,
 * every option has a text label for screen readers.
 */
export function StarRatingInput({ value, onChange, legend = 'Оценка', error, disabled }: StarRatingInputProps) {
  const name = useId();
  const errorId = useId();
  const [hover, setHover] = useState(0);
  const shown = hover || value;

  return (
    <fieldset
      className={styles.fieldset}
      disabled={disabled}
      aria-describedby={error ? errorId : undefined}
    >
      <legend className={styles.legend}>
        {legend} <span className={styles.required} aria-hidden="true">*</span>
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
                  <span className="visually-hidden">{ratingText(n)}</span>
                </label>
              </span>
            );
          })}
        </div>
        <span className={styles.caption} aria-hidden="true">
          {shown ? RATING_LABELS[shown] : 'Выберите оценку'}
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
