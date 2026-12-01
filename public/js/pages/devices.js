// Sign-in log (System Administrator): which computer or laptop signed in to which account, and when.
import { get, put, qs } from '../api.js';
import { $, $$, esc, icon, ago, fmtDateTime, emptyState, modal, formData, toast, debounce } from '../ui.js';

const devIcon = (type) => icon(type === 'Phone' ? 'phone' : type === 'Tablet' ? 'app' : 'laptop');
const shortId = (id) => (id ? id.replace(/^dev-/, '').slice(0, 8).toUpperCase() : '');

function nameDevice(d, after) {
  modal({
    title: 'Name this device',
    body: `<p class="muted">Give the computer a name people recognise, for example the office and desk, and its asset tag if it has one. The name shows in the sign-in log from now on.</p>
      <dl class="kv mb"><dt>Device code</dt><dd class="mono">${esc(shortId(d.id))}</dd><dt>Seen as</dt><dd>${esc([d.type, d.os, d.browser].filter(Boolean).join(' · '))}</dd></dl>
      <div class="field"><label for="dn">Device name</label><input class="input" id="dn" name="name" maxlength="80" value="${esc(d.name || d.deviceName || '')}" placeholder="e.g. Block B, Office 12 desktop"></div>
      <div class="field"><label for="dt">Asset tag (optional)</label><input class="input" id="dt" name="assetTag" maxlength="40" value="${esc(d.assetTag || '')}" placeholder="e.g. LDOE-PC-0451"></div>`,
    submitText: 'Save name',
    onSubmit: async (f, close) => {
      await put('/api/admin/devices/' + encodeURIComponent(d.id || d.deviceId), formData(f));
      close();
      toast('Device name saved');
      after();
    },
  });
}

