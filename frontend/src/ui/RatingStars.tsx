import { useI18n } from '../i18n';
import { cn } from '../lib/cn';
import { formatRating } from '../lib/format';
import { Icon } from './Icon';
import styles from './RatingStars.module.css';

export interface RatingStarsProps {
  /** Average 0..5 (decimal string or number). */
  value: string | number;
  /** Icon size in px. Default 16. */
  size?: number;
  /** Accessible label; default "Оценка 4,3 из 5". */
  label?: string;
  className?: string;
}

const STARS = [1, 2, 3, 4, 5];

/** Read-only 5-star rating with partial fill (role="img" with a text label). */
export function RatingStars({ value, size = 16, label, className }: RatingStarsProps) {
  const { t, lang } = useI18n();
  const n = Math.min(5, Math.max(0, Number(value) || 0));
  const percent = `${(n / 5) * 100}%`;
  return (
    <span
      className={cn(styles.stars, className)}
      role="img"
      aria-label={label ?? t('ui.ratingLabel', { rating: formatRating(n, lang) })}
    >
      <span className={styles.row} aria-hidden="true">
        {STARS.map((i) => (
          <Icon key={i} name="star" size={size} strokeWidth={1.6} />
        ))}
      </span>
      <span className={cn(styles.row, styles.filled)} style={{ width: percent }} aria-hidden="true">
        {STARS.map((i) => (
          <Icon key={i} name="star" size={size} strokeWidth={1.6} fill="currentColor" />
        ))}
      </span>
    </span>
  );
}
