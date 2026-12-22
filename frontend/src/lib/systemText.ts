import { translate, type PlainKey } from '../i18n';

/**
 * Texts the backend generates in Russian instead of storing user input: the public name of an
 * anonymous review author, names of the demo accounts, the mask of hidden personal data.
 * (app/schemas/review.py, app/services/demo_rules.py, app/core/privacy.py)
 */
const SYSTEM_TEXTS: Readonly<Record<string, PlainKey>> = {
  Покупатель: 'common.anonymousShopper',
  'Демо-покупатель': 'demo.shopperName',
  'Демо-администратор': 'demo.adminName',
  'Скрыто в демо-режиме': 'demo.hiddenValue',
};

/** Translates a backend-generated text into the current language; anything else is returned as is. */
export function systemText(value: string): string {
  return Object.hasOwn(SYSTEM_TEXTS, value) ? translate(SYSTEM_TEXTS[value]) : value;
}
