/** The thread that draws the 3D scenes. The page talks to it through SceneClient. */
import onest from '@fontsource-variable/onest/files/onest-latin-wght-normal.woff2?url';
import { ProductScene } from './ProductScene';
import type { FromWorker, Scenes, SceneName, Start, ToWorker } from './protocol';
import { ShowcaseScene } from './ShowcaseScene';

const scope = self as unknown as {
  fonts?: FontFaceSet;
  onmessage: ((event: MessageEvent<ToWorker>) => void) | null;
  postMessage: (message: FromWorker) => void;
};

/** The clock and the window titles on the screens use the interface font; a worker has its own set. */
async function loadFont(): Promise<void> {
  try {
    const font = new FontFace('Onest Variable', `url(${onest}) format('woff2-variations')`, { weight: '100 900' });
    scope.fonts?.add(await font.load());
  } catch {
    // The system font is fine too.
  }
}

async function open(start: Start): Promise<Scenes[SceneName]> {
  await loadFont();
  const { canvas, pixelRatio, still, stage, visible } = start;
  const events = { onLost: () => scope.postMessage({ type: 'lost' }) };
  const scene =
    start.name === 'showcase'
      ? new ShowcaseScene({
          ...start.setup,
          ...events,
          canvas,
          pixelRatio,
          still,
          onReady: () => scope.postMessage({ type: 'ready' }),
          onSelect: (index) => scope.postMessage({ type: 'select', index }),
        })
      : new ProductScene({
          ...start.setup,
          ...events,
          canvas,
          pixelRatio,
          still,
          onReady: (action) => scope.postMessage({ type: 'ready', action }),
        });
  scene.setStage(stage);
  scene.setVisible(visible);
  return scene;
}

let scene: Promise<Scenes[SceneName]> | null = null;

scope.onmessage = ({ data }) => {
  if (data.type === 'start') {
    scene = open(data);
    scene.catch(() => scope.postMessage({ type: 'lost' }));
    return;
  }
  // What the visitor did while the models were being built is not lost: it happens right after.
  void scene?.then(
    (opened) => (opened as unknown as Record<string, (...args: unknown[]) => void>)[data.method](...data.args),
    () => undefined,
  );
};
