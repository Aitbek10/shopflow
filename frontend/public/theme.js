/*
 * Sets the light or dark theme before the first paint, so that the page never flashes in the wrong
 * one. A file of its own because the Content-Security-Policy allows no inline scripts, and a classic
 * script because modules run after the page is parsed. The rules are those of src/lib/theme.ts,
 * which takes over as soon as the storefront starts (src/lib/theme.test.ts compares the two).
 */
(function () {
  var saved = null;
  try {
    saved = window.localStorage.getItem('shopflow.theme');
  } catch (error) {
    // Storage is switched off: the theme of the system.
  }
  if (saved !== 'light' && saved !== 'dark') {
    saved = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  document.documentElement.setAttribute('data-theme', saved);
  document.querySelectorAll('meta[data-theme-color]').forEach(function (meta) {
    meta.setAttribute('media', meta.getAttribute('data-theme-color') === saved ? 'all' : 'not all');
  });
})();
