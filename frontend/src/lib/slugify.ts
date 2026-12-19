/** Russian (and Latin) text -> URL slug matching ^[a-z0-9]+(?:-[a-z0-9]+)*$ (backend pattern). */

const MAP: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i',
  й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't',
  у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '',
  э: 'e', ю: 'yu', я: 'ya',
  // Ukrainian / Belarusian letters that may appear in names
  і: 'i', ї: 'yi', є: 'ye', ґ: 'g', ў: 'u',
};

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function slugify(input: string, maxLength = 140): string {
  const lower = input.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');
  let out = '';
  for (const ch of lower) {
    if (ch in MAP) out += MAP[ch];
    else if (/[a-z0-9]/.test(ch)) out += ch;
    else out += '-';
  }
  out = out.replace(/-+/g, '-').replace(/^-|-$/g, '');
  if (out.length > maxLength) out = out.slice(0, maxLength).replace(/-+$/g, '');
  return out;
}

export function isValidSlug(value: string): boolean {
  return SLUG_PATTERN.test(value);
}
