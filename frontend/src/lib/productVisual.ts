export type ProductVisualKind = 'smartphones' | 'laptops' | 'audio' | 'smart-home' | 'other';

/** Maps a category slug to a placeholder style (exact demo slugs + simple heuristics). */
export function productVisualKind(categorySlug?: string | null): ProductVisualKind {
  const slug = (categorySlug ?? '').toLowerCase();
  if (!slug) return 'other';
  if (slug === 'smartphones' || slug.includes('phone')) return 'smartphones';
  if (slug === 'laptops' || slug.includes('laptop') || slug.includes('notebook')) return 'laptops';
  if (slug === 'audio' || slug.includes('audio') || slug.includes('headphone') || slug.includes('sound')) {
    return 'audio';
  }
  if (slug === 'smart-home' || slug.includes('home')) return 'smart-home';
  return 'other';
}
