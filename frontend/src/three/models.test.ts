import { Box3, Mesh, MeshStandardMaterial, Vector3, type Object3D } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MODEL_SLUGS } from '../lib/productModels';
import { createProductModel, disposeObject } from './models';

beforeEach(() => {
  // jsdom has no canvas: the screens stay blank, the geometry is what matters here.
  vi.stubGlobal(
    'OffscreenCanvas',
    class {
      getContext() {
        return null;
      }
    },
  );
});
afterEach(() => vi.unstubAllGlobals());

/** Everything that decides how a model looks: positions, turns, sizes, light. */
function snapshot(root: Object3D): string {
  const state: unknown[] = [];
  root.traverse((node) => {
    state.push(node.visible, node.position.toArray(), node.quaternion.toArray(), node.scale.toArray());
    if (node instanceof Mesh && node.material instanceof MeshStandardMaterial)
      state.push(node.material.emissiveIntensity);
  });
  return JSON.stringify(state);
}

describe.each(MODEL_SLUGS)('model %s', (slug) => {
  it('fits the frame and stands on its shadow', () => {
    const model = createProductModel(slug);
    const box = new Box3();
    model.root.updateMatrixWorld(true);
    model.root.traverse((node) => {
      // The halo of the bulb is light, not a part of the product.
      if (node instanceof Mesh && node.material instanceof MeshStandardMaterial) box.expandByObject(node);
    });
    const size = box.getSize(new Vector3());
    expect(Math.max(size.x, size.y)).toBeGreaterThan(1.3);
    expect(Math.max(size.x, size.y)).toBeLessThan(2.4);
    expect(Math.abs(box.min.y - model.floor)).toBeLessThan(0.12);
    disposeObject(model.root);
  });

  it('changes when it is switched off, and back', () => {
    const model = createProductModel(slug);
    const on = snapshot(model.root);
    model.setPower(0);
    expect(snapshot(model.root)).not.toBe(on);
    model.setPower(1);
    expect(snapshot(model.root)).toBe(on);
    disposeObject(model.root);
  });
});
