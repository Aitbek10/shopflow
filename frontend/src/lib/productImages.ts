import { msg, type Message } from '../i18n';
import { PRODUCT_IMAGE_MAX_BYTES, PRODUCT_IMAGE_TYPES, type ProductImageType } from '../api/types';

export function isProductImageType(type: string): type is ProductImageType {
  return (PRODUCT_IMAGE_TYPES as readonly string[]).includes(type);
}

/**
 * Client-side check before PUT /products/{id}/image (the backend checks again, including the
 * real file content). Returns a translatable message or null when the file looks fine.
 * SVG is never accepted (it can carry scripts).
 */
export function validateProductImageFile(file: { type: string; size: number }): Message | null {
  if (!isProductImageType(file.type)) return msg('errors.imageFileType');
  if (file.size === 0) return msg('errors.imageFileEmpty');
  if (file.size > PRODUCT_IMAGE_MAX_BYTES) return msg('errors.imageFileTooLarge');
  return null;
}

/** Same-origin demo art (/images/products/<slug>.svg): drawn edge to edge, unlike photos. */
export function isDemoArt(src: string | null | undefined): boolean {
  return typeof src === 'string' && src.startsWith('/images/products/');
}
