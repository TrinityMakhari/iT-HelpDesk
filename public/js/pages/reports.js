// Technician workload and reports & analysis.
import { get, qs } from '../api.js';
import { $, $$, esc, icon, avatar, barList, trendChart, donut, applyWidths, emptyState, starsHtml, fmtDate } from '../ui.js';

export async function renderWorkload(view, ctx) {
  const rows = await get('/api/workload');
  view.innerHTML = `
    <div class="page-head"><div><h1>Technician workload</h1><p>See who is busy, who has capacity, and where tickets are overdue, so work can be shared fairly.</p></div>
      <a class="btn primary" href="#/tickets?scope=unassigned">${icon('inbox')}Unassigned tickets</a></div>
    ${rows.length ? `<div class="grid g3">${rows.map((w) => `
      <div class="card tech-card">
        <div class="row">${avatar(w.name)}<div class="grow"><b>${esc(w.name)}</b><div class="subtle">${w.role === 'SUPERVISOR' ? 'Supervisor' : 'Technician'}</div></div>
          ${w.overloaded ? `<span class="pill p-CRITICAL">${icon('alert', 'sm')}Overloaded</span>` : w.active === 0 ? '<span class="pill u-ACTIVE">Available</span>' : ''}</div>
        <div class="row between mt"><span class="subtle">Current load</span><b>${w.active} active</b></div>
        <div class="load ${w.loadPercent >= 100 ? 'high' : w.loadPercent >= 60 ? 'mid' : ''} mt-sm"><span data-w="${w.loadPercent}"></span></div>
        <div class="nums">
          <div><b>${w.open}</b><small>Open</small></div><div><b>${w.inProgress}</b><small>In progress</small></div>
          <div><b>${w.onHold}</b><small>On hold</small></div><div><b class="${w.overdue ? 'p-CRITICAL' : ''}">${w.overdue}</b><small>Overdue</small></div>
        </div>
        <dl class="kv mt">
          <dt>Resolved this week</dt><dd>${w.resolvedThisWeek}</dd>
          <dt>Resolved (30 days)</dt><dd>${w.resolved30}</dd>
          <dt>Avg. resolve time</dt><dd>${w.avgResolutionHours ? w.avgResolutionHours + ' h' : 'N/A'}</dd>
          <dt>SLA met (30 days)</dt><dd>${w.slaCompliance30 == null ? 'N/A' : w.slaCompliance30 + '%'}</dd>
          <dt>Rating</dt><dd>${w.avgRating ? `${starsHtml(w.avgRating)} ${w.avgRating}` : 'N/A'}</dd>
        </dl>
        <a class="btn sm block mt" href="#/tickets?scope=all&assigneeId=${w.id}&status=active">View tickets</a>
      </div>`).join('')}</div>` : `<div class="card">${emptyState('users', 'No technicians', 'Add users with the Technician role.')}</div>`}`;
  applyWidths(view);
}

const presets = () => {
  const t = new Date();
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const back = (n) => { const d = new Date(t); d.setDate(d.getDate() - n); return iso(d); };
  return [['7 days', back(6), iso(t)], ['30 days', back(29), iso(t)], ['90 days', back(89), iso(t)],
    ['This year', `${t.getFullYear()}-01-01`, iso(t)]];
};

