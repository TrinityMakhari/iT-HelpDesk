// Ticket list, new ticket form and ticket detail page.
import { api, get, post, put, qs } from '../api.js';
import {
  $, $$, esc, icon, nice, ago, fmtDateTime, statusPill, priorityPill, slaBadge, slaInfo, avatar, catIcon, toast,
  modal, busy, emptyState, debounce, fileSize, minutesLabel, duration, applyWidths, starsHtml, formData, confirmBox,
} from '../ui.js';

const STATUS_LABEL = {
  IN_PROGRESS: ['play', 'Start work'], ON_HOLD: ['pause', 'Put on hold'], RESOLVED: ['checkCircle', 'Resolve'],
  CLOSED: ['lock', 'Close'], CANCELLED: ['x', 'Cancel ticket'],
};
const PRIORITY_HELP = {
  LOW: 'Minor issue, I can still work',
  MEDIUM: 'Slows me down, workaround exists',
  HIGH: 'I cannot do my work',
  CRITICAL: 'Many people cannot work',
};
const ALLOWED = '.jpg,.jpeg,.png,.gif,.pdf,.docx,.xlsx,.txt,.log';

// =====================================================================================  LIST
export async function renderList(view, ctx) {
  const q = ctx.query;
  const scope = ctx.isIT ? (q.scope || 'all') : 'mine';
  const page = +(q.page || 0);
  const params = {
    scope, status: q.status, priority: q.priority, categoryId: q.categoryId, assigneeId: q.assigneeId,
    q: q.q, sort: q.sort || (scope === 'assigned' || scope === 'overdue' ? 'priority' : 'newest'), page, size: 15,
  };
  const data = await get('/api/tickets' + qs(params));
  const go = (changes) => {
    const next = { ...q, ...changes };
    if (!('page' in changes)) next.page = 0;
    Object.keys(next).forEach((k) => (next[k] === '' || next[k] == null || (k === 'page' && !next[k])) && delete next[k]);
    ctx.navigate('#/tickets' + qs(next));
  };
  const tabs = [['all', 'All tickets', 'list'], ['assigned', 'Assigned to me', 'user'], ['unassigned', 'Unassigned', 'inbox'],
    ['overdue', 'Overdue', 'alert'], ['mine', 'Raised by me', 'ticket']];
  const opt = (v, label, cur) => `<option value="${esc(v)}" ${String(cur ?? '') === String(v) ? 'selected' : ''}>${esc(label)}</option>`;

  view.innerHTML = `
    <div class="page-head"><div><h1>${ctx.isIT ? 'Tickets' : 'My tickets'}</h1>
      <p>${ctx.isIT ? 'Search, filter and work through support requests.' : 'Track the progress of every problem you reported.'}</p></div>
      <a class="btn primary" href="#/tickets/new">${icon('plus')}New ticket</a></div>
    ${ctx.isIT ? `<div class="tabs">${tabs.map(([k, l, ic]) => `<button class="tab ${scope === k ? 'active' : ''}" data-scope="${k}">${icon(ic, 'sm')}${l}</button>`).join('')}</div>` : ''}
    <div class="card">
      <div class="card-body">
        <form class="filters" id="filters">
          <div class="input-icon grow search-input">${icon('search')}<input class="input" name="q" value="${esc(q.q || '')}" placeholder="Search number, title, description${ctx.isIT ? ', employee or asset tag' : ''}…"></div>
          <select class="input" name="status">${opt('', 'Any status', q.status)}${opt('active', 'Active (not finished)', q.status)}
            ${['OPEN', 'IN_PROGRESS', 'ON_HOLD', 'RESOLVED', 'CLOSED', 'CANCELLED'].map((s) => opt(s, nice(s), q.status)).join('')}</select>
          <select class="input" name="priority">${opt('', 'Any priority', q.priority)}${['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'].map((p) => opt(p, nice(p), q.priority)).join('')}</select>
          <select class="input" name="categoryId">${opt('', 'Any category', q.categoryId)}${ctx.meta.categories.map((c) => opt(c.id, c.name, q.categoryId)).join('')}</select>
          ${ctx.isIT ? `<select class="input" name="assigneeId">${opt('', 'Any technician', q.assigneeId)}${(ctx.meta.technicians || []).map((t) => opt(t.id, t.name, q.assigneeId)).join('')}</select>` : ''}
          <select class="input" name="sort">${opt('newest', 'Newest first', params.sort)}${opt('oldest', 'Oldest first', params.sort)}${opt('priority', 'Priority', params.sort)}${opt('due', 'Due soonest', params.sort)}${opt('updated', 'Recently updated', params.sort)}</select>
          ${Object.keys(q).some((k) => !['scope', 'page'].includes(k)) ? `<button type="button" class="btn ghost" id="clear">${icon('x', 'sm')}Clear</button>` : ''}
        </form>
      </div>
      ${data.items.length ? `<div class="table-wrap"><table class="tbl">
        <thead><tr><th>Ticket</th>${ctx.isIT ? '<th>Requester</th>' : ''}<th>Priority</th><th>Status</th><th>${ctx.isIT ? 'Assigned to' : 'Technician'}</th><th>SLA</th><th>Updated</th></tr></thead>
        <tbody>${data.items.map((t) => `
          <tr class="link" data-id="${t.id}">
            <td><div class="row"><span class="ic-box tone-gray">${catIcon(t.categoryIcon)}</span><div class="grow">
              <span class="t-title">${esc(t.title)}</span><span class="t-sub"><span class="mono">${esc(t.number)}</span> · ${esc(t.category)}</span></div></div></td>
            ${ctx.isIT ? `<td><div class="nowrap">${esc(t.requester.name)}</div><div class="t-sub">${esc(t.department || '')}</div></td>` : ''}
            <td>${priorityPill(t.priority)}</td>
            <td>${statusPill(t.status)}</td>
            <td>${t.assignee ? `<div class="row gap-sm nowrap">${avatar(t.assignee.name, 'sm')}${esc(t.assignee.name)}</div>` : '<span class="subtle">Unassigned</span>'}</td>
            <td>${slaBadge(t)}</td>
            <td class="nowrap subtle">${esc(ago(t.updatedAt))}</td>
          </tr>`).join('')}</tbody></table></div>
        <div class="pager"><span>Showing ${data.page * data.size + 1} to ${data.page * data.size + data.items.length} of ${data.total}</span>
          <div class="row"><button class="btn sm" id="prev" ${data.page === 0 ? 'disabled' : ''}>${icon('left', 'sm')}Previous</button>
          <button class="btn sm" id="next" ${data.page + 1 >= data.totalPages ? 'disabled' : ''}>Next${icon('right', 'sm')}</button></div></div>`
      : emptyState('search', 'No tickets found', q.q || q.status ? 'Try changing the filters.' : 'Nothing here yet.',
        ctx.isIT ? '' : '<a class="btn primary" href="#/tickets/new">Report a problem</a>')}
    </div>`;

  $$('[data-scope]', view).forEach((b) => b.addEventListener('click', () => ctx.navigate('#/tickets' + qs({ scope: b.dataset.scope }))));
  $$('tr[data-id]', view).forEach((tr) => tr.addEventListener('click', () => ctx.navigate('#/tickets/' + tr.dataset.id)));
  const f = $('#filters', view);
  $$('select', f).forEach((s) => s.addEventListener('change', () => go({ [s.name]: s.value })));
  f.addEventListener('submit', (e) => { e.preventDefault(); go({ q: f.q.value.trim() }); });
  f.q.addEventListener('input', debounce(() => go({ q: f.q.value.trim() }), 600));
  $('#clear', view)?.addEventListener('click', () => ctx.navigate('#/tickets' + qs({ scope: q.scope })));
  $('#prev', view)?.addEventListener('click', () => go({ page: page - 1 }));
  $('#next', view)?.addEventListener('click', () => go({ page: page + 1 }));
  if (q.q) { const inp = f.q; inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
}

// =====================================================================================  NEW
export async function renderNew(view, ctx) {
  const cats = ctx.meta.categories.filter((c) => c.active);
  const sla = Object.fromEntries((ctx.meta.sla || []).map((s) => [s.priority, s]));
  let files = [];
  let requester = null;

  view.innerHTML = `
    <a class="back" href="#/tickets">${icon('left', 'sm')}Back to tickets</a>
    <div class="page-head"><div><h1>Report a problem</h1><p>Tell us what is wrong. The more detail you give, the faster we can fix it.</p></div></div>
    <div class="grid split">
      <form class="card card-pad" id="form" novalidate>
        <div class="form-error hidden" id="err"></div>
        ${ctx.isIT ? `
        <div class="field"><label>Logging for</label>
          <div class="row"><label class="check"><input type="radio" name="for" value="me" checked> Myself</label>
            <label class="check"><input type="radio" name="for" value="other"> Another employee (e.g. they phoned in)</label></div>
          <div class="hidden mt-sm relative" id="who-box"><div class="input-icon">${icon('search')}<input class="input" id="who" placeholder="Type the employee's name or email" autocomplete="off"></div>
            <div class="dropdown hidden" id="who-list"></div><div class="hint" id="who-picked"></div></div>
        </div>` : ''}
        <div class="field"><label>What kind of problem is it? <span class="req">*</span></label>
          <div class="tiles" id="cats">${cats.map((c) => `<button type="button" class="tile" data-id="${c.id}" title="${esc(c.description || '')}"><span class="ic">${catIcon(c.icon)}</span>${esc(c.name)}</button>`).join('')}</div></div>
        <div class="field"><label for="title">Short title <span class="req">*</span></label>
          <input class="input" id="title" name="title" maxlength="150" placeholder="e.g. Printer in Block B passage not printing"></div>
        <div class="field"><label for="description">Describe the problem <span class="req">*</span></label>
          <textarea class="input" id="description" name="description" maxlength="5000" rows="6" placeholder="What happened? When did it start? Is there an error message? What have you tried?"></textarea>
          <div class="hint"><span id="count">0</span> / 5000</div></div>
        <div class="smart-panel hidden" id="smart" aria-live="polite"></div>
        <div class="field"><label>How urgent is it? <span class="req">*</span></label>
          <div class="segmented" id="prio">${['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].map((p) => `
            <button type="button" class="seg p-${p} ${p === 'MEDIUM' ? 'selected' : ''}" data-p="${p}"><b>${priorityPill(p).replace('pill', 'pill plain')}</b><small>${PRIORITY_HELP[p]}</small></button>`).join('')}</div>
          <div class="hint" id="sla-hint"></div></div>
        <div class="grid g2">
          <div class="field"><label for="asset">Affected device</label>
            <select class="input" id="asset" name="assetId"><option value="">Not sure / not listed</option></select></div>
          <div class="field"><label for="location">Location</label>
            <input class="input" id="location" name="location" maxlength="120" value="${esc(ctx.me.location || '')}" placeholder="Block and office number"></div>
        </div>
        <div class="field"><label for="phone">Contact number</label>
          <input class="input" id="phone" name="contactPhone" maxlength="30" value="${esc(ctx.me.phone || '')}" placeholder="Phone or extension"></div>
        <div class="field"><label>Screenshots or files</label>
          <div class="dropzone" id="drop">${icon('upload')}<div><b>Click to choose</b> or drag files here</div><div class="subtle">JPG, PNG, PDF, DOCX, XLSX, TXT · max 5 MB each · up to 5 files</div></div>
          <input type="file" id="file" multiple accept="${ALLOWED}" class="hidden">
          <div class="file-list" id="files"></div></div>
        <div class="row between mt"><a class="btn ghost" href="#/tickets">Cancel</a>
          <button class="btn primary" type="submit" id="submit">${icon('check')}Submit ticket</button></div>
      </form>
      <aside class="stack">
        <div class="card"><div class="card-head"><h3>${icon('book')}Quick fixes</h3></div>
          <div class="card-body" id="suggest"><p class="subtle">Start typing your problem and we will suggest help articles that might fix it straight away.</p></div></div>
        <div class="card card-pad"><h3 class="mb">${icon('clock')} Our response targets</h3>
          <div class="kv">${['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'].filter((p) => sla[p]).map((p) => `<dt>${priorityPill(p)}</dt><dd>Reply within ${esc(minutesLabel(sla[p].responseMinutes))}<br><span class="subtle">Fixed within ${esc(minutesLabel(sla[p].resolveMinutes))}</span></dd>`).join('')}</div>
          <p class="subtle mt">Working hours: Monday to Friday, 07:30 to 16:30</p></div>
      </aside>
    </div>`;

  let category = null, priority = 'MEDIUM';
  const form = $('#form', view);
  const showSla = () => {
    const s = sla[priority];
    $('#sla-hint', view).innerHTML = s ? `${icon('clock', 'sm')} We aim to respond within <b>${esc(minutesLabel(s.responseMinutes))}</b> and fix it within <b>${esc(minutesLabel(s.resolveMinutes))}</b>.` : '';
  };
  showSla();
  let manualCat = false, manualPrio = false;
  const pickCat = (cid) => {
    $$('#cats .tile', view).forEach((x) => x.classList.toggle('selected', +x.dataset.id === cid));
    category = cid;
  };
  const pickPrio = (pv) => {
    $$('#prio .seg', view).forEach((x) => x.classList.toggle('selected', x.dataset.p === pv));
    priority = pv;
    showSla();
  };
  $$('#cats .tile', view).forEach((b) => b.addEventListener('click', () => { manualCat = true; pickCat(+b.dataset.id); }));
  $$('#prio .seg', view).forEach((b) => b.addEventListener('click', () => { manualPrio = true; pickPrio(b.dataset.p); }));

  // Smart Assist: machine learning predicts the category and priority while the person types
  const smartPanel = $('#smart', view);
  let lastSmart = null;
  const drawSmart = (r) => {
    lastSmart = r;
    if (!r || !r.ready || !r.category) { smartPanel.classList.add('hidden'); return; }
    const c = r.category, pr = r.priority;
    const catApplied = category === c.id, prioApplied = priority === pr.value;
    smartPanel.classList.remove('hidden');
    smartPanel.innerHTML = `
      <div class="smart-head">${icon('sparkles', 'sm')}<b>Smart Assist</b><span class="subtle">machine learning · trained on ${r.trainedOn} tickets</span></div>
      <div class="smart-row"><span class="subtle">Looks like</span><span class="tag strong">${esc(c.name)}</span>${confBar(c.confidence)}
        ${catApplied ? `<span class="ok-note">${icon('check', 'sm')}selected</span>` : ''}</div>
      <div class="smart-row"><span class="subtle">Urgency</span>${priorityPill(pr.value)}${confBar(pr.confidence)}
        ${prioApplied ? `<span class="ok-note">${icon('check', 'sm')}selected</span>` : ''}</div>
      ${r.because && r.because.length ? `<div class="smart-why">Because you mentioned: ${r.because.map((w) => `<span class="chip">${esc(w)}</span>`).join('')}${pr.reason ? ` · <span class="subtle">${esc(pr.reason)}</span>` : ''}</div>` : ''}
      ${!catApplied || !prioApplied ? `<button type="button" class="btn sm" id="smart-apply">${icon('sparkles', 'sm')}Use these suggestions</button>` : ''}
      ${r.myOpenSimilar && r.myOpenSimilar.length ? `<div class="smart-warn">${icon('alert', 'sm')}<span>You already have an open ticket that looks the same: ${r.myOpenSimilar.map((x) => `<a href="#/tickets/${x.id}">${esc(x.number)}</a>`).join(', ')}. Add a comment there instead of logging a new one.</span></div>` : ''}
      ${r.similarOthers > 0 ? `<div class="smart-info">${icon('radar', 'sm')}<span><b>${r.similarOthers} colleague${r.similarOthers === 1 ? '' : 's'}</b> reported something similar in the last 24 hours. IT may already be working on it, you can still submit your ticket.</span></div>` : ''}`;
    const btn = $('#smart-apply', smartPanel);
    if (btn) btn.addEventListener('click', () => { pickCat(c.id); pickPrio(pr.value); manualCat = true; manualPrio = true; drawSmart(lastSmart); });
  };
  const confBar = (n) => `<span class="conf" title="${n}% confident"><span data-w="${n}"></span></span><span class="subtle">${n}%</span>`;
  const smart = debounce(async () => {
    const ti = $('#title', view), de = $('#description', view);
    if (!ti || !de) return;
    if ((ti.value + ' ' + de.value).trim().split(/\s+/).length < 2) return;
    try {
      const r = await post('/api/smart/analyse', { title: ti.value, description: de.value });
      if (!$('#smart', view)) return;
      if (r && r.category) {
        if (!manualCat && r.category.confidence >= 45) pickCat(r.category.id);
        if (!manualPrio && r.priority && r.priority.confidence >= 45) pickPrio(r.priority.value);
      }
      drawSmart(r);
      applyWidths(smartPanel);
    } catch { /* Smart Assist is optional - the form works without it */ }
  }, 650);
  $('#description', view).addEventListener('input', (e) => { $('#count', view).textContent = e.target.value.length; });

  const loadAssets = async (userId) => {
    const sel = $('#asset', view);
    sel.innerHTML = '<option value="">Not sure / not listed</option>';
    try {
      const list = await get('/api/assets/mine' + (userId ? '?userId=' + userId : ''));
      sel.innerHTML += list.map((a) => `<option value="${a.id}">${esc(a.assetTag)} · ${esc(a.makeModel || a.type)}</option>`).join('');
      if (list.length === 1) sel.value = list[0].id;
    } catch { /* ignore */ }
  };
  loadAssets();

  // Suggestions from the knowledge base
  const suggest = debounce(async () => {
    const ti = $('#title', view), de = $('#description', view);
    if (!ti || !de) return; // the user already left the form
    const text = (ti.value + ' ' + de.value).trim();
    if (text.length < 6) return;
    try {
      const list = await get('/api/kb/suggest?q=' + encodeURIComponent(text.slice(0, 300)));
      $('#suggest', view).innerHTML = list.length
        ? `<p class="subtle">These articles might solve it right away:</p>${list.map((a) => `<a class="suggest" href="#/kb/${a.id}" target="_blank" rel="noopener"><b>${esc(a.title)}</b><span class="subtle">${esc(a.summary || '')}</span></a>`).join('')}`
        : '<p class="subtle">No matching articles. Please submit your ticket and a technician will help.</p>';
    } catch { /* ignore */ }
  }, 500);
  $('#title', view).addEventListener('input', suggest);
  $('#description', view).addEventListener('input', suggest);
  $('#title', view).addEventListener('input', smart);
  $('#description', view).addEventListener('input', smart);

  // On behalf of another employee (IT staff)
  if (ctx.isIT) {
    $$('input[name=for]', view).forEach((r) => r.addEventListener('change', () => {
      const other = r.value === 'other' && r.checked;
      $('#who-box', view).classList.toggle('hidden', !other);
      if (!other) { requester = null; $('#who-picked', view).textContent = ''; loadAssets(); }
    }));
    const list = $('#who-list', view);
    $('#who', view).addEventListener('input', debounce(async (e) => {
      const term = e.target.value.trim();
      if (term.length < 2) return list.classList.add('hidden');
      const people = await get('/api/meta/employees?q=' + encodeURIComponent(term));
      list.innerHTML = people.length ? people.map((p) => `<button type="button" class="dd-item" data-id="${p.id}" data-name="${esc(p.name)}">${avatar(p.name, 'sm')}<span>${esc(p.name)}<br><span class="subtle">${esc(p.email)}</span></span></button>`).join('')
        : '<div class="card-body subtle">No active employee found.</div>';
      list.classList.remove('hidden');
      $$('[data-id]', list).forEach((b) => b.addEventListener('click', () => {
        requester = +b.dataset.id;
        $('#who', view).value = b.dataset.name;
        $('#who-picked', view).innerHTML = `${icon('check', 'sm')} Ticket will be logged for <b>${esc(b.dataset.name)}</b>`;
        list.classList.add('hidden');
        loadAssets(requester);
      }));
    }, 300));
  }

  // Files
  const fileInput = $('#file', view);
  const drawFiles = () => {
    $('#files', view).innerHTML = files.map((f, i) => `<div class="file-item">${icon('file', 'sm')}<span class="grow">${esc(f.name)}</span><span class="subtle">${fileSize(f.size)}</span>
      <button type="button" class="btn ghost sm" data-rm="${i}" aria-label="Remove">${icon('x', 'sm')}</button></div>`).join('');
    $$('[data-rm]', view).forEach((b) => b.addEventListener('click', () => { files.splice(+b.dataset.rm, 1); drawFiles(); }));
  };
  const addFiles = (list) => {
    for (const f of list) {
      const ext = f.name.split('.').pop().toLowerCase();
      if (!ALLOWED.includes('.' + ext)) { toast(`${f.name}: file type not allowed`, 'error'); continue; }
      if (f.size > 5 * 1024 * 1024) { toast(`${f.name} is larger than 5 MB`, 'error'); continue; }
      if (files.length >= 5) { toast('You can attach up to 5 files', 'error'); break; }
      files.push(f);
    }
    drawFiles();
  };
  const drop = $('#drop', view);
  drop.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', () => { addFiles(fileInput.files); fileInput.value = ''; });
  drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); addFiles(e.dataTransfer.files); });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = $('#err', view);
    const d = formData(form);
    const problems = [];
    if (!category) problems.push('choose what kind of problem it is');
    if (!d.title || d.title.length < 5) problems.push('give a title of at least 5 characters');
    if (!d.description || d.description.length < 10) problems.push('describe the problem (at least 10 characters)');
    if (ctx.isIT && $('input[name=for]:checked', view).value === 'other' && !requester) problems.push('choose the employee');
    if (problems.length) {
      err.innerHTML = `${icon('alert', 'sm')}<span>Please ${esc(problems.join(', '))}.</span>`;
      err.classList.remove('hidden');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    err.classList.add('hidden');
    const btn = $('#submit', view);
    busy(btn, true);
    try {
      const t = await post('/api/tickets', {
        title: d.title, description: d.description, categoryId: category, priority,
        assetId: d.assetId ? +d.assetId : null, location: d.location, contactPhone: d.contactPhone, requesterId: requester,
      });
      if (files.length) {
        const fd = new FormData();
        files.forEach((f) => fd.append('files', f));
        try { await api(`/api/tickets/${t.summary.id}/attachments`, { method: 'POST', form: fd }); } catch (ex) { toast('Ticket created, but files were not uploaded: ' + ex.message, 'error'); }
      }
      toast(`Ticket ${t.summary.number} submitted`);
      ctx.navigate('#/tickets/' + t.summary.id);
    } catch (ex) {
      err.innerHTML = `${icon('alert', 'sm')}<span>${esc(ex.message)}</span>`;
      err.classList.remove('hidden');
      busy(btn, false);
    }
  });
}

