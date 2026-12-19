import { productVisualKind, type ProductVisualKind } from '../../../lib/productVisual';
import type { IconName } from '../../../ui';

/** Line icon for each placeholder kind (same families as ProductImage). */
export const CATEGORY_ICONS: Record<ProductVisualKind, IconName> = {
  smartphones: 'phone',
  laptops: 'laptop',
  audio: 'headphones',
  'smart-home': 'house',
  other: 'box',
};

export function categoryIcon(slug: string | null | undefined): IconName {
  return CATEGORY_ICONS[productVisualKind(slug)];
}
