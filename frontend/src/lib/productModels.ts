/**
 * Demo products that have a 3D model (src/three/models) and a picture rendered from it
 * (public/images/products/3d, made by `npm run render:products`). No three.js here: this file is
 * part of the main bundle, the 3D code loads on demand.
 */
export const MODEL_SLUGS = [
  'nova-x-128gb',
  'nova-x-pro-256gb',
  'lumen-s-64gb',
  'vega-14',
  'vega-pro-16',
  'orion-15',
  'wave-tws',
  'bassline-700',
  'boom-mini',
  'domo-voice',
  'lumi-e27',
  'plug-wifi',
] as const;

export type ModelSlug = (typeof MODEL_SLUGS)[number];

const DEMO_ART = /^\/images\/products\/([a-z0-9-]+)\.svg$/;

/**
 * The model of a product, looked up by its picture: a product with an uploaded photo (or without a
 * picture) shows exactly that, never the model of the demo art it once had.
 */
export function modelSlugFor(imageUrl: string | null | undefined): ModelSlug | null {
  const slug = DEMO_ART.exec(imageUrl ?? '')?.[1];
  return MODEL_SLUGS.find((known) => known === slug) ?? null;
}

/** Transparent picture of the model, from the same angle as the first frame of the 3D viewer. */
export function modelRenderUrl(slug: ModelSlug): string {
  return `/images/products/3d/${slug}.webp`;
}
