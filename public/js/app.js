// Application shell: navigation, router, notifications, search, idle logout.
import { api, get, post, deviceInfo } from './api.js';
import { $, $$, esc, icon, avatar, nice, ago, toast, modal, applyLogo, notice } from './ui.js';
import * as dashboard from './pages/dashboard.js';
import * as tickets from './pages/tickets.js';
import * as kb from './pages/kb.js';
import * as assets from './pages/assets.js';
import * as manage from './pages/manage.js';
import * as reports from './pages/reports.js';
import * as profile from './pages/profile.js';
import * as oversight from './pages/oversight.js';
import * as devices from './pages/devices.js';

const ctx = { me: null, meta: null };
const IDLE_WARN = 18 * 60 * 1000, IDLE_LOGOUT = 20 * 60 * 1000;
let lastActivity = Date.now(), warned = null, current = null, refreshing = false, navId = 0;
// Screens that update themselves every 30 seconds (live data).
const LIVE = ['/dashboard', '/tickets', '/tickets/:id', '/workload', '/users', '/directory', '/audit', '/oversight', '/devices'];

const isIT = () => ctx.me.role !== 'EMPLOYEE';
const isMgr = () => ['SUPERVISOR', 'ADMIN'].includes(ctx.me.role);
const isAdmin = () => ctx.me.role === 'ADMIN';

// ------------------------------------------------------------------ page titles (browser tab)
const TITLES = {
  '/dashboard': 'Dashboard', '/tickets/new': 'Report a problem', '/tickets/:id': 'Ticket', '/tickets': 'Tickets',
  '/kb/new': 'New help article', '/kb/:id/edit': 'Edit help article', '/kb/:id': 'Help article', '/kb': 'Help articles',
  '/assets/:id': 'Asset', '/assets': 'Assets', '/users': 'Users', '/directory': 'Employee records', '/workload': 'Technician workload',
  '/reports': 'Reports', '/announcements': 'Announcements', '/canned': 'Reply templates', '/audit': 'Audit log',
  '/settings': 'Settings', '/profile': 'My profile', '/oversight': 'Supervision overview', '/devices': 'Sign-in log',
};
let pageTitle = 'Dashboard';
let unreadCount = 0;
function setTitle() { document.title = (unreadCount ? `(${unreadCount}) ` : '') + pageTitle + ' · DoE IT Helpdesk'; }

// ------------------------------------------------------------------ routes
const routes = [
  ['/dashboard', dashboard.render],
  ['/tickets/new', tickets.renderNew],
  ['/tickets/:id', tickets.renderDetail],
  ['/tickets', tickets.renderList],
  ['/kb/new', kb.renderEdit, isIT],
  ['/kb/:id/edit', kb.renderEdit, isIT],
  ['/kb/:id', kb.renderArticle],
  ['/kb', kb.renderList],
  ['/assets/:id', assets.renderDetail, isIT],
  ['/assets', assets.renderList, isIT],
  ['/users', manage.renderUsers, isAdmin],
  ['/directory', manage.renderDirectory, isAdmin],
  ['/oversight', oversight.render, isMgr],
  ['/devices', devices.render, isAdmin],
  ['/workload', reports.renderWorkload, isMgr],
  ['/reports', reports.renderReports, isMgr],
  ['/announcements', manage.renderAnnouncements, isAdmin],
  ['/canned', manage.renderCanned, isIT],
  ['/audit', manage.renderAudit, isAdmin],
  ['/settings', manage.renderSettings, isAdmin],
  ['/profile', profile.render],
];

function match(path) {
  for (const [pattern, fn, guard] of routes) {
    const names = [];
    const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, n) => { names.push(n); return '([^/]+)'; }) + '$');
    const m = path.match(re);
    if (m) {
      const params = {};
      names.forEach((n, i) => { params[n] = decodeURIComponent(m[i + 1]); });
      return { fn, guard, params, pattern };
    }
  }
  return null;
}

export function navigate(hash) {
  if (location.hash === hash) route();
  else location.hash = hash;
}
ctx.navigate = navigate;

