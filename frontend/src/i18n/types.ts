/**
 * Types of the i18n layer. The Russian dictionary (locales/ru) is the source of truth: translation
 * keys, their {parameters} and the shape of the English dictionary are all derived from it, so a
 * missing key, an extra key or a forgotten parameter fails `npm run typecheck`.
 */
import type { ru } from './locales/ru';
import type { ruAdminArea } from './locales/ru/adminArea';

/** Plural forms of Intl.PluralRules('ru'); "other" is used for fractions. */
export interface RuPlural {
  readonly one: string;
  readonly few: string;
  readonly many: string;
  readonly other: string;
}

/** Plural forms of Intl.PluralRules('en'). */
export interface EnPlural {
  readonly one: string;
  readonly other: string;
}

export type PluralForms = RuPlural | EnPlural;

/** One Russian namespace file: `{ key: 'text with {params}' | { one, few, many, other } }`. */
export type RuNamespace = Readonly<Record<string, string | RuPlural>>;

/** The English counterpart of a Russian namespace: the same keys, English plural forms. */
export type TranslationOf<Ru> = {
  readonly [K in keyof Ru]: Ru[K] extends string ? string : EnPlural;
};

/** Everything there is to translate; the "admin*" namespaces are registered by ./admin.ts. */
type RuDictionary = typeof ru & typeof ruAdminArea;
export type Namespace = keyof RuDictionary;

/** "namespace.key", e.g. "cart.title". */
export type TranslationKey = {
  [N in Namespace]: `${N}.${Extract<keyof RuDictionary[N], string>}`;
}[Namespace];

type EntryOf<K> = K extends `${infer N}.${infer E}`
  ? N extends Namespace
    ? E extends keyof RuDictionary[N]
      ? RuDictionary[N][E]
      : never
    : never
  : never;

/** Names of the {placeholders} in a text. */
type PlaceholdersOf<Text extends string> = Text extends `${string}{${infer Name}}${infer Rest}`
  ? Name | PlaceholdersOf<Rest>
  : never;

type ParamNamesOf<Entry> = Entry extends string
  ? PlaceholdersOf<Entry>
  : Entry extends RuPlural
    ? 'count' | PlaceholdersOf<Entry['other']>
    : never;

type PluralKey = {
  [K in TranslationKey]: EntryOf<K> extends string ? never : K;
}[TranslationKey];

/** A parameter value; a nested Message is translated together with the text. */
export type ParamValue = string | number | Message;

/** Parameters required by a key (plural keys always need a numeric `count`). */
export type TranslationParams<K extends TranslationKey> = {
  readonly [P in ParamNamesOf<EntryOf<K>>]: K extends PluralKey ? (P extends 'count' ? number : ParamValue) : ParamValue;
};

/** Rest arguments of t(): nothing for plain texts, a params object for texts with placeholders. */
export type TranslationArgs<K extends TranslationKey> = [ParamNamesOf<EntryOf<K>>] extends [never]
  ? []
  : [params: TranslationParams<K>];

/** Keys of texts without parameters. */
export type PlainKey = {
  [K in TranslationKey]: [ParamNamesOf<EntryOf<K>>] extends [never] ? K : never;
}[TranslationKey];

/**
 * A text that is not translated yet: key + parameters. Pure code (validators, API errors) returns
 * messages, components translate them while rendering, so they follow a language switch.
 */
export interface Message {
  readonly key: TranslationKey;
  readonly params?: Readonly<Record<string, ParamValue>>;
}

/** Element parameters of rich(): every placeholder becomes a React node. */
export type RichParams<K extends TranslationKey, Node> = {
  readonly [P in ParamNamesOf<EntryOf<K>>]: Node;
};
