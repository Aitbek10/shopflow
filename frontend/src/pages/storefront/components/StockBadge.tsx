import { Badge } from '../../../ui';
import { LOW_STOCK_THRESHOLD } from '../stock';

export interface StockBadgeProps {
  stock: number;
  isActive?: boolean;
  /** Also show "В наличии" for plenty of stock (product page). Default false (cards). */
  showInStock?: boolean;
  size?: 'sm' | 'md';
  className?: string;
}

/** "Нет в наличии" (gray) / "Осталось N шт." (amber, stock <= 5) / optional "В наличии" (green). */
export function StockBadge({ stock, isActive = true, showInStock = false, size = 'sm', className }: StockBadgeProps) {
  if (!isActive) {
    return (
      <Badge tone="gray" size={size} dot className={className}>
        Скрыт из каталога
      </Badge>
    );
  }
  if (stock <= 0) {
    return (
      <Badge tone="gray" size={size} dot className={className}>
        Нет в наличии
      </Badge>
    );
  }
  if (stock <= LOW_STOCK_THRESHOLD) {
    return (
      <Badge tone="amber" size={size} dot className={className}>
        Осталось {stock} шт.
      </Badge>
    );
  }
  if (!showInStock) return null;
  return (
    <Badge tone="green" size={size} dot className={className}>
      В наличии
    </Badge>
  );
}
