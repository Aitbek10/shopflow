import type { ModelSlug } from '../../lib/productModels';
import { bassline700, boomMini, waveTws } from './audio';
import { domoVoice, lumiE27, plugWifi } from './home';
import type { ProductModel } from './kit';
import { orion15, vega14, vegaPro16 } from './laptops';
import { lumenS, novaX, novaXPro } from './phones';

const BUILDERS: Record<ModelSlug, () => ProductModel> = {
  'nova-x-128gb': novaX,
  'nova-x-pro-256gb': novaXPro,
  'lumen-s-64gb': lumenS,
  'vega-14': vega14,
  'vega-pro-16': vegaPro16,
  'orion-15': orion15,
  'wave-tws': waveTws,
  'bassline-700': bassline700,
  'boom-mini': boomMini,
  'domo-voice': domoVoice,
  'lumi-e27': lumiE27,
  'plug-wifi': plugWifi,
};

/** Builds the 3D model of a demo product, switched on. */
export function createProductModel(slug: ModelSlug): ProductModel {
  const model = BUILDERS[slug]();
  model.setPower(1);
  model.root.name = slug;
  return model;
}

/** The headphones built with their insides, for explode(). */
export const createOpenHeadphones = (): ProductModel => bassline700({ apart: true });

export { disposeObject } from './kit';
export type { ModelAction, ModelPose, ProductModel } from './kit';
