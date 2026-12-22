import { createIdListStore } from '../lib/idListStore';
import { STORAGE_KEYS } from '../lib/storage';

/** At most this many products can be compared side by side. */
export const COMPARE_MAX = 4;

/** Product ids picked for comparison, in the order they were added. */
export const compareStore = createIdListStore(STORAGE_KEYS.compare, COMPARE_MAX);

export type CompareToggleResult = 'added' | 'removed' | 'full';

/** Pure toggle: adds at the end, removes when present, refuses a 5th product. */
export function toggleCompareId(
  ids: readonly number[],
  productId: number,
  max = COMPARE_MAX,
): { ids: readonly number[]; result: CompareToggleResult } {
  if (ids.includes(productId)) return { ids: ids.filter((id) => id !== productId), result: 'removed' };
  if (ids.length >= max) return { ids, result: 'full' };
  return { ids: [...ids, productId], result: 'added' };
}
