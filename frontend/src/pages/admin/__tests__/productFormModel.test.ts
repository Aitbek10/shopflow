import { describe, expect, it } from 'vitest';
import { makeProduct, categoryShort } from '../../../test/fixtures';
import { errorText, errorTexts } from '../../../test/messages';
import {
  EMPTY_PRODUCT_VALUES,
  buildCreatePayload,
  buildUpdatePayload,
  parsePrice,
  productSlug,
  productToValues,
  validateImageUrl,
  validateProduct,
} from '../components/productFormModel';
import {
  EMPTY_CATEGORY_VALUES,
  buildCategoryUpdate,
  categoryToValues,
  validateCategory,
} from '../components/categoryFormModel';

describe('product form model', () => {
  it('generates slugs with Russian transliteration', () => {
    expect(productSlug('Смартфон Nova X1')).toBe('smartfon-nova-x1');
    expect(productSlug('  Умная лампа: E27 (белая)  ')).toBe('umnaya-lampa-e27-belaya');
    expect(productSlug('!!!')).toBe('');
  });

  it('parses prices with a comma or a dot and at most 2 decimals', () => {
    expect(parsePrice('1990')).toEqual({ value: '1990.00' });
    expect(parsePrice('1 290,5')).toEqual({ value: '1290.50' });
    expect(parsePrice('0')).toEqual({ value: '0.00' });
    expect(parsePrice('00012.30')).toEqual({ value: '12.30' });
    expect(errorText(parsePrice('12.345').error)).toBe('Не более 2 знаков после запятой.');
    expect(errorText(parsePrice('-5').error)).toBe('Цена не может быть отрицательной.');
    expect(errorText(parsePrice('abc').error)).toMatch(/Введите цену числом/);
    expect(errorText(parsePrice('').error)).toBe('Укажите цену.');
    expect(errorText(parsePrice('123456789').error)).toBe('Слишком большая цена.');
    expect(parsePrice('99999999.99')).toEqual({ value: '99999999.99' });
  });

  it('validates every field with the backend limits', () => {
    expect(errorTexts(validateProduct(EMPTY_PRODUCT_VALUES))).toEqual({
      name: 'Введите название товара.',
      slug: 'Укажите slug — адрес страницы на витрине.',
      price: 'Укажите цену.',
    });
    const errors = errorTexts(
      validateProduct({
        ...EMPTY_PRODUCT_VALUES,
        name: 'x'.repeat(201),
        slug: 'Bad slug',
        price: '10',
        stock: '-1',
        imageUrl: 'ftp://example.com/a.png',
      }),
    );
    expect(errors.name).toBe('Не более 200 символов.');
    expect(errors.slug).toMatch(/Только строчные латинские буквы/);
    expect(errors.stock).toBe('Введите целое неотрицательное число.');
    expect(errors.imageUrl).toMatch(/https:\/\/ или \//);
    expect(validateProduct({ ...EMPTY_PRODUCT_VALUES, name: 'A', slug: 'a--b', price: '1' }).slug).toBeDefined();
    const bigStock = { ...EMPTY_PRODUCT_VALUES, name: 'A', slug: 'a-b-1', price: '1', stock: '2147483648' };
    expect(errorText(validateProduct(bigStock).stock)).toBe('Слишком большое число.');
  });

  it('accepts https and root-relative image URLs only', () => {
    expect(validateImageUrl('')).toBeNull();
    expect(validateImageUrl('/images/a.png')).toBeNull();
    expect(validateImageUrl('https://example.com/a.png')).toBeNull();
    expect(validateImageUrl('//example.com/a.png')).not.toBeNull();
    expect(validateImageUrl('javascript:alert(1)')).not.toBeNull();
    expect(validateImageUrl('https://exa mple.com')).not.toBeNull();
    expect(errorText(validateImageUrl('http://example.com/a.png'))).toMatch(/https:\/\//);
    expect(validateImageUrl('/\\example.com/a.png')).not.toBeNull();
    expect(validateImageUrl('/api/v1/products/5/image?v=0123456789ab')).toBeNull();
  });

  it('builds a trimmed create payload with nulls for empty optional fields', () => {
    expect(
      buildCreatePayload({
        name: '  Наушники Echo  ',
        nameEn: ' Echo Headphones ',
        slug: 'naushniki-echo',
        categoryId: '3',
        price: '4 990,5',
        stock: '12',
        isActive: false,
        imageUrl: '   ',
        description: '  ',
        descriptionEn: '  ',
        specs: [],
      }),
    ).toEqual({
      name: 'Наушники Echo',
      name_en: 'Echo Headphones',
      slug: 'naushniki-echo',
      description: null,
      description_en: null,
      price: '4990.50',
      stock: 12,
      is_active: false,
      image_url: null,
      category_id: 3,
      specs: [],
    });
  });

  it('builds a PATCH payload with only the changed fields', () => {
    const product = makeProduct({
      id: 5,
      name: 'Ноутбук Aero 14',
      slug: 'aero-14',
      price: '79990.00',
      stock: 5,
      description: 'Лёгкий ноутбук ',
      category: categoryShort('laptops'),
    });
    const values = productToValues(product);
    expect(values.price).toBe('79990');
    expect(buildUpdatePayload(values, product)).toEqual({});
    expect(buildUpdatePayload({ ...values, price: '79 990,00' }, product)).toEqual({});
    expect(buildUpdatePayload({ ...values, price: '75990', stock: '0' }, product)).toEqual({
      price: '75990.00',
      stock: 0,
    });
    expect(buildUpdatePayload({ ...values, categoryId: '', description: '' }, product)).toEqual({
      category_id: null,
      description: null,
    });
    expect(buildUpdatePayload({ ...values, nameEn: 'Aero 14 Laptop', descriptionEn: '' }, product)).toEqual({
      name_en: 'Aero 14 Laptop',
      description_en: null,
    });
    expect(buildUpdatePayload({ ...values, isActive: false, imageUrl: '/img/aero.png' }, product)).toEqual({
      is_active: false,
      image_url: '/img/aero.png',
    });
  });
});

describe('category form model', () => {
  it('validates name and slug and patches only changed fields', () => {
    expect(errorTexts(validateCategory({ ...EMPTY_CATEGORY_VALUES, name: ' ', slug: 'Аудио' }))).toEqual({
      name: 'Введите название категории.',
      slug: expect.stringMatching(/Только строчные латинские буквы/),
    });
    const category = { id: 3, name: 'Аудио', slug: 'audio', description: null, created_at: '2026-12-19T19:10:28Z' };
    const values = categoryToValues(category);
    expect(buildCategoryUpdate(values, category)).toEqual({});
    expect(buildCategoryUpdate({ ...values, description: 'Колонки' }, category)).toEqual({ description: 'Колонки' });
    expect(buildCategoryUpdate({ ...values, nameEn: ' Audio ' }, category)).toEqual({ name_en: 'Audio' });
    const translated = { ...category, name_en: 'Audio', description_en: 'Speakers' };
    expect(buildCategoryUpdate(categoryToValues(translated), translated)).toEqual({});
    expect(buildCategoryUpdate({ ...categoryToValues(translated), descriptionEn: '' }, translated)).toEqual({
      description_en: null,
    });
  });
});
