/** Builds "/register?next=%2Fcheckout" (pass an already validated `next`, see safeNextPath). */
export function withNext(path: string, next: string | null | undefined): string {
  return next && next !== '/' ? `${path}?next=${encodeURIComponent(next)}` : path;
}

/** Router state passed to the order page right after a successful checkout. */
export interface JustPlacedState {
  justPlaced: true;
}

export function isJustPlaced(state: unknown): state is JustPlacedState {
  return typeof state === 'object' && state !== null && (state as { justPlaced?: unknown }).justPlaced === true;
}
