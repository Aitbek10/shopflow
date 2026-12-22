/**
 * `npm run typecheck` already fails on a missing or extra English key. These checks cover what the
 * types cannot see: placeholders inside the texts, empty texts and forgotten Russian words.
 */
import { describe, expect, it } from 'vitest';
import type { PluralForms } from '../types';
import { en } from './en';
import { enAdminArea } from './en/adminArea';
import { ru } from './ru';
import { ruAdminArea } from './ru/adminArea';

type Entry = string | PluralForms;

function flatten(dictionary: Readonly<Record<string, Readonly<Record<string, Entry>>>>): Map<string, Entry> {
  return new Map(
    Object.entries(dictionary).flatMap(([namespace, texts]) =>
      Object.entries(texts).map(([key, entry]): [string, Entry] => [`${namespace}.${key}`, entry]),
    ),
  );
}

const russian = flatten({ ...ru, ...ruAdminArea });
const english = flatten({ ...en, ...enAdminArea });

const textsOf = (entry: Entry | undefined): string[] =>
  entry === undefined ? [] : typeof entry === 'string' ? [entry] : Object.values(entry);

const placeholders = (text: string): string[] => [...new Set(text.match(/\{\w+\}/g) ?? [])].sort();

describe('dictionaries', () => {
  it('have the same keys in both languages', () => {
    expect(russian.size).toBeGreaterThan(700);
    // A namespace of the admin area must not replace one of the main dictionary.
    expect(russian.size).toBe(flatten(ru).size + flatten(ruAdminArea).size);
    expect([...english.keys()].sort()).toEqual([...russian.keys()].sort());
  });

  it('have the plural forms of each language', () => {
    for (const [key, entry] of russian) {
      const translated = english.get(key);
      if (typeof entry === 'string') {
        expect(typeof translated, key).toBe('string');
      } else {
        expect(Object.keys(entry).sort(), key).toEqual(['few', 'many', 'one', 'other']);
        expect(Object.keys(translated ?? {}).sort(), key).toEqual(['one', 'other']);
      }
    }
  });

  it('use the same placeholders in every form of a text', () => {
    for (const [key, entry] of russian) {
      const expected = placeholders(textsOf(entry).at(-1) ?? '');
      for (const text of [...textsOf(entry), ...textsOf(english.get(key))]) {
        expect(placeholders(text), `${key}: ${text}`).toEqual(expected);
      }
    }
  });

  it('have no empty texts, no unbalanced braces and no Russian words in English', () => {
    for (const [key, entry] of [...russian, ...english]) {
      for (const text of textsOf(entry)) {
        expect(text.trim(), key).not.toBe('');
        expect(text.replace(/\{\w+\}/g, ''), key).not.toMatch(/[{}]/);
      }
    }
    for (const [key, entry] of english) {
      for (const text of textsOf(entry)) expect(text, key).not.toMatch(/[а-яё]/i);
    }
  });

  it('keep the wording of the demo notice', () => {
    expect(en.demo.notice).toBe(
      'Demo project (portfolio). Products are fictional, orders are not fulfilled, payments are not accepted.',
    );
    expect(`${en.layout.bannerTitle} ${en.layout.bannerText}`).toBe(en.demo.notice);
    expect(`${ru.layout.bannerTitle} ${ru.layout.bannerText}`).toBe(ru.demo.notice);
  });
});
