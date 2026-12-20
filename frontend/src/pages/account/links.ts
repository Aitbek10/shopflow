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

/** Router state passed to the login page after a successful password reset. */
export interface PasswordResetDoneState {
  passwordReset: true;
}

export function isPasswordResetDone(state: unknown): state is PasswordResetDoneState {
  return (
    typeof state === 'object' && state !== null && (state as { passwordReset?: unknown }).passwordReset === true
  );
}

/** Router state from the login page to /forgot-password: the email typed there (never put into the URL). */
export interface ForgotPasswordState {
  email?: string;
}
