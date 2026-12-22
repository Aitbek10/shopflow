import { useNavigate } from 'react-router';
import { useI18n } from '../i18n';
import { cn } from '../lib/cn';
import { Icon } from '../ui/Icon';
import { useToast } from '../ui/toastContext';
import styles from './CompareButton.module.css';
import { COMPARE_PATH, useCompare } from './useCompare';

export interface CompareButtonProps {
  productId: number;
  productName: string;
  /** "overlay": round icon over a product picture; "button": outlined button with text. */
  variant?: 'overlay' | 'button';
  className?: string;
}

/**
 * "Сравнить" toggle (aria-pressed). The accessible name stays "Сравнить: <name>", the pressed state
 * tells whether the product is in the comparison. A 5th product is refused with a toast.
 */
export function CompareButton({ productId, productName, variant = 'overlay', className }: CompareButtonProps) {
  const { t } = useI18n();
  const compare = useCompare();
  const toast = useToast();
  const navigate = useNavigate();
  const active = compare.has(productId);

  const onClick = () => {
    const result = compare.toggle({ id: productId, name: productName });
    if (result === 'added') {
      toast.show({
        tone: 'success',
        message: t('product.compareAdded', { name: productName }),
        action: { label: t('product.compareOpen'), onClick: () => navigate(COMPARE_PATH) },
      });
    }
  };

  const title = t(active ? 'product.compareRemove' : 'product.compareAdd');
  const icon = <Icon name="compare" size={18} />;

  return (
    <button
      type="button"
      className={cn(variant === 'overlay' ? styles.overlay : styles.button, active && styles.active, className)}
      aria-pressed={active}
      aria-label={t('product.compareNamed', { name: productName })}
      title={title}
      onClick={onClick}
    >
      {icon}
      {variant === 'button' ? <span aria-hidden="true">{t(active ? 'product.compareOn' : 'product.compareOff')}</span> : null}
    </button>
  );
}
