import { useI18n } from '../../../i18n';
import { Badge } from '../../../ui';
import { LOW_STOCK_THRESHOLD } from '../stock';

export interface StockBadgeProps {
  stock: number;
  isActive?: boolean;
  /** Also show "In stock" for plenty of stock (product page). Default false (cards). */
  showInStock?: boolean;
  size?: 'sm' | 'md';
  className?: string;
}

/** "Out of stock" (gray) / "Only N left" (amber, stock <= 5) / optional "In stock" (green). */
export function StockBadge({ stock, isActive = true, showInStock = false, size = 'sm', className }: StockBadgeProps) {
  const { t } = useI18n();
  if (!isActive) {
    return (
      <Badge tone="gray" size={size} dot className={className}>
        {t('product.hiddenBadge')}
      </Badge>
    );
  }
  if (stock <= 0) {
    return (
      <Badge tone="gray" size={size} dot className={className}>
        {t('common.outOfStock')}
      </Badge>
    );
  }
  if (stock <= LOW_STOCK_THRESHOLD) {
    return (
      <Badge tone="amber" size={size} dot className={className}>
        {t('product.stockLeft', { count: stock })}
      </Badge>
    );
  }
  if (!showInStock) return null;
  return (
    <Badge tone="green" size={size} dot className={className}>
      {t('common.inStock')}
    </Badge>
  );
}
