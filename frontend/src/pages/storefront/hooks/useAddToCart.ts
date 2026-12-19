import { useCallback } from 'react';
import { useNavigate } from 'react-router';
import { errorMessage } from '../../../api/client';
import type { ProductRead } from '../../../api/types';
import { useCart } from '../../../cart/CartContext';
import { useToast } from '../../../ui/toastContext';

/**
 * Adds a product to the cart (guest or server) and reports the result with a toast
 * that has a "Перейти в корзину" action. Resolves to true on success; never throws.
 */
export function useAddToCart() {
  const { add } = useCart();
  const toast = useToast();
  const navigate = useNavigate();

  return useCallback(
    async (product: ProductRead, quantity = 1): Promise<boolean> => {
      const goToCart = { label: 'Перейти в корзину', onClick: () => navigate('/cart') };
      try {
        const result = await add(product, quantity);
        if (result.limited) {
          toast.show({
            tone: 'warning',
            title: result.added > 0 ? `Добавлено только ${result.added} шт.` : 'Количество ограничено',
            message: `В корзине ${result.quantity} шт. «${product.name}» — это максимум, доступный для заказа.`,
            action: goToCart,
          });
        } else {
          toast.show({
            tone: 'success',
            title: 'Товар добавлен в корзину',
            message: result.added > 1 ? `«${product.name}» — ${result.added} шт.` : `«${product.name}»`,
            action: goToCart,
          });
        }
        return true;
      } catch (error) {
        toast.error(errorMessage(error));
        return false;
      }
    },
    [add, navigate, toast],
  );
}
