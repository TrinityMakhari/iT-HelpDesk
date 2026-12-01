// Login, registration, forgot-password and reset-password pages.
import { api, ensureCsrf, get, deviceInfo } from './api.js';
import { $, $$, esc, icon, busy, bindStrength, applyLogo, notice, errorNotice, validate, fieldError, looksLikeEmail } from './ui.js';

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

const firstName = (n) => String(n || '').trim().split(/\s+/)[0] || '';

/** Pop-up screens for each reason a login can fail. */
function loginFailed(ex) {
  const d = ex.data || {};
  const it = 'Contact the IT office if you need help.';
  switch (d.code) {
    case 'BAD_CREDENTIALS':
      return notice({ type: 'error', iconName: 'key', title: 'Incorrect email or password',
        message: d.attemptsLeft !== undefined && d.attemptsLeft <= 2
          ? `Check your details and try again. ${d.attemptsLeft} attempt${d.attemptsLeft === 1 ? '' : 's'} left before your account is locked for 15 minutes.`
          : 'Check your work email and password and try again. Passwords are case-sensitive.',
        actions: [{ text: 'Forgot password?', kind: 'ghost', href: 'forgot.html' }, { text: 'Try again', kind: 'primary' }] });
    case 'LOCKED':
      return notice({ type: 'locked', title: 'Account locked',
        message: 'There were too many failed login attempts, so your account is locked for 15 minutes to keep it safe.',
        detail: 'Wait 15 minutes, or ask IT to unlock it for you.', actions: [{ text: 'OK', kind: 'primary' }] });
    case 'PENDING':
      return notice({ type: 'pending', title: 'Waiting for approval',
        message: 'Your account has been created but the System Administrator still needs to review and approve it. You will be able to log in once it is approved.',
        actions: [{ text: 'OK', kind: 'primary' }] });
    case 'REJECTED':
      return notice({ type: 'blocked', iconName: 'userX', title: 'Registration not approved', message: ex.message.replace(/ Contact.*$/, ''), detail: it });
    case 'DEACTIVATED':
      return notice({ type: 'blocked', title: 'Account deactivated', message: 'Your account has been deactivated, so you cannot log in.', detail: it });
    case 'NOT_EMPLOYEE':
      return notice({ type: 'blocked', iconName: 'idcard', title: 'Not on the employee records', message: ex.message });
    default:
      return errorNotice(ex, 'Could not log you in');
  }
}

