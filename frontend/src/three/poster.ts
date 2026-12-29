import { Scene } from 'three';
import { APART } from '../lib/anatomy';
import type { ModelSlug } from '../lib/productModels';
import { anatomyGround, poseAnatomy } from './AnatomyScene';
import { createOpenHeadphones, createProductModel, disposeObject } from './models';
import { Ground } from './ground';
import {
  applyPose,
  createRenderer,
  floorUnder,
  PRODUCT_FLOOR,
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
  const ground = new Ground({ ...PRODUCT_FLOOR, level: floorUnder(model) });
  scene.add(model.root, ground.mesh);
  ground.render(renderer, scene, productCamera());
  const picture = canvas.toDataURL('image/webp', quality);
  disposeObject(scene);
  scene.environment.dispose();
  renderer.dispose();
  renderer.forceContextLoss();
  return picture;
}

/** The headphones taken apart: shown instead of the live scene (no 3D, less movement). */
export async function renderApart(width: number, height: number, quality = 0.88): Promise<string> {
  const canvas = document.createElement('canvas');
  const renderer = createRenderer(canvas, { picture: true });
  renderer.setPixelRatio(1);
  renderer.setSize(width, height, false);
  const scene = new Scene();
  scene.environment = studioEnvironment(renderer);
  const model = createOpenHeadphones();
  model.setPower(1);
  const ground = anatomyGround(model);
  scene.add(studioLights(), model.root, ground.mesh);
  const camera = productCamera();
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  poseAnatomy(model, camera, APART.to);
  ground.render(renderer, scene, camera);
  const picture = canvas.toDataURL('image/webp', quality);
  disposeObject(scene);
  scene.environment.dispose();
  renderer.dispose();
  renderer.forceContextLoss();
  return picture;
}
