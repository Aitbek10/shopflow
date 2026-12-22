/** Dictionary lookup, {placeholders} and plural forms. No React here. */
import { en } from './locales/en';
import { ru } from './locales/ru';
import { LANGS, LOCALES, getLang, type Lang } from './store';
import type { Message, ParamValue, PluralForms, TranslationArgs, TranslationKey } from './types';

type Params = Readonly<Record<string, ParamValue>>;
type Dictionary = Readonly<Record<string, Readonly<Record<string, string | PluralForms>>>>;

const DICTIONARIES: Record<Lang, Dictionary> = { ru, en };

/** Adds the namespaces of a lazily loaded part of the app (see ./admin.ts) in every language. */
export function addNamespaces(namespaces: Readonly<Record<Lang, Dictionary>>): void {
  for (const lang of LANGS) DICTIONARIES[lang] = { ...DICTIONARIES[lang], ...namespaces[lang] };
}

const PLURAL_RULES: Record<Lang, Intl.PluralRules> = {
  ru: new Intl.PluralRules(LOCALES.ru),
  en: new Intl.PluralRules(LOCALES.en),
};
const NUMBER_FORMATS: Record<Lang, Intl.NumberFormat> = {
  ru: new Intl.NumberFormat(LOCALES.ru),
  en: new Intl.NumberFormat(LOCALES.en),
};

/** Picks the plural form for `count`: ru one/few/many/other, en one/other. */
export function pluralForm(lang: Lang, count: number, forms: PluralForms): string {
  const category = PLURAL_RULES[lang].select(count);
  const byCategory: Partial<Record<Intl.LDMLPluralRule, string>> = { ...forms };
  return byCategory[category] ?? forms.other;
}

const PLACEHOLDER = /\{(\w+)\}/g;

/**
 * The text of a key with its plural form chosen but the {placeholders} still in place.
 * The types guarantee that the key exists; an unknown key (or an admin key used without the admin
 * dictionaries of ./admin.ts) is returned as is.
 */
export function template(lang: Lang, key: TranslationKey, params?: Readonly<Record<string, unknown>>): string {
  const dot = key.indexOf('.');
  const entry = DICTIONARIES[lang][key.slice(0, dot)]?.[key.slice(dot + 1)];
  if (entry === undefined) return key;
  if (typeof entry === 'string') return entry;
  return pluralForm(lang, Number(params?.count ?? 0), entry);
}

/** Splits "a {b} c" into text and placeholder names: ["a ", "b", " c"] (odd items are names). */
export function splitTemplate(text: string): string[] {
  return text.split(PLACEHOLDER);
}

function paramText(lang: Lang, name: string, value: ParamValue): string {
  if (typeof value === 'object') return translateMessage(lang, value);
  // Counts are shown to people ("1 234 товара"); other numbers (ids, limits) are inserted as is.
  if (typeof value === 'number' && name === 'count') return NUMBER_FORMATS[lang].format(value);
  return String(value);
}

function translateMessage(lang: Lang, message: Message): string {
  const params: Params = message.params ?? {};
  return template(lang, message.key, params).replace(PLACEHOLDER, (placeholder, name: string) =>
    Object.hasOwn(params, name) ? paramText(lang, name, params[name]) : placeholder,
  );
}

/** Builds a Message: a text translated later, when the language is known. */
export function msg<K extends TranslationKey>(key: K, ...args: TranslationArgs<K>): Message {
  const params = args[0] as Params | undefined;
  return params ? { key, params } : { key };
}

/** Translates a key into the given language. */
export function translateTo<K extends TranslationKey>(lang: Lang, key: K, ...args: TranslationArgs<K>): string {
  return translateMessage(lang, msg(key, ...args));
}

/**
 * Translates into the CURRENT language, for code outside of rendering (toasts from event handlers,
 * API errors, formatting). Components use useI18n().t, which also re-renders them on a switch.
 */
export function translate<K extends TranslationKey>(key: K, ...args: TranslationArgs<K>): string {
  return translateTo(getLang(), key, ...args);
}

/** Text of a Message in the given (default: current) language. */
export function messageText(message: Message, lang: Lang = getLang()): string {
  return translateMessage(lang, message);
}
