// Small wrapper around fetch(): sends the CSRF token, handles JSON and session expiry.

function csrfToken() {
  try {
    const m = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]+)/);
    return m ? decodeURIComponent(m[1]) : '';
  } catch (e) { return ''; }
}

export class ApiError extends Error {
  constructor(message, status, data) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

export async function api(path, { method = 'GET', body, form, raw = false, noRedirect = false } = {}) {
  const opts = { method, headers: { Accept: 'application/json' }, credentials: 'same-origin' };
  if (method !== 'GET') opts.headers['X-XSRF-TOKEN'] = csrfToken();
  if (form) {
    opts.body = form;
  } else if (body !== undefined) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  let res;
  const loading = (on) => { try { window.dispatchEvent(new CustomEvent('hd:loading', { detail: { on } })); } catch (e) { /* ignore */ } };
  loading(true);
  try {
    res = await fetch(path, opts);
  } catch (e) {
    throw new ApiError('Cannot reach the server. Check your network connection.', 0, null);
  } finally {
    loading(false);
  }
  if (res.status === 401 && !noRedirect) {
    location.href = 'login.html?expired=1&next=' + encodeURIComponent(location.hash || '');
    throw new ApiError('Session expired', 401, null);
  }
  if (raw) return res;
  let data = null;
  if (res.status !== 204) {
    const text = await res.text();
    try { data = text ? JSON.parse(text) : null; } catch { data = null; }
  }
  if (!res.ok) {
    if (res.status === 403 && data && data.mustChangePassword && !noRedirect) {
      location.hash = '#/profile?force=1';
    }
    throw new ApiError((data && data.message) || 'Something went wrong (' + res.status + ').', res.status, data);
  }
  return data;
}

export const get = (p) => api(p);
export const post = (p, body) => api(p, { method: 'POST', body: body === undefined ? {} : body });
export const put = (p, body) => api(p, { method: 'PUT', body });
export const del = (p) => api(p, { method: 'DELETE' });

/** Make sure the CSRF cookie exists (used by login/register pages). */
export async function ensureCsrf() {
  if (!csrfToken()) await fetch('/api/auth/csrf', { credentials: 'same-origin' });
}

export function qs(params) {
  const s = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') s.set(k, v);
  });
  const out = s.toString();
  return out ? '?' + out : '';
}

/** This browser's device ID (random, kept in browser storage) so the administrator can see which computer signed in. */
export function deviceInfo() {
  let id = null;
  try {
    id = localStorage.getItem('hd-device-id');
    if (!id) {
      const a = new Uint8Array(12); crypto.getRandomValues(a);
      id = 'dev-' + Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
      localStorage.setItem('hd-device-id', id);
    }
  } catch (e) { id = null; }
  return { id, screen: `${screen.width}x${screen.height}` };
}
