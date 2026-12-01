// My profile: contact details, email preference and password change.
import { post, put } from '../api.js';
import { $, esc, icon, nice, avatar, fmtDateTime, toast, formData, busy, bindStrength, notice } from '../ui.js';

export async function render(view, ctx) {
  const me = ctx.me;
  const force = ctx.query.force || me.mustChangePassword;
  view.innerHTML = `
    <div class="page-head"><div><h1>My profile</h1><p>Your details and security settings.</p></div></div>
    ${force ? `<div class="form-error">${icon('lock', 'sm')}<span>You are using a temporary password. Please choose your own password to continue.</span></div>` : ''}
    <div class="grid g2">
      <div class="card card-pad ${force ? 'hidden' : ''}">
        <div class="row mb">${avatar(me.fullName)}<div><h2>${esc(me.fullName)}</h2><span class="subtle">${esc(nice(me.role))} · ${esc(me.department || 'No department')}</span></div></div>
        <dl class="kv mb"><dt>Email</dt><dd>${esc(me.email)}</dd><dt>Staff number</dt><dd class="mono">${esc(me.staffNumber)}</dd>
          <dt>Last login</dt><dd>${esc(fmtDateTime(me.lastLoginAt))}</dd></dl>
        <form id="pf" novalidate>
          <div class="grid g2"><div class="field"><label>Phone / extension</label><input class="input" name="phone" maxlength="30" value="${esc(me.phone || '')}"></div>
            <div class="field"><label>Office / location</label><input class="input" name="location" maxlength="120" value="${esc(me.location || '')}"></div></div>
          <label class="check"><input type="checkbox" name="emailNotifications" ${me.emailNotifications ? 'checked' : ''}> Email me when my tickets are updated</label>
          <div class="mt"><button class="btn primary" id="psave">${icon('check', 'sm')}Save details</button></div>
          <p class="subtle mt">To change your name, email or department, ask a supervisor.</p>
        </form>
      </div>
      <div class="card card-pad">
        <h2 class="mb">${icon('lock')} Change password</h2>
        <form id="cf" novalidate>
          <div class="form-error hidden" id="cerr"></div>
          <div class="field"><label>${force ? 'Temporary password' : 'Current password'}</label><input class="input" type="password" name="currentPassword" autocomplete="current-password"></div>
          <div class="field"><label>New password</label><input class="input" type="password" name="newPassword" id="np" autocomplete="new-password" maxlength="64"><div id="nps"></div></div>
          <div class="field"><label>Confirm new password</label><input class="input" type="password" name="confirm" autocomplete="new-password" maxlength="64"></div>
          <button class="btn primary" id="csave">${icon('key', 'sm')}Change password</button>
        </form>
        <p class="subtle mt">Never share your password. IT staff will never ask for it.</p>
      </div>
    </div>`;
  bindStrength($('#np', view), $('#nps', view));

  $('#pf', view).addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('#psave', view);
    busy(btn, true);
    try {
      await put('/api/auth/profile', formData(e.target));
      await ctx.reloadMe();
      toast('Profile saved');
    } catch (ex) { toast(ex.message, 'error'); } finally { busy(btn, false); }
  });
  $('#cf', view).addEventListener('submit', async (e) => {
    e.preventDefault();
    const d = formData(e.target);
    const err = $('#cerr', view);
    err.classList.add('hidden');
    if (d.newPassword !== d.confirm) {
      err.innerHTML = `${icon('alert', 'sm')}<span>The new passwords do not match.</span>`;
      return err.classList.remove('hidden');
    }
    const btn = $('#csave', view);
    busy(btn, true);
    try {
      await post('/api/auth/change-password', { currentPassword: d.currentPassword, newPassword: d.newPassword });
      e.target.reset();
      await notice({ type: 'success', iconName: 'shieldCheck', title: 'Password changed',
        message: force ? 'Your new password is saved. You can now use the IT Helpdesk.' : 'Your new password is saved. Use it the next time you log in.',
        actions: [{ text: force ? 'Go to my dashboard' : 'OK', kind: 'primary' }] });
      if (force) {
        await ctx.reloadMe();
        location.href = 'app.html';
      }
    } catch (ex) {
      err.innerHTML = `${icon('alert', 'sm')}<span>${esc(ex.message)}</span>`;
      err.classList.remove('hidden');
      notice({ type: 'error', iconName: 'key', title: 'Password not changed', message: ex.message });
    } finally { busy(btn, false); }
  });
}
