// Login, registration, forgot-password and reset-password pages.
import { api, ensureCsrf, get } from './api.js';
import { $, $$, esc, icon, busy, bindStrength, applyLogo } from './ui.js';

const page = document.body.dataset.page;
const params = new URLSearchParams(location.search);

function sidePanel() {
  $('#side').innerHTML = `
    <div class="brand"><div class="brand-logo">${icon('headset')}</div><div><b>DoE IT Helpdesk</b><small>Department of Education</small></div></div>
    <div>
      <h1>Report IT problems in seconds. Track every fix.</h1>
      <p>No more phone calls and lost messages. Every request gets a ticket number, a response target and a technician.</p>
      <div class="auth-points">
        <div><span class="ic">${icon('ticket')}</span><span>Submit and track tickets from any office computer</span></div>
        <div><span class="ic">${icon('clock')}</span><span>Response-time targets so urgent problems come first</span></div>
        <div><span class="ic">${icon('shield')}</span><span>Secure login, encrypted connection and full audit trail</span></div>
      </div>
    </div>
    <small>© ${new Date().getFullYear()} Department of Education · IT Services</small>`;
  applyLogo($('#side'));
}

function show(kind, text) {
  $('#msg').innerHTML = text
    ? `<div class="${kind === 'ok' ? 'form-ok' : 'form-error'}">${icon(kind === 'ok' ? 'checkCircle' : 'alert', 'sm')}<span>${esc(text)}</span></div>`
    : '';
}

function bindReveal() {
  const btn = $('#reveal');
  if (!btn) return;
  btn.addEventListener('click', () => {
    const p = $('#password');
    p.type = p.type === 'password' ? 'text' : 'password';
    btn.textContent = p.type === 'password' ? 'Show' : 'Hide';
  });
}

async function login() {
  $('#ic-mail').innerHTML = icon('mail');
  $('#ic-lock').innerHTML = icon('lock');
  bindReveal();
  if (params.get('expired')) show('err', 'Your session has expired. Please log in again.');
  if (params.get('timeout')) show('err', 'You were logged out after 20 minutes of inactivity to keep your account safe.');
  if (params.get('logout')) show('ok', 'You have been logged out.');
  if (params.get('reset')) show('ok', 'Password changed. You can now log in.');

  // Already logged in? Go straight in.
  try {
    await api('/api/auth/me', { noRedirect: true });
    location.replace('app.html');
    return;
  } catch { /* not logged in */ }

  try {
    const outages = await get('/api/public/announcements');
    $('#outage').innerHTML = outages.map((a) => `<div class="form-error">${icon('alert', 'sm')}<span>${esc(a.message)}</span></div>`).join('');
  } catch { /* ignore */ }
  $('#form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = $('#email').value.trim(), password = $('#password').value;
    if (!email || !password) return show('err', 'Enter your email and password.');
    const btn = $('#submit');
    busy(btn, true);
    try {
      await ensureCsrf();
      const me = await api('/api/auth/login', { method: 'POST', body: { email, password }, noRedirect: true });
      const next = params.get('next');
      location.replace(me.mustChangePassword ? 'app.html#/profile?force=1'
        : 'app.html' + (next && next.startsWith('#/') ? next : ''));
    } catch (ex) {
      show('err', ex.message);
      $('#password').value = '';
      $('#password').focus();
      busy(btn, false);
    }
  });
}

async function register() {
  bindStrength($('#password'), $('#strength'));
  try {
    const info = await get('/api/public/info');
    if (info.emailDomains) $('#domain-hint').textContent = `Use your work email (@${info.emailDomains.split(',').join(' or @')}). Personal emails are not accepted.`;
    if (info.emailDomains) $('#email').placeholder = `firstname@${info.emailDomains.split(',')[0]}`;
  } catch { /* ignore */ }
  let verified = null;
  const step = (n) => $$('#steps li').forEach((li, i) => li.classList.toggle('on', i < n));

  // Step 1: check work email + staff number against the employee records
  $('#verify').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = $('#email').value.trim(), staffNumber = $('#staffNumber').value.trim();
    if (!email || !staffNumber) return show('err', 'Enter your work email and staff number.');
    const btn = $('#verify-btn');
    busy(btn, true);
    try {
      await ensureCsrf();
      const r = await api('/api/auth/verify-employee', { method: 'POST', body: { email, staffNumber }, noRedirect: true });
      verified = { email, staffNumber };
      show('', '');
      $('#who').innerHTML = `${icon('checkCircle')}<div><b>${esc(r.fullName)}</b><span>${esc([r.jobTitle, r.department].filter(Boolean).join(' · '))}</span><span class="mono">${esc(email)}</span></div>`;
      $('#phone').value = r.phone || '';
      $('#location').value = r.location || '';
      $('#verify').classList.add('hidden');
      $('#form').classList.remove('hidden');
      step(2);
      $('#password').focus();
    } catch (ex) {
      show('err', ex.message);
    } finally {
      busy(btn, false);
    }
  });
  $('#back').addEventListener('click', () => {
    $('#form').classList.add('hidden');
    $('#verify').classList.remove('hidden');
    step(1);
  });

  // Step 2: set password and create the account
  $('#form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData($('#form')).entries());
    if (!f.password) return show('err', 'Choose a password.');
    if (f.password !== f.confirm) return show('err', 'The two passwords do not match.');
    const btn = $('#submit');
    busy(btn, true);
    try {
      await ensureCsrf();
      const res = await api('/api/auth/register', {
        method: 'POST', noRedirect: true,
        body: { ...verified, phone: f.phone.trim(), location: f.location.trim(), password: f.password },
      });
      $('#form').classList.add('hidden');
      $('#steps').classList.add('hidden');
      show('ok', res.message);
    } catch (ex) {
      show('err', ex.message);
    } finally {
      busy(btn, false);
    }
  });
}

async function forgot() {
  $('#form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = $('#email').value.trim();
    if (!email) return show('err', 'Enter your email address.');
    const btn = $('#submit');
    busy(btn, true);
    try {
      await ensureCsrf();
      const res = await api('/api/auth/forgot', { method: 'POST', body: { email }, noRedirect: true });
      $('#form').classList.add('hidden');
      show('ok', res.message);
    } catch (ex) {
      show('err', ex.message);
    } finally {
      busy(btn, false);
    }
  });
}

async function reset() {
  const token = params.get('token');
  // Remove the token from the address bar and browser history.
  history.replaceState(null, '', 'reset.html');
  if (!token) {
    show('err', 'This reset link is incomplete. Request a new one from the Forgot password page.');
    $('#form').classList.add('hidden');
    return;
  }
  bindStrength($('#password'), $('#strength'));
  $('#form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const password = $('#password').value;
    if (password !== $('#confirm').value) return show('err', 'The two passwords do not match.');
    const btn = $('#submit');
    busy(btn, true);
    try {
      await ensureCsrf();
      await api('/api/auth/reset', { method: 'POST', body: { token, password }, noRedirect: true });
      location.replace('login.html?reset=1');
    } catch (ex) {
      show('err', ex.message);
      busy(btn, false);
    }
  });
}

sidePanel();
// Buttons start disabled in the HTML, so nothing can be sent before this script is ready
// (otherwise the browser could put the email and password in the address bar).
document.querySelectorAll('form').forEach((f) => f.addEventListener('submit', (e) => e.preventDefault()));
Promise.resolve(({ login, register, forgot, reset })[page]?.()).finally(() => {
  document.querySelectorAll('button[type=submit][disabled]').forEach((b) => { if (!b.querySelector('.spin')) b.disabled = false; });
});
