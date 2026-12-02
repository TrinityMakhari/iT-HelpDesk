// Printable job card for on-site repairs.
import { get } from './api.js';
import { $, esc, nice, fmtDateTime, applyLogo } from './ui.js';

const id = new URLSearchParams(location.search).get('id');

async function load() {
  if (!id || !/^\d+$/.test(id)) {
    $('#card').innerHTML = '<p>No ticket selected.</p>';
    return;
  }
  try {
    const t = await get('/api/tickets/' + id);
    const s = t.summary;
    const cell = (label, value) => `<div><b>${esc(label)}</b>${esc(value || 'N/A')}</div>`;
    $('#card').innerHTML = `
      <div class="jc-head"><div class="jc-title"><span class="jc-logo"></span><div><h1>IT Job Card</h1><div>Department of Education · IT Services</div></div></div>
        <div><div class="no">${esc(s.number)}</div><div>Printed ${esc(fmtDateTime(new Date().toISOString()))}</div></div></div>
      <div class="jc-grid">
        ${cell('Employee', t.requesterInfo.name)}${cell('Department', t.requesterInfo.department)}
        ${cell('Location', s.location)}${cell('Contact', t.contactPhone)}
        ${cell('Category', s.category)}${cell('Priority', nice(s.priority))}
        ${cell('Status', nice(s.status))}${cell('Technician', s.assignee ? s.assignee.name : 'Unassigned')}
        ${cell('Device', t.asset ? `${t.asset.assetTag} · ${t.asset.makeModel || t.asset.type}` : '')}${cell('Due', fmtDateTime(s.resolveDue))}
        ${cell('Logged', fmtDateTime(s.createdAt))}${cell('Staff number', t.requesterInfo.staffNumber)}
      </div>
      <div class="jc-sec"><h3>Problem: ${esc(s.title)}</h3><div class="jc-box">${esc(t.description)}</div></div>
      <div class="jc-sec"><h3>Work done</h3>${t.resolutionNotes ? `<div class="jc-box">${esc(t.resolutionNotes)}</div>` : '<div class="jc-lines"></div>'}</div>
      <div class="jc-sec"><h3>Parts used / notes</h3><div class="jc-lines"></div></div>
      <div class="jc-sign"><div>Technician signature &amp; date</div><div>Employee signature (problem fixed) &amp; date</div></div>`;
    document.title = `Job card ${s.number}`;
    applyLogo($('#card'));
  } catch (ex) {
    $('#card').innerHTML = `<p>${esc(ex.message)}</p>`;
  }
}

$('#print').addEventListener('click', () => window.print());
$('#close').addEventListener('click', () => { if (history.length > 1) history.back(); else location.href = 'app.html'; });
load();
