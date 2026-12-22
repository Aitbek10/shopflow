/** id of the <main> landmark (AppLayout), also the target of the skip link. */
export const MAIN_ID = 'main';

/**
 * Moves the focus to the page content. Call it when the control the visitor has just used is about
 * to disappear (a finished login, a removed column) or has done its job (the header search):
 * otherwise the focus falls back to <body> and a keyboard user starts from the top of the page.
 */
export function focusMain(): void {
  document.getElementById(MAIN_ID)?.focus({ preventScroll: true });
}
