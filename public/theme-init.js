/* global window, document */
(function () {
  try {
    var stored = window.localStorage.getItem('ss_theme');
    var theme =
      stored === 'light' || stored === 'dark' || stored === 'horizon' || stored === 'system'
        ? stored
        : 'system';
    var prefersDark =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches;
    var resolved = theme === 'system' ? (prefersDark ? 'dark' : 'light') : theme;
    var root = document.documentElement;
    root.setAttribute('data-theme', resolved);
    if (resolved === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  } catch {
    // Fallback gracefully to light theme if storage is unavailable
  }
})();
