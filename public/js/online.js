/* Small browser helpers for the online edition (printing inside a frame, file downloads). */
(function () {
  'use strict';
  function note(msg) {
    let box = document.querySelector('.toasts');
    if (!box) { box = document.createElement('div'); box.className = 'toasts'; document.body.appendChild(box); }
    const t = document.createElement('div');
    t.className = 'toast';
    t.textContent = msg;
    box.appendChild(t);
    setTimeout(() => t.remove(), 4500);
  }
  const framed = (() => { try { return window.self !== window.top; } catch (e) { return true; } })();
  if (framed) window.print = () => note('Printing is blocked in this window. Open the system in its own browser tab to print or save as PDF.');
  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    const href = a.getAttribute('href');
    if (href.indexOf('/api/') === 0) {
      e.preventDefault();
      note('Downloads (attachments and Excel reports) are not available in the online edition yet.');
    } else if (a.target === '_blank' && !/^https?:/.test(href)) {
      e.preventDefault();
      if (href.charAt(0) === '#') location.hash = href; else location.href = href;
    }
  }, true);
})();
