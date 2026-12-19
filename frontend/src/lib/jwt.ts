/** Reads the `exp` claim (ms since epoch) of a JWT without verifying it. */
export function getTokenExpiry(token: string): number | null {
  const part = token.split('.')[1];
  if (!part) return null;
  try {
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const payload = JSON.parse(atob(padded)) as { exp?: unknown };
    return typeof payload.exp === 'number' ? payload.exp * 1000 : null;
  } catch {
    return null;
  }
}

/** True when the token has an `exp` claim in the past (with a small skew). */
export function isTokenExpired(token: string, skewMs = 5000): boolean {
  const exp = getTokenExpiry(token);
  return exp !== null && exp - skewMs <= Date.now();
}
