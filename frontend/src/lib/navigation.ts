/** Only allow same-site relative redirect targets ("/account", not "//evil.com" or "https://..."). */
export function safeNextPath(next: string | null | undefined, fallback = '/'): string {
  if (!next) return fallback;
  if (!next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return fallback;
  if (
    next.startsWith('/login') ||
    next.startsWith('/register') ||
    next.startsWith('/forgot-password') ||
    next.startsWith('/reset-password')
  ) {
    return fallback;
  }
  return next;
}

/** "/login?next=%2Fcheckout" */
export function loginPath(next?: string): string {
  return next && next !== '/' ? `/login?next=${encodeURIComponent(next)}` : '/login';
}
