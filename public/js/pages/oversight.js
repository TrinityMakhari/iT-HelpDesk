// Supervision overview: who is working on which ticket (assigned or self-assigned), what is solved and
// what is still open, and how many users there are per role. Read-only, for supervisors and the System Administrator.
import { get } from '../api.js';
import { $, $$, esc, icon, nice, ago, fmtDateTime, statusPill, priorityPill, avatar, emptyState } from '../ui.js';

const HOW = {
  SELF: ['Took it themselves', 'tone-amber', 'hand'],
  SUPERVISOR: ['Assigned by supervisor', 'tone-blue', 'userCheck'],
  ADMIN: ['Assigned by administrator', 'tone-blue', 'userCheck'],
  AUTO: ['Auto-assigned (lowest workload)', 'tone-gray', 'zap'],
};
const howTag = (r) => {
  if (!r.assignee) return '<span class="tag warn">Not assigned</span>';
  const h = HOW[r.how] || HOW.SUPERVISOR;
  return `<span class="how ${h[1]}">${icon(h[2], 'sm')}${esc(h[0])}${r.assignedBy && r.how !== 'SELF' && r.how !== 'AUTO' ? ` <small>(${esc(r.assignedBy)})</small>` : ''}</span>`;
};
const FILTERS = [
  ['unsolved', 'Unsolved', (r) => !r.solved && r.status !== 'CANCELLED'],
  ['solved', 'Solved', (r) => r.solved],
  ['self', 'Self-assigned', (r) => r.how === 'SELF'],
  ['assigned', 'Assigned by supervisor', (r) => r.how === 'SUPERVISOR' || r.how === 'ADMIN'],
  ['unassigned', 'Not assigned', (r) => !r.assignee && !r.solved && r.status !== 'CANCELLED'],
  ['all', 'All', () => true],
];

