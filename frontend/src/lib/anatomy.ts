/**
 * The headphones that come apart while the visitor scrolls: what happens at which part of the way
 * (0 = the section has just filled the screen, 1 = it is about to leave). Shared by the page
 * (captions) and the 3D scene; no three.js here, this file is part of the main bundle.
 */
export const ANATOMY_PARTS = ['cushion', 'driver', 'battery', 'board', 'shell'] as const;
export type AnatomyPart = (typeof ANATOMY_PARTS)[number];

/** Taken apart between these two points, put together again between the other two. */
export const APART = { from: 0.05, to: 0.2 } as const;
export const TOGETHER = { from: 0.89, to: 0.99 } as const;

const FIRST = 0.3;
const STEP = 0.13;

/** Where the camera stands in front of a part. */
export const partProgress = (index: number): number => FIRST + index * STEP;

/** The part the visitor is looking at, or null at the beginning and at the end. */
export function partAt(progress: number): number | null {
  const index = Math.floor((progress - FIRST) / STEP + 0.5);
  return index >= 0 && index < ANATOMY_PARTS.length ? index : null;
}
