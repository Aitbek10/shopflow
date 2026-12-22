/** Pure helpers of the admin product image uploader. */
import { API_BASE } from '../../../api/client';
import { PRODUCT_IMAGE_TYPES } from '../../../api/types';
import { getLang, translateTo, type Lang } from '../../../i18n/admin';
import { formatNumber } from '../../../lib/format';

/** `accept` attribute of the file input (never SVG). */
export const PRODUCT_IMAGE_ACCEPT = PRODUCT_IMAGE_TYPES.join(',');

/** True when `url` is the photo uploaded for this product (`/api/v1/products/{id}/image?v=…`). */
export function isUploadedProductImage(url: string | null | undefined, productId: number | undefined): boolean {
  if (!url || productId === undefined) return false;
  const base = `${API_BASE}/products/${productId}/image`;
  return url === base || url.startsWith(`${base}?`);
}

/** 1536 -> "1,5 КБ" / "1.5 KB", 2097152 -> "2 МБ" / "2 MB". */
export function formatFileSize(bytes: number, lang: Lang = getLang()): string {
  const size = (value: number) => formatNumber(Math.round(value * 10) / 10, lang);
  if (bytes < 1024) return translateTo(lang, 'adminProducts.sizeB', { size: size(bytes) });
  const kb = bytes / 1024;
  if (kb < 1024) return translateTo(lang, 'adminProducts.sizeKb', { size: size(kb) });
  return translateTo(lang, 'adminProducts.sizeMb', { size: size(kb / 1024) });
}

/** Reads a file as a data: URL for the preview (the CSP allows data: images, not blob:). */
export function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => (typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('read')));
    reader.onerror = () => reject(reader.error ?? new Error('read'));
    reader.readAsDataURL(file);
  });
}
