import { Scene } from 'three';
import type { ModelSlug } from '../lib/productModels';
import { createProductModel, disposeObject } from './models';
import {
  applyPose,
  contactShadow,
  createRenderer,
  HOVER,
  productCamera,
  studioEnvironment,
  studioLights,
} from './studio';

/**
 * One transparent picture of a model, framed exactly like the first frame of the product viewer.
 * Only the picture script uses it (scripts/render-products.mjs); it is not part of the build.
 */
export async function renderPoster(slug: ModelSlug, size: number, quality = 0.86): Promise<string> {
  await document.fonts.ready;
  const canvas = document.createElement('canvas');
  const renderer = createRenderer(canvas, { picture: true });
  renderer.setPixelRatio(1);
  renderer.setSize(size, size, false);
  const scene = new Scene();
  scene.environment = studioEnvironment(renderer);
  scene.add(studioLights());
  const model = createProductModel(slug);
  applyPose(model);
  const shadow = contactShadow(model);
  shadow.position.y = model.floor - HOVER;
  scene.add(model.root, shadow);
  renderer.render(scene, productCamera());
  const picture = canvas.toDataURL('image/webp', quality);
  disposeObject(scene);
  scene.environment.dispose();
  renderer.dispose();
  renderer.forceContextLoss();
  return picture;
}
