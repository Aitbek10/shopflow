/**
 * May this visitor get the 3D scenes? A quick look at what the browser offers: creating a test
 * context here would hold up the first paint while the graphics process starts. Whether the
 * device really can draw is decided by createRenderer() in the worker.
 * Visitors who asked to save data and devices with very little memory keep the pictures.
 */
export function canUse3D(): boolean {
  if (typeof WebGL2RenderingContext === 'undefined') return false;
  // The scenes draw in a worker, on a canvas the page hands over.
  if (typeof Worker === 'undefined' || !('transferControlToOffscreen' in HTMLCanvasElement.prototype)) return false;
  if (typeof ResizeObserver === 'undefined' || typeof IntersectionObserver === 'undefined') return false;
  const { connection, deviceMemory } = navigator as Navigator & {
    connection?: { saveData?: boolean };
    deviceMemory?: number;
  };
  return !connection?.saveData && !(deviceMemory !== undefined && deviceMemory < 2);
}
