/**
 * Theme init script — runs before React hydrates to apply the saved
 * theme from localStorage to <html>. Loaded as an external script so
 * the strict production CSP (`script-src 'self' 'nonce-...' 'strict-dynamic'`)
 * doesn't need to trust an inline script with a nonce.
 *
 * 'strict-dynamic' allows any script loaded by a nonce-protected script,
 * so once React's bootstrap <script> (which does carry the nonce) loads
 * this file, it doesn't need its own nonce.
 *
 * The script is tiny + sync + safe to inline-cache. Failing the read
 * (private mode, quota exceeded, etc.) just falls through to the
 * :root variables defined in globals.css — light by default.
 */
(function () {
  try {
    var t = localStorage.getItem('theme');
    var d = t === 'dark' || (t !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.classList.toggle('dark', d);
  } catch (e) {
    /* silent — CSS :root variables are the source of truth */
  }
})();
