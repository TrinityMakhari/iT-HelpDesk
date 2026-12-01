// System Administrator pages: users, employee records, announcements, reply templates, audit log, settings.
import { api, get, post, put, del, qs } from '../api.js';
import {
  $, $$, esc, icon, nice, fmtDateTime, ago, avatar, userStatusPill, toast, modal, emptyState, debounce, formData,
  confirmBox, bindStrength, minutesLabel, priorityPill, applyLogo, notice,
} from '../ui.js';

// =====================================================================================  USERS
export async function renderUsers(view, ctx) {
  const q = ctx.query;
  const list = await get('/api/users' + qs({ status: q.status, role: q.role, q: q.q }));
  const pending = q.status === 'PENDING' ? list.length : list.filter((u) => u.status === 'PENDING').length;
  const roles = ctx.isAdmin ? ['EMPLOYEE', 'TECHNICIAN', 'SUPERVISOR', 'ADMIN'] : ['EMPLOYEE', 'TECHNICIAN', 'SUPERVISOR'];
  const go = (c) => ctx.navigate('#/users' + qs({ ...q, ...c }));

  view.innerHTML = `
    <div class="page-head"><div><h1>Users</h1><p>Review new accounts, give each person the right access, and reset passwords. Accounts are deactivated, never deleted, so history is kept.</p></div>
      <div class="row"><button class="btn" id="import">${icon('upload', 'sm')}Import CSV</button><button class="btn primary" id="add">${icon('plus')}Add user</button></div></div>
    <div class="tabs">${[['', 'All'], ['PENDING', 'Waiting for approval'], ['ACTIVE', 'Active'], ['DEACTIVATED', 'Deactivated'], ['REJECTED', 'Rejected']].map(([s, l]) =>
      `<button class="tab ${String(q.status || '') === s ? 'active' : ''}" data-st="${s}">${l}${s === 'PENDING' && pending && !q.status ? ` <span class="n">${pending}</span>` : ''}</button>`).join('')}</div>
    <div class="card">
      <div class="card-body filters">
        <div class="input-icon grow search-input">${icon('search')}<input class="input" id="uq" value="${esc(q.q || '')}" placeholder="Search name, email or staff number"></div>
        <select class="input" id="role"><option value="">Any role</option>${['EMPLOYEE', 'TECHNICIAN', 'SUPERVISOR', 'ADMIN'].map((r) => `<option value="${r}" ${q.role === r ? 'selected' : ''}>${nice(r)}</option>`).join('')}</select>
      </div>
      ${list.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>User</th><th>Department</th><th>Role</th><th>Status</th><th>Last login</th><th class="right">Actions</th></tr></thead>
        <tbody>${list.map((u) => `<tr>
          <td><div class="row">${avatar(u.fullName)}<div><b>${esc(u.fullName)}</b><div class="t-sub">${esc(u.email)} · <span class="mono">${esc(u.staffNumber)}</span></div></div></div></td>
          <td>${esc(u.department || 'N/A')}<div class="t-sub">${esc(u.location || '')}</div></td>
          <td>${u.status === 'PENDING' ? `<span class="tag warn">Asked for ${esc(nice(u.requestedRole || 'EMPLOYEE'))}</span>` : `<span class="tag">${esc(nice(u.role))}</span>`}</td>
          <td>${userStatusPill(u.status)} ${u.locked ? `<span class="pill p-CRITICAL">${icon('lock', 'sm')}Locked</span>` : ''}${u.mustChangePassword ? '<div class="t-sub">Temporary password</div>' : ''}</td>
          <td class="nowrap subtle">${u.lastLoginAt ? esc(ago(u.lastLoginAt)) : 'Never'}</td>
          <td class="right nowrap">${u.role === 'ADMIN' && !ctx.isAdmin ? '<span class="subtle">Admin only</span>' : u.status === 'PENDING'
            ? `<button class="btn success sm" data-review="${u.id}">${icon('userCheck', 'sm')}Review</button> <button class="btn ghost sm" data-act="reject" data-id="${u.id}">Reject</button>`
            : `${u.locked ? `<button class="btn soft sm" data-act="unlock" data-id="${u.id}">${icon('unlock', 'sm')}Unlock</button> ` : ''}
               <button class="btn sm" data-edit="${u.id}">${icon('edit', 'sm')}</button>
               <button class="btn sm" data-pw="${u.id}" title="Reset password">${icon('key', 'sm')}<span class="hide-sm">Reset password</span></button>
               ${u.id === ctx.me.id ? '' : u.status === 'ACTIVE' ? `<button class="btn ghost sm" data-act="deactivate" data-id="${u.id}">Deactivate</button>` : `<button class="btn soft sm" data-act="activate" data-id="${u.id}">Activate</button>`}`}
          </td></tr>`).join('')}</tbody></table></div>`
        : emptyState('users', 'No users found', q.status === 'PENDING' ? 'No registrations are waiting for approval.' : 'Try another search.')}
    </div>`;

  $$('[data-st]', view).forEach((b) => b.addEventListener('click', () => go({ status: b.dataset.st })));
  $('#uq', view).addEventListener('input', debounce((e) => go({ q: e.target.value.trim() }), 500));
  $('#role', view).addEventListener('change', (e) => go({ role: e.target.value }));
  $$('[data-act]', view).forEach((b) => b.addEventListener('click', async () => {
    const act = b.dataset.act;
    if (['deactivate', 'reject'].includes(act)) {
      const ok = await confirmBox(act === 'reject' ? 'Reject registration?' : 'Deactivate user?',
        act === 'reject' ? 'The person will not be able to log in.' : 'The user is logged out immediately and cannot log in. Their tickets and history are kept.',
        { danger: true, okText: nice(act) });
      if (!ok) return;
    }
    try {
      await post(`/api/users/${b.dataset.id}/${act}`);
      toast(`User ${act === 'unlock' ? 'unlocked' : act + 'd'}`);
      renderUsers(view, ctx);
    } catch (ex) { toast(ex.message, 'error'); }
  }));

  // Review a new registration: check the details, choose the access level, then approve or reject.
  $$('[data-review]', view).forEach((b) => b.addEventListener('click', () => {
    const u = list.find((x) => String(x.id) === b.dataset.review);
    const asked = u.requestedRole || 'EMPLOYEE';
    modal({
      title: 'Review new account', submitText: 'Approve account', submitClass: 'success', cancelText: 'Cancel',
      body: `<div class="review-head">${avatar(u.fullName)}<div><b>${esc(u.fullName)}</b><div class="t-sub">${esc(u.email)} · <span class="mono">${esc(u.staffNumber)}</span></div></div></div>
        <dl class="kv"><dt>Department</dt><dd>${esc(u.department || 'N/A')}</dd><dt>Office</dt><dd>${esc(u.location || 'N/A')}</dd>
          <dt>Phone</dt><dd>${esc(u.phone || 'N/A')}</dd><dt>Registered</dt><dd>${esc(ago(u.createdAt))}</dd>
          <dt>Asked for</dt><dd><b>${esc(nice(asked))}</b> access</dd></dl>
        <div class="field mt"><label for="grant">Give this person</label>
          <select class="input" id="grant" name="role">${['EMPLOYEE', 'TECHNICIAN', 'SUPERVISOR'].map((r) => `<option value="${r}" ${r === asked ? 'selected' : ''}>${nice(r)}${r === asked ? ' (what they asked for)' : ''}</option>`).join('')}</select>
          <div class="hint">Supervisors get the Supervision overview: who is working on which ticket, what is solved and unsolved, and how many users have each role. They cannot change accounts or reset passwords.</div></div>`,
      onSubmit: async (f, close) => {
        const role = formData(f).role;
        if (role !== asked) {
          const yes = await confirmBox('Give different access?', `${u.fullName} asked for ${nice(asked)} access. Approve them as ${nice(role)} instead?`, { okText: 'Yes', cancelText: 'No', kind: 'question' });
          if (!yes) return;
        }
        await post(`/api/users/${u.id}/approve`, { role });
        close();
        toast(`${u.fullName} approved as ${nice(role)}`);
        renderUsers(view, ctx);
      },
    });
  }));

  const deptOptions = (sel) => `<option value="">None</option>${ctx.meta.departments.map((d) => `<option value="${d.id}" ${sel === d.id ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}`;
  const userFields = (u = {}) => `<div class="grid g2">
      <div class="field"><label>Full name <span class="req">*</span></label><input class="input" name="fullName" maxlength="120" value="${esc(u.fullName || '')}"></div>
      <div class="field"><label>Staff number <span class="req">*</span></label><input class="input" name="staffNumber" maxlength="30" value="${esc(u.staffNumber || '')}"></div>
      <div class="field"><label>Email <span class="req">*</span></label><input class="input" name="email" type="email" maxlength="160" value="${esc(u.email || '')}"></div>
      <div class="field"><label>Phone</label><input class="input" name="phone" maxlength="30" value="${esc(u.phone || '')}"></div>
      <div class="field"><label>Department</label><select class="input" name="departmentId">${deptOptions(u.departmentId)}</select></div>
      <div class="field"><label>Location</label><input class="input" name="location" maxlength="120" value="${esc(u.location || '')}"></div>
      <div class="field"><label>Role</label><select class="input" name="role" ${u.id === ctx.me.id ? 'disabled' : ''}>${roles.map((r) => `<option value="${r}" ${(u.role || 'EMPLOYEE') === r ? 'selected' : ''}>${nice(r)}</option>`).join('')}</select></div>
    </div>`;
  const toBody = (d, u) => ({ ...d, departmentId: d.departmentId ? +d.departmentId : null, role: d.role || u?.role });

  $('#add', view).addEventListener('click', () => modal({
    title: 'Add user', wide: true, submitText: 'Create user',
    body: `<p class="subtle">The work email must already be in <a href="#/directory">Employee records</a>.</p>${userFields()}<div class="field"><label>Temporary password <span class="req">*</span></label><input class="input" name="tempPassword" id="tp" type="password" autocomplete="new-password" maxlength="64">
      <div id="tps"></div><div class="hint">The user must change this password when they first log in.</div></div>`,
    onOpen: (f) => bindStrength($('#tp', f), $('#tps', f)),
    onSubmit: async (f, close) => {
      await post('/api/users', toBody(formData(f)));
      toast('User created');
      close();
      renderUsers(view, ctx);
    },
  }));
  $$('[data-edit]', view).forEach((b) => b.addEventListener('click', () => {
    const u = list.find((x) => String(x.id) === b.dataset.edit);
    modal({
      title: 'Edit user', wide: true, body: userFields(u),
      onSubmit: async (f, close) => {
        await put('/api/users/' + u.id, toBody(formData(f), u));
        toast('User updated');
        close();
        renderUsers(view, ctx);
      },
    });
  }));
  let defaultSet = false;
  try { defaultSet = (await get('/api/admin/default-password')).isSet; } catch { /* ignore */ }
  $$('[data-pw]', view).forEach((b) => b.addEventListener('click', () => {
    const u = list.find((x) => String(x.id) === b.dataset.pw);
    modal({
      title: 'Reset password', submitText: 'Reset password', submitClass: 'danger',
      body: `<p class="muted">Reset the password for <b>${esc(u.fullName)}</b> (${esc(u.email)}). They log in with their same work email and the password below,
          and the system makes them choose their own password straight away. The account is also unlocked.</p>
        <div class="choice">
          <label class="check"><input type="radio" name="mode" value="default" ${defaultSet ? 'checked' : 'disabled'}> Use the default reset password
            <span class="t-sub">${defaultSet ? 'The one set under Settings → Passwords.' : 'Not set yet, set it under Settings → Passwords.'}</span></label>
          <label class="check"><input type="radio" name="mode" value="custom" ${defaultSet ? '' : 'checked'}> Type a one-time password</label>
        </div>
        <div class="field ${defaultSet ? 'hidden' : ''}" id="custom-pw"><label for="np">One-time password</label><input class="input" name="password" id="np" type="password" autocomplete="new-password" maxlength="64"><div id="nps"></div></div>
        <p class="subtle">${icon('info', 'sm')} Tell them the password in person or by phone, never by email.</p>`,
      onOpen: (f) => {
        bindStrength($('#np', f), $('#nps', f));
        $$('[name=mode]', f).forEach((r) => r.addEventListener('change', () => $('#custom-pw', f).classList.toggle('hidden', r.value === 'default' && r.checked)));
      },
      onSubmit: async (f, close) => {
        const d = formData(f);
        const yes = await confirmBox('Reset this password?', `${u.fullName} will not be able to log in with their old password any more. Continue?`, { okText: 'Yes', cancelText: 'No', kind: 'question' });
        if (!yes) return;
        const res = await post(`/api/users/${u.id}/reset-password`, d.mode === 'default' ? { useDefault: true } : { password: d.password });
        close();
        notice({ type: 'success', iconName: 'key', title: 'Password reset', message: res.message });
        renderUsers(view, ctx);
      },
    });
  }));
  $('#import', view).addEventListener('click', () => modal({
    title: 'Import users from CSV', submitText: 'Import',
    body: `<p class="muted">One user per line with columns:<br><span class="mono">fullName,staffNumber,email,phone,department,location,role</span><br>The first line may be a header. Role is optional (default Employee).</p>
      <div class="field"><label>CSV file</label><input class="input" type="file" name="file" accept=".csv,text/csv"></div>
      <div class="field"><label>Temporary password for everyone</label><input class="input" name="tempPassword" id="ip" type="password" autocomplete="new-password" maxlength="64"><div id="ips"></div></div>`,
    onOpen: (f) => bindStrength($('#ip', f), $('#ips', f)),
    onSubmit: async (f, close) => {
      const fd = new FormData(f);
      if (!fd.get('file') || !fd.get('file').size) throw new Error('Choose a CSV file.');
      const res = await api('/api/users/import', { method: 'POST', form: fd });
      close();
      modal({
        title: 'Import finished', cancelText: 'Close',
        body: `<p><b>${res.created}</b> user(s) created.</p>${res.errors.length ? `<p class="muted">${res.errors.length} row(s) skipped:</p><ul class="subtle">${res.errors.map((e) => `<li>${esc(e)}</li>`).join('')}</ul>` : ''}`,
      });
      renderUsers(view, ctx);
    },
  }));
  if (q.q) { const i = $('#uq', view); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }
}

// =====================================================================================  EMPLOYEE RECORDS
export async function renderDirectory(view, ctx) {
  const q = ctx.query;
  const status = q.status || 'active';
  const data = await get('/api/directory' + qs({ q: q.q, status }));
  const list = data.items;
  const domains = data.allowedDomains ? data.allowedDomains.split(',').map((d) => '@' + d.trim()).join(' or ') : 'any domain';
  const go = (c) => ctx.navigate('#/directory' + qs({ ...q, ...c }));
  const acct = (s) => (s ? userStatusPill(s) : '<span class="tag">No account yet</span>');

  view.innerHTML = `
    <div class="page-head"><div><h1>Employee records</h1>
      <p>The Department's official staff list. Only people listed here, using their work email (${esc(domains)}) and matching staff number, can create an account or log in.</p></div>
      <div class="row"><button class="btn" id="import">${icon('upload', 'sm')}Import from HR (CSV)</button><button class="btn primary" id="add">${icon('plus')}Add employee</button></div></div>
    <div class="tabs">${[['active', 'Current staff'], ['unregistered', 'No account yet'], ['inactive', 'Left the Department'], ['all', 'All']].map(([s, l]) =>
      `<button class="tab ${status === s ? 'active' : ''}" data-st="${s}">${l}</button>`).join('')}</div>
    <div class="card">
      <div class="card-body"><div class="input-icon">${icon('search')}<input class="input" id="dq" value="${esc(q.q || '')}" placeholder="Search name, work email or staff number"></div></div>
      ${list.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>Employee</th><th>Staff number</th><th>Department</th><th>Record</th><th>Helpdesk account</th><th class="right">Actions</th></tr></thead>
        <tbody>${list.map((r) => `<tr>
          <td><div class="row">${avatar(r.fullName)}<div><b>${esc(r.fullName)}</b><div class="t-sub">${esc(r.workEmail)}</div></div></div></td>
          <td class="mono">${esc(r.staffNumber)}</td>
          <td>${esc(r.department || 'N/A')}<div class="t-sub">${esc(r.jobTitle || '')}</div></td>
          <td>${r.active ? '<span class="pill u-ACTIVE">Current</span>' : '<span class="pill u-DEACTIVATED">Left</span>'}</td>
          <td>${acct(r.accountStatus)}</td>
          <td class="right nowrap"><button class="btn sm" data-edit="${r.id}">${icon('edit', 'sm')}</button>
            ${r.active ? `<button class="btn ghost sm" data-left="${r.id}">${icon('userX', 'sm')}Left</button>` : `<button class="btn soft sm" data-rehire="${r.id}">${icon('userCheck', 'sm')}Rehired</button>`}</td>
        </tr>`).join('')}</tbody></table></div>`
        : emptyState('idcard', 'No employee records', status === 'active' && !q.q ? 'Import the staff list from HR to let employees register.' : 'Try another search or tab.')}
    </div>`;

  $$('[data-st]', view).forEach((b) => b.addEventListener('click', () => go({ status: b.dataset.st })));
  $('#dq', view).addEventListener('input', debounce((e) => go({ q: e.target.value.trim() }), 500));

  const form = (r = { active: true }) => modal({
    title: r.id ? 'Edit employee record' : 'Add employee', wide: true, submitText: r.id ? 'Save' : 'Add employee',
    body: `<div class="grid g2">
        <div class="field"><label>Full name <span class="req">*</span></label><input class="input" name="fullName" maxlength="120" value="${esc(r.fullName || '')}"></div>
        <div class="field"><label>Staff / Persal number <span class="req">*</span></label><input class="input mono" name="staffNumber" maxlength="30" value="${esc(r.staffNumber || '')}"></div>
        <div class="field"><label>Work email <span class="req">*</span></label><input class="input" name="workEmail" type="email" maxlength="160" value="${esc(r.workEmail || '')}" placeholder="firstname${esc(domains.split(' or ')[0] === 'any domain' ? '@edu.limpopo.gov.za' : domains.split(' or ')[0])}"></div>
        <div class="field"><label>Department</label><select class="input" name="departmentId"><option value="">None</option>${ctx.meta.departments.map((d) => `<option value="${d.id}" ${r.departmentId === d.id ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}</select></div>
        <div class="field"><label>Job title</label><input class="input" name="jobTitle" maxlength="100" value="${esc(r.jobTitle || '')}"></div>
        <div class="field"><label>Office / location</label><input class="input" name="location" maxlength="120" value="${esc(r.location || '')}"></div>
        <div class="field"><label>Phone</label><input class="input" name="phone" maxlength="30" value="${esc(r.phone || '')}"></div>
      </div>
      <label class="check"><input type="checkbox" name="active" ${r.active ? 'checked' : ''}> Currently employed</label>
      ${r.accountStatus ? '<p class="subtle mt">Changes to name, email or staff number also update this person\'s helpdesk account.</p>' : ''}`,
    onSubmit: async (f, close) => {
      const d = formData(f);
      const body = { ...d, departmentId: d.departmentId ? +d.departmentId : null };
      if (r.id) await put('/api/directory/' + r.id, body); else await post('/api/directory', body);
      toast('Employee record saved');
      close();
      renderDirectory(view, ctx);
    },
  });
  $('#add', view).addEventListener('click', () => form());
  $$('[data-edit]', view).forEach((b) => b.addEventListener('click', () => form(list.find((x) => String(x.id) === b.dataset.edit))));
  $$('[data-left]', view).forEach((b) => b.addEventListener('click', async () => {
    const r = list.find((x) => String(x.id) === b.dataset.left);
    const okd = await confirmBox(`Mark ${r.fullName} as left?`, 'They will no longer be able to register or log in. If they have an account it is deactivated and they are logged out immediately. Their tickets and history are kept.', { danger: true, okText: 'Mark as left' });
    if (!okd) return;
    try { await post(`/api/directory/${r.id}/left`); toast('Employee marked as left'); renderDirectory(view, ctx); } catch (ex) { toast(ex.message, 'error'); }
  }));
  $$('[data-rehire]', view).forEach((b) => b.addEventListener('click', async () => {
    try { await post(`/api/directory/${b.dataset.rehire}/rehire`); toast('Employee record is current again. Reactivate their account under Users if needed.'); renderDirectory(view, ctx); } catch (ex) { toast(ex.message, 'error'); }
  }));
  $('#import', view).addEventListener('click', () => modal({
    title: 'Import staff list from HR', submitText: 'Import',
    body: `<p class="muted">CSV file with one employee per line:<br><span class="mono">staffNumber,fullName,workEmail,department,jobTitle,location,phone</span><br>
      Existing staff numbers are updated, new ones are added. The first line may be a header.</p>
      <div class="field"><label>CSV file</label><input class="input" type="file" name="file" accept=".csv,text/csv"></div>`,
    onSubmit: async (f, close) => {
      const fd = new FormData(f);
      if (!fd.get('file') || !fd.get('file').size) throw new Error('Choose a CSV file.');
      const res = await api('/api/directory/import', { method: 'POST', form: fd });
      close();
      modal({
        title: 'Import finished', cancelText: 'Close',
        body: `<p><b>${res.added}</b> added, <b>${res.updated}</b> updated.</p>${res.errors.length ? `<p class="muted">${res.errors.length} row(s) skipped:</p><ul class="subtle">${res.errors.map((e) => `<li>${esc(e)}</li>`).join('')}</ul>` : ''}`,
      });
      renderDirectory(view, ctx);
    },
  }));
  if (q.q) { const i = $('#dq', view); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }
}

