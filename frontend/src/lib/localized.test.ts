import { describe, expect, it } from 'vitest';
import { setLang } from '../i18n';
import { localDescription, localName, localProductName, localSpec } from './localized';

const phone = { name: 'Смартфон', name_en: 'Smartphone', description: 'Большой экран', description_en: 'Big display' };

describe('localized catalog texts', () => {
  it('follows the language of the interface', () => {
    expect([localName(phone), localDescription(phone)]).toEqual(['Смартфон', 'Большой экран']);
    setLang('en');
    expect([localName(phone), localDescription(phone)]).toEqual(['Smartphone', 'Big display']);
    expect(localProductName({ product_name: 'Лампа', product_name_en: 'Bulb' })).toBe('Bulb');
    expect(localSpec({ name: 'Вес', value: '1 кг', name_en: 'Weight', value_en: '1 kg' })).toEqual({
      name: 'Weight',
      value: '1 kg',
    });
  });

  it('shows the Russian text where there is no translation', () => {
    expect(localName({ name: 'Чайник' }, 'en')).toBe('Чайник');
    expect(localName({ name: 'Чайник', name_en: null }, 'en')).toBe('Чайник');
    expect(localProductName({ product_name: 'Чайник', product_name_en: null }, 'en')).toBe('Чайник');
    expect(localDescription({ description: null }, 'en')).toBe('');
    expect(localSpec({ name: 'Вес', value: '1 кг', name_en: 'Weight' }, 'en')).toEqual({
      name: 'Weight',
      value: '1 кг',
    });
  });
});
