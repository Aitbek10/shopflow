/** Pure helpers of the admin product image uploader. */
import { API_BASE } from '../../../api/client';
import { PRODUCT_IMAGE_TYPES } from '../../../api/types';
import { formatNumber } from '../../../lib/format';

/** `accept` attribute of the file input (never SVG). */
export const PRODUCT_IMAGE_ACCEPT = PRODUCT_IMAGE_TYPES.join(',');

/** True when `url` is the photo uploaded for this product (`/api/v1/products/{id}/image?v=…`). */
export function isUploadedProductImage(url: string | null | undefined, productId: number | undefined): boolean {
  if (!url || productId === undefined) return false;
  const base = `${API_BASE}/products/${productId}/image`;
  return url === base || url.startsWith(`${base}?`);
}

/** 1536 -> "1,5 КБ", 2097152 -> "2 МБ". */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${formatNumber(bytes)} Б`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${formatNumber(Math.round(kb * 10) / 10)} КБ`;
  return `${formatNumber(Math.round((kb / 1024) * 10) / 10)} МБ`;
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