async function route() {
  const raw = location.hash.replace(/^#/, '') || '/dashboard';
  const [path, q] = raw.split('?');
  const query = Object.fromEntries(new URLSearchParams(q || ''));
  if (ctx.me.mustChangePassword && path !== '/profile') {
    location.hash = '#/profile?force=1';
    return;
  }
  const r = match(path);
  const view = $('#view');
  document.body.classList.remove('nav-open');
  $$('#sidebar .nav a').forEach((a) => {
    const href = a.getAttribute('href').slice(1);
    a.classList.toggle('active', path === href || (href !== '/dashboard' && path.startsWith(href + '/') && !(href === '/tickets' && path === '/tickets/new')));
  });
  if (!r || (r.guard && !r.guard())) {
    view.innerHTML = `<div class="card card-pad">${'<div class="empty"><div class="ic">' + icon('lock', 'lg') + '</div><h3>Page not available</h3><p>The page does not exist or you do not have access to it.</p><a class="btn primary" href="#/dashboard">Go to dashboard</a></div>'}</div>`;
    return;
  }
  current = { r, query, path };
  pageTitle = TITLES[r.pattern] || 'IT Helpdesk';
  setTitle();
  navId++;
  view.innerHTML = '<div class="card card-pad"><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div></div>';
  try {
    await r.fn(view, { ...ctx, params: r.params, query, isIT: isIT(), isMgr: isMgr(), isAdmin: isAdmin() });
    view.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  } catch (ex) {
    if (ex.status === 401) return;
    view.innerHTML = `<div class="card card-pad"><div class="empty"><div class="ic">${icon('alert', 'lg')}</div><h3>Could not load this page</h3><p>${esc(ex.message)}</p><button class="btn" id="retry">${icon('refresh')}Try again</button></div></div>`;
    $('#retry')?.addEventListener('click', route);
  }
}

// ------------------------------------------------------------------ shell
function renderSidebar(pendingUsers = 0) {
  const me = ctx.me;
  const link = (href, ic, label, extra = '') => `<a href="#${href}">${icon(ic)}<span>${label}</span>${extra}</a>`;
  let html = `<div class="brand"><div class="brand-logo">${icon('headset')}</div><div><b>IT Helpdesk</b><small>Department of Education</small></div></div>
    <nav class="nav"><div class="nav-group">
      ${link('/dashboard', 'home', 'Dashboard')}
      ${link('/tickets/new', 'plus', 'Report a problem')}
      ${link('/tickets', 'ticket', isIT() ? 'Tickets' : 'My tickets')}
      ${link('/kb', 'book', 'Help articles')}
    </div>`;
  if (isIT()) {
    html += `<div class="nav-group"><div class="nav-title">IT tools</div>
      ${link('/assets', 'box', 'Assets')}
      ${link('/canned', 'message', 'Reply templates')}</div>`;
  }
  if (isMgr()) {
    html += `<div class="nav-group"><div class="nav-title">Supervision</div>
      ${link('/oversight', 'eye', 'Overview')}
      ${link('/workload', 'gauge', 'Technician workload')}
      ${link('/reports', 'chart', 'Reports')}</div>`;
  }
  if (isAdmin()) {
    html += `<div class="nav-group"><div class="nav-title">Administration</div>
      ${link('/users', 'users', 'Users', pendingUsers ? `<span class="count">${pendingUsers}</span>` : '')}
      ${link('/directory', 'idcard', 'Employee records')}
      ${link('/devices', 'monitor', 'Sign-in log')}
      ${link('/announcements', 'megaphone', 'Announcements')}
      ${link('/audit', 'shield', 'Audit log')}
      ${link('/settings', 'settings', 'Settings')}</div>`;
  }
  html += `<div class="nav-group"><div class="nav-title">Account</div>${link('/profile', 'user', 'My profile')}</div></nav>
    <div class="sidebar-foot">Signed in as ${esc(nice(me.role))}<br>Session ends after 20 min idle</div>`;
  $('#sidebar').innerHTML = html;
  applyLogo($('#sidebar'));
}

function renderTopbar() {
  const me = ctx.me;
  const dark = document.documentElement.getAttribute('data-theme') === 'dark';
  $('#topbar').innerHTML = `
    <button class="icon-btn menu-toggle" id="menu" aria-label="Open menu">${icon('menu')}</button>
    <form class="search" id="search" role="search">
      ${icon('search', 'sm')}<input id="q" placeholder="${isIT() ? 'Search tickets, names, asset tags or DOE-2026-00012' : 'Search your tickets or type a ticket number'}" aria-label="Search">
      <kbd>/</kbd>
    </form>
    <div class="grow"></div>
    <button class="icon-btn" id="refresh" title="Refresh this page (F5 keeps you here)" aria-label="Refresh">${icon('refresh')}</button>
    <a class="btn primary sm" href="#/tickets/new">${icon('plus', 'sm')}<span>New ticket</span></a>
    <button class="icon-btn" id="theme" title="Switch light/dark mode" aria-label="Switch theme">${icon(dark ? 'sun' : 'moon')}</button>
    <div class="relative">
      <button class="icon-btn" id="bell" aria-label="Notifications">${icon('bell')}<span class="dot hidden" id="bell-count"></span></button>
      <div class="dropdown notif-panel hidden" id="notif-panel"></div>
    </div>
    <div class="relative">
      <div class="user-chip" id="user" tabindex="0" role="button" aria-label="Account menu">${avatar(me.fullName)}
        <div class="who"><b>${esc(me.fullName)}</b><small>${esc(nice(me.role))}</small></div></div>
      <div class="dropdown hidden" id="user-menu">
        <a href="#/profile">${icon('user')}My profile</a>
        <button class="dd-item" id="logout">${icon('logout')}Log out</button>
      </div>
    </div>`;

  $('#menu').addEventListener('click', () => document.body.classList.toggle('nav-open'));
  $('#refresh').addEventListener('click', () => refreshPage());
  $('#theme').addEventListener('click', () => {
    const d = document.documentElement.getAttribute('data-theme') === 'dark';
    if (d) document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme', 'dark');
    try { localStorage.setItem('theme', d ? 'light' : 'dark'); } catch { /* ignore */ }
    $('#theme').innerHTML = icon(d ? 'moon' : 'sun');
  });
  $('#search').addEventListener('submit', async (e) => {
    e.preventDefault();
    const q = $('#q').value.trim();
    if (!q) return;
    if (/^DOE-\d{4}-\d+$/i.test(q)) {
      try {
        const r = await get('/api/meta/find-ticket?number=' + encodeURIComponent(q));
        navigate('#/tickets/' + r.id);
        $('#q').value = '';
        return;
      } catch (ex) { toast(ex.message, 'error'); return; }
    }
    navigate('#/tickets?q=' + encodeURIComponent(q) + (isIT() ? '&scope=all' : ''));
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) {
      e.preventDefault();
      $('#q').focus();
    }
  });

  const toggle = (btn, panel) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const open = panel.classList.contains('hidden');
      $$('.dropdown').forEach((d) => d.classList.add('hidden'));
      if (open) panel.classList.remove('hidden');
    });
  };
  toggle($('#user'), $('#user-menu'));
  toggle($('#bell'), $('#notif-panel'));
  $('#bell').addEventListener('click', loadNotifications);
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.dropdown')) $$('.dropdown').forEach((d) => d.classList.add('hidden'));
  });
  $('#logout').addEventListener('click', confirmLogout);
}