export async function render(view, ctx) {
  const days = ctx.query.days || '30';
  const show = ctx.query.show || 'unsolved';
  const d = await get('/api/oversight?days=' + encodeURIComponent(days));
  const T = d.totals, U = d.users;
  const f = FILTERS.find((x) => x[0] === show) || FILTERS[0];
  const rows = d.tickets.filter(f[2]);
  const go = (p) => ctx.navigate('#/oversight?' + new URLSearchParams({ days, show, ...p }).toString());
  const tile = (tone, ic, val, label, key) => `<button class="card stat clickable ${show === key ? 'selected' : ''}" data-show="${key || ''}" ${key ? '' : 'disabled'}>
      <div class="ic tone-${tone}">${icon(ic)}</div><div><div class="val">${esc(val)}</div><div class="lbl">${esc(label)}</div></div></button>`;

  view.innerHTML = `
    <div class="page-head"><div><h1>Supervision overview</h1>
      <p>Who is working on what, what has been solved and what is still open. Last ${esc(d.days)} days plus everything still open.</p></div>
      <div class="row wrap">
        <select class="input" id="days" aria-label="Period">${[['7', 'Last 7 days'], ['30', 'Last 30 days'], ['90', 'Last 90 days'], ['365', 'Last 12 months']]
          .map(([v, l]) => `<option value="${v}" ${days === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <button class="btn" id="ov-refresh">${icon('refresh', 'sm')}Refresh</button>
      </div></div>
    <p class="subtle updated">${icon('clock', 'sm')} Updated ${esc(fmtDateTime(new Date().toISOString()))}</p>

    <div class="stats">
      ${tile('red', 'alert', T.unsolved, 'Unsolved problems', 'unsolved')}
      ${tile('green', 'checkCircle', T.solved, 'Solved problems', 'solved')}
      ${tile('amber', 'hand', T.selfAssigned, 'Technicians took themselves', 'self')}
      ${tile('blue', 'userCheck', T.assignedBySupervisor, 'Assigned by a supervisor', 'assigned')}
      ${tile('purple', 'inbox', T.unassigned, 'Waiting for a technician', 'unassigned')}
      ${tile('gray', 'zap', T.autoAssigned, 'Auto-assigned', '')}
    </div>

    <div class="grid split-wide">
      <div class="card"><div class="card-head"><h3>${icon('ticket')}${esc(f[1])} <span class="subtle">(${rows.length})</span></h3></div>
        <div class="tabs pad">${FILTERS.map(([k, l]) => `<button class="tab ${show === k ? 'active' : ''}" data-show="${k}">${l}</button>`).join('')}</div>
        ${rows.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>Ticket</th><th>Technician</th><th>How it was assigned</th><th>Status</th><th>Logged</th></tr></thead>
          <tbody>${rows.map((r) => `<tr class="link" data-t="${r.id}">
            <td><b class="mono">${esc(r.number)}</b><span class="t-title">${esc(r.title)}</span><div class="t-sub">${esc(r.requester || '')} · ${priorityPill(r.priority)}</div></td>
            <td>${r.assignee ? `<div class="row">${avatar(r.assignee, 'sm')}<span>${esc(r.assignee)}</span></div>` : '<span class="subtle">N/A</span>'}</td>
            <td>${howTag(r)}</td>
            <td>${statusPill(r.status)}${r.slaBreached ? '<div class="t-sub p-CRITICAL">Missed target</div>' : ''}</td>
            <td class="nowrap subtle">${esc(ago(r.createdAt))}</td></tr>`).join('')}</tbody></table></div>`
          : emptyState('checkCircle', 'Nothing here', 'No tickets match this view for the selected period.')}
      </div>

      <div class="stack">
        <div class="card"><div class="card-head"><h3>${icon('users')}Users</h3><span class="subtle">${esc(U.total)} active</span></div>
          <div class="card-body role-counts">
            ${[['EMPLOYEE', 'Employees', 'user'], ['TECHNICIAN', 'Technicians', 'settings'], ['SUPERVISOR', 'Supervisors', 'eye'], ['ADMIN', 'System administrators', 'shield']]
              .map(([k, l, ic]) => `<div class="rc"><span class="ic-box tone-gray">${icon(ic)}</span><span class="grow">${l}</span><b>${esc(U.byRole[k] || 0)}</b></div>`).join('')}
            ${U.pending ? `<p class="subtle mt-sm">${icon('clock', 'sm')} ${esc(U.pending)} account(s) waiting for the System Administrator.</p>` : ''}
          </div></div>
        <div class="card"><div class="card-head"><h3>${icon('gauge')}Technicians</h3><a class="btn ghost sm" href="#/workload">Workload</a></div>
          ${d.technicians.length ? `<div class="table-wrap"><table class="tbl compact"><thead><tr><th>Technician</th><th class="right">Open</th><th class="right">Solved</th><th class="right" title="Took tickets themselves">Took</th><th class="right" title="Assigned to them by a supervisor">Given</th></tr></thead>
            <tbody>${d.technicians.map((t) => `<tr><td><b>${esc(t.name)}</b><div class="t-sub">${t.lastLoginAt ? 'Last login ' + esc(ago(t.lastLoginAt)) : 'Never logged in'}</div></td>
              <td class="right"><b>${t.open}</b></td><td class="right">${t.solved}</td><td class="right">${t.selfAssigned}</td><td class="right">${t.assignedToThem}</td></tr>`).join('')}</tbody></table></div>`
            : `<div class="card-body subtle">No active technicians yet. The System Administrator gives people the Technician role under Users.</div>`}
        </div>
      </div>
    </div>`;

  $('#days', view).addEventListener('change', (e) => go({ days: e.target.value }));
  $('#ov-refresh', view).addEventListener('click', () => (ctx.refresh ? ctx.refresh() : render(view, ctx)));
  $$('[data-show]', view).forEach((b) => b.addEventListener('click', () => b.dataset.show && go({ show: b.dataset.show })));
  $$('[data-t]', view).forEach((tr) => tr.addEventListener('click', () => ctx.navigate('#/tickets/' + tr.dataset.t)));
}