export async function renderReports(view, ctx) {
  const q = ctx.query;
  const r = await get('/api/reports/summary' + qs({ from: q.from, to: q.to }));
  const t = r.totals;
  const kpi = (tone, ic, val, label) => `<div class="card stat"><div class="ic tone-${tone}">${icon(ic)}</div><div><div class="val">${esc(val)}</div><div class="lbl">${esc(label)}</div></div></div>`;
  const rec = r.recurring;
  const recurringCount = rec.assets.length + rec.locations.length + rec.users.length;

  view.innerHTML = `
    <div class="page-head"><div><h1>Reports & analysis</h1><p>${esc(fmtDate(r.from))} to ${esc(fmtDate(r.to))}</p></div>
      <div class="row wrap no-print">
        ${presets().map(([l, f, to]) => `<button class="chip ${r.from === f && r.to === to ? 'active' : ''}" data-f="${f}" data-t="${to}">${l}</button>`).join('')}
        <input class="input date-input" type="date" id="from" value="${esc(r.from)}"><input class="input date-input" type="date" id="to" value="${esc(r.to)}">
        <button class="btn" id="apply">${icon('filter', 'sm')}Apply</button>
        <a class="btn" href="/api/reports/export${qs({ from: r.from, to: r.to })}">${icon('download', 'sm')}Excel</a>
        <button class="btn primary" id="print">${icon('printer', 'sm')}Print / PDF</button>
      </div></div>
    <div class="print-only"><h2>DoE IT Helpdesk: Support report</h2><p>Period ${esc(r.from)} to ${esc(r.to)} · generated ${esc(new Date().toLocaleString())}</p></div>
    <div class="stats">
      ${kpi('blue', 'plus', t.created, 'Tickets logged')}
      ${kpi('green', 'checkCircle', t.resolved, 'Tickets resolved')}
      ${kpi('green', 'shield', t.slaCompliance == null ? 'N/A' : t.slaCompliance + '%', 'Resolved within SLA')}
      ${kpi('teal', 'clock', t.avgResolutionHours + ' h', 'Average time to resolve')}
      ${kpi('purple', 'message', t.avgFirstResponseMinutes + ' min', 'Avg. first response (working)')}
      ${kpi('amber', 'star', t.satisfaction == null ? 'N/A' : t.satisfaction + ' / 5', `Satisfaction (${t.ratings} ratings)`)}
      ${kpi('red', 'alert', t.overdueNow, 'Overdue right now')}
      ${kpi('gray', 'inbox', t.activeNow, 'Active right now')}
    </div>
    <div class="grid split-wide">
      <div class="card"><div class="card-head"><h3>${icon('activity')}Tickets over time</h3></div><div class="card-body">${trendChart(r.trend)}</div></div>
      <div class="card"><div class="card-head"><h3>${icon('layers')}By status</h3></div><div class="card-body">${donut(r.byStatus, 'tickets')}</div></div>
    </div>
    <div class="grid g3 mt">
      <div class="card"><div class="card-head"><h3>${icon('app')}By category</h3></div><div class="card-body">${barList(r.byCategory)}</div></div>
      <div class="card"><div class="card-head"><h3>${icon('users')}By department</h3></div><div class="card-body">${barList(r.byDepartment)}</div></div>
      <div class="card"><div class="card-head"><h3>${icon('zap')}By priority</h3></div><div class="card-body">${barList(r.byPriority, { tone: 'amber' })}</div></div>
    </div>
    <div class="card mt"><div class="card-head"><h3>${icon('gauge')}Technician performance</h3></div>
      ${r.byTechnician.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>Technician</th><th class="right">Assigned</th><th class="right">Resolved</th><th class="right">Avg. hours</th><th>SLA met</th><th>Rating</th></tr></thead>
        <tbody>${r.byTechnician.map((x) => `<tr><td><div class="row">${avatar(x.name, 'sm')}<b>${esc(x.name)}</b></div></td><td class="right">${x.assigned}</td><td class="right">${x.resolved}</td>
          <td class="right">${x.avgResolutionHours || 'N/A'}</td>
          <td>${x.slaCompliance == null ? 'N/A' : `<div class="row"><div class="load grow ${x.slaCompliance < 70 ? 'high' : x.slaCompliance < 90 ? 'mid' : ''}"><span data-w="${x.slaCompliance}"></span></div><span class="nowrap">${x.slaCompliance}%</span></div>`}</td>
          <td>${x.avgRating ? `${starsHtml(x.avgRating)} ${x.avgRating}` : 'N/A'}</td></tr>`).join('')}</tbody></table></div>` : emptyState('gauge', 'No assigned tickets in this period')}
    </div>
    <div class="grid g3 mt">
      <div class="card"><div class="card-head"><h3>${icon('star')}Satisfaction ratings</h3></div><div class="card-body">${barList(r.ratings, { tone: 'green' })}</div></div>
      <div class="card"><div class="card-head"><h3>${icon('search')}Root causes</h3></div><div class="card-body">${barList(r.rootCauses, { tone: 'red' })}</div></div>
      <div class="card"><div class="card-head"><h3>${icon('reopen')}Recurring problems</h3><span class="subtle">last 30 days, 3+ tickets</span></div><div class="card-body">
        ${recurringCount ? `
          ${rec.assets.length ? `<b class="subtle">Devices</b>${barList(rec.assets, { tone: 'red' })}` : ''}
          ${rec.locations.length ? `<b class="subtle mt">Location · category</b>${barList(rec.locations, { tone: 'amber' })}` : ''}
          ${rec.users.length ? `<b class="subtle mt">Employee · category</b>${barList(rec.users, { tone: 'amber' })}` : ''}`
          : '<p class="subtle">No recurring problems found.</p>'}</div></div>
    </div>
    <div class="card mt smart-card" id="ml-card"></div>`;
  applyWidths(view);
  loadModel(view);
  $$('[data-f]', view).forEach((b) => b.addEventListener('click', () => ctx.navigate('#/reports' + qs({ from: b.dataset.f, to: b.dataset.t }))));
  $('#apply', view).addEventListener('click', () => ctx.navigate('#/reports' + qs({ from: $('#from', view).value, to: $('#to', view).value })));
  $('#print', view).addEventListener('click', () => window.print());
}

/** Smart Assist (machine learning) - how the model was trained and how accurate it is. */
async function loadModel(view) {
  const box = $('#ml-card', view);
  let m;
  try { m = await get('/api/smart/model'); } catch { if (box) box.remove(); return; }
  if (!box) return;
  const ring = (n, label) => `<div class="ml-ring"><div class="ring" data-p="${n}"><span>${n}%</span></div><div class="subtle">${esc(label)}</div></div>`;
  box.innerHTML = `<div class="card-head"><h3>${icon('sparkles')}Smart Assist · machine learning</h3><span class="subtle">runs on this server · no internet or outside AI service</span></div>
    <div class="card-body ml-grid">
      <div class="ml-rings">${ring(m.categoryAccuracy, 'Category accuracy')}${ring(m.priorityAccuracy, 'Priority accuracy')}</div>
      <dl class="kv">
        <dt>Trained on</dt><dd><b>${m.trainedOn}</b> labelled tickets (${m.starterExamples} starter examples + <b>${m.learnedFromTickets}</b> learned from resolved tickets)</dd>
        <dt>Vocabulary</dt><dd>${m.vocabulary} different words</dd>
        <dt>Method</dt><dd>${esc(m.method)}</dd>
        <dt>Evaluation</dt><dd>${esc(m.evaluation)}</dd>
        <dt>What it does</dt><dd>Predicts category and urgency while staff type · suggests fixes from similar solved tickets · recommends the best technician · detects outages when many people report the same problem</dd>
      </dl>
    </div>
    <p class="subtle ml-note">Accuracy improves automatically as IT resolves more tickets, because every resolved ticket becomes a new training example.</p>`;
  $$('.ring', box).forEach((r) => r.style.setProperty('--p', r.dataset.p));
}
