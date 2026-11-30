// Applies the saved light/dark theme before the page draws (avoids a white flash).
(function () {
  try {
    var t = localStorage.getItem('theme');
    if (!t && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) t = 'dark';
    if (t === 'dark') document.documentElement.setAttribute('data-theme', 'dark');
  } catch (e) { /* storage may be blocked */ }
})();
