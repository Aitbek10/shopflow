/** Page-based pagination helpers for the backend's limit/offset Page responses. */

export function pageCount(total: number, limit: number): number {
  if (limit <= 0) return 1;
  return Math.max(1, Math.ceil(total / limit));
}

/** 1-based page -> offset. */
export function pageToOffset(page: number, limit: number): number {
  return Math.max(0, (Math.max(1, Math.trunc(page)) - 1) * limit);
}

/** offset -> 1-based page. */
export function offsetToPage(offset: number, limit: number): number {
  return limit > 0 ? Math.floor(offset / limit) + 1 : 1;
}

/** Parses ?page=N safely (defaults to 1). */
export function parsePage(value: string | null | undefined): number {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : 1;
}

/** Page numbers to show, with 'ellipsis' gaps: [1, 'ellipsis', 4, 5, 6, 'ellipsis', 10]. */
export function pageRange(current: number, total: number, siblings = 1): (number | 'ellipsis')[] {
  const pages: (number | 'ellipsis')[] = [];
  const start = Math.max(2, current - siblings);
  const end = Math.min(total - 1, current + siblings);
  pages.push(1);
  if (start > 2) pages.push('ellipsis');
  for (let p = start; p <= end; p++) pages.push(p);
  if (end < total - 1) pages.push('ellipsis');
  if (total > 1) pages.push(total);
  return pages;
}
