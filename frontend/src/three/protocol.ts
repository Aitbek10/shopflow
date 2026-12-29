/** Messages between the page (SceneClient) and the thread that draws (scene.worker). */
import type { ModelSlug } from '../lib/productModels';
import type { AnatomyScene } from './AnatomyScene';
import type { ModelAction } from './models';
import type { ProductScene } from './ProductScene';
import type { ShowcaseScene } from './ShowcaseScene';

/** The screen, and where things are on the page in CSS pixels: a worker cannot measure elements. */
export interface Stage {
  width: number;
  height: number;
  /** Of the screen (devicePixelRatio): changes with the zoom of the page and on another monitor. */
  pixelRatio: number;
  /** Square the product is framed in: its centre inside the canvas and its size. */
  anchor: { x: number; y: number; size: number };
}

export interface Scenes {
  showcase: ShowcaseScene;
  product: ProductScene;
  anatomy: AnatomyScene;
}

export interface SceneSetup {
  showcase: {
    slugs: readonly ModelSlug[];
    initial: number;
    /** Colour of the backdrop: products on the far side of the ring dissolve into it. */
    backdrop: string;
  };
  product: { slug: ModelSlug };
  /** How far the visitor has scrolled already, 0..1. */
  anatomy: { progress: number };
}

export type SceneName = keyof Scenes;

/** What a scene gets besides its setup. */
export interface SceneContext {
  canvas: OffscreenCanvas;
  /** No movement of its own (prefers-reduced-motion): only what the visitor does. */
  still: boolean;
}

export type Start = {
  [N in SceneName]: { type: 'start'; name: N; setup: SceneSetup[N]; stage: Stage; visible: boolean } & SceneContext;
}[SceneName];

export type ToWorker = Start | { type: 'call'; method: string; args: unknown[] };

export type FromWorker =
  /** The first frame is on the canvas; `action` is what the switch of a product does. */
  | { type: 'ready'; action?: ModelAction }
  /** There will be no (more) 3D: no graphics card, a lost context, an error. */
  | { type: 'lost' }
  /** The visitor turned the ring to another product. */
  | { type: 'select'; index: number };

/** Methods of a scene that the page may call. */
export type SceneMethod<N extends SceneName> = {
  [K in keyof Scenes[N]]: Scenes[N][K] extends (...args: never[]) => void ? K : never;
}[keyof Scenes[N]] &
  string;

export type SceneArgs<N extends SceneName, M extends SceneMethod<N>> = Scenes[N][M] extends (...args: infer A) => void
  ? A
  : never;
