import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS } from '../lib/storage';
import { useDocumentTitle } from '../lib/useDocumentTitle';
import { I18nProvider, detectLang, getLang, msg, pluralForm, setLang, translate, translateTo, useI18n } from './index';
import { reloadLang } from './store';

const nbsp = (s: string) => s.replace(/[\u00a0\u202f]/g, ' ');

function Probe() {
  const { lang, setLang: change, t, tm, rich } = useI18n();
  useDocumentTitle(t('common.cart'));
  return (
    <div>
      <p data-testid="lang">{lang}</p>
      <h1>{t('common.cart')}</h1>
      <p data-testid="count">{t('common.productCount', { count: 5 })}</p>
      <p data-testid="message">{tm(msg('validation.minChars', { min: 8 }))}</p>
      <p data-testid="rich">{rich('auth.noAccount', { link: <a href="/register">{t('common.register')}</a> })}</p>
      <button type="button" onClick={() => change('en')}>
        to en
      </button>
      <button type="button" onClick={() => change('ru')}>
        to ru
      </button>
    </div>
  );
}

describe('choosing the language', () => {
  it('prefers the saved choice, then the browser language', () => {
    expect(detectLang('en', 'ru-RU')).toBe('en');
    expect(detectLang('ru', 'en-US')).toBe('ru');
    expect(detectLang(null, 'ru-RU')).toBe('ru');
    expect(detectLang(null, 'ru')).toBe('ru');
    expect(detectLang(null, 'RU-by')).toBe('ru');
    expect(detectLang(null, 'en-GB')).toBe('en');
    expect(detectLang(null, 'de')).toBe('en');
    expect(detectLang(null, 'rue')).toBe('en');
    // a broken saved value is ignored
    expect(detectLang('fr', 'ru-RU')).toBe('ru');
    expect(detectLang('', 'en-US')).toBe('en');
  });

  it('reads the saved choice from this browser', () => {
    window.localStorage.setItem(STORAGE_KEYS.lang, 'en');
    reloadLang();
    expect(getLang()).toBe('en');
    expect(translate('common.cart')).toBe('Cart');
  });
});

describe('I18nProvider', () => {
  it('switches texts, plurals, <html lang> and the document title without a reload, and remembers the choice', async () => {
    render(<Probe />, { wrapper: I18nProvider });
    expect(screen.getByRole('heading')).toHaveTextContent('Корзина');
    expect(screen.getByTestId('count')).toHaveTextContent('5 товаров');
    expect(document.documentElement).toHaveAttribute('lang', 'ru');
    expect(document.title).toBe('Корзина — ShopFlow');
    // the detected language is not saved until the user chooses one
    expect(window.localStorage.getItem(STORAGE_KEYS.lang)).toBeNull();

    await userEvent.click(screen.getByText('to en'));
    expect(screen.getByTestId('lang')).toHaveTextContent('en');
    expect(screen.getByRole('heading')).toHaveTextContent('Cart');
    expect(screen.getByTestId('count')).toHaveTextContent('5 products');
    expect(screen.getByTestId('message')).toHaveTextContent('At least 8 characters.');
    expect(screen.getByTestId('rich')).toHaveTextContent('No account yet? Sign up');
    expect(screen.getByRole('link', { name: 'Sign up' })).toHaveAttribute('href', '/register');
    expect(document.documentElement).toHaveAttribute('lang', 'en');
    expect(document.title).toBe('Cart — ShopFlow');
    expect(window.localStorage.getItem(STORAGE_KEYS.lang)).toBe('en');

    await userEvent.click(screen.getByText('to ru'));
    expect(screen.getByRole('heading')).toHaveTextContent('Корзина');
    expect(document.documentElement).toHaveAttribute('lang', 'ru');
    expect(window.localStorage.getItem(STORAGE_KEYS.lang)).toBe('ru');
  });

  it('follows a switch made in another tab', () => {
    render(<Probe />, { wrapper: I18nProvider });
    act(() => {
      window.localStorage.setItem(STORAGE_KEYS.lang, 'en');
      window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEYS.lang, newValue: 'en' }));
    });
    expect(screen.getByRole('heading')).toHaveTextContent('Cart');
  });

  it('is required by useI18n', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => render(<Probe />)).toThrow('useI18n must be used inside <I18nProvider>');
    consoleError.mockRestore();
  });
});

describe('translations', () => {
  it('follows the Russian plural rules', () => {
    const texts = [0, 1, 2, 4, 5, 11, 12, 14, 21, 22, 25, 101, 111, 112].map((count) =>
      translateTo('ru', 'common.productCount', { count }),
    );
    expect(texts).toEqual([
      '0 товаров', '1 товар', '2 товара', '4 товара', '5 товаров', '11 товаров', '12 товаров', '14 товаров',
      '21 товар', '22 товара', '25 товаров', '101 товар', '111 товаров', '112 товаров',
    ]);
    // fractions use "other"
    expect(pluralForm('ru', 1.5, { one: 'звезда', few: 'звезды', many: 'звёзд', other: 'звезды*' })).toBe('звезды*');
  });

  it('follows the English plural rules', () => {
    const texts = [0, 1, 2, 5, 11, 21, 101].map((count) => translateTo('en', 'common.productCount', { count }));
    expect(texts).toEqual([
      '0 products', '1 product', '2 products', '5 products', '11 products', '21 products', '101 products',
    ]);
  });

  it('groups digits of counts by the locale but keeps ids as they are', () => {
    expect(nbsp(translateTo('ru', 'common.productCount', { count: 12345 }))).toBe('12 345 товаров');
    expect(translateTo('en', 'common.productCount', { count: 12345 })).toBe('12,345 products');
    expect(translateTo('en', 'common.orderNumber', { id: 12345 })).toBe('#12345');
  });

  it('inserts parameters literally and translates nested messages', () => {
    // neither "$&" (String.replace patterns) nor "{name}" inside a value is interpreted
    expect(translateTo('en', 'common.addToCartNamed', { name: 'A $& {name}' })).toBe('Add to cart: A $& {name}');
    expect(translateTo('en', 'orders.emptyStatus', { status: msg('orderStatus.paid') })).toContain('Paid');
    expect(translateTo('ru', 'orders.emptyStatus', { status: msg('orderStatus.paid') })).toContain('Оплачен');
  });

  it('translate() uses the current language', () => {
    expect(translate('common.cart')).toBe('Корзина');
    setLang('en');
    expect(translate('common.cart')).toBe('Cart');
  });
});
