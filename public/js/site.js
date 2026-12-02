/* Site-wide extras for every page: cookie banner, analytics (after consent),
   contact details, legal footer links and the top loading bar. */
(function () {
  'use strict';
  var S = window.SITE || { contact: {}, analytics: {} };
  var C = S.contact || {};
  var CONSENT_KEY = 'hd-cookie-consent'; // 'all' | 'essential'

  function store(k, v) {
    try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; }
    return v;
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function tel(n) { return 'tel:' + String(n).replace(/[^\d+]/g, ''); }

  // ---------------------------------------------------------------- analytics
  var analyticsLoaded = false;
  function loadAnalytics() {
    var a = S.analytics || {};
    if (analyticsLoaded || !a.provider || !a.id) return;
    analyticsLoaded = true;
    var s = document.createElement('script');
    s.defer = true;
    if (a.provider === 'plausible') {
      s.src = 'https://plausible.io/js/script.js';
      s.setAttribute('data-domain', a.id);
    } else if (a.provider === 'cloudflare') {
      s.src = 'https://static.cloudflareinsights.com/beacon.min.js';
      s.setAttribute('data-cf-beacon', JSON.stringify({ token: a.id }));
    } else if (a.provider === 'goatcounter') {
      s.src = '//gc.zgo.at/count.js';
      s.setAttribute('data-goatcounter', 'https://' + a.id + '.goatcounter.com/count');
    } else if (a.provider === 'ga4') {
      s.async = true;
      s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(a.id);
      window.dataLayer = window.dataLayer || [];
      window.gtag = function () { window.dataLayer.push(arguments); };
      window.gtag('js', new Date());
      // Hash routes (#/tickets/12) are reported without ticket numbers or other personal details.
      window.gtag('config', a.id, { anonymize_ip: true, page_path: location.pathname });
    } else { return; }
    document.head.appendChild(s);
  }

  // ---------------------------------------------------------------- cookie banner
  function cookieBanner(force) {
    if (!force && store(CONSENT_KEY)) return;
    if (document.getElementById('cookie-banner')) return;
    var hasAnalytics = !!(S.analytics && S.analytics.provider && S.analytics.id);
    var b = document.createElement('section');
    b.id = 'cookie-banner';
    b.className = 'cookie-banner';
    b.setAttribute('role', 'region');
    b.setAttribute('aria-label', 'Cookie notice');
    b.innerHTML =
      '<div class="cb-text"><b>We use cookies</b>' +
      '<p>Essential cookies keep you logged in and protect your account. ' +
      (hasAnalytics ? 'With your permission we also use analytics cookies to see which pages are used, so we can improve the helpdesk. ' : 'We do not use advertising or tracking cookies. ') +
      '<a href="privacy.html#cookies">Read more</a></p></div>' +
      '<div class="cb-actions">' +
      (hasAnalytics
        ? '<button type="button" class="btn ghost" data-c="essential">Essential only</button><button type="button" class="btn primary" data-c="all">Accept all</button>'
        : '<button type="button" class="btn primary" data-c="essential">OK, got it</button>') +
      '</div>';
    document.body.appendChild(b);
    document.body.classList.add('has-cookie-banner');
    Array.prototype.forEach.call(b.querySelectorAll('[data-c]'), function (btn) {
      btn.addEventListener('click', function () {
        store(CONSENT_KEY, btn.getAttribute('data-c'));
        b.remove();
        document.body.classList.remove('has-cookie-banner');
        if (btn.getAttribute('data-c') === 'all') loadAnalytics();
      });
    });
  }
  window.openCookieSettings = function () { cookieBanner(true); };

  // ---------------------------------------------------------------- contact details
  function contactHtml(kind) {
    var rows = [];
    rows.push('<li><span class="k">Office</span><span>' + esc(C.office) + '<br>' + esc(S.org) + '</span></li>');
    if (C.street) rows.push('<li><span class="k">Street address</span><address>' + esc(C.street) + '</address></li>');
    if (C.postal) rows.push('<li><span class="k">Postal address</span><span>' + esc(C.postal) + '</span></li>');
    if (C.itPhone) rows.push('<li><span class="k">IT office</span><a href="' + tel(C.itPhone) + '">' + esc(C.itPhone) + '</a></li>');
    if (C.itEmail) rows.push('<li><span class="k">IT email</span><a href="mailto:' + esc(C.itEmail) + '">' + esc(C.itEmail) + '</a></li>');
    if (C.phone) rows.push('<li><span class="k">Switchboard</span><a href="' + tel(C.phone) + '">' + esc(C.phone) + '</a></li>');
    if (C.tollFree) rows.push('<li><span class="k">Toll-free</span><a href="' + tel(C.tollFree) + '">' + esc(C.tollFree) + '</a></li>');
    if (C.hours) rows.push('<li><span class="k">Hours</span><span>' + esc(C.hours) + '</span></li>');
    if (C.website && kind !== 'short') rows.push('<li><span class="k">Website</span><a href="' + esc(C.website) + '" rel="noopener">' + esc(C.website.replace(/^https?:\/\//, '')) + '</a></li>');
    return '<ul class="contact-list">' + rows.join('') + '</ul>';
  }
  function fillContacts() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-contact]'), function (el) {
      el.innerHTML = contactHtml(el.getAttribute('data-contact'));
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-site="org"]'), function (el) { el.textContent = S.org; });
    Array.prototype.forEach.call(document.querySelectorAll('[data-site="year"]'), function (el) { el.textContent = new Date().getFullYear(); });
  }

  // ---------------------------------------------------------------- legal links on the login/register pages
  function authFooter() {
    var box = document.querySelector('.auth-main');
    if (!box || box.querySelector('.legal-links')) return;
    var f = document.createElement('nav');
    f.className = 'legal-links';
    f.setAttribute('aria-label', 'Legal and help');
    f.innerHTML = '<a href="privacy.html#contact">Contact IT</a><a href="privacy.html">Privacy</a><a href="terms.html">Terms</a><button type="button" class="linklike" onclick="openCookieSettings()">Cookies</button>';
    box.appendChild(f);
    // On phones the blue side panel is hidden, so show the name of the system at the top.
    var auth = document.querySelector('.auth-box');
    if (auth && !document.querySelector('.auth-mobile-brand')) {
      var m = document.createElement('a');
      m.href = 'login.html';
      m.className = 'auth-mobile-brand';
      m.innerHTML = '<img src="favicon.svg" alt="" width="32" height="32"><span><b>' + esc(S.name) + '</b><small>' + esc(S.org) + '</small></span>';
      auth.parentNode.insertBefore(m, auth);
    }
  }

  // ---------------------------------------------------------------- loading bar for server requests
  var pending = 0, bar = null, hideT = null;
  function loadingBar(on) {
    if (!bar) {
      bar = document.createElement('div');
      bar.className = 'top-loading';
      bar.setAttribute('aria-hidden', 'true');
      document.body.appendChild(bar);
    }
    pending = Math.max(0, pending + (on ? 1 : -1));
    clearTimeout(hideT);
    if (pending > 0) { bar.classList.add('on'); document.documentElement.setAttribute('aria-busy', 'true'); }
    else hideT = setTimeout(function () { bar.classList.remove('on'); document.documentElement.removeAttribute('aria-busy'); }, 150);
  }
  window.addEventListener('hd:loading', function (e) { loadingBar(!!(e.detail && e.detail.on)); });

  function start() {
    fillContacts();
    authFooter();
    cookieBanner(false);
    if (store(CONSENT_KEY) === 'all') loadAnalytics();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