/** Reload the data on the current screen (and the menu counters) without leaving it. */
export async function refreshPage() {
  const b = $('#refresh');
  if (b) { b.classList.add('spinning'); b.disabled = true; }
  try {
    await route();
    await refreshCounts();
    toast('Page refreshed');
  } finally { if (b) { b.classList.remove('spinning'); b.disabled = false; } }
}
ctx.refresh = refreshPage;

async function confirmLogout() {
  const go = await notice({ type: 'question', title: 'Do you want to log out?',
    message: 'You will need your work email and password to log in again.',
    actions: [{ text: 'Yes', kind: 'primary', value: true }, { text: 'No', value: false, cancel: true }] });
  if (go) logout();
}

async function logout(reason) {
  notice({ type: 'info', iconName: 'logout', title: 'Logging you out…', message: 'Closing your session securely.', actions: [], dismissible: false });
  try { await api('/api/auth/logout', { method: 'POST', body: { device: deviceInfo() }, noRedirect: true }); } catch { /* ignore */ }
  location.replace('login.html?' + (reason === 'timeout' ? 'timeout=1' : 'logout=1'));
}

// ------------------------------------------------------------------ notifications
async function loadNotifications() {
  const panel = $('#notif-panel');
  try {
    const data = await get('/api/notifications');
    updateBell(data.unread);
    panel.innerHTML = `<div class="card-head"><h3>Notifications</h3>${data.unread ? '<button class="btn ghost sm" id="read-all">Mark all read</button>' : ''}</div>
      <div class="notif-list">${data.items.length ? data.items.map((n) => `
        <div class="notif ${n.read ? 'read' : 'unread'}" data-id="${n.id}" data-link="${esc(n.link || '')}">
          <span class="dotu"></span><div class="grow"><b>${esc(n.title)}</b><p>${esc(n.message)}</p><span class="subtle">${esc(ago(n.createdAt))}</span></div></div>`).join('')
        : '<div class="empty"><div class="ic">' + icon('bell', 'lg') + '</div><h3>All caught up</h3><p>No notifications yet.</p></div>'}</div>`;
    $('#read-all')?.addEventListener('click', async (e) => {
      e.stopPropagation();
      await post('/api/notifications/read-all');
      loadNotifications();
    });
    $$('.notif', panel).forEach((el) => el.addEventListener('click', async () => {
      panel.classList.add('hidden');
      if (el.classList.contains('unread')) post(`/api/notifications/${el.dataset.id}/read`).then(refreshCounts).catch(() => {});
      const link = el.dataset.link;
      if (link && link.startsWith('#/')) navigate(link.replace(/&#x2F;|&#47;/g, '/'));
    }));
  } catch { /* ignore */ }
}

function updateBell(n) {
  const dot = $('#bell-count');
  if (!dot) return;
  dot.textContent = n > 99 ? '99+' : n;
  dot.classList.toggle('hidden', !n);
  unreadCount = n;
  setTitle();
}

async function pendingCount() {
  if (!isAdmin()) return 0;
  try { return (await get('/api/users?status=PENDING')).length; } catch { return 0; }
}
export async function refreshCounts() {
  try {
    const data = await get('/api/notifications');
    updateBell(data.unread);
  } catch { /* ignore */ }
  if (isAdmin()) {
    const n = await pendingCount();
    const a = document.querySelector('#sidebar a[href="#/users"]');
    if (a) { let c = a.querySelector('.count'); if (n && !c) { c = document.createElement('span'); c.className = 'count'; a.appendChild(c); } if (c) { if (n) c.textContent = n; else c.remove(); } }
  }
}
ctx.refreshCounts = refreshCounts;

async function loadBanners() {
  try {
    const list = await get('/api/announcements/active');
    $('#banners').innerHTML = list.map((a) => `<div class="banner ${esc(a.severity)}">${icon(a.severity === 'INFO' ? 'info' : 'alert')}<span>${esc(a.message)}</span></div>`).join('');
  } catch { /* ignore */ }
}
ctx.loadBanners = loadBanners;

// ------------------------------------------------------------------ live updates
/**
 * Re-draws the current screen quietly with fresh data from the server, so everyone sees new
 * tickets, status changes and replies without pressing refresh. It never interrupts the user:
 * it skips while a form field is focused, a dialog or menu is open, a reply is being typed,
 * the browser tab is hidden, or the user has been idle (so idle sessions still time out).
 */
async function liveRefresh() {
  if (!current || refreshing || !LIVE.includes(current.r.pattern)) return;
  if (document.visibilityState !== 'visible' || Date.now() - lastActivity > 2 * 60 * 1000) return;
  if ($('.modal-back') || $$('.dropdown:not(.hidden)').length) return;
  const el = document.activeElement;
  if (el && ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)) return;
  if ($$('#view textarea').some((t) => t.value.trim())) return; // unsent reply or note
  const y = window.scrollY, nav = navId;
  refreshing = true;
  try {
    // Page functions fetch first and only then replace the screen in one step, so there is no flicker.
    await current.r.fn($('#view'), { ...ctx, params: current.r.params, query: current.query, isIT: isIT(), isMgr: isMgr(), isAdmin: isAdmin() });
    if (nav !== navId) route(); // user moved to another page meanwhile - draw that page again
    else window.scrollTo(0, y);
  } catch { /* keep the old screen if the refresh fails */ } finally {
    refreshing = false;
  }
}

// ------------------------------------------------------------------ idle timeout
function trackActivity() {
  const bump = () => { lastActivity = Date.now(); };
  ['mousemove', 'keydown', 'click', 'scroll', 'touchstart'].forEach((ev) => window.addEventListener(ev, bump, { passive: true }));
  setInterval(() => {
    const idle = Date.now() - lastActivity;
    if (idle >= IDLE_LOGOUT) return logout('timeout');
    if (idle >= IDLE_WARN && !warned) {
      warned = modal({
        title: 'Are you still there?',
        body: `<p class="muted">For your security you will be logged out in about 2 minutes because there has been no activity.</p>`,
        submitText: 'Stay logged in', cancelText: 'Log out now',
        onSubmit: async (f, close) => { await get('/api/auth/me'); lastActivity = Date.now(); close(); },
      });
      $$('[data-close]', warned.form).forEach((b) => b.addEventListener('click', () => {
        if (Date.now() - lastActivity >= IDLE_WARN) logout();
      }));
      const obs = new MutationObserver(() => { if (!document.body.contains(warned.form)) { obs.disconnect(); warned = null; } });
      obs.observe(document.body, { childList: true });
    }
  }, 15000);
  // Poll notifications only while the user is active (polling must not keep an idle session alive).
  setInterval(() => { if (Date.now() - lastActivity < 2 * 60 * 1000) refreshCounts(); }, 30000);
  setInterval(liveRefresh, 30000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { refreshCounts(); liveRefresh(); } });
}

// ------------------------------------------------------------------ start
async function start() {
  try {
    ctx.me = await get('/api/auth/me');
  } catch {
    return;
  }
  try {
    ctx.meta = await get('/api/meta');
  } catch {
    ctx.meta = { categories: [], departments: [], priorities: [], statuses: [], sla: [], technicians: [] };
  }
  ctx.reloadMe = async () => { ctx.me = await get('/api/auth/me'); renderTopbar(); renderSidebar(await pendingCount()); };
  renderSidebar(await pendingCount());
  renderTopbar();
  loadBanners();
  refreshCounts();
  trackActivity();
  window.addEventListener('hashchange', route);
  route();
}

start();