export async function render(view, ctx) {
  const q = ctx.query;
  const tab = q.tab === 'devices' ? 'devices' : 'history';
  const go = (p) => ctx.navigate('#/devices' + qs({ ...q, ...p }));

  let body = '';
  let data = null, list = null;
  if (tab === 'history') {
    data = await get('/api/admin/signins' + qs({ q: q.q, result: q.result, device: q.device, page: q.page }));
    body = `
      <div class="card-body filters">
        <div class="input-icon grow search-input">${icon('search')}<input class="input" id="sq" value="${esc(q.q || '')}" placeholder="Search name, email, device name, IP address"></div>
        <select class="input" id="res"><option value="">All sign-ins</option><option value="ok" ${q.result === 'ok' ? 'selected' : ''}>Successful</option><option value="fail" ${q.result === 'fail' ? 'selected' : ''}>Failed</option></select>
        ${q.device ? `<button class="btn sm" id="clear-dev">${icon('x', 'sm')}Only device ${esc(shortId(q.device))}</button>` : ''}
      </div>
      ${data.items.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>When</th><th>Account</th><th>Computer / device</th><th>System</th><th>IP address</th><th>Result</th></tr></thead>
        <tbody>${data.items.map((x) => `<tr>
          <td class="nowrap"><b>${esc(fmtDateTime(x.at))}</b><div class="t-sub">${esc(ago(x.at))}</div></td>
          <td>${x.name ? `<b>${esc(x.name)}</b>` : '<span class="subtle">Unknown account</span>'}<div class="t-sub">${esc(x.email)}</div></td>
          <td>${x.deviceId ? `<div class="row">${devIcon(x.type)}<div><b>${esc(x.deviceName || 'Unnamed device')}</b>
              <div class="t-sub"><span class="mono">${esc(shortId(x.deviceId))}</span>${x.assetTag ? ' · ' + esc(x.assetTag) : ''} ·
              <button class="linklike" data-name="${esc(x.deviceId)}">${x.deviceName ? 'Rename' : 'Name it'}</button> ·
              <button class="linklike" data-only="${esc(x.deviceId)}">Show all</button></div></div></div>` : '<span class="subtle">Not recorded</span>'}</td>
          <td>${esc(x.os)}<div class="t-sub">${esc(x.browser)} · ${esc(x.type)}</div></td>
          <td class="mono nowrap">${esc(x.ip)}</td>
          <td>${x.success
            ? (x.reason === 'Logged out' ? `<span class="pill s-CLOSED">${icon('logout', 'sm')}Logged out</span>` : `<span class="pill u-ACTIVE">${icon('check', 'sm')}Signed in</span>`)
            : `<span class="pill p-CRITICAL">${icon('x', 'sm')}Failed</span><div class="t-sub">${esc(x.reason || '')}</div>`}</td>
        </tr>`).join('')}</tbody></table></div>
        <div class="card-foot row between"><span class="subtle">${esc(data.total)} record(s)</span>
          <div class="row">${data.page > 0 ? `<button class="btn sm" data-page="${data.page - 1}">${icon('left', 'sm')}Newer</button>` : ''}
          ${data.page + 1 < data.totalPages ? `<button class="btn sm" data-page="${data.page + 1}">Older${icon('right', 'sm')}</button>` : ''}</div></div>`
        : emptyState('monitor', 'No sign-ins found', 'Sign-ins appear here as soon as people log in.')}`;
  } else {
    list = await get('/api/admin/devices');
    body = list.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>Device</th><th>System</th><th>Used by</th><th>Last seen</th><th class="right"></th></tr></thead>
      <tbody>${list.map((d) => `<tr>
        <td><div class="row">${devIcon(d.type)}<div><b>${esc(d.name || 'Unnamed device')}</b><div class="t-sub"><span class="mono">${esc(shortId(d.id))}</span>${d.assetTag ? ' · ' + esc(d.assetTag) : ''}</div></div></div></td>
        <td>${esc(d.os || '')}<div class="t-sub">${esc(d.browser || '')}${d.screen ? ' · screen ' + esc(d.screen) : ''}</div></td>
        <td>${d.users && d.users.length ? d.users.map((n) => `<span class="tag">${esc(n)}</span>`).join(' ') : '<span class="subtle">No successful sign-ins</span>'}</td>
        <td class="nowrap">${esc(ago(d.lastSeen))}<div class="t-sub mono">${esc(d.ip || '')}</div></td>
        <td class="right nowrap"><button class="btn sm" data-name="${esc(d.id)}">${icon('edit', 'sm')}${d.name ? 'Rename' : 'Name it'}</button>
          <button class="btn sm ghost" data-only="${esc(d.id)}">History</button></td></tr>`).join('')}</tbody></table></div>`
      : emptyState('monitor', 'No devices yet', 'Each computer appears here after its first sign-in.');
  }

  view.innerHTML = `
    <div class="page-head"><div><h1>Sign-in log</h1><p>Which computer or laptop signed in to which account, and when. Failed attempts are shown too.</p></div>
      <button class="btn" id="dv-refresh">${icon('refresh', 'sm')}Refresh</button></div>
    <div class="form-info mb">${icon('info', 'sm')}<span>Web browsers do not reveal a computer's Windows name, so each computer gets a device code the first time someone logs in on it.
      Name each computer once (for example "Block B, Office 12 desktop") and its name appears in every sign-in after that.</span></div>
    <div class="tabs">
      <button class="tab ${tab === 'history' ? 'active' : ''}" data-tab="history">${icon('clock', 'sm')}Sign-in history</button>
      <button class="tab ${tab === 'devices' ? 'active' : ''}" data-tab="devices">${icon('laptop', 'sm')}Devices</button>
    </div>
    <div class="card">${body}</div>`;

  const again = () => render(view, ctx);
  $('#dv-refresh', view).addEventListener('click', () => (ctx.refresh ? ctx.refresh() : again()));
  $$('[data-tab]', view).forEach((b) => b.addEventListener('click', () => ctx.navigate('#/devices' + qs({ tab: b.dataset.tab === 'devices' ? 'devices' : '' }))));
  $$('[data-only]', view).forEach((b) => b.addEventListener('click', () => ctx.navigate('#/devices' + qs({ device: b.dataset.only }))));
  $$('[data-page]', view).forEach((b) => b.addEventListener('click', () => go({ page: b.dataset.page })));
  $$('[data-name]', view).forEach((b) => b.addEventListener('click', async () => {
    const id = b.dataset.name;
    let d = (list || []).find((x) => x.id === id);
    if (!d) d = (await get('/api/admin/devices')).find((x) => x.id === id) || { id };
    nameDevice(d, again);
  }));
  const sq = $('#sq', view);
  if (sq) {
    sq.addEventListener('input', debounce((e) => go({ q: e.target.value.trim(), page: '' }), 500));
    $('#res', view).addEventListener('change', (e) => go({ result: e.target.value, page: '' }));
    $('#clear-dev', view)?.addEventListener('click', () => go({ device: '', page: '' }));
    if (q.q) { sq.focus(); sq.setSelectionRange(sq.value.length, sq.value.length); }
  }
}
