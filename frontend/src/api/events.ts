/** Global API events (decoupled from React). */

export interface UnauthorizedEventDetail {
  method: string;
  path: string;
}

const target = new EventTarget();
const UNAUTHORIZED = 'unauthorized';

/** Emitted by the API client when an authenticated request gets 401. */
export function emitUnauthorized(detail: UnauthorizedEventDetail): void {
  target.dispatchEvent(new CustomEvent<UnauthorizedEventDetail>(UNAUTHORIZED, { detail }));
}

export function onUnauthorized(listener: (detail: UnauthorizedEventDetail) => void): () => void {
  const handler = (event: Event) => {
    listener((event as CustomEvent<UnauthorizedEventDetail>).detail);
  };
  target.addEventListener(UNAUTHORIZED, handler);
  return () => target.removeEventListener(UNAUTHORIZED, handler);
}