// =====================================================================================  ANNOUNCEMENTS
export async function renderAnnouncements(view, ctx) {
  const list = await get('/api/announcements');
  const now = Date.now();
  view.innerHTML = `
    <div class="page-head"><div><h1>Announcements</h1><p>Show a banner to everyone, for example a network outage, so 20 people don't log the same problem.</p></div>
      <button class="btn primary" id="add">${icon('megaphone')}New announcement</button></div>
    <div class="card">${list.length ? list.map((a) => {
      const live = a.active && (!a.expiresAt || new Date(a.expiresAt).getTime() > now);
      return `<div class="list-item"><div class="banner ${esc(a.severity)} ic-box">${icon(a.severity === 'INFO' ? 'info' : 'alert')}</div>
        <div class="grow"><div class="title">${esc(a.message)}</div><div class="subtle">${esc(nice(a.severity))} · by ${esc(a.createdBy || 'system')} · ${esc(ago(a.createdAt))}${a.expiresAt ? ' · ends ' + esc(fmtDateTime(a.expiresAt)) : ''}</div></div>
        <span class="pill ${live ? 'u-ACTIVE' : 'u-DEACTIVATED'}">${live ? 'Showing' : 'Hidden'}</span>
        <button class="btn sm" data-edit="${a.id}">${icon('edit', 'sm')}</button><button class="btn ghost sm" data-del="${a.id}">${icon('trash', 'sm')}</button></div>`;
    }).join('') : emptyState('megaphone', 'No announcements', 'Post one when there is a known problem or planned maintenance.')}</div>`;

  const form = (a = { severity: 'OUTAGE', active: true }) => modal({
    title: a.id ? 'Edit announcement' : 'New announcement', submitText: a.id ? 'Save' : 'Publish',
    body: `<div class="field"><label>Message <span class="req">*</span></label><textarea class="input" name="message" rows="3" maxlength="300" placeholder="e.g. Network down in Block B, we are working on it. No need to log a ticket.">${esc(a.message || '')}</textarea></div>
      <div class="grid g2"><div class="field"><label>Type</label><select class="input" name="severity">${[['OUTAGE', 'Outage (red)'], ['WARNING', 'Warning (orange)'], ['INFO', 'Information (blue)']].map(([v, l]) => `<option value="${v}" ${a.severity === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <div class="hint">Outages are also shown on the login page.</div></div>
      <div class="field"><label>Hide automatically after</label><input class="input" type="datetime-local" name="expiresAt" value="${a.expiresAt ? esc(a.expiresAt.slice(0, 16)) : ''}"></div></div>
      <label class="check"><input type="checkbox" name="active" ${a.active ? 'checked' : ''}> Show now</label>`,
    onSubmit: async (f, close) => {
      const d = formData(f);
      const body = { ...d, expiresAt: d.expiresAt ? d.expiresAt + ':00' : null };
      if (a.id) await put('/api/announcements/' + a.id, body); else await post('/api/announcements', body);
      toast('Announcement saved');
      close();
      ctx.loadBanners();
      renderAnnouncements(view, ctx);
    },
  });
  $('#add', view).addEventListener('click', () => form());
  $$('[data-edit]', view).forEach((b) => b.addEventListener('click', () => form(list.find((x) => String(x.id) === b.dataset.edit))));
  $$('[data-del]', view).forEach((b) => b.addEventListener('click', async () => {
    if (!(await confirmBox('Delete announcement?', 'It will disappear for everyone.', { danger: true, okText: 'Delete' }))) return;
    await del('/api/announcements/' + b.dataset.del);
    ctx.loadBanners();
    renderAnnouncements(view, ctx);
  }));
}

// =====================================================================================  CANNED
export async function renderCanned(view, ctx) {
  const list = await get('/api/canned');
  view.innerHTML = `
    <div class="page-head"><div><h1>Reply templates</h1><p>Saved answers technicians can insert into a ticket reply with one click.</p></div>
      <button class="btn primary" id="add">${icon('plus')}New template</button></div>
    ${list.length ? `<div class="grid g2">${list.map((c) => `<div class="card card-pad"><div class="row between"><h3>${esc(c.title)}</h3>
        <div class="row"><button class="btn sm" data-edit="${c.id}">${icon('edit', 'sm')}</button><button class="btn ghost sm" data-del="${c.id}">${icon('trash', 'sm')}</button></div></div>
        <p class="muted desc mt-sm">${esc(c.body)}</p></div>`).join('')}</div>`
      : `<div class="card">${emptyState('message', 'No templates yet', 'Create replies you type often.')}</div>`}`;
  const form = (c = {}) => modal({
    title: c.id ? 'Edit template' : 'New template',
    body: `<div class="field"><label>Title</label><input class="input" name="title" maxlength="100" value="${esc(c.title || '')}"></div>
      <div class="field"><label>Message</label><textarea class="input" name="body" rows="7" maxlength="3000">${esc(c.body || '')}</textarea></div>`,
    onSubmit: async (f, close) => {
      const d = formData(f);
      if (c.id) await put('/api/canned/' + c.id, d); else await post('/api/canned', d);
      toast('Template saved');
      close();
      renderCanned(view, ctx);
    },
  });
  $('#add', view).addEventListener('click', () => form());
  $$('[data-edit]', view).forEach((b) => b.addEventListener('click', () => form(list.find((x) => String(x.id) === b.dataset.edit))));
  $$('[data-del]', view).forEach((b) => b.addEventListener('click', async () => {
    if (!(await confirmBox('Delete template?', 'This cannot be undone.', { danger: true, okText: 'Delete' }))) return;
    await del('/api/canned/' + b.dataset.del);
    renderCanned(view, ctx);
  }));
}

// =====================================================================================  AUDIT
export async function renderAudit(view, ctx) {
  const q = ctx.query;
  const page = +(q.page || 0);
  const data = await get('/api/audit' + qs({ q: q.q, page }));
  const tone = (a) => /FAILED|LOCKED|BLOCKED|DEACTIVATE|REJECT|DELETED/.test(a) ? 'p-CRITICAL' : /LOGIN|LOGOUT/.test(a) ? 'p-MEDIUM' : 'p-LOW';
  view.innerHTML = `
    <div class="page-head"><div><h1>Audit log</h1><p>Permanent, read-only record of logins, failed logins, ticket changes, user changes and exports.</p></div></div>
    <div class="card">
      <div class="card-body"><div class="input-icon">${icon('search')}<input class="input" id="aq" value="${esc(q.q || '')}" placeholder="Search user, action (e.g. LOGIN_FAILED), details or IP address"></div></div>
      ${data.items.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>When</th><th>User</th><th>Action</th><th>Details</th><th>IP address</th></tr></thead>
        <tbody>${data.items.map((a) => `<tr><td class="nowrap">${esc(fmtDateTime(a.createdAt))}</td><td>${esc(a.actor)}</td>
          <td><span class="pill plain ${tone(a.action)}">${esc(a.action)}</span></td><td>${esc(a.details || '')}</td><td class="mono">${esc(a.ipAddress || '')}</td></tr>`).join('')}</tbody></table></div>
        <div class="pager"><span>Page ${data.page + 1} of ${Math.max(1, data.totalPages)} · ${data.total} entries</span>
          <div class="row"><button class="btn sm" id="prev" ${page === 0 ? 'disabled' : ''}>${icon('left', 'sm')}Newer</button><button class="btn sm" id="next" ${page + 1 >= data.totalPages ? 'disabled' : ''}>Older${icon('right', 'sm')}</button></div></div>`
        : emptyState('shield', 'No entries found')}
    </div>`;
  $('#aq', view).addEventListener('input', debounce((e) => ctx.navigate('#/audit' + qs({ q: e.target.value.trim() })), 500));
  $('#prev', view)?.addEventListener('click', () => ctx.navigate('#/audit' + qs({ q: q.q, page: page - 1 })));
  $('#next', view)?.addEventListener('click', () => ctx.navigate('#/audit' + qs({ q: q.q, page: page + 1 })));
  if (q.q) { const i = $('#aq', view); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }
}

// =====================================================================================  SETTINGS (admin)
export async function renderSettings(view, ctx) {
  const meta = await get('/api/meta');
  let dp = { isSet: false };
  try { dp = await get('/api/admin/default-password'); } catch { /* ignore */ }
  let health = null;
  try { health = await api('/actuator/health', { noRedirect: true }); } catch (ex) { health = ex.data || { status: 'DOWN' }; }
  const comp = (health && health.components) || {};
  const ICONS = ['monitor', 'laptop', 'app', 'wifi', 'router', 'mail', 'printer', 'scanner', 'key', 'phone', 'projector', 'server', 'help', 'box', 'settings'];

  view.innerHTML = `
    <div class="page-head"><div><h1>Settings</h1><p>Response targets, categories, departments and system health.</p></div></div>
    <div class="grid g2">
      <div class="card"><div class="card-head"><h3>${icon('clock')}SLA targets</h3><span class="subtle">working minutes (1 day = 540)</span></div>
        <div class="table-wrap"><table class="tbl"><thead><tr><th>Priority</th><th>Respond within</th><th>Resolve within</th><th></th></tr></thead>
          <tbody>${meta.sla.map((s) => `<tr><td>${priorityPill(s.priority)}</td>
            <td><input class="input" type="number" min="5" data-r="${s.priority}" value="${s.responseMinutes}"><div class="t-sub">${esc(minutesLabel(s.responseMinutes))}</div></td>
            <td><input class="input" type="number" min="15" data-x="${s.priority}" value="${s.resolveMinutes}"><div class="t-sub">${esc(minutesLabel(s.resolveMinutes))}</div></td>
            <td><button class="btn sm" data-save="${s.priority}">Save</button></td></tr>`).join('')}</tbody></table></div></div>
      <div class="card"><div class="card-head"><h3>${icon('activity')}System health</h3>
        <span class="pill ${health.status === 'UP' ? 'u-ACTIVE' : 'p-CRITICAL'}">${esc(health.status || 'UNKNOWN')}</span></div>
        <div class="card-body"><dl class="kv">
          <dt>Database</dt><dd>${esc(comp.db ? comp.db.status + ' · ' + ((comp.db.details && comp.db.details.database) || '') : 'n/a')}</dd>
          <dt>Disk space</dt><dd>${comp.diskSpace && comp.diskSpace.details ? esc(Math.round(comp.diskSpace.details.free / 1073741824) + ' GB free of ' + Math.round(comp.diskSpace.details.total / 1073741824) + ' GB') : 'n/a'}</dd>
          <dt>Application</dt><dd>${esc(health.status || '')}</dd></dl>
          <p class="subtle mt">Backups: export the helpdesk data regularly and keep a copy off-site (see README).</p></div></div>
    </div>
    <div class="card mt" id="passwords"><div class="card-head"><h3>${icon('key')}Passwords</h3><span class="subtle">only the System Administrator can reset passwords</span></div>
      <div class="card-body grid g2">
        <div><p class="muted">The <b>default reset password</b> is what a person uses after you reset their password under Users. They log in with their
          same work email and this password, and the system makes them choose their own password straight away.</p>
          <p class="subtle mt-sm">${dp.isSet ? `${icon('checkCircle', 'sm')} Set ${dp.changedAt ? esc(ago(dp.changedAt)) : ''}${dp.changedBy ? ' by ' + esc(dp.changedBy) : ''}.` : `${icon('alert', 'sm')} Not set yet.`}
          Change it from time to time, and never send it by email.</p></div>
        <form id="dp-form" novalidate>
          <div class="field"><label for="dp">${dp.isSet ? 'New default reset password' : 'Default reset password'}</label>
            <input class="input" id="dp" name="password" type="password" autocomplete="new-password" maxlength="64"><div id="dps"></div></div>
          <button class="btn primary" type="submit">${icon('key', 'sm')}Save default password</button>
        </form>
      </div></div>
    <div class="card mt"><div class="card-head"><h3>${icon('image')}Department logo</h3><span class="subtle">shown on the login page, menu and job cards</span></div>
      <div class="card-body"><div class="logo-preview">
        <div class="tile" id="logo-tile">${icon('image')}</div>
        <div class="grow"><p class="subtle">Upload the official Department of Education logo you received from the Department (Communications).
          PNG or JPG, smaller than 1 MB. A logo with a white or see-through background looks best.</p>
          <div class="row mt"><label class="btn sm primary">${icon('upload', 'sm')}Upload logo<input type="file" id="logo-file" accept=".png,.jpg,.jpeg,image/png,image/jpeg" hidden></label>
          <button class="btn sm" id="logo-remove">${icon('trash', 'sm')}Remove</button></div></div>
      </div></div></div>
    <div class="grid g2 mt">
      <div class="card"><div class="card-head"><h3>${icon('app')}Ticket categories</h3><button class="btn sm primary" id="add-cat">${icon('plus', 'sm')}Add</button></div>
        ${meta.categories.map((c) => `<div class="list-item"><span class="ic-box tone-blue">${icon(c.icon || 'help')}</span><div class="grow"><div class="title">${esc(c.name)}</div><div class="subtle">${esc(c.description || '')}</div></div>
          ${c.active ? '' : '<span class="tag">Disabled</span>'}<button class="btn sm" data-cat="${c.id}">${icon('edit', 'sm')}</button></div>`).join('')}</div>
      <div class="card"><div class="card-head"><h3>${icon('users')}Departments</h3><button class="btn sm primary" id="add-dep">${icon('plus', 'sm')}Add</button></div>
        ${meta.departments.map((d) => `<div class="list-item"><div class="grow"><div class="title">${esc(d.name)}</div></div>${d.active ? '' : '<span class="tag">Disabled</span>'}<button class="btn sm" data-dep="${d.id}">${icon('edit', 'sm')}</button></div>`).join('')}</div>
    </div>`;

  bindStrength($('#dp', view), $('#dps', view));
  $('#dp-form', view).addEventListener('submit', async (e) => {
    e.preventDefault();
    const pw = $('#dp', view).value;
    if (!pw) return notice({ type: 'warning', iconName: 'key', title: 'Password missing', message: 'Type the default reset password first.' });
    const yes = await confirmBox('Change the default password?', 'Passwords you reset from now on will use the new default password. Continue?', { okText: 'Yes', cancelText: 'No', kind: 'question' });
    if (!yes) return;
    try {
      await post('/api/admin/default-password', { password: pw });
      notice({ type: 'success', iconName: 'key', title: 'Default password saved', message: 'Use "Reset password" under Users to apply it to a person.' });
      renderSettings(view, ctx);
    } catch (ex) { toast(ex.message, 'error'); }
  });

  const reload = async () => { ctx.meta.categories = (await get('/api/meta')).categories; renderSettings(view, ctx); };
  $$('[data-save]', view).forEach((b) => b.addEventListener('click', async () => {
    const p = b.dataset.save;
    try {
      await put('/api/admin/sla', { priority: p, responseMinutes: +$(`[data-r="${p}"]`, view).value, resolveMinutes: +$(`[data-x="${p}"]`, view).value });
      toast(nice(p) + ' SLA saved (applies to new tickets)');
      ctx.meta.sla = (await get('/api/meta')).sla;
      renderSettings(view, ctx);
    } catch (ex) { toast(ex.message, 'error'); }
  }));
  const catForm = (c = { active: true, icon: 'help' }) => modal({
    title: c.id ? 'Edit category' : 'Add category',
    body: `<div class="field"><label>Name</label><input class="input" name="name" maxlength="80" value="${esc(c.name || '')}"></div>
      <div class="field"><label>Description</label><input class="input" name="description" maxlength="255" value="${esc(c.description || '')}"></div>
      <div class="field"><label>Icon</label><select class="input" name="icon">${ICONS.map((i) => `<option ${c.icon === i ? 'selected' : ''}>${i}</option>`).join('')}</select></div>
      <label class="check"><input type="checkbox" name="active" ${c.active ? 'checked' : ''}> Available for new tickets</label>`,
    onSubmit: async (f, close) => {
      if (c.id) await put('/api/admin/categories/' + c.id, formData(f)); else await post('/api/admin/categories', formData(f));
      close();
      toast('Category saved');
      reload();
    },
  });
  const depForm = (d = { active: true }) => modal({
    title: d.id ? 'Edit department' : 'Add department',
    body: `<div class="field"><label>Name</label><input class="input" name="name" maxlength="100" value="${esc(d.name || '')}"></div>
      <label class="check"><input type="checkbox" name="active" ${d.active ? 'checked' : ''}> Active</label>`,
    onSubmit: async (f, close) => {
      if (d.id) await put('/api/admin/departments/' + d.id, formData(f)); else await post('/api/admin/departments', formData(f));
      close();
      toast('Department saved');
      ctx.meta.departments = (await get('/api/meta')).departments;
      renderSettings(view, ctx);
    },
  });
  const showLogo = async (force) => {
    const has = await applyLogo(document, force);
    $('#logo-tile', view).innerHTML = has ? `<img src="${$('#sidebar .brand-logo img') ? $('#sidebar .brand-logo img').getAttribute('src') : '/api/public/logo'}" alt="Current logo">` : icon('image');
    $('#logo-remove', view).disabled = !has;
  };
  showLogo(false);
  $('#logo-file', view).addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const form = new FormData();
    form.append('file', file);
    try {
      await api('/api/admin/logo', { method: 'POST', form });
      toast('Logo saved, everyone will see it from now on');
      showLogo(true);
    } catch (ex) { toast(ex.message, 'error'); }
    e.target.value = '';
  });
  $('#logo-remove', view).addEventListener('click', async () => {
    try {
      await del('/api/admin/logo');
      toast('Logo removed');
      showLogo(true);
    } catch (ex) { toast(ex.message, 'error'); }
  });
  $('#add-cat', view).addEventListener('click', () => catForm());
  $('#add-dep', view).addEventListener('click', () => depForm());
  $$('[data-cat]', view).forEach((b) => b.addEventListener('click', () => catForm(meta.categories.find((c) => String(c.id) === b.dataset.cat))));
  $$('[data-dep]', view).forEach((b) => b.addEventListener('click', () => depForm(meta.departments.find((d) => String(d.id) === b.dataset.dep))));
}
