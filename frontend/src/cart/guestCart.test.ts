import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client';
import { STORAGE_KEYS } from '../lib/storage';
import { makeCart, makeProduct, products } from '../test/fixtures';
import {
  addGuestItem,
  guestTotals,
  loadGuestCart,
  maxQuantityFor,
  mergeGuestItems,
  removeGuestItem,
  saveGuestCart,
  setGuestQuantity,
  toGuestProduct,
  type GuestCartItem,
} from './guestCart';

const phone = products[0]; // stock 15, 24990
const soldOut = products[1]; // stock 0
const lamp = products[4]; // stock 98, 990

describe('guest cart', () => {
  it('has no English name in snapshots saved before the translation', () => {
    const { name_en: _missing, ...old } = toGuestProduct(phone);
    expect(toGuestProduct(old).name_en).toBeNull();
    expect(toGuestProduct({ ...old, name_en: 5 as unknown as string }).name_en).toBeNull();
  });

  it('snapshots the product with its category slug', () => {
    expect(toGuestProduct(phone)).toEqual({
      id: phone.id,
      name: phone.name,
      name_en: 'Nova X1 Smartphone',
      slug: phone.slug,
      price: '24990.00',
      stock: 15,
      image_url: null,
      category_slug: 'smartphones',
      is_active: true,
    });
  });

  it('adds new lines and sums quantities of existing ones', () => {
    let { items } = addGuestItem([], phone, 2);
    ({ items } = addGuestItem(items, lamp));
    const outcome = addGuestItem(items, phone, 3);
    expect(outcome.items).toHaveLength(2);
    expect(outcome.quantity).toBe(5);
    expect(outcome.added).toBe(3);
    expect(outcome.limited).toBe(false);
  });

  it('clamps to stock and reports limited', () => {
    const outcome = addGuestItem([{ product: toGuestProduct(phone), quantity: 14 }], phone, 5);
    expect(outcome.quantity).toBe(15);
    expect(outcome.added).toBe(1);
    expect(outcome.limited).toBe(true);
  });

  it('never exceeds 100 per line even with large stock', () => {
    const big = makeProduct({ stock: 5000 });
    const outcome = addGuestItem([{ product: toGuestProduct(big), quantity: 99 }], big, 10);
    expect(outcome.quantity).toBe(100);
    expect(maxQuantityFor(5000)).toBe(100);
  });

  it('throws Russian ApiErrors for out of stock, max reached and inactive', () => {
    expect(() => addGuestItem([], soldOut)).toThrow(ApiError);
    expect(() => addGuestItem([], soldOut)).toThrow('Товара нет в наличии.');
    expect(() => addGuestItem([{ product: toGuestProduct(phone), quantity: 15 }], phone)).toThrow(
      'В корзине уже максимально доступное количество этого товара.',
    );
    expect(() => addGuestItem([], makeProduct({ is_active: false }))).toThrow('Товар больше недоступен.');
  });

  it('sets quantity within 1..min(stock,100) and removes at 0', () => {
    const items: GuestCartItem[] = [{ product: toGuestProduct(phone), quantity: 1 }];
    expect(setGuestQuantity(items, phone.id, 50)[0].quantity).toBe(15);
    expect(setGuestQuantity(items, phone.id, 3)[0].quantity).toBe(3);
    expect(setGuestQuantity(items, phone.id, 0)).toEqual([]);
    expect(removeGuestItem(items, phone.id)).toEqual([]);
  });

  it('computes totals without float drift', () => {
    const items: GuestCartItem[] = [
      { product: toGuestProduct(makeProduct({ price: '0.10' })), quantity: 3 },
      { product: toGuestProduct(makeProduct({ price: '0.20' })), quantity: 1 },
    ];
    expect(guestTotals(items)).toEqual({ totalQuantity: 4, totalAmount: 0.5 });
  });

  it('persists to localStorage and drops malformed entries on load', () => {
    saveGuestCart([{ product: toGuestProduct(phone), quantity: 2 }]);
    expect(loadGuestCart()).toEqual([{ product: toGuestProduct(phone), quantity: 2 }]);

    window.localStorage.setItem(
      STORAGE_KEYS.guestCart,
      JSON.stringify([{ foo: 1 }, { product: toGuestProduct(lamp), quantity: 1 }, { product: toGuestProduct(lamp), quantity: 2 }]),
    );
    expect(loadGuestCart()).toEqual([{ product: toGuestProduct(lamp), quantity: 3 }]);

    window.localStorage.setItem(STORAGE_KEYS.guestCart, '{not json');
    expect(loadGuestCart()).toEqual([]);

    saveGuestCart([]);
    expect(window.localStorage.getItem(STORAGE_KEYS.guestCart)).toBeNull();
  });
});

describe('mergeGuestItems', () => {
  it('adds every guest item to the server cart', async () => {
    const items: GuestCartItem[] = [
      { product: toGuestProduct(phone), quantity: 2 },
      { product: toGuestProduct(lamp), quantity: 1 },
    ];
    const addItem = vi.fn(async (productId: number, quantity: number) =>
      makeCart(productId === phone.id ? [[phone, quantity]] : [[phone, 2], [lamp, quantity]]),
    );
    const result = await mergeGuestItems(items, { getCart: async () => makeCart(), addItem });
    expect(addItem).toHaveBeenNthCalledWith(1, phone.id, 2);
    expect(addItem).toHaveBeenNthCalledWith(2, lamp.id, 1);
    expect(result.merged).toHaveLength(2);
    expect(result.failed).toHaveLength(0);
    expect(result.cart?.total_quantity).toBe(3);
  });

  it('clamps quantities to what the server cart can still take', async () => {
    const items: GuestCartItem[] = [{ product: toGuestProduct(phone), quantity: 10 }];
    const addItem = vi.fn(async () => makeCart([[phone, 15]]));
    const result = await mergeGuestItems(items, { getCart: async () => makeCart([[phone, 12]]), addItem });
    expect(addItem).toHaveBeenCalledWith(phone.id, 3);
    expect(result.limited).toHaveLength(1);
  });

  it('skips items already at the maximum and reports failures without throwing', async () => {
    const items: GuestCartItem[] = [
      { product: toGuestProduct(phone), quantity: 1 },
      { product: toGuestProduct(lamp), quantity: 1 },
    ];
    const addItem = vi.fn(async () => {
      throw new ApiError({ status: 404, detail: 'Product not found' });
    });
    const result = await mergeGuestItems(items, { getCart: async () => makeCart([[phone, 15]]), addItem });
    expect(addItem).toHaveBeenCalledTimes(1);
    expect(addItem).toHaveBeenCalledWith(lamp.id, 1);
    expect(result.limited.map((i) => i.product.id)).toEqual([phone.id]);
    expect(result.failed).toHaveLength(1);
    expect((result.failed[0].error as ApiError).message).toBe('Товар не найден.');
  });

  it('still tries to add when the server cart cannot be loaded', async () => {
    const addItem = vi.fn(async () => makeCart([[lamp, 1]]));
    const result = await mergeGuestItems([{ product: toGuestProduct(lamp), quantity: 1 }], {
      getCart: async () => {
        throw new ApiError({ status: 0 });
      },
      addItem,
    });
    expect(addItem).toHaveBeenCalledOnce();
    expect(result.merged).toHaveLength(1);
  });
});
