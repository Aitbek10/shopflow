import { describe, expect, it } from 'vitest';
import { makeProduct } from '../../test/fixtures';
import { buildSpecRows, valuesAreSame } from './compareModel';

describe('compare model', () => {
  it('builds the union of spec names in first-seen order (case-insensitive)', () => {
    const a = makeProduct({
      id: 1,
      specs: [
        { name: 'Экран', value: '6,1"' },
        { name: 'Вес', value: '170 г' },
      ],
    });
    const b = makeProduct({
      id: 2,
      specs: [
        { name: 'вес', value: '190 г' },
        { name: 'Батарея', value: '4500 мА·ч' },
      ],
    });
    const c = makeProduct({ id: 3, specs: [] });

    const rows = buildSpecRows([a, b, c]);
    expect(rows.map((r) => r.name)).toEqual(['Экран', 'Вес', 'Батарея']);
    expect(rows.map((r) => r.values)).toEqual([
      ['6,1"', null, null],
      ['170 г', '190 г', null],
      [null, '4500 мА·ч', null],
    ]);
  });

  it('puts names that look the same into one row', () => {
    const a = makeProduct({ id: 1, specs: [{ name: 'Объём  памяти', value: '128 ГБ' }] });
    const b = makeProduct({ id: 2, specs: [{ name: 'объём памяти'.normalize('NFD'), value: '256 ГБ' }] });
    expect(buildSpecRows([a, b]).map((r) => r.values)).toEqual([['128 ГБ', '256 ГБ']]);
  });

  it('compares row values (a missing value differs from any value)', () => {
    expect(valuesAreSame(['1', '1', '1'])).toBe(true);
    expect(valuesAreSame(['1', '2'])).toBe(false);
    expect(valuesAreSame(['1', null])).toBe(false);
    expect(valuesAreSame([null, null])).toBe(true);
    expect(valuesAreSame(['only one'])).toBe(true);
  });
});
