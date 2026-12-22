import { describe, expect, it } from 'vitest';
import {
  EMPTY_PROMO_VALUES,
  buildPromoCreate,
  buildPromoUpdate,
  formatDiscount,
  formatUsage,
  isoToLocalInput,
  localInputToIso,
  promoStatus,
  promoToValues,
  validatePromoCode,
} from '../components/promoCodeFormModel';
import { errorText, errorTexts } from '../../../test/messages';
import { makePromo } from './adminFixtures';

const NOW = new Date('2026-12-20T12:00:00Z');

describe('promoCodeFormModel', () => {
  it('computes the list status', () => {
    expect(promoStatus(makePromo(), NOW)).toBe('active');
    expect(promoStatus(makePromo({ is_active: false, valid_until: '2025-09-01T00:00:00Z' }), NOW)).toBe('inactive');
    expect(promoStatus(makePromo({ valid_until: '2025-09-01T00:00:00Z' }), NOW)).toBe('expired');
    expect(promoStatus(makePromo({ max_uses: 3, used_count: 3 }), NOW)).toBe('used_up');
    expect(promoStatus(makePromo({ max_uses: 3, used_count: 2 }), NOW)).toBe('active');
    expect(promoStatus(makePromo({ valid_from: '2027-01-01T00:00:00Z' }), NOW)).toBe('scheduled');
  });

  it('formats the discount and the usage', () => {
    expect(formatDiscount('percent', '15.00')).toBe('15 %');
    expect(formatDiscount('fixed', '500.00')).toMatch(/^500\s₽$/);
    expect(formatDiscount('percent', '15.00', 'en')).toBe('15%');
    expect(formatDiscount('fixed', '500.00', 'en')).toBe('₽500');
    expect(formatUsage({ used_count: 2, max_uses: null })).toBe('2 / ∞');
    expect(formatUsage({ used_count: 2, max_uses: 100 })).toBe('2 / 100');
  });

  it('validates with the backend rules', () => {
    expect(errorTexts(validatePromoCode(EMPTY_PROMO_VALUES))).toEqual({
      code: 'Введите код.',
      value: 'Укажите размер скидки.',
    });
    const errors = errorTexts(
      validatePromoCode({
        ...EMPTY_PROMO_VALUES,
        code: 'ab',
        value: '95',
        minOrderTotal: '-1',
        maxUses: '0',
        validFrom: '2026-12-31T10:00',
        validUntil: '2026-12-01T10:00',
      }),
    );
    expect(errors.code).toBe('От 3 до 32 символов.');
    expect(errors.value).toBe('Скидка в процентах должна быть от 1 до 90.');
    expect(errors.minOrderTotal).toBe('Значение не может быть отрицательным.');
    expect(errors.maxUses).toMatch(/Не меньше 1/);
    expect(errors.validUntil).toBe('Окончание должно быть позже начала.');
    for (const code of ['SALE 15', 'скидка']) {
      expect(errorText(validatePromoCode({ ...EMPTY_PROMO_VALUES, code, value: '10' }).code)).toMatch(/Только латинские/);
    }
    const zero = validatePromoCode({ ...EMPTY_PROMO_VALUES, code: 'FIX', discountType: 'fixed', value: '0' });
    expect(errorText(zero.value)).toBe('Скидка должна быть больше нуля.');
    expect(validatePromoCode({ ...EMPTY_PROMO_VALUES, code: 'FIX', discountType: 'fixed', value: '1500' })).toEqual({});
    // The code is not validated when editing (it cannot be changed).
    expect(validatePromoCode({ ...EMPTY_PROMO_VALUES, code: '', value: '5' }, true)).toEqual({});
  });

  it('builds a create payload with an upper-cased code and UTC dates', () => {
    const payload = buildPromoCreate({
      ...EMPTY_PROMO_VALUES,
      code: ' sale-15 ',
      description: '  ',
      value: '15',
      minOrderTotal: '3 000',
      maxUses: '100',
      validUntil: '2027-01-31T23:59',
    });
    expect(payload).toEqual({
      code: 'SALE-15',
      description: null,
      discount_type: 'percent',
      value: '15.00',
      min_order_total: '3000.00',
      max_uses: 100,
      valid_from: null,
      valid_until: new Date('2027-01-31T23:59').toISOString(),
      is_active: true,
    });
  });

  it('converts between ISO and datetime-local values', () => {
    const iso = new Date(2026, 11, 20, 9, 5).toISOString();
    expect(isoToLocalInput(iso)).toBe('2026-12-20T09:05');
    expect(localInputToIso('2026-12-20T09:05')).toBe(iso);
    expect(localInputToIso('2026-12-20')).toBeNull();
    expect(isoToLocalInput(null)).toBe('');
  });

  it('builds a PATCH with only the changed fields and never the code', () => {
    const promo = makePromo({ max_uses: 10, valid_until: '2027-01-01T00:00:00Z' });
    const initial = promoToValues(promo);
    expect(buildPromoUpdate(initial, initial)).toEqual({});
    expect(buildPromoUpdate({ ...initial, code: 'OTHER', maxUses: '', validUntil: '', isActive: false }, initial)).toEqual({
      max_uses: null,
      valid_until: null,
      is_active: false,
    });
    // Changing the type re-sends the value so the backend re-checks the pair.
    expect(buildPromoUpdate({ ...initial, discountType: 'fixed' }, initial)).toEqual({
      discount_type: 'fixed',
      value: '10.00',
    });
  });
});