async function login() {
  $('#ic-mail').innerHTML = icon('mail');
  $('#ic-lock').innerHTML = icon('lock');
  const said = ['expired', 'timeout', 'logout', 'reset'].find((k) => params.get(k));
  if (said) history.replaceState(null, '', 'login.html' + (params.get('next') ? '?next=' + encodeURIComponent(params.get('next')) : ''));
  if (said === 'expired') notice({ type: 'warning', iconName: 'clock', title: 'Session expired', message: 'Your session has expired. Please log in again to continue.' });
  if (said === 'timeout') notice({ type: 'locked', iconName: 'shieldCheck', title: 'Logged out for your safety', message: 'You were logged out after 20 minutes without activity, so nobody can use your account on this computer.' });
  if (said === 'logout') notice({ type: 'logout', title: 'You have been logged out', message: 'Thank you for using the IT Helpdesk. See you next time.', autoClose: 3500 });
  if (said === 'reset') notice({ type: 'success', iconName: 'key', title: 'Password changed', message: 'Your new password is saved. You can log in with it now.' });

  // Already logged in? Go straight in.
  try {
    await api('/api/auth/me', { noRedirect: true });
    const nx = params.get('next');
    location.replace('app.html' + (nx && nx.startsWith('#/') ? nx : ''));
    return;
  } catch { /* not logged in */ }

  try {
    const outages = await get('/api/public/announcements');
    $('#outage').innerHTML = outages.map((a) => `<div class="form-error">${icon('alert', 'sm')}<span>${esc(a.message)}</span></div>`).join('');
  } catch { /* ignore */ }
  $('#form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = $('#email').value.trim(), password = $('#password').value;
    if (!validate($('#form'), [
      [$('#email'), (v) => !v ? 'Enter your work email address.' : !looksLikeEmail(v) ? 'This does not look like an email address, e.g. name@edu.limpopo.gov.za' : ''],
      [$('#password'), (v, el) => !el.value ? 'Enter your password.' : ''],
    ])) return;
    const btn = $('#submit');
    busy(btn, true);
    try {
      await ensureCsrf();
      const me = await api('/api/auth/login', { method: 'POST', body: { email, password, device: deviceInfo() }, noRedirect: true });
      const next = params.get('next');
      const target = me.mustChangePassword ? 'app.html#/profile?force=1' : 'app.html' + (next && next.startsWith('#/') ? next : '');
      if (me.mustChangePassword) {
        await notice({ type: 'info', iconName: 'key', title: 'Choose your own password',
          message: 'You logged in with a temporary password. For your security, set a new password before you continue.',
          actions: [{ text: 'Continue', kind: 'primary' }], dismissible: false });
      } else {
        await notice({ type: 'success', iconName: 'userCheck', title: `Welcome back${firstName(me.fullName) ? ', ' + firstName(me.fullName) : ''}!`,
          message: 'Login successful. Taking you to your dashboard…', autoClose: 1600, dismissible: false });
      }
      location.replace(target);
    } catch (ex) {
      busy(btn, false);
      $('#password').value = '';
      await loginFailed(ex);
      if (ex.data && ex.data.code === 'BAD_CREDENTIALS') fieldError($('#password'), 'Incorrect email or password. Passwords are case-sensitive.');
      $('#password').focus();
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
    if (!validate($('#verify'), [
      [$('#email'), (v) => !v ? 'Enter your work email address.' : !looksLikeEmail(v) ? 'This does not look like an email address.' : ''],
      [$('#staffNumber'), (v) => !v ? 'Enter your staff (Persal) number.' : ''],
    ])) return;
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
      errorNotice(ex, "We couldn't verify your details");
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
    if (!validate($('#form'), [
      [$('#password'), (v, el) => !el.value ? 'Choose a password.' : ''],
      [$('#confirm'), (v, el) => !el.value ? 'Type the same password again.' : el.value !== $('#password').value ? 'The two passwords do not match.' : ''],
    ])) return;
    const btn = $('#submit');
    busy(btn, true);
    try {
      await ensureCsrf();
      await api('/api/auth/register', {
        method: 'POST', noRedirect: true,
        body: { ...verified, phone: f.phone.trim(), location: f.location.trim(), password: f.password, requestedRole: f.requestedRole || 'EMPLOYEE' },
      });
      const nm = ($('#who b') && $('#who b').textContent.trim().split(/\s+/)[0]) || '';
      location.replace('thank-you.html?for=register' + (nm ? '&name=' + encodeURIComponent(nm) : ''));
      return;
    } catch (ex) {
      errorNotice(ex, 'Could not create your account');
    } finally {
      busy(btn, false);
    }
  });
}

async function forgot() {
  $('#form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = $('#email').value.trim();
    if (!validate($('#form'), [[$('#email'), (v) => !v ? 'Enter the work email address you use to log in.' : !looksLikeEmail(v) ? 'This does not look like an email address.' : '']])) return;
    const btn = $('#submit');
    busy(btn, true);
    try {
      await ensureCsrf();
      await api('/api/auth/forgot', { method: 'POST', body: { email }, noRedirect: true });
      location.replace('thank-you.html?for=forgot');
      return;
    } catch (ex) {
      errorNotice(ex, 'Could not send your request');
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
    if (!validate($('#form'), [
      [$('#password'), (v, el) => !el.value ? 'Choose a new password.' : ''],
      [$('#confirm'), (v, el) => el.value !== $('#password').value ? 'The two passwords do not match.' : ''],
    ])) return;
    const btn = $('#submit');
    busy(btn, true);
    try {
      await ensureCsrf();
      await api('/api/auth/reset', { method: 'POST', body: { token, password }, noRedirect: true });
      location.replace('login.html?reset=1');
    } catch (ex) {
      errorNotice(ex, 'Could not change your password');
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
