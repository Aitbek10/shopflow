import { describe, expect, it } from 'vitest';
import { PRODUCT_SPECS_MAX } from '../../../api/types';
import { makeProduct } from '../../../test/fixtures';
import { errorText, errorTexts } from '../../../test/messages';
import { buildCreatePayload, buildUpdatePayload, isProductDirty, productToValues } from '../components/productFormModel';
import {
  firstInvalidSpecInput,
  moveSpecRow,
  newSpecRow,
  rowsToSpecs,
  specInputId,
  specsToRows,
  validateSpecs,
} from '../components/specsModel';

describe('specs model', () => {
  it('validates names 1..60 and values 1..200 characters', () => {
    const rows = [
      newSpecRow('Вес', '250 г'),
      newSpecRow('', '1'),
      newSpecRow('Цвет', '   '),
      newSpecRow('x'.repeat(61), 'y'.repeat(201)),
      newSpecRow('  ', ''), // a blank row is ignored
      newSpecRow('ё'.repeat(60), 'я'.repeat(200)),
    ];
    const result = validateSpecs(rows);
    expect(result.valid).toBe(false);
    expect(result.rows.map((row) => errorTexts({ ...row }))).toEqual([
      {},
      { name: 'Укажите название характеристики.' },
      { value: 'Укажите значение.' },
      { name: 'Не более 60 символов.', value: 'Не более 200 символов.' },
      {},
      {},
    ]);
    expect(firstInvalidSpecInput(rows, result)).toBe(specInputId(rows[1].key, 'name'));
  });

  it('keeps the translations of the rows', () => {
    const translated = { name: 'Вес', value: '250 г', name_en: 'Weight', value_en: '250 g' };
    const specs = [translated, { name: 'Цвет', value: 'синий' }];
    const product = makeProduct({ specs });
    const values = productToValues(product);
    expect(rowsToSpecs(values.specs)).toEqual(specs);
    expect(buildUpdatePayload(values, product)).toEqual({});

    const [weight, colour] = values.specs;
    const next = { ...values, specs: [{ ...weight, valueEn: ' ' }, { ...colour, nameEn: ' Colour ' }] };
    expect(isProductDirty(next, values)).toBe(true);
    expect(buildUpdatePayload(next, product)).toEqual({
      specs: [
        { name: 'Вес', value: '250 г', name_en: 'Weight' },
        { name: 'Цвет', value: 'синий', name_en: 'Colour' },
      ],
    });
  });

  it('checks the length of the translations and that the main texts are there', () => {
    const rows = [newSpecRow('Вес', '1', 'x'.repeat(61), 'y'.repeat(201)), newSpecRow('', '', 'Colour', '')];
    const result = validateSpecs(rows);
    expect(errorTexts({ ...result.rows[0] })).toEqual({
      nameEn: 'Не более 60 символов.',
      valueEn: 'Не более 200 символов.',
    });
    expect(Object.keys(result.rows[1])).toEqual(['name', 'value']);
    expect(result.valid).toBe(false);
    expect(firstInvalidSpecInput(rows, result)).toBe(specInputId(rows[0].key, 'nameEn'));
  });

  it('requires unique names, ignoring case and surrounding spaces', () => {
    const result = validateSpecs([newSpecRow('Вес', '1'), newSpecRow(' вЕС ', '2'), newSpecRow('Цвет', 'синий')]);
    expect(errorTexts({ ...result.rows[1] })).toEqual({ name: 'Такая характеристика уже есть (строка 1).' });
    expect(result.valid).toBe(false);
  });

  it('sees the same name behind double spaces and decomposed letters, like the backend', () => {
    const name = 'Объём памяти';
    const result = validateSpecs([newSpecRow(name, '1'), newSpecRow('Объём  памяти', '2'), newSpecRow(name.normalize('NFD'), '3')]);
    const taken = { name: 'Такая характеристика уже есть (строка 1).' };
    expect(result.rows.map((row) => errorTexts({ ...row }))).toEqual([{}, taken, taken]);
  });

  it(`allows at most ${PRODUCT_SPECS_MAX} filled rows`, () => {
    const rows = Array.from({ length: PRODUCT_SPECS_MAX }, (_, i) => newSpecRow(`Параметр ${i + 1}`, String(i)));
    expect(validateSpecs(rows).valid).toBe(true);
    expect(validateSpecs([...rows, newSpecRow('', '')]).valid).toBe(true);
    const tooMany = validateSpecs([...rows, newSpecRow('Лишний', '1')]);
    expect(tooMany.valid).toBe(false);
    expect(errorText(tooMany.list)).toBe('Не более 30 характеристик — удалите лишние.');
  });

  it('converts rows to the API value (trimmed, blank rows dropped) and back', () => {
    const rows = [newSpecRow(' Вес ', ' 250 г '), newSpecRow('', ''), newSpecRow('Цвет', 'синий')];
    expect(rowsToSpecs(rows)).toEqual([
      { name: 'Вес', value: '250 г' },
      { name: 'Цвет', value: 'синий' },
    ]);
    const back = specsToRows([{ name: 'Вес', value: '1 кг' }]);
    expect(back).toEqual([{ key: expect.any(String), name: 'Вес', value: '1 кг', nameEn: '', valueEn: '' }]);
    expect(specsToRows(undefined)).toEqual([]);
  });

  it('moves rows up and down within bounds', () => {
    expect(moveSpecRow(['a', 'b', 'c'], 0, 1)).toEqual(['b', 'a', 'c']);
    expect(moveSpecRow(['a', 'b', 'c'], 2, -1)).toEqual(['a', 'c', 'b']);
    expect(moveSpecRow(['a', 'b', 'c'], 0, -1)).toEqual(['a', 'b', 'c']);
    expect(moveSpecRow(['a', 'b', 'c'], 2, 1)).toEqual(['a', 'b', 'c']);
  });

  it('sends specs on create and only changed specs on update', () => {
    const product = makeProduct({
      id: 5,
      specs: [
        { name: 'Вес', value: '1 кг' },
        { name: 'Цвет', value: 'серый' },
      ],
    });
    const values = productToValues(product);
    expect(values.specs.map((r) => r.name)).toEqual(['Вес', 'Цвет']);
    expect(buildCreatePayload(values).specs).toEqual(product.specs);
    expect(buildUpdatePayload(values, product)).toEqual({});
    expect(isProductDirty({ ...values, specs: [...values.specs, newSpecRow()] }, values)).toBe(false);

    const reordered = { ...values, specs: moveSpecRow(values.specs, 0, 1) };
    expect(isProductDirty(reordered, values)).toBe(true);
    expect(buildUpdatePayload(reordered, product)).toEqual({
      specs: [
        { name: 'Цвет', value: 'серый' },
        { name: 'Вес', value: '1 кг' },
      ],
    });
    expect(buildUpdatePayload({ ...values, specs: [] }, product)).toEqual({ specs: [] });
  });
});
