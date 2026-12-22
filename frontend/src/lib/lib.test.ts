import { describe, expect, it } from 'vitest';
import { translateDetail, translateValidationError } from './errors';
import { translate } from '../i18n';
import { formatMoney, sumMoney } from './format';
import { getTokenExpiry } from './jwt';
import { safeNextPath } from './navigation';
import { canTransition, orderStatusLabel } from './orderStatus';
import { pageRange } from './pagination';
import { isValidSlug, slugify } from './slugify';
import { catalogUrl } from './catalogUrl';
import { token } from '../test/fixtures';

const nbsp = (s: string) => s.replace(/[\u00a0\u202f]/g, ' ');

describe('format', () => {
  it('formats rubles from decimal strings', () => {
    expect(nbsp(formatMoney('24990.00'))).toBe('24 990 ₽');
    expect(nbsp(formatMoney('990.50'))).toBe('990,5 ₽');
    expect(nbsp(formatMoney(0))).toBe('0 ₽');
  });

  it('sums money in cents', () => {
    expect(sumMoney(['0.10', '0.20'])).toBe(0.3);
  });

  it('picks russian plural forms', () => {
    const noun = (count: number) => translate('common.productCount', { count }).replace(/^\d+ /, '');
    expect([1, 2, 5, 11, 12, 21, 22, 25, 101, 111].map(noun)).toEqual([
      'товар', 'товара', 'товаров', 'товаров', 'товаров', 'товар', 'товара', 'товаров', 'товар', 'товаров',
    ]);
    expect(translate('common.productCount', { count: 3 })).toBe('3 товара');
  });
});

describe('errors', () => {
  it('translates known backend details', () => {
    expect(translateDetail('Incorrect email or password')).toBe('Неверный email или пароль.');
    expect(translateDetail('Not enough stock')).toBe('Недостаточно товара на складе.');
    expect(translateDetail("Not enough stock for product 'Смартфон Nova X1'")).toContain('«Смартфон Nova X1»');
    expect(
      translateDetail('You already have 3 unpaid order(s): pay or cancel them before ordering again'),
    ).toContain('(3)');
    expect(translateDetail('Cannot change status from delivered to paid')).toBe(
      'Нельзя сменить статус заказа с «Доставлен» на «Оплачен».',
    );
    expect(translateDetail('Only pending orders can be cancelled (current status: paid)')).toContain('«Оплачен»');
    expect(translateDetail('Something new')).toBeNull();
    expect(translateDetail('constructor')).toBeNull();
  });

  it('translates validation errors', () => {
    expect(translateValidationError({ loc: ['body', 'email'], msg: 'value is not a valid email address', type: 'value_error' })).toBe(
      'Введите корректный email.',
    );
    expect(
      translateValidationError({ loc: ['body', 'password'], msg: 'x', type: 'string_too_short', ctx: { min_length: 8 } }),
    ).toBe('Минимум 8 симв.');
  });
});

describe('misc helpers', () => {
  it('slugifies russian text to the backend pattern', () => {
    expect(slugify('Умная лампа Lumi E27')).toBe('umnaya-lampa-lumi-e27');
    expect(slugify('  Щётка — «Супер»!  ')).toBe('schetka-super');
    expect(isValidSlug(slugify('Наушники Pulse ANC'))).toBe(true);
    expect(slugify('!!!')).toBe('');
  });

  it('builds page ranges', () => {
    expect(pageRange(1, 1)).toEqual([1]);
    expect(pageRange(5, 10)).toEqual([1, 'ellipsis', 4, 5, 6, 'ellipsis', 10]);
    expect(pageRange(2, 4)).toEqual([1, 2, 3, 4]);
  });

  it('mirrors backend status transitions', () => {
    expect(canTransition('pending', 'paid')).toBe(true);
    expect(canTransition('shipped', 'cancelled')).toBe(false);
    expect(orderStatusLabel('OrderStatus.CANCELLED')).toBe('Отменён');
  });

  it('only allows relative next paths', () => {
    expect(safeNextPath('/checkout')).toBe('/checkout');
    expect(safeNextPath('//evil.example')).toBe('/');
    expect(safeNextPath('https://evil.example')).toBe('/');
    expect(safeNextPath(null, '/account')).toBe('/account');
  });

  it('builds catalog urls', () => {
    expect(catalogUrl()).toBe('/catalog');
    expect(catalogUrl({ q: ' наушники ', category: 'audio', in_stock: true, sort: 'price_asc', page: 2 })).toBe(
      '/catalog?q=%D0%BD%D0%B0%D1%83%D1%88%D0%BD%D0%B8%D0%BA%D0%B8&category=audio&in_stock=1&sort=price_asc&page=2',
    );
  });

  it('reads jwt expiry', () => {
    expect(getTokenExpiry(token)).toBe(4102444800 * 1000);
    expect(getTokenExpiry('garbage')).toBeNull();
  });
});
