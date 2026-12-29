import { getLang, type Lang } from '../i18n';
import type { ProductSpec } from '../api/types';

/**
 * Catalog texts in the language of the interface. The API sends both languages, so switching needs
 * no request; a text without a translation is shown in the main language, Russian.
 * Components that render these texts call useI18n(), which re-renders them after a switch.
 */
function pick(main: string, english: string | null | undefined, lang: Lang): string {
  return lang === 'en' && english ? english : main;
}

/** Name of a product or a category. */
export function localName(item: { name: string; name_en?: string | null }, lang = getLang()): string {
  return pick(item.name, item.name_en, lang);
}

/** Description of a product or a category ('' when there is none). */
export function localDescription(
  item: { description: string | null; description_en?: string | null },
  lang = getLang(),
): string {
  return pick(item.description ?? '', item.description_en, lang);
}

/** Product name kept by an order item or a review. */
export function localProductName(
  item: { product_name: string; product_name_en?: string | null },
  lang = getLang(),
): string {
  return pick(item.product_name, item.product_name_en, lang);
}

export function localSpec(spec: ProductSpec, lang = getLang()): { name: string; value: string } {
  return { name: pick(spec.name, spec.name_en, lang), value: pick(spec.value, spec.value_en, lang) };
}
