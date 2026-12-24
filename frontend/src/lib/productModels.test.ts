import { describe, expect, it } from 'vitest';
import { MODEL_SLUGS, modelRenderUrl, modelSlugFor } from './productModels';

describe('modelSlugFor', () => {
  it('finds the model of the demo art', () => {
    for (const slug of MODEL_SLUGS) expect(modelSlugFor(`/images/products/${slug}.svg`)).toBe(slug);
    expect(modelRenderUrl('vega-14')).toBe('/images/products/3d/vega-14.webp');
  });

  it('never shows a model for a photo, a foreign address or an unknown drawing', () => {
    for (const url of [
      null,
      undefined,
      '',
      '/api/v1/products/5/image?v=1',
      'https://example.com/images/products/vega-14.svg',
      '/images/products/unknown.svg',
      '/images/products/vega-14.webp',
    ]) {
      expect(modelSlugFor(url)).toBeNull();
    }
  });
});
