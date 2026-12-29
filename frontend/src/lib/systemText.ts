import { translate, type PlainKey } from '../i18n';

/**
 * Texts the backend generates in Russian instead of storing user input: the public name of an
 * anonymous review author, names of the demo accounts, the mask of hidden personal data, the
 * descriptions of the demo promo codes.
 * (app/schemas/review.py, app/services/demo_rules.py, app/core/privacy.py, app/initial_data.py)
 */
const SYSTEM_TEXTS: Readonly<Record<string, PlainKey>> = {
  Покупатель: 'common.anonymousShopper',
  'Демо-покупатель': 'demo.shopperName',
  'Демо-администратор': 'demo.adminName',
  'Скрыто в демо-режиме': 'demo.hiddenValue',
  'Демо-скидка 10% на любой заказ (товары вымышленные, оплаты нет)': 'demo.descriptionDemo10',
  'Демо-скидка 500 ₽ на заказ от 3000 ₽ (товары вымышленные, оплаты нет)': 'demo.descriptionWelcome500',
  'Пример истёкшего промокода: действовал летом 2025 года': 'demo.descriptionSummer2025',
};

/** Translates a backend-generated text into the current language; anything else is returned as is. */
export function systemText(value: string): string {
  return Object.hasOwn(SYSTEM_TEXTS, value) ? translate(SYSTEM_TEXTS[value]) : value;
}
