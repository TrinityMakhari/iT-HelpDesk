// Role-based home page.
import { get, post } from '../api.js';
import * as oversight from './oversight.js';
import {
  $, $$, esc, icon, greeting, statusPill, priorityPill, slaBadge, ago, avatar, catIcon, barList, trendChart, donut,
  applyWidths, emptyState, toast,
} from '../ui.js';

const stat = (tone, ic, val, label, href = '') => `
  <div class="card stat ${href ? 'clickable' : ''}" ${href ? `data-href="${href}"` : ''}>
    <div class="ic tone-${tone}">${icon(ic)}</div>
    <div><div class="val">${esc(val ?? 'N/A')}</div><div class="lbl">${esc(label)}</div></div>
  </div>`;

export const ticketRow = (t, { showRequester = true, take = false } = {}) => `
  <a class="list-item" href="#/tickets/${t.id}">
    <span class="ic-box tone-gray">${catIcon(t.categoryIcon)}</span>
    <div class="grow">
      <div class="title">${esc(t.title)}</div>
      <div class="subtle"><span class="mono">${esc(t.number)}</span> · ${showRequester ? esc(t.requester.name) + ' · ' : ''}${esc(ago(t.updatedAt))}</div>
    </div>
    ${priorityPill(t.priority)} ${statusPill(t.status)}
    <span class="nowrap">${slaBadge(t)}</span>
    ${take ? `<button class="btn sm soft" data-take="${t.id}">${icon('hand', 'sm')}Take</button>` : ''}
  </a>`;

function bindCards(view, ctx) {
  $$('[data-href]', view).forEach((c) => c.addEventListener('click', () => ctx.navigate(c.dataset.href)));
}

