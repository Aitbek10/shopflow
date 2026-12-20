import { PRODUCT_IMAGE_MAX_BYTES, PRODUCT_IMAGE_TYPES, type ProductImageType } from '../api/types';

export function isProductImageType(type: string): type is ProductImageType {
  return (PRODUCT_IMAGE_TYPES as readonly string[]).includes(type);
}

/**
 * Client-side check before PUT /products/{id}/image (the backend checks again, including the
 * real file content). Returns a Russian error message or null when the file looks fine.
 * SVG is never accepted (it can carry scripts).
 */
export function validateProductImageFile(file: { type: string; size: number }): string | null {
  if (!isProductImageType(file.type)) return 'Выберите изображение в формате PNG, JPEG или WebP.';
  if (file.size === 0) return 'Файл пустой.';
  if (file.size > PRODUCT_IMAGE_MAX_BYTES) return 'Файл слишком большой: не более 2 МБ.';
  return null;
}

/** Same-origin demo art (/images/products/<slug>.svg): drawn edge to edge, unlike photos. */
export function isDemoArt(src: string | null | undefined): boolean {
  return typeof src === 'string' && src.startsWith('/images/products/');
}
