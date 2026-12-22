import { describe, expect, it } from 'vitest';
import { ApiError } from '../api/client';
import { loadGuestFavorites, saveGuestFavorites, toggleGuestFavorite } from '../favorites/guestFavorites';
import { isPromoError, promoCartKey, promoErrorMessage } from '../pages/account/hooks/usePromoCode';
import { makeCartLine, products } from '../test/fixtures';
import { translateDetail, translateValidationError } from './errors';
import { formatRating } from './format';
import { safeNextPath } from './navigation';
import { isDemoArt, validateProductImageFile } from './productImages';
import { errorText } from '../test/messages';
import { STORAGE_KEYS } from './storage';

describe('new error translations', () => {
  it.each([
    ['Promo code not found', 'Промокод не найден.'],
    ['Promo code has expired', 'Срок действия промокода истёк.'],
    ['You have already reviewed this product', 'Вы уже оставили отзыв об этом товаре.'],
    ['Favorites limit reached: remove some products first', /максимум товаров \(200\)/],
    ['Image is too large (max 2 MB)', 'Изображение слишком большое: не более 2 МБ.'],
    ['Invalid or expired password reset token', /недействительна или устарела/],
    ['Promo code has already been used: deactivate it instead of deleting', /можно выключить/],
    ['days must be one of 7, 30, 90', 'Период может быть только 7, 30, 90 дней.'],
  ])('%s', (detail, expected) => {
    const text = translateDetail(detail);
    if (typeof expected === 'string') expect(text).toBe(expected);
    else expect(text).toMatch(expected);
  });

  it('translates new validation messages', () => {
    expect(
      translateValidationError({
        loc: ['body', 'image_url'],
        msg: 'Value error, image_url must be an https:// URL or a path starting with /',
        type: 'value_error',
      }),
    ).toMatch(/https:\/\//);
    expect(
      translateValidationError({ loc: ['body', 'code'], msg: 'x', type: 'string_pattern_mismatch' }),
    ).toMatch(/от 3 до 32 символов/i);
    expect(
      translateValidationError({
        loc: ['body'],
        msg: 'Value error, valid_from must be earlier than valid_until',
        type: 'value_error',
      }),
    ).toBe('Дата начала действия должна быть раньше даты окончания.');
  });
});

describe('formatRating', () => {
  it('formats with one decimal and a comma', () => {
    expect(formatRating('4.33')).toBe('4,3');
    expect(formatRating(5)).toBe('5,0');
    expect(formatRating(null)).toBe('');
  });
});

describe('product images', () => {
  it('accepts PNG/JPEG/WebP up to 2 MB only', () => {
    expect(validateProductImageFile({ type: 'image/png', size: 1000 })).toBeNull();
    expect(validateProductImageFile({ type: 'image/webp', size: 2 * 1024 * 1024 })).toBeNull();
    expect(errorText(validateProductImageFile({ type: 'image/svg+xml', size: 100 }))).toMatch(/PNG, JPEG или WebP/);
    expect(errorText(validateProductImageFile({ type: 'image/jpeg', size: 2 * 1024 * 1024 + 1 }))).toMatch(/2 МБ/);
    expect(errorText(validateProductImageFile({ type: 'image/jpeg', size: 0 }))).toMatch(/пустой/);
  });

  it('detects the demo art', () => {
    expect(isDemoArt('/images/products/vega-14.svg')).toBe(true);
    expect(isDemoArt('/api/v1/products/1/image?v=abc')).toBe(false);
    expect(isDemoArt(null)).toBe(false);
  });
});

describe('guest favorites', () => {
  it('adds to the front, removes, and ignores no-ops', () => {
    const ids = [3, 1];
    expect(toggleGuestFavorite(ids, 5, true)).toEqual([5, 3, 1]);
    expect(toggleGuestFavorite(ids, 3, false)).toEqual([1]);
    expect(toggleGuestFavorite(ids, 3, true)).toBe(ids);
  });

  it('drops invalid and duplicate stored ids', () => {
    window.localStorage.setItem(STORAGE_KEYS.guestFavorites, JSON.stringify([2, 'x', 2, -1, 7.5, 9]));
    expect(loadGuestFavorites()).toEqual([2, 9]);
    saveGuestFavorites([]);
    expect(window.localStorage.getItem(STORAGE_KEYS.guestFavorites)).toBeNull();
    window.localStorage.setItem(STORAGE_KEYS.guestFavorites, '{broken');
    expect(loadGuestFavorites()).toEqual([]);
  });
});

describe('promo code helpers', () => {
  it('recognises promo code errors and words 429 for codes', () => {
    expect(isPromoError(new ApiError({ status: 400, detail: 'Promo code has expired' }))).toBe(true);
    expect(isPromoError(new ApiError({ status: 404, detail: 'Promo code not found' }))).toBe(true);
    expect(isPromoError(new ApiError({ status: 400, detail: 'Cart is empty' }))).toBe(false);
    expect(isPromoError(new Error('x'))).toBe(false);
    const tooMany = new ApiError({
      status: 429,
      detail: 'Too many failed attempts, please try again later',
      retryAfter: 60,
    });
    expect(isPromoError(tooMany)).toBe(true);
    expect(promoErrorMessage(tooMany)).toBe('Слишком много неверных промокодов подряд. Повторите через 1 мин.');
  });

  it('changes the cart key with the cart contents', () => {
    const a = promoCartKey([makeCartLine(products[0], 1)]);
    const b = promoCartKey([makeCartLine(products[0], 2)]);
    expect(a).not.toBe(b);
  });
});

describe('safeNextPath', () => {
  it('never redirects back to the password reset pages', () => {
    expect(safeNextPath('/reset-password?token=abc')).toBe('/');
    expect(safeNextPath('/forgot-password')).toBe('/');
  });
});
