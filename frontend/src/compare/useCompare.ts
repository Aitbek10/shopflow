import { useCallback } from 'react';
import { useNavigate } from 'react-router';
import { translate } from '../i18n';
import { useIdList } from '../lib/idListStore';
import { localName } from '../lib/localized';
import { useToast } from '../ui/toastContext';
import { COMPARE_MAX, compareStore, toggleCompareId, type CompareToggleResult } from './compareStore';

export const COMPARE_PATH = '/compare';

export interface CompareApi {
  /** Compared product ids in the order they were added (max 4). */
  ids: readonly number[];
  count: number;
  isFull: boolean;
  has: (productId: number) => boolean;
  /** Adds or removes; a 5th product is refused with a toast that explains the limit. */
  toggle: (product: { id: number; name: string }) => CompareToggleResult;
  remove: (productId: number) => void;
  clear: () => void;
}

/** Product comparison list of this browser (localStorage, synced across tabs). */
export function useCompare(): CompareApi {
  const ids = useIdList(compareStore);
  const toast = useToast();
  const navigate = useNavigate();

  const toggle = useCallback(
    (product: { id: number; name: string }): CompareToggleResult => {
      const { ids: next, result } = toggleCompareId(compareStore.get(), product.id);
      if (result === 'full') {
        toast.show({
          tone: 'warning',
          title: translate('product.compareFullTitle', {
            items: translate('common.productCount', { count: COMPARE_MAX }),
          }),
          message: translate('product.compareFullText', { max: COMPARE_MAX, name: localName(product) }),
          action: { label: translate('product.compareOpen'), onClick: () => navigate(COMPARE_PATH) },
        });
        return result;
      }
      compareStore.set(next);
      return result;
    },
    [navigate, toast],
  );

  const remove = useCallback((productId: number) => {
    compareStore.update((current) => current.filter((id) => id !== productId));
  }, []);

  const clear = useCallback(() => compareStore.set([]), []);
  const has = useCallback((productId: number) => ids.includes(productId), [ids]);

  return { ids, count: ids.length, isFull: ids.length >= COMPARE_MAX, has, toggle, remove, clear };
}
