(function () {
  try {
    var choice = localStorage.getItem('ls-theme') || 'system';
    var prefersDark =
      window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    var resolved = choice === 'system' ? (prefersDark ? 'dark' : 'light') : choice;
    if (resolved !== 'dark' && resolved !== 'light') resolved = 'light';
    document.documentElement.setAttribute('data-theme', resolved);
    document.documentElement.style.colorScheme = resolved;
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', resolved === 'dark' ? '#15131B' : '#FFF9F6');
    }
    var reduced = localStorage.getItem('ls-reduced-motion');
    if (reduced === 'true') {
      document.documentElement.setAttribute('data-reduced-motion', 'true');
    }
  } catch (_) {}
})();
