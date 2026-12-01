// IT asset register.
import { get, post, put, del, qs } from '../api.js';
import { $, $$, esc, icon, nice, fmtDate, statusPill, priorityPill, ago, toast, modal, emptyState, debounce, formData, confirmBox } from '../ui.js';

const TYPES = ['Desktop', 'Laptop', 'Monitor', 'Printer', 'Scanner', 'Router', 'Switch', 'Access Point', 'Projector', 'Phone', 'Server', 'Other'];
const STATUSES = ['IN_USE', 'IN_STOCK', 'IN_REPAIR', 'RETIRED'];
const typeIcon = (t) => ({ Printer: 'printer', Scanner: 'scanner', Router: 'router', Switch: 'router', 'Access Point': 'wifi', Phone: 'phone', Laptop: 'laptop', Desktop: 'monitor', Monitor: 'monitor', Projector: 'projector', Server: 'server' })[t] || 'box';

async function assetForm(asset, done) {
  const people = await get('/api/meta/employees').catch(() => []);
  const a = asset || { status: 'IN_USE', type: 'Desktop' };
  modal({
    title: asset ? 'Edit asset' : 'Add asset', wide: true, submitText: asset ? 'Save changes' : 'Add asset',
    body: `<div class="grid g2">
        <div class="field"><label>Asset tag <span class="req">*</span></label><input class="input mono" name="assetTag" maxlength="40" value="${esc(a.assetTag || '')}" placeholder="DOE-PC-0042"></div>
        <div class="field"><label>Type <span class="req">*</span></label><select class="input" name="type">${TYPES.map((t) => `<option ${a.type === t ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
        <div class="field"><label>Make & model</label><input class="input" name="makeModel" maxlength="120" value="${esc(a.makeModel || '')}"></div>
        <div class="field"><label>Serial number</label><input class="input" name="serialNumber" maxlength="80" value="${esc(a.serialNumber || '')}"></div>
        <div class="field"><label>Location</label><input class="input" name="location" maxlength="120" value="${esc(a.location || '')}"></div>
        <div class="field"><label>Assigned to</label><select class="input" name="assignedToId"><option value="">Nobody (shared)</option>${people.map((p) => `<option value="${p.id}" ${a.assignedTo && a.assignedTo.id === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></div>
        <div class="field"><label>Status</label><select class="input" name="status">${STATUSES.map((s) => `<option value="${s}" ${a.status === s ? 'selected' : ''}>${nice(s)}</option>`).join('')}</select></div>
        <div class="field"><label>Purchase date</label><input class="input" type="date" name="purchaseDate" value="${esc(a.purchaseDate || '')}"></div>
      </div>
      <div class="field"><label>Notes</label><textarea class="input" name="notes" rows="2" maxlength="1000">${esc(a.notes || '')}</textarea></div>`,
    onSubmit: async (f, close) => {
      const d = formData(f);
      const body = { ...d, assignedToId: d.assignedToId ? +d.assignedToId : null, purchaseDate: d.purchaseDate || null };
      const saved = asset ? await put('/api/assets/' + asset.id, body) : await post('/api/assets', body);
      toast(asset ? 'Asset updated' : 'Asset added');
      close();
      done(saved);
    },
  });
}

export async function renderList(view, ctx) {
  const q = ctx.query;
  const list = await get('/api/assets' + qs({ q: q.q }));
  view.innerHTML = `
    <div class="page-head"><div><h1>IT assets</h1><p>Every computer, printer and network device, with its full repair history.</p></div>
      <button class="btn primary" id="add">${icon('plus')}Add asset</button></div>
    <div class="card">
      <div class="card-body"><div class="input-icon">${icon('search')}<input class="input" id="aq" value="${esc(q.q || '')}" placeholder="Search tag, model, serial, location or person…"></div></div>
      ${list.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>Asset</th><th>Type</th><th>Assigned to</th><th>Location</th><th>Status</th><th class="right">Tickets</th></tr></thead>
        <tbody>${list.map((a) => `<tr class="link" data-id="${a.id}">
          <td><div class="row"><span class="ic-box tone-blue">${icon(typeIcon(a.type))}</span><div><b class="mono">${esc(a.assetTag)}</b><div class="t-sub">${esc(a.makeModel || '')}</div></div></div></td>
          <td>${esc(a.type)}</td><td>${a.assignedTo ? esc(a.assignedTo.name) : '<span class="subtle">Shared</span>'}</td><td>${esc(a.location || 'N/A')}</td>
          <td><span class="tag">${esc(nice(a.status))}</span></td>
          <td class="right">${a.ticketCount >= 3 ? `<span class="pill p-HIGH" title="Many tickets - check for a recurring fault">${a.ticketCount}</span>` : a.ticketCount}</td></tr>`).join('')}</tbody></table></div>`
        : emptyState('box', 'No assets found', 'Add the department\'s IT equipment to track repairs per device.')}
    </div>`;
  $('#add', view).addEventListener('click', () => assetForm(null, (a) => ctx.navigate('#/assets/' + a.id)));
  $('#aq', view).addEventListener('input', debounce((e) => ctx.navigate('#/assets' + qs({ q: e.target.value.trim() })), 500));
  $$('tr[data-id]', view).forEach((tr) => tr.addEventListener('click', () => ctx.navigate('#/assets/' + tr.dataset.id)));
  if (q.q) { const i = $('#aq', view); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }
}

export async function renderDetail(view, ctx) {
  const { asset: a, tickets } = await get('/api/assets/' + ctx.params.id);
  view.innerHTML = `
    <a class="back" href="#/assets">${icon('left', 'sm')}All assets</a>
    <div class="page-head"><div><span class="subtle">${esc(a.type)}</span><h1 class="mono">${esc(a.assetTag)}</h1><p>${esc(a.makeModel || '')}</p></div>
      <div class="row"><button class="btn" id="edit">${icon('edit', 'sm')}Edit</button>${ctx.isMgr ? `<button class="btn ghost" id="del">${icon('trash', 'sm')}Remove</button>` : ''}</div></div>
    ${tickets.length >= 3 ? `<div class="form-error">${icon('alert', 'sm')}<span>This device has <b>${tickets.length}</b> tickets. Consider replacing it or looking for a root cause.</span></div>` : ''}
    <div class="grid split">
      <div class="card"><div class="card-head"><h3>${icon('activity')}Repair history</h3><span class="subtle">${tickets.length} ticket(s)</span></div>
        ${tickets.length ? tickets.map((t) => `<a class="list-item" href="#/tickets/${t.id}"><div class="grow"><div class="title">${esc(t.title)}</div>
          <div class="subtle"><span class="mono">${esc(t.number)}</span> · ${esc(t.requester.name)} · ${esc(ago(t.createdAt))}</div></div>${priorityPill(t.priority)} ${statusPill(t.status)}</a>`).join('')
          : emptyState('checkCircle', 'No problems reported', 'This device has never had a ticket.')}
      </div>
      <div class="card card-pad"><h3 class="mb">Details</h3><dl class="kv">
        <dt>Status</dt><dd>${esc(nice(a.status))}</dd><dt>Assigned to</dt><dd>${a.assignedTo ? esc(a.assignedTo.name) : 'Shared'}</dd>
        <dt>Location</dt><dd>${esc(a.location || 'N/A')}</dd><dt>Serial</dt><dd class="mono">${esc(a.serialNumber || 'N/A')}</dd>
        <dt>Purchased</dt><dd>${a.purchaseDate ? esc(fmtDate(a.purchaseDate)) : 'N/A'}</dd><dt>Notes</dt><dd>${esc(a.notes || 'N/A')}</dd></dl></div>
    </div>`;
  $('#edit', view).addEventListener('click', () => assetForm(a, () => renderDetail(view, ctx)));
  $('#del', view)?.addEventListener('click', async () => {
    if (!(await confirmBox('Remove asset?', 'The asset will be hidden from the register. Its ticket history is kept.', { danger: true, okText: 'Remove' }))) return;
    await del('/api/assets/' + a.id);
    toast('Asset removed');
    ctx.navigate('#/assets');
  });
}
