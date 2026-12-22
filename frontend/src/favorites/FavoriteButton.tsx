import { errorMessage } from '../api/client';
import { useI18n } from '../i18n';
import { cn } from '../lib/cn';
import { Icon } from '../ui/Icon';
import { useToast } from '../ui/toastContext';
import { useFavorites } from './FavoritesContext';
import styles from './FavoriteButton.module.css';

export interface FavoriteButtonProps {
  productId: number;
  productName: string;
  /** "overlay": round heart over a product picture; "button": outlined button with text. */
  variant?: 'overlay' | 'button';
  className?: string;
}

/**
 * Heart toggle (aria-pressed): the pressed state tells whether the product is in favorites. The
 * accessible name stays "В избранное: <name>" (screen readers announce the state from aria-pressed);
 * the text button also shows the state visually.
 */
export function FavoriteButton({ productId, productName, variant = 'overlay', className }: FavoriteButtonProps) {
  const { t } = useI18n();
  const favorites = useFavorites();
  const toast = useToast();
  const active = favorites.isFavorite(productId);
  const pending = favorites.isPending(productId);

  const onClick = () => {
    favorites.toggle(productId).catch((e: unknown) => toast.error(errorMessage(e)));
  };

  const title = t(active ? 'product.favoriteRemove' : 'product.favoriteAdd');
  const heart = <Icon name="heart" size={variant === 'overlay' ? 20 : 18} fill={active ? 'currentColor' : 'none'} />;

  if (variant === 'button') {
    return (
      <button
        type="button"
        className={cn(styles.button, active && styles.active, className)}
        aria-pressed={active}
        aria-label={t('product.favoriteNamed', { name: productName })}
        aria-busy={pending || undefined}
        title={title}
        onClick={onClick}
      >
        {heart}
        <span aria-hidden="true">{t(active ? 'product.favoriteOn' : 'product.favoriteOff')}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      className={cn(styles.overlay, active && styles.active, className)}
      aria-pressed={active}
      aria-label={t('product.favoriteNamed', { name: productName })}
      aria-busy={pending || undefined}
      title={title}
      onClick={onClick}
    >
      {heart}
    </button>
  );
}
