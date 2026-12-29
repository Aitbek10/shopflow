import { useCallback } from 'react';
import { useNavigate } from 'react-router';
import { errorMessage } from '../../../api/client';
import type { ProductRead } from '../../../api/types';
import { useCart } from '../../../cart/CartContext';
import { useI18n } from '../../../i18n';
import { localName } from '../../../lib/localized';
import { useToast } from '../../../ui/toastContext';

/**
 * Adds a product to the cart (guest or server) and reports the result with a toast
 * that has a "Go to cart" action. Resolves to true on success; never throws.
 */
export function useAddToCart() {
  const { t } = useI18n();
  const { add } = useCart();
  const toast = useToast();
  const navigate = useNavigate();

  return useCallback(
    async (product: ProductRead, quantity = 1): Promise<boolean> => {
      const goToCart = { label: t('common.goToCart'), onClick: () => navigate('/cart') };
      try {
        const result = await add(product, quantity);
        if (result.limited) {
          toast.show({
            tone: 'warning',
            title: result.added > 0 ? t('product.addedOnly', { count: result.added }) : t('product.limitedTitle'),
            message: t('product.limitedText', { count: result.quantity, name: localName(product) }),
            action: goToCart,
          });
        } else {
          toast.show({
            tone: 'success',
            title: t('product.addedTitle'),
            message:
              result.added > 1
                ? t('product.addedMany', { name: localName(product), count: result.added })
                : t('product.addedOne', { name: localName(product) }),
            action: goToCart,
          });
        }
        return true;
      } catch (error) {
        toast.error(errorMessage(error));
        return false;
      }
    },
    [add, navigate, t, toast],
  );
}