export async function render(view, ctx) {
  const d = await get('/api/dashboard');
  const first = ctx.me.fullName.split(' ')[0];

  if (d.role === 'EMPLOYEE') {
    view.innerHTML = `
      <section class="hero">
        <div><h1>${esc(greeting())}, ${esc(first)}</h1>
          <p>Something not working? Report it here and track the fix, no phone calls needed.</p></div>
        <a class="btn" href="#/tickets/new">${icon('plus')}Report a problem</a>
      </section>
      <div class="stats">
        ${stat('blue', 'activity', d.active, 'Being worked on', '#/tickets?status=active')}
        ${stat('green', 'checkCircle', d.awaitingConfirmation, 'Fixed: please confirm', '#/tickets?status=RESOLVED')}
        ${stat('gray', 'inbox', d.closed, 'Closed', '#/tickets?status=CLOSED')}
        ${stat('teal', 'ticket', d.total, 'All my tickets', '#/tickets')}
      </div>
      <div class="grid split-wide">
        <div class="card"><div class="card-head"><h3>${icon('ticket')}My recent tickets</h3><a href="#/tickets" class="btn ghost sm">View all</a></div>
          ${d.recent.length ? d.recent.map((t) => ticketRow(t, { showRequester: false })).join('')
            : emptyState('ticket', 'No tickets yet', 'When you report a problem it will appear here.', '<a class="btn primary" href="#/tickets/new">Report a problem</a>')}
        </div>
        <div class="card"><div class="card-head"><h3>${icon('book')}Fix it yourself</h3><a href="#/kb" class="btn ghost sm">All articles</a></div>
          <div class="card-body">${d.popularArticles.map((a) => `<a class="suggest" href="#/kb/${a.id}"><b>${esc(a.title)}</b><span class="subtle">${esc(a.summary || '')}</span></a>`).join('')}</div>
        </div>
      </div>`;
    bindCards(view, ctx);
    return;
  }

  if (d.role === 'TECHNICIAN') {
    view.innerHTML = `
      <div class="page-head"><div><h1>${esc(greeting())}, ${esc(first)}</h1><p>Here is your work queue for today.</p></div>
        <a class="btn primary" href="#/tickets?scope=assigned">${icon('list')}Open my queue</a></div>
      <div id="radar"></div>
      <div class="stats">
        ${stat('blue', 'activity', d.myActive, 'My active tickets', '#/tickets?scope=assigned&status=active')}
        ${stat('red', 'alert', d.myOverdue, 'Overdue', '#/tickets?scope=overdue')}
        ${stat('amber', 'clock', d.dueToday, 'Due today', '#/tickets?scope=assigned&sort=due')}
        ${stat('purple', 'inbox', d.unassigned, 'Unassigned', '#/tickets?scope=unassigned')}
        ${stat('green', 'checkCircle', d.resolvedThisWeek, 'Resolved this week')}
        ${stat('teal', 'star', d.myRating ?? 'N/A', 'My rating (90 days)')}
      </div>
      <div class="grid split-wide">
        <div class="card"><div class="card-head"><h3>${icon('list')}My queue <span class="subtle">by priority and due time</span></h3></div>
          ${d.queue.length ? d.queue.map((t) => ticketRow(t)).join('') : emptyState('checkCircle', 'Queue is empty', 'Nice work! Pick up an unassigned ticket.')}
        </div>
        <div class="card"><div class="card-head"><h3>${icon('inbox')}Unassigned tickets</h3><a href="#/tickets?scope=unassigned" class="btn ghost sm">All</a></div>
          ${d.unassignedList.length ? d.unassignedList.map((t) => `
            <div class="list-item" data-open="${t.id}"><div class="grow"><div class="title">${esc(t.title)}</div>
              <div class="subtle">${esc(t.number)} · ${esc(t.requester.name)}</div><div class="mt-sm">${priorityPill(t.priority)} ${slaBadge(t)}</div></div>
              <button class="btn sm soft" data-take="${t.id}">${icon('hand', 'sm')}Take</button></div>`).join('')
            : emptyState('checkCircle', 'Nothing waiting', 'Every ticket has a technician.')}
        </div>
      </div>`;
    bindCards(view, ctx);
    $$('[data-open]', view).forEach((el) => el.addEventListener('click', (e) => {
      if (!e.target.closest('[data-take]')) ctx.navigate('#/tickets/' + el.dataset.open);
    }));
    loadRadar(view, ctx, false);
    $$('[data-take]', view).forEach((b) => b.addEventListener('click', async (e) => {
      e.preventDefault();
      e.stopPropagation();
      try {
        const t = await get('/api/tickets/' + b.dataset.take);
        await post(`/api/tickets/${b.dataset.take}/assign`, { version: t.version, assigneeId: ctx.me.id });
        toast('Ticket assigned to you');
        ctx.navigate('#/tickets/' + b.dataset.take);
      } catch (ex) { toast(ex.message, 'error'); }
    }));
    return;
  }

  // Supervisors see the supervision overview as their home page.
  if (d.role === 'SUPERVISOR') return oversight.render(view, ctx);

  // System Administrator
  view.innerHTML = `
    <div class="page-head"><div><h1>${esc(greeting())}, ${esc(first)}</h1><p>Administration dashboard, IT support across the Department.</p></div>
      <div class="row wrap"><button class="btn" id="dash-refresh">${icon('refresh')}Refresh</button><a class="btn" href="#/oversight">${icon('eye')}Supervision overview</a>
        <a class="btn primary" href="#/tickets?scope=unassigned">${icon('inbox')}Assign tickets</a></div></div>
    <p class="subtle updated">${icon('clock', 'sm')} Updated ${esc(new Date().toLocaleTimeString('en-ZA', { hour: '2-digit', minute: '2-digit', second: '2-digit' }))}</p>
    <div id="radar"></div>
    ${d.pendingUsers ? `<div class="form-ok mb">${icon('userCheck', 'sm')}<span><b>${d.pendingUsers}</b> new account(s) waiting for your review. <a href="#/users?status=PENDING">Review now →</a></span></div>` : ''}
    <div class="admin-links">
      <a class="card admin-link" href="#/users">${icon('users')}<span><b>Users</b><small>Review accounts, roles, reset passwords</small></span></a>
      <a class="card admin-link" href="#/devices">${icon('monitor')}<span><b>Sign-in log</b><small>Which computer logged in to which account</small></span></a>
      <a class="card admin-link" href="#/audit">${icon('shield')}<span><b>Audit log</b><small>Every important action</small></span></a>
      <a class="card admin-link" href="#/settings">${icon('settings')}<span><b>Settings</b><small>Default password, SLA, categories</small></span></a>
    </div>
    <div class="stats">
      ${stat('blue', 'activity', d.active, 'Active tickets', '#/tickets?status=active')}
      ${stat('purple', 'inbox', d.unassigned, 'Unassigned', '#/tickets?scope=unassigned')}
      ${stat('red', 'alert', d.overdue, 'Overdue (SLA)', '#/tickets?scope=overdue')}
      ${stat('amber', 'zap', d.critical, 'Critical open', '#/tickets?priority=CRITICAL&status=active')}
      ${stat('teal', 'plus', d.createdToday, 'Logged today')}
      ${stat('green', 'checkCircle', d.resolvedToday, 'Resolved today')}
      ${stat('green', 'shield', d.slaCompliance30 == null ? 'N/A' : d.slaCompliance30 + '%', 'SLA met (30 days)')}
      ${stat('amber', 'star', d.satisfaction30 == null ? 'N/A' : d.satisfaction30 + ' / 5', 'Satisfaction (30 days)')}
    </div>
    <div class="grid split-wide">
      <div class="card"><div class="card-head"><h3>${icon('activity')}Last 14 days</h3><span class="subtle">Created vs resolved</span></div>
        <div class="card-body">${trendChart(d.trend)}</div></div>
      <div class="card"><div class="card-head"><h3>${icon('layers')}Active by status</h3></div>
        <div class="card-body">${donut(d.byStatus, 'active')}</div></div>
    </div>
    <div class="grid split-wide mt">
      <div class="card"><div class="card-head"><h3>${icon('alert')}Needs attention</h3><span class="subtle">Overdue, unassigned or critical</span></div>
        ${d.attention.length ? d.attention.map((t) => ticketRow(t)).join('') : emptyState('checkCircle', 'All under control', 'No overdue, unassigned or critical tickets.')}
      </div>
      <div class="stack">
        <div class="card"><div class="card-head"><h3>${icon('gauge')}Technician workload</h3><a class="btn ghost sm" href="#/workload">Details</a></div>
          <div class="card-body">${d.workload.length ? d.workload.map((w) => `
            <div class="row mb">${avatar(w.name, 'sm')}<div class="grow"><div class="row between"><b>${esc(w.name)}</b>
              <span class="subtle">${w.active} active${w.overdue ? ` · <span class="p-CRITICAL">${w.overdue} overdue</span>` : ''}</span></div>
              <div class="load ${w.loadPercent >= 100 ? 'high' : w.loadPercent >= 60 ? 'mid' : ''} mt-sm"><span data-w="${w.loadPercent}"></span></div></div></div>`).join('')
            : '<p class="subtle">No technicians yet.</p>'}</div></div>
        <div class="card"><div class="card-head"><h3>${icon('app')}Active by category</h3></div>
          <div class="card-body">${barList(d.byCategory)}</div></div>
      </div>
    </div>`;
  bindCards(view, ctx);
  applyWidths(view);
  $('#dash-refresh', view).addEventListener('click', () => (ctx.refresh ? ctx.refresh() : render(view, ctx)));
  loadRadar(view, ctx, true);
}