// =====================================================================================  DETAIL
export async function renderDetail(view, ctx) {
  const id = ctx.params.id;
  let t = await get('/api/tickets/' + id);
  let canned = null;

  const refresh = async (data) => { t = data || await get('/api/tickets/' + id); draw(); };
  const run = async (fn, okMsg) => {
    try {
      const data = await fn();
      if (okMsg) toast(okMsg);
      await refresh(data);
    } catch (ex) {
      toast(ex.message, 'error');
      if (ex.status === 409) await refresh();
      throw ex;
    }
  };

  function draw() {
    const s = t.summary, p = t.permissions, info = slaInfo(s);
    const actions = [];
    if (p.canTake) actions.push(`<button class="btn soft" data-act="take">${icon('hand', 'sm')}Take ticket</button>`);
    p.statuses.forEach((st) => {
      const [ic, label] = STATUS_LABEL[st] || ['refresh', nice(st)];
      const cls = st === 'RESOLVED' ? 'success' : st === 'CANCELLED' ? 'ghost' : st === 'IN_PROGRESS' ? 'primary' : '';
      actions.push(`<button class="btn ${cls}" data-status="${st}">${icon(ic, 'sm')}${label === 'Start work' && s.status === 'RESOLVED' ? 'Back to in progress' : label}</button>`);
    });
    if (p.canAssign) actions.push(`<button class="btn" data-act="assign">${icon('user', 'sm')}${s.assignee ? 'Reassign' : 'Assign'}</button>`);
    if (p.canEdit) actions.push(`<button class="btn" data-act="edit">${icon('edit', 'sm')}Edit</button>`);
    if (p.canLogTime) actions.push(`<button class="btn" data-act="time">${icon('clock', 'sm')}Log time</button>`);
    if (p.canMerge) actions.push(`<button class="btn ghost" data-act="merge">${icon('merge', 'sm')}Merge duplicate</button>`);
    if (p.canConfirm) actions.push(`<button class="btn success" data-act="confirm">${icon('check', 'sm')}Yes, it is fixed</button>`);
    if (p.canReopen) actions.push(`<button class="btn" data-act="reopen">${icon('reopen', 'sm')}Not fixed? Reopen</button>`);
    if (p.canCancel) actions.push(`<button class="btn ghost" data-act="cancel">${icon('x', 'sm')}Cancel ticket</button>`);
    if (ctx.isIT) actions.push(`<a class="btn ghost" href="print.html?id=${s.id}" target="_blank" rel="noopener">${icon('printer', 'sm')}Job card</a>`);

    const thread = t.comments.map((c) => {
      const it = c.author.role !== 'EMPLOYEE';
      return `<div class="msg ${c.internal ? 'internal' : it ? 'it' : ''}">${avatar(c.author.name)}
        <div class="bubble"><div class="who"><b>${esc(c.author.name)}</b>${it ? '<span class="tag">IT</span>' : ''}${c.internal ? `<span class="tag">${icon('lock', 'sm')} Internal note</span>` : ''}<span class="subtle">${esc(fmtDateTime(c.createdAt))}</span></div>
        <div class="body">${esc(c.body)}</div></div></div>`;
    }).join('');

    view.innerHTML = `
      <a class="back" href="#/tickets">${icon('left', 'sm')}Back to tickets</a>
      ${t.mergedInto ? `<div class="form-ok">${icon('merge', 'sm')}<span>This ticket is a duplicate. Follow <a href="#/tickets/${t.mergedIntoId}">${esc(t.mergedInto)}</a> for updates.</span></div>` : ''}
      <div class="card">
        <div class="t-header">
          <div class="row between wrap"><span class="mono subtle">${esc(s.number)} · ${esc(s.category)}</span><span class="subtle">Opened ${esc(fmtDateTime(s.createdAt))}</span></div>
          <h1>${esc(s.title)}</h1>
          <div class="t-meta">${statusPill(s.status)} ${priorityPill(s.priority)} ${slaBadge(s)}
            ${s.assignee ? `<span class="row gap-sm subtle">${avatar(s.assignee.name, 'sm')}${esc(s.assignee.name)}</span>` : '<span class="tag">Unassigned</span>'}</div>
        </div>
        ${actions.length ? `<div class="actions">${actions.join('')}</div>` : ''}
      </div>
      <div class="grid split mt">
        <div class="stack">
          <div class="card"><div class="card-head"><h3>${icon('file')}Problem description</h3><span class="subtle">by ${esc(t.requesterInfo.name)}${t.createdBy && t.createdBy.id !== t.requesterInfo.id ? ` · logged by ${esc(t.createdBy.name)}` : ''}</span></div>
            <div class="card-body desc">${esc(t.description)}</div>
            ${t.attachments.length ? `<div class="card-body"><div class="file-list">${t.attachments.map((a) => `
              <a class="file-item" href="/api/attachments/${a.id}">${icon('clip', 'sm')}<span class="grow">${esc(a.name)}</span><span class="subtle">${fileSize(a.size)} · ${esc(a.uploadedBy)}</span>${icon('download', 'sm')}</a>`).join('')}</div></div>` : ''}
          </div>
          ${ctx.isIT && ['OPEN', 'IN_PROGRESS', 'ON_HOLD'].includes(s.status) ? `<div class="card troubleshoot" id="ts-box"><div class="card-head"><h3>${icon('sparkles')}Smart troubleshooting</h3><span class="subtle">finding how similar problems were solved…</span></div></div>` : ''}
          ${t.resolutionNotes && ['RESOLVED', 'CLOSED'].includes(s.status) ? `<div class="resolution"><b class="row gap-sm">${icon('checkCircle', 'sm')}Solution</b><div class="desc mt-sm">${esc(t.resolutionNotes)}</div>
            ${t.rootCause && ctx.isIT ? `<div class="subtle mt-sm">Root cause: ${esc(t.rootCause)}</div>` : ''}</div>` : ''}
          ${p.canConfirm ? `<div class="card card-pad"><div class="row between wrap"><div><h3>Is your problem fixed?</h3><p class="muted">Please confirm, or reopen the ticket if it still is not working.</p></div>
            <div class="row"><button class="btn success" data-act="confirm">${icon('check', 'sm')}Yes, it is fixed</button><button class="btn" data-act="reopen">${icon('reopen', 'sm')}Not fixed</button></div></div></div>` : ''}
          <div class="card"><div class="card-head"><h3>${icon('message')}Conversation</h3><span class="subtle">${t.comments.length} message(s)</span></div>
            <div class="card-body"><div class="thread">${thread || '<p class="subtle">No messages yet.</p>'}</div>
            ${p.canComment ? `
              <div class="composer mt" id="composer">
                <textarea class="input" id="reply" maxlength="4000" placeholder="${ctx.isIT ? 'Write a reply to the employee…' : 'Add more information or ask a question…'}"></textarea>
                <div class="composer-bar">
                  ${p.canInternal ? `<label class="check"><input type="checkbox" id="internal"> ${icon('lock', 'sm')} Internal note (IT only)</label>
                    <select class="input" id="canned"><option value="">Insert template…</option></select>` : ''}
                  ${p.canUpload ? `<button type="button" class="btn ghost sm" id="attach">${icon('clip', 'sm')}Attach</button><input type="file" id="attach-file" multiple accept="${ALLOWED}" class="hidden">` : ''}
                  <span class="grow"></span>
                  <button class="btn primary sm" id="send">${icon('send', 'sm')}Send</button>
                </div>
              </div>` : `<p class="subtle mt">${s.status === 'CLOSED' || s.status === 'CANCELLED' ? 'This ticket is closed.' : ''}</p>`}
            </div></div>
        </div>
        <aside class="stack">
          ${['OPEN', 'IN_PROGRESS', 'ON_HOLD'].includes(s.status) ? `<div class="card card-pad">
            <div class="row between"><b>Resolution target</b>${slaBadge(s)}</div>
            <div class="sla-bar ${info.cls}"><span data-w="${info.pct}"></span></div>
            <div class="subtle mt-sm">Due ${esc(fmtDateTime(s.resolveDue))}${t.onHold ? ' · timer paused while on hold' : t.workingMinutesLeft > 0 ? ` · ${esc(duration(t.workingMinutesLeft))} working time left` : ''}</div>
            <div class="subtle">First response ${s.firstResponseAt ? esc(fmtDateTime(s.firstResponseAt)) : `due ${esc(fmtDateTime(s.responseDue))}`}</div></div>` : ''}
          ${ctx.isIT ? `<div class="card card-pad smart-card" id="smart-box"><h3 class="mb">${icon('sparkles')} Smart Assist</h3><p class="subtle">Looking for similar tickets…</p></div>` : ''}
          ${p.canRate ? `<div class="card card-pad" id="rate-box"><h3>How did we do?</h3><p class="muted">Rate the help you received.</p>
            <div class="stars" id="stars">${[1, 2, 3, 4, 5].map((n) => `<button type="button" data-n="${n}" aria-label="${n} stars">${icon('star')}</button>`).join('')}</div>
            <textarea class="input mt-sm hidden" id="rate-comment" maxlength="500" rows="2" placeholder="Optional comment"></textarea>
            <button class="btn primary sm mt-sm hidden" id="rate-send">Submit rating</button></div>`
          : s.rating ? `<div class="card card-pad"><b>Employee rating</b><div class="mt-sm">${starsHtml(s.rating, false)}</div>${t.ratingComment ? `<p class="muted mt-sm">“${esc(t.ratingComment)}”</p>` : ''}</div>` : ''}
          <div class="card card-pad"><h3 class="mb">Details</h3>
            <dl class="kv">
              <dt>Requester</dt><dd>${esc(t.requesterInfo.name)}<br><span class="subtle">${esc(t.requesterInfo.email)}</span></dd>
              <dt>Department</dt><dd>${esc(t.requesterInfo.department || 'N/A')}</dd>
              <dt>Location</dt><dd>${esc(s.location || 'N/A')}</dd>
              <dt>Contact</dt><dd>${esc(t.contactPhone || 'N/A')}</dd>
              <dt>Device</dt><dd>${t.asset ? (ctx.isIT ? `<a href="#/assets/${t.asset.id}">${esc(t.asset.assetTag)}</a>` : esc(t.asset.assetTag)) + `<br><span class="subtle">${esc(t.asset.makeModel || t.asset.type)}</span>` : 'N/A'}</dd>
              <dt>Category</dt><dd>${esc(s.category)}</dd>
              <dt>Created</dt><dd>${esc(fmtDateTime(s.createdAt))}</dd>
              ${s.resolvedAt ? `<dt>Resolved</dt><dd>${esc(fmtDateTime(s.resolvedAt))}</dd>` : ''}
              ${t.closedAt ? `<dt>Closed</dt><dd>${esc(fmtDateTime(t.closedAt))}</dd>` : ''}
            </dl></div>
          ${ctx.isIT && (t.timeLogs.length || p.canLogTime) ? `<div class="card card-pad"><div class="row between mb"><h3>Time spent</h3><b>${esc(duration(t.totalMinutes))}</b></div>
            ${t.timeLogs.length ? t.timeLogs.map((l) => `<div class="row between subtle mb"><span>${esc(l.user)} · ${esc(l.note || 'Work')}</span><span>${esc(duration(l.minutes))}</span></div>`).join('') : '<p class="subtle">No time logged yet.</p>'}</div>` : ''}
          <div class="card card-pad"><h3 class="mb">Activity</h3>
            <div class="timeline">${t.history.slice().reverse().map((h) => `<div class="tl ${h.internal ? 'internal' : ''}"><b>${esc(h.action)}</b> · ${esc(h.actor)}
              ${h.detail ? `<div class="muted">${esc(h.detail)}</div>` : ''}<div class="when">${esc(fmtDateTime(h.createdAt))}</div></div>`).join('')}</div></div>
        </aside>
      </div>`;
    applyWidths(view);
    bind();
    drawInsight();
  }

  // Smart troubleshooting (IT only): learned fixes + likely causes + a step-by-step checklist
  function drawTroubleshooting(x) {
    const box = $('#ts-box', view);
    if (!box) return;
    const p = t.permissions;
    const fixes = x.fixes || [], guides = x.playbooks || [], causes = x.causes || [];
    const key = (i) => `ts-${id}-${i}`;
    const done = (i) => { try { return localStorage.getItem(key(i)) === '1'; } catch { return false; } };
    const g = guides[0];
    const canResolve = (p.statuses || []).includes('RESOLVED');
    const stars = (n) => n ? ' · ' + '★'.repeat(n) + '☆'.repeat(5 - n) : '';
    const took = (h) => h < 1 ? `${Math.max(1, Math.round(h * 60))} min` : `${h} h`;
    box.innerHTML = `<div class="card-head"><h3>${icon('sparkles')}Smart troubleshooting</h3>
        <span class="subtle">${x.solvedSimilar ? `learned from ${x.solvedSimilar} similar solved ticket${x.solvedSimilar === 1 ? '' : 's'}${x.avgFixHours != null ? ` · usually fixed in ${took(x.avgFixHours)}` : ''}` : 'step-by-step guide'}</span></div>
      <div class="card-body">
        <div class="ts-sec"><b>${icon('reopen', 'sm')}What fixed similar problems here</b>
          ${fixes.length ? fixes.map((f, i) => `<div class="ts-fix">
            <div class="ts-fix-top"><span class="ts-rank">${i + 1}</span><div class="grow"><div class="fix-text">${esc(f.fix)}</div>
              ${f.notes && f.notes.length ? `<ul class="ts-notes">${f.notes.map((n) => `<li>${icon('lock', 'sm')}${esc(n)}</li>`).join('')}</ul>` : ''}
              <div class="subtle">From <a href="#/tickets/${f.id}">${esc(f.number)}</a> · ${f.similarity}% similar${f.by ? ' · by ' + esc(f.by) : ''}${f.hours != null ? ` · fixed in ${took(f.hours)}` : ''}${f.rootCause ? ' · cause: ' + esc(f.rootCause) : ''}${f.confirmed ? ' · <span class="ok-note">confirmed by employee</span>' : ''}<span class="stars-txt">${stars(f.rating)}</span></div></div>
              ${canResolve ? `<button class="btn sm" data-usefix="${i}">${icon('check', 'sm')}Use this fix</button>` : ''}</div></div>`).join('')
            : '<p class="subtle">No similar tickets have been solved here yet. Follow the guide below, when you resolve this ticket, Smart Assist learns your fix for next time.</p>'}
        </div>
        ${causes.length || (g && g.causes.length) ? `<div class="ts-sec"><b>${icon('search', 'sm')}Likely causes</b><div class="ts-causes">
          ${causes.length ? causes.map((c) => `<span class="chip strong">${esc(c.cause)} <span class="subtle">${c.percent}%</span></span>`).join('') + '<span class="subtle"> from past tickets</span>'
            : g.causes.map((c) => `<span class="chip">${esc(c)}</span>`).join('')}</div>
          ${causes.length && g && g.causes.length ? `<div class="subtle mt-sm">Also check: ${g.causes.map((c) => esc(c)).join(' · ')}</div>` : ''}</div>` : ''}
        ${g ? `<div class="ts-sec"><div class="row between wrap"><b>${icon('list', 'sm')}Step-by-step: ${esc(g.title)}</b><span class="subtle">${g.match}% match</span></div>
          <ol class="ts-steps">${g.steps.map((st, i) => `<li class="${done(i) ? 'done' : ''}"><label><input type="checkbox" data-step="${i}" ${done(i) ? 'checked' : ''}><span>${esc(st)}</span></label></li>`).join('')}</ol>
          ${g.escalate ? `<div class="smart-warn">${icon('alert', 'sm')}<span><b>Escalate if:</b> ${esc(g.escalate)}</span></div>` : ''}
          ${guides[1] ? `<details class="ts-more"><summary>Also possible: ${esc(guides[1].title)} (${guides[1].match}% match)</summary>
            <ol class="ts-steps plain">${guides[1].steps.map((st) => `<li>${esc(st)}</li>`).join('')}</ol></details>` : ''}
          <div class="row wrap mt">${p.canComment && p.canInternal ? `<button class="btn sm" id="ts-note">${icon('lock', 'sm')}Save progress as internal note</button>` : ''}
            <span class="subtle">Your ticks are saved on this computer.</span></div></div>` : ''}
      </div>`;
    $$('[data-step]', box).forEach((c) => c.addEventListener('change', () => {
      try { localStorage.setItem(key(c.dataset.step), c.checked ? '1' : '0'); } catch { /* storage blocked */ }
      c.closest('li').classList.toggle('done', c.checked);
    }));
    $$('[data-usefix]', box).forEach((b) => b.addEventListener('click', () => {
      const f = fixes[+b.dataset.usefix];
      changeStatus('RESOLVED', { text: f.fix, cause: f.rootCause });
    }));
    const note = $('#ts-note', box);
    if (note && g) note.addEventListener('click', () => {
      const lines = g.steps.map((st, i) => `${done(i) ? '[x]' : '[ ]'} ${i + 1}. ${st}`);
      const r = $('#reply', view), chk = $('#internal', view);
      if (!r) return;
      r.value = `Troubleshooting checklist: ${g.title}\n` + lines.join('\n');
      if (chk && !chk.checked) { chk.checked = true; chk.dispatchEvent(new Event('change')); }
      r.focus();
      r.scrollIntoView({ block: 'center' });
      toast('Checklist copied into an internal note, add your findings and click Send');
    });
  }

  // Smart Assist (IT only): how similar tickets were fixed, similar tickets and the best technician
  let insight = null;
  async function drawInsight() {
    const box = $('#smart-box', view);
    if (!box) return;
    if (!insight) {
      try { insight = await get('/api/smart/tickets/' + id); } catch { box.remove(); return; }
    }
    const b = $('#smart-box', view);
    if (!b) return;
    const s = t.summary, p = t.permissions, x = insight;
    const fixes = x.fixes || [], similar = x.similar || [], best = x.bestTechnician;
    const wrongCat = x.predictedCategory && x.predictedCategory.name !== s.category && x.predictedCategory.confidence >= 70;
    b.innerHTML = `<h3 class="mb">${icon('sparkles')} Smart Assist</h3>
      ${$('#ts-box', view) ? '' : fixes.length ? `<div class="smart-sec"><b>How a similar ticket was fixed</b>${fixes.slice(0, 2).map((f) => `
        <div class="fix"><div class="fix-text">${esc(f.fix)}</div>
          <div class="subtle">From <a href="#/tickets/${f.id}">${esc(f.number)}</a> · ${f.similarity}% similar${f.by ? ' · fixed by ' + esc(f.by) : ''}${f.rootCause ? ' · cause: ' + esc(f.rootCause) : ''}</div></div>`).join('')}</div>`
        : '<p class="subtle">No similar solved tickets yet.</p>'}
      ${best && p.canAssign && ['OPEN', 'IN_PROGRESS', 'ON_HOLD'].includes(s.status) && (!s.assignee || s.assignee.id !== best.id) ? `<div class="smart-sec"><b>Best technician</b>
        <div class="row between"><span class="row gap-sm">${avatar(best.name, 'sm')}<span>${esc(best.name)}<br><span class="subtle">${esc(best.reason)}</span></span></span>
        <button class="btn sm" id="smart-assign">Assign</button></div></div>` : ''}
      ${wrongCat ? `<div class="smart-warn">${icon('alert', 'sm')}<span>This looks more like <b>${esc(x.predictedCategory.name)}</b> (${x.predictedCategory.confidence}%). Check the category.</span></div>` : ''}
      ${similar.length ? `<div class="smart-sec"><b>Similar tickets</b>${similar.map((o) => `<a class="sim" href="#/tickets/${o.id}"><span>${esc(o.number)} · ${esc(o.title)}</span><span class="row gap-sm">${statusPill(o.status)}<span class="subtle">${o.similarity}%</span></span></a>`).join('')}</div>` : ''}
      <div class="subtle smart-foot">Learned from ${x.trainedOn} tickets · runs on this server, no internet needed</div>`;
    drawTroubleshooting(x);
    const a = $('#smart-assign', b);
    if (a) a.addEventListener('click', () => run(() => post(`/api/tickets/${id}/assign`, { version: t.version, assigneeId: best.id,
      reason: 'Smart Assist recommendation: ' + best.reason }), 'Assigned to ' + best.name).catch(() => {}));
  }

  function bind() {
    $$('[data-status]', view).forEach((b) => b.addEventListener('click', () => changeStatus(b.dataset.status)));
    $$('[data-act]', view).forEach((b) => b.addEventListener('click', () => actions[b.dataset.act]()));

    const send = $('#send', view);
    if (send) {
      const internal = $('#internal', view);
      internal?.addEventListener('change', () => $('#composer', view).classList.toggle('internal', internal.checked));
      send.addEventListener('click', async () => {
        const body = $('#reply', view).value.trim();
        if (!body) return toast('Write a message first', 'error');
        busy(send, true);
        try { await run(() => post(`/api/tickets/${id}/comments`, { body, internal: !!internal?.checked }), internal?.checked ? 'Internal note added' : 'Message sent'); } catch { busy(send, false); }
      });
      const sel = $('#canned', view);
      if (sel) {
        (async () => {
          canned = canned || await get('/api/canned').catch(() => []);
          sel.innerHTML += canned.map((c) => `<option value="${c.id}">${esc(c.title)}</option>`).join('');
        })();
        sel.addEventListener('change', () => {
          const c = canned.find((x) => String(x.id) === sel.value);
          if (c) { const r = $('#reply', view); r.value = (r.value ? r.value + '\n\n' : '') + c.body; r.focus(); }
          sel.value = '';
        });
      }
      const attach = $('#attach', view), af = $('#attach-file', view);
      attach?.addEventListener('click', () => af.click());
      af?.addEventListener('change', async () => {
        if (!af.files.length) return;
        const fd = new FormData();
        Array.from(af.files).forEach((f) => fd.append('files', f));
        busy(attach, true);
        try { await run(() => api(`/api/tickets/${id}/attachments`, { method: 'POST', form: fd }), 'File(s) attached'); } catch { busy(attach, false); }
      });
    }

    const stars = $('#stars', view);
    if (stars) {
      let rating = 0;
      $$('button', stars).forEach((b) => {
        b.addEventListener('mouseenter', () => $$('button', stars).forEach((x) => x.classList.toggle('on', +x.dataset.n <= +b.dataset.n)));
        b.addEventListener('click', () => { rating = +b.dataset.n; $('#rate-comment', view).classList.remove('hidden'); $('#rate-send', view).classList.remove('hidden'); });
      });
      stars.addEventListener('mouseleave', () => $$('button', stars).forEach((x) => x.classList.toggle('on', +x.dataset.n <= rating)));
      $('#rate-send', view).addEventListener('click', () => run(() => post(`/api/tickets/${id}/rate`, { rating, comment: $('#rate-comment', view).value }), 'Thank you for your feedback!').catch(() => {}));
    }
  }

  async function changeStatus(status, prefill = null) {
    if (status === 'RESOLVED') {
      const pf = prefill || {};
      const causesList = ['Faulty hardware', 'Driver issue', 'Software bug', 'Configuration', 'Network equipment', 'Expired password', 'Consumables (toner/paper)', 'User error / training', 'Third-party / supplier', 'Other'];
      return modal({
        title: 'Resolve ticket', submitText: 'Mark as resolved', submitClass: 'success',
        body: `<div class="field"><label>What did you do to fix it? <span class="req">*</span></label>
            <textarea class="input" name="resolutionNotes" rows="4" maxlength="3000" placeholder="The employee will see this.">${esc(pf.text || '')}</textarea>
            ${pf.text ? `<div class="hint">${icon('sparkles', 'sm')} Filled in from a similar solved ticket, edit it to match what you actually did.</div>` : ''}</div>
          <div class="field"><label>Root cause</label><select class="input" name="rootCause"><option value="">Choose…</option>
            ${causesList.map((r) => `<option ${pf.cause === r ? 'selected' : ''}>${r}</option>`).join('')}</select>
            <div class="hint">Helps find recurring problems in reports.</div></div>`,
        onSubmit: async (f, close) => {
          const d = formData(f);
          await run(() => post(`/api/tickets/${id}/status`, { version: t.version, status, resolutionNotes: d.resolutionNotes, rootCause: d.rootCause }), 'Ticket resolved, the employee has been notified');
          close();
        },
      });
    }
    if (status === 'ON_HOLD' || status === 'CANCELLED') {
      return modal({
        title: status === 'ON_HOLD' ? 'Put ticket on hold' : 'Cancel ticket', submitText: status === 'ON_HOLD' ? 'Put on hold' : 'Cancel ticket',
        submitClass: status === 'CANCELLED' ? 'danger' : 'primary',
        body: `<div class="field"><label>Reason (the employee will see this)</label><textarea class="input" name="note" rows="3" maxlength="1000" placeholder="${status === 'ON_HOLD' ? 'e.g. Waiting for replacement toner from supplier' : 'e.g. Duplicate request / not an IT issue'}"></textarea></div>
          ${status === 'ON_HOLD' ? '<p class="subtle">The SLA timer pauses while the ticket is on hold.</p>' : ''}`,
        onSubmit: async (f, close) => {
          const d = formData(f);
          if (status === 'ON_HOLD' && !d.note) throw new Error('Give a reason so the employee knows what is needed.');
          await run(() => post(`/api/tickets/${id}/status`, { version: t.version, status, note: d.note }), 'Status updated');
          close();
        },
      });
    }
    const label = (STATUS_LABEL[status] || [, nice(status)])[1];
    if (status === 'CLOSED' && !(await confirmBox('Close ticket?', 'Closing means no more work will be done on this ticket.', { okText: 'Close ticket' }))) return;
    try { await run(() => post(`/api/tickets/${id}/status`, { version: t.version, status }), `${label}: done`); } catch { /* shown */ }
  }

  const actions = {
    take: () => run(() => post(`/api/tickets/${id}/assign`, { version: t.version, assigneeId: ctx.me.id }), 'Ticket assigned to you').catch(() => {}),
    assign: () => modal({
      title: t.summary.assignee ? 'Reassign ticket' : 'Assign ticket', submitText: 'Assign',
      body: `<div class="field"><label>Technician</label><select class="input" name="assigneeId">${(ctx.meta.technicians || []).filter((x) => !t.summary.assignee || x.id !== t.summary.assignee.id).map((x) => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select>
        <div class="hint">Tip: check <a href="#/workload">Technician workload</a> to balance work fairly.</div></div>
        ${t.summary.assignee ? '<div class="field"><label>Reason for reassigning <span class="req">*</span></label><input class="input" name="reason" maxlength="500" placeholder="e.g. Thabo is on leave"></div>' : ''}`,
      onSubmit: async (f, close) => {
        const d = formData(f);
        await run(() => post(`/api/tickets/${id}/assign`, { version: t.version, assigneeId: +d.assigneeId, reason: d.reason }), 'Ticket assigned');
        close();
      },
    }),
    edit: async () => {
      let assetOptions = '<option value="">None</option>';
      try {
        const list = await get('/api/assets');
        assetOptions += list.map((a) => `<option value="${a.id}" ${t.asset && t.asset.id === a.id ? 'selected' : ''}>${esc(a.assetTag)} · ${esc(a.makeModel || a.type)}${a.assignedTo ? ' (' + esc(a.assignedTo.name) + ')' : ''}</option>`).join('');
      } catch { /* ignore */ }
      modal({
        title: 'Edit ticket', submitText: 'Save changes',
        body: `<div class="field"><label>Title</label><input class="input" name="title" maxlength="150" value="${esc(t.summary.title)}"></div>
          <div class="grid g2"><div class="field"><label>Category</label><select class="input" name="categoryId">${ctx.meta.categories.map((c) => `<option value="${c.id}" ${c.name === t.summary.category ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div>
          <div class="field"><label>Priority</label><select class="input" name="priority">${['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].map((p) => `<option value="${p}" ${p === t.summary.priority ? 'selected' : ''}>${nice(p)}</option>`).join('')}</select>
            <div class="hint">Changing priority recalculates the SLA due time.</div></div></div>
          <div class="field"><label>Device</label><select class="input" name="assetId">${assetOptions}</select></div>
          <div class="field"><label>Location</label><input class="input" name="location" maxlength="120" value="${esc(t.summary.location || '')}"></div>`,
        onSubmit: async (f, close) => {
          const d = formData(f);
          await run(() => put(`/api/tickets/${id}`, { version: t.version, title: d.title, categoryId: +d.categoryId, priority: d.priority, assetId: d.assetId ? +d.assetId : null, location: d.location }), 'Ticket updated');
          close();
        },
      });
    },
    time: () => modal({
      title: 'Log time spent', submitText: 'Log time',
      body: `<div class="grid g2"><div class="field"><label>Minutes</label><input class="input" name="minutes" type="number" min="1" max="1440" value="30"></div>
        <div class="field"><label>Quick pick</label><div class="row wrap">${[15, 30, 60, 120].map((m) => `<button type="button" class="chip" data-m="${m}">${duration(m)}</button>`).join('')}</div></div></div>
        <div class="field"><label>What did you do?</label><input class="input" name="note" maxlength="255" placeholder="e.g. Replaced keyboard, tested"></div>`,
      onOpen: (f) => $$('[data-m]', f).forEach((b) => b.addEventListener('click', () => { f.minutes.value = b.dataset.m; })),
      onSubmit: async (f, close) => {
        const d = formData(f);
        await run(() => post(`/api/tickets/${id}/time`, { minutes: +d.minutes, note: d.note }), 'Time logged');
        close();
      },
    }),
    merge: () => modal({
      title: 'Merge duplicate ticket', submitText: 'Merge', submitClass: 'danger',
      body: `<p class="muted">Use this when the same problem was reported twice. <b>${esc(t.summary.number)}</b> will be closed and linked to the ticket you enter.</p>
        <div class="field"><label>Merge into ticket number</label><input class="input mono" name="targetNumber" placeholder="DOE-2026-00012"></div>`,
      onSubmit: async (f, close) => {
        const d = formData(f);
        await run(() => post(`/api/tickets/${id}/merge`, { version: t.version, targetNumber: d.targetNumber }), 'Tickets merged');
        close();
      },
    }),
    confirm: () => run(() => post(`/api/tickets/${id}/confirm`), 'Thank you! Ticket closed.').catch(() => {}),
    reopen: () => modal({
      title: 'Reopen ticket', submitText: 'Reopen',
      body: '<div class="field"><label>What is still not working? <span class="req">*</span></label><textarea class="input" name="reason" rows="3" maxlength="1000"></textarea></div>',
      onSubmit: async (f, close) => {
        const d = formData(f);
        if (!d.reason) throw new Error('Tell us what is still wrong.');
        await run(() => post(`/api/tickets/${id}/reopen`, { reason: d.reason }), 'Ticket reopened, the technician has been notified');
        close();
      },
    }),
    cancel: () => modal({
      title: 'Cancel this ticket?', submitText: 'Cancel ticket', submitClass: 'danger', cancelText: 'Keep ticket',
      body: '<div class="field"><label>Reason (optional)</label><input class="input" name="reason" maxlength="1000" placeholder="e.g. The problem fixed itself"></div>',
      onSubmit: async (f, close) => {
        const d = formData(f);
        await run(() => post(`/api/tickets/${id}/cancel`, { reason: d.reason }), 'Ticket cancelled');
        close();
      },
    }),
  };

  draw();
}
