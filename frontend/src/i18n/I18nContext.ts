import { Fragment, createContext, createElement, useContext, type ReactNode } from 'react';
import { setLang, type Lang } from './store';
import { messageText, splitTemplate, template, translateTo } from './translate';
import type { Message, RichParams, TranslationArgs, TranslationKey } from './types';

export interface I18nValue {
  /** Current UI language. */
  lang: Lang;
  /** Switches the language: re-renders the app and remembers the choice. */
  setLang: (lang: Lang) => void;
  /**
   * t('cart.title'), t('common.addToCartNamed', { name }), t('common.productCount', { count: 3 }).
   * Keys and parameters are type-checked; plural keys choose the form by `count`.
   */
  t: <K extends TranslationKey>(key: K, ...args: TranslationArgs<K>) => string;
  /** Text of a Message returned by a validator or an API error (undefined stays undefined). */
  tm: (message: Message | null | undefined) => string | undefined;
  /** Like t(), but every {placeholder} is a React node: rich('auth.noAccount', { link: <Link/> }). */
  rich: <K extends TranslationKey>(key: K, params: RichParams<K, ReactNode>) => ReactNode;
}

function createValue(lang: Lang): I18nValue {
  return {
    lang,
    setLang,
    t: (key, ...args) => translateTo(lang, key, ...args),
    tm: (message) => (message ? messageText(message, lang) : undefined),
    rich: (key, params) => {
      const nodes: Readonly<Record<string, ReactNode>> = params;
      const parts = splitTemplate(template(lang, key, params));
      return createElement(Fragment, null, ...parts.map((part, i) => (i % 2 === 1 ? nodes[part] : part)));
    },
  };
}

/** One stable value per language: `t` only changes identity when the language changes. */
export const I18N_VALUES: Record<Lang, I18nValue> = { ru: createValue('ru'), en: createValue('en') };

export const I18nContext = createContext<I18nValue | null>(null);

/**
 * Translations for components. Every component that shows language-dependent text, including the
 * output of lib/format helpers, must call it: that is what re-renders it on a language switch.
 */
export function useI18n(): I18nValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used inside <I18nProvider>');
  return ctx;
}