/**
 * Outage radar (Smart Assist): when several people report the same problem in the last 24 hours,
 * IT sees one alert instead of many separate tickets, and a supervisor can warn everyone with one click.
 */
async function loadRadar(view, ctx, canAnnounce) {
  let groups;
  try { groups = await get('/api/smart/outages'); } catch { return; }
  const box = $('#radar', view);
  if (!box || !groups || !groups.length) return;
  box.innerHTML = groups.slice(0, 2).map((g, i) => `
    <div class="radar-alert">
      <div class="radar-ic">${icon('radar')}</div>
      <div class="grow">
        <div class="row between wrap"><b>Possible outage: ${g.count} similar reports from ${g.people} people${g.location ? ' · ' + esc(g.location) : ''}</b>
          <span class="tag">${icon('sparkles', 'sm')}Smart Assist</span></div>
        <div class="subtle">${esc(g.category)} · common words: ${g.terms.map((w) => `<span class="chip">${esc(w)}</span>`).join('')}${g.department ? ' · mostly ' + esc(g.department) : ''} · since ${esc(ago(g.firstAt))}</div>
        <div class="radar-tickets">${g.tickets.slice(0, 6).map((t) => `<a href="#/tickets/${t.id}">${esc(t.number)}</a>`).join('')}${g.tickets.length > 6 ? ` <span class="subtle">+${g.tickets.length - 6} more</span>` : ''}</div>
      </div>
      ${canAnnounce ? `<button class="btn sm primary" data-announce="${i}">${icon('megaphone', 'sm')}Warn everyone</button>` : ''}
    </div>`).join('');
  $$('[data-announce]', box).forEach((b) => b.addEventListener('click', async () => {
    const g = groups[+b.dataset.announce];
    try {
      await post('/api/announcements', { message: g.announcement.slice(0, 300), severity: 'OUTAGE', active: true, expiresAt: null });
      toast('Outage banner posted for everyone');
      b.disabled = true;
      b.textContent = 'Posted';
      if (ctx.reloadBanners) ctx.reloadBanners();
    } catch (ex) { toast(ex.message, 'error'); }
  }));
}
