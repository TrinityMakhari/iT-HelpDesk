/* =====================================================================
   DoE IT Helpdesk API - shared server edition.
   These are the same rules the browser edition used (mock.js), but they
   now run on the server and keep ONE shared copy of the data in Netlify
   Database, so every user, supervisor and admin sees the same system.
   ===================================================================== */
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

process.env.TZ = 'Africa/Johannesburg';

const ROOT = join(import.meta.dirname, '..', '..');
const readJson = (name) => JSON.parse(readFileSync(join(ROOT, name), 'utf8'));
// Set HELPDESK_ADMIN_PASSWORD in Netlify (Site settings -> Environment variables) BEFORE the first
// deploy so the first admin password is not the public default printed in the README.
const FIRST_ADMIN_PASSWORD = process.env.HELPDESK_ADMIN_PASSWORD || 'ChangeMe@2026';
const SESSION_DAYS = 7;
// Everything lives in one JSON document, so keep the ever-growing lists bounded.
const MAX_AUDIT = 5000;
const MAX_NOTIFICATIONS = 100;
const PRIORITIES = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];
const SEVERITIES = ['INFO', 'WARNING', 'OUTAGE'];
const ROLES = ['EMPLOYEE', 'TECHNICIAN', 'SUPERVISOR', 'ADMIN'];

/** Parse one CSV line, honouring "quoted, values" and "" escapes (Excel exports quote names with commas). */
function csvRow(line) {
  const out = [];
  let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') q = false;
      else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { out.push(cur); cur = ''; }
    else cur += ch;
  }
  out.push(cur);
  return out;
}
/** Copy only the listed fields from the request body (stops clients overwriting id, views, author...). */
const pick = (src, keys) => { const o = {}; keys.forEach((k) => { if (src && src[k] !== undefined) o[k] = src[k]; }); return o; };

// Per-request state. Requests are handled one at a time (see index.mjs), so these are safe.
let db = null;
let req = { sid: null, ip: null, newSid: undefined, logo: undefined, logoChanged: false };

// ------------------------------------------------------------ passwords
export function hashPassword(pw) {
  const salt = randomBytes(16).toString('hex');
  return 'scrypt$' + salt + '$' + scryptSync(String(pw), salt, 64).toString('hex');
}
function checkPassword(x, pw) {
  if (!x.password || typeof pw !== 'string') return false;
  const [, salt, hex] = x.password.split('$');
  if (!salt || !hex) return false;
  const a = Buffer.from(hex, 'hex'), b = scryptSync(pw, salt, 64);
  return a.length === b.length && timingSafeEqual(a, b);
}

// Help articles that come with the system are refreshed when a newer set ships, unless IT staff edited them.
function syncKb() {
  let seed;
  try { seed = readJson('seed.json'); } catch (e) { return; }
  const ver = seed.kbVersion || 1;
  if ((db.kbVersion || 1) >= ver) return;
  db.kb = db.kb || [];
  seed.kb.forEach((a) => {
    const ex = db.kb.find((x) => x.id === a.id);
    if (!ex) db.kb.push(Object.assign({}, a));
    else if (!ex.author && !ex.editedBy) Object.assign(ex, a, { views: ex.views || 0, helpfulVotes: ex.helpfulVotes || 0, createdAt: ex.createdAt || a.createdAt });
  });
  db.kbVersion = ver;
}

export function initState() {
  const d = readJson('seed.json');
  const now = iso();
  const admin = { id: 1, fullName: 'System Administrator', staffNumber: 'ADMIN001', email: 'admin@' + d.emailDomains.split(',')[0].trim(),
    phone: null, departmentId: null, department: null, location: 'IT Office', role: 'ADMIN', status: 'ACTIVE', failedAttempts: 0,
    lastLoginAt: null, createdAt: now, mustChangePassword: true, emailNotifications: true, password: hashPassword(FIRST_ADMIN_PASSWORD), lockedUntil: null };
  const meta = d.meta;
  meta.departments = [];
  delete meta.technicians;
  let next = 1000;
  const directory = (d.employees || []).map((e) => {
    let dep = meta.departments.find((x) => x.name.toLowerCase() === e.department.toLowerCase());
    if (!dep) { dep = { id: ++next, name: e.department, active: true }; meta.departments.push(dep); }
    return { id: ++next, staffNumber: e.staffNumber, fullName: e.fullName, workEmail: e.workEmail.toLowerCase(), departmentId: dep.id,
      department: dep.name, jobTitle: e.jobTitle, location: e.location, phone: e.phone, active: true };
  });
  return {
    state: {
      sessions: {}, users: [admin], directory, emailDomains: d.emailDomains, attempts: {}, meta,
      tickets: [], kb: d.kb, assets: [], canned: d.canned, announcements: [],
      audit: directory.length ? [{ id: ++next, createdAt: now, actor: 'system', action: 'EMPLOYEE_RECORDS_IMPORTED', details: directory.length + ' added, 0 updated, 0 errors', ipAddress: '127.0.0.1' }] : [],
      notifications: {}, nextId: next, nextTicket: 1, kbVersion: d.kbVersion || 1,
    },
    logo: d.logo || null,
  };
}

// ------------------------------------------------------------ first admin login
// Until the System Administrator has chosen their own password, they can always sign in with the
// first password (ChangeMe@2026, or HELPDESK_ADMIN_PASSWORD if set). This also repairs the account if
// it is missing, locked after failed attempts, deactivated or holds a different password.
const DEFAULT_ADMIN_PASSWORD = 'ChangeMe@2026';
function firstAdminLogin(body) {
  const pw = body && body.password;
  if (pw !== DEFAULT_ADMIN_PASSWORD && pw !== FIRST_ADMIN_PASSWORD) return;
  const email = 'admin@' + String(db.emailDomains || '').split(',')[0].trim().toLowerCase();
  if (String(body.email || '').trim().toLowerCase() !== email) return;
  let x = db.users.find((y) => y.email.toLowerCase() === email);
  if (x && x.ownPasswordSet) return;
  if (!x) {
    x = { id: db.users.some((y) => y.id === 1) ? ++db.nextId : 1, fullName: 'System Administrator', staffNumber: 'ADMIN001', email,
      phone: null, departmentId: null, department: null, location: 'IT Office', createdAt: iso(), emailNotifications: true, lastLoginAt: null };
    db.users.push(x);
  }
  if (x.role === 'ADMIN' && x.status === 'ACTIVE' && x.mustChangePassword && !x.lockedUntil && checkPassword(x, pw)) return;
  Object.assign(x, { role: 'ADMIN', status: 'ACTIVE', mustChangePassword: true, failedAttempts: 0, lockedUntil: null, password: hashPassword(pw) });
  audit('FIRST_ADMIN_LOGIN_RESTORED', 'Admin account unlocked for first-time login', email);
}

// ------------------------------------------------------------ sign-in log (which computer logged in to which account)
// Browsers do not reveal a computer's network name, so each browser gets a random device ID (kept in its storage)
// and the System Administrator can give that device a name, e.g. "Block B Office 12 desktop" or an asset tag.
const MAX_SIGNINS = 3000;
const KB_VERSION = 2; // bump together with "kbVersion" in seed.json when the built-in help articles change
function parseUA(ua) {
  ua = String(ua || '');
  const os = /Windows NT 10/.test(ua) ? 'Windows 10/11' : /Windows NT 6\.3/.test(ua) ? 'Windows 8.1' : /Windows NT 6\.1/.test(ua) ? 'Windows 7'
    : /Windows/.test(ua) ? 'Windows' : /Android ([\d.]+)/.test(ua) ? 'Android ' + RegExp.$1 : /iPhone|iPad/.test(ua) ? 'iOS'
    : /Mac OS X/.test(ua) ? 'macOS' : /CrOS/.test(ua) ? 'ChromeOS' : /Linux/.test(ua) ? 'Linux' : 'Unknown';
  const browser = /Edg\/([\d]+)/.test(ua) ? 'Edge ' + RegExp.$1 : /OPR\/([\d]+)/.test(ua) ? 'Opera ' + RegExp.$1
    : /Firefox\/([\d]+)/.test(ua) ? 'Firefox ' + RegExp.$1 : /Chrome\/([\d]+)/.test(ua) ? 'Chrome ' + RegExp.$1
    : /Version\/([\d]+).*Safari/.test(ua) ? 'Safari ' + RegExp.$1 : 'Unknown';
  const type = /iPad|Tablet/.test(ua) ? 'Tablet' : /Mobi|Android|iPhone/.test(ua) ? 'Phone' : 'Computer';
  return { os, browser, type };
}
function recordSignin(x, email, success, reason, device) {
  db.signins = db.signins || []; db.devices = db.devices || {};
  const d = device && typeof device === 'object' ? device : {};
  const devId = /^[a-z0-9-]{8,64}$/.test(String(d.id || '')) ? String(d.id) : null;
  const info = parseUA(req.ua);
  if (devId) {
    const D = db.devices[devId] = db.devices[devId] || { name: null, assetTag: null, firstSeen: iso() };
    Object.assign(D, { lastSeen: iso(), lastUser: x ? x.fullName : D.lastUser || null, os: info.os, browser: info.browser, type: info.type,
      screen: String(d.screen || '').slice(0, 20) || D.screen || null, ip: req.ip });
  }
  db.signins.unshift({ id: id(), at: iso(), userId: x ? x.id : null, name: x ? x.fullName : null, email: String(email || '').slice(0, 160).toLowerCase(),
    success, reason: reason || null, deviceId: devId, ip: req.ip, os: info.os, browser: info.browser, type: info.type });
  if (db.signins.length > MAX_SIGNINS) db.signins.length = MAX_SIGNINS;
}
function signinDto(x) {
  const d = (db.devices || {})[x.deviceId] || {};
  return Object.assign({}, x, { deviceName: d.name || null, assetTag: d.assetTag || null });
}

// ------------------------------------------------------------ supervisor oversight
function oversight(daysParam) {
  const days = Math.min(365, Math.max(1, +daysParam || 30));
  const since = new Date(Date.now() - days * 864e5);
  const howOf = (s, t) => {
    if (!s.assignee) return null;
    if (s.assignedHow) return s.assignedHow;
    const h = (t.history || []).slice().reverse().find((e) => e.action === 'Assigned' || e.action === 'Reassigned');
    if (!h) return 'SUPERVISOR';
    return /Automatically/.test(h.detail || '') ? 'AUTO' : /^Taken by/.test(h.detail || '') ? 'SELF' : 'SUPERVISOR';
  };
  const DONE = ['RESOLVED', 'CLOSED'];
  const rows = db.tickets.filter((t) => ACTIVE.indexOf(t.summary.status) >= 0 || new Date(t.summary.updatedAt || t.summary.createdAt) > since).map((t) => {
    const s = t.summary;
    return { id: s.id, number: s.number, title: s.title, priority: s.priority, status: s.status, category: s.category,
      requester: s.requester && s.requester.name, assignee: s.assignee ? s.assignee.name : null, assigneeId: s.assignee ? s.assignee.id : null,
      how: howOf(s, t), assignedBy: s.assignedBy ? s.assignedBy.name : null, createdAt: s.createdAt, resolvedAt: s.resolvedAt || null,
      solved: DONE.indexOf(s.status) >= 0, slaBreached: !!s.slaBreached };
  }).sort((a, b) => (a.solved - b.solved) || String(b.createdAt).localeCompare(String(a.createdAt)));
  const active = db.users.filter((x) => x.status === 'ACTIVE');
  const byRole = {}; ROLES.forEach((r) => { byRole[r] = active.filter((x) => x.role === r).length; });
  const techs = db.users.filter((x) => x.role === 'TECHNICIAN' && x.status === 'ACTIVE').map((x) => {
    const mine = rows.filter((r) => r.assigneeId === x.id);
    return { id: x.id, name: x.fullName, location: x.location, open: mine.filter((r) => !r.solved && r.status !== 'CANCELLED').length,
      solved: mine.filter((r) => r.solved).length, selfAssigned: mine.filter((r) => r.how === 'SELF').length,
      assignedToThem: mine.filter((r) => r.how === 'SUPERVISOR' || r.how === 'ADMIN').length, auto: mine.filter((r) => r.how === 'AUTO').length,
      lastLoginAt: x.lastLoginAt };
  }).sort((a, b) => b.open - a.open || a.name.localeCompare(b.name));
  return { days, totals: {
      solved: rows.filter((r) => r.solved).length, unsolved: rows.filter((r) => !r.solved && r.status !== 'CANCELLED').length,
      unassigned: rows.filter((r) => !r.solved && r.status !== 'CANCELLED' && !r.assignee).length,
      selfAssigned: rows.filter((r) => r.how === 'SELF').length, assignedBySupervisor: rows.filter((r) => r.how === 'SUPERVISOR' || r.how === 'ADMIN').length,
      autoAssigned: rows.filter((r) => r.how === 'AUTO').length },
    users: { total: active.length, pending: db.users.filter((x) => x.status === 'PENDING').length, byRole },
    technicians: techs, tickets: rows.slice(0, 300) };
}

// ------------------------------------------------------------ sessions
function startSession(uid) {
  const sid = randomBytes(32).toString('hex');
  db.sessions[sid] = { uid, exp: Date.now() + SESSION_DAYS * 864e5 };
  req.newSid = sid;
}
function endSession() {
  if (req.sid) delete db.sessions[req.sid];
  req.newSid = null;
}
function sessionUid() {
  const now = Date.now();
  Object.keys(db.sessions).forEach((k) => { if (db.sessions[k].exp < now) delete db.sessions[k]; });
  const s = req.sid && db.sessions[req.sid];
  return s ? s.uid : null;
}

// ------------------------------------------------------------ helpers
const pad = (n, w = 2) => String(n).padStart(w, '0');
function iso(d) {
  d = d || new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}
const id = () => ++db.nextId;
const json = (status, body) => new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const ok = (b) => json(200, b);
const none = () => new Response(null, { status: 204 });
const fail = (status, message, extra) => json(status, Object.assign({ status, message }, extra || {}));
class E extends Error { constructor(s, m) { super(m); this.s = s; } }
const bad = (m) => { throw new E(400, m); };
const nice = (e) => { const s = String(e).replace(/_/g, ' ').toLowerCase(); return s.charAt(0).toUpperCase() + s.slice(1); };
const user = (uid) => db.users.find((u) => u.id === uid);
const me = () => { const uid = sessionUid(); return uid ? user(uid) : null; };
const isIT = (u) => u.role !== 'EMPLOYEE';
const isMgr = (u) => u.role === 'SUPERVISOR' || u.role === 'ADMIN';
const ref = (u) => (u ? { id: u.id, name: u.fullName, email: u.email, role: u.role } : null);
const ACTIVE = ['OPEN', 'IN_PROGRESS', 'ON_HOLD'];
const TR = {
  OPEN: ['IN_PROGRESS', 'ON_HOLD', 'RESOLVED', 'CANCELLED'], IN_PROGRESS: ['ON_HOLD', 'RESOLVED'],
  ON_HOLD: ['IN_PROGRESS', 'RESOLVED'], RESOLVED: ['CLOSED', 'IN_PROGRESS'], CLOSED: [], CANCELLED: [],
};
function audit(action, details, actor) {
  const u = me();
  db.audit.unshift({ id: id(), actor: String(actor || (u ? u.email : 'system')).slice(0, 200), action, details: details || null, ipAddress: req.ip, createdAt: iso() });
  if (db.audit.length > MAX_AUDIT) db.audit.length = MAX_AUDIT;
}
function notify(uid, title, message, link) {
  if (!uid) return;
  const L = (db.notifications[uid] = db.notifications[uid] || []);
  L.unshift({ id: id(), title, message, link: link || null, read: false, createdAt: iso() });
  if (L.length > MAX_NOTIFICATIONS) L.length = MAX_NOTIFICATIONS;
}
function notifyManagers(title, message, link, exceptId) {
  db.users.filter((u) => u.role === 'SUPERVISOR' && u.status === 'ACTIVE' && u.id !== exceptId).forEach((u) => notify(u.id, title, message, link));
}
function meDto(u) {
  return { id: u.id, fullName: u.fullName, email: u.email, role: u.role, staffNumber: u.staffNumber, phone: u.phone,
    departmentId: u.departmentId, department: u.department, location: u.location, mustChangePassword: !!u.mustChangePassword,
    emailNotifications: u.emailNotifications !== false, lastLoginAt: u.lastLoginAt };
}
function userDto(u) {
  const c = Object.assign({}, u, { locked: !!(u.lockedUntil && new Date(u.lockedUntil) > new Date()) });
  delete c.password; delete c.lockedUntil; delete c.emailNotifications;
  return c;
}
function passwordPolicy(pw, email) {
  if (!pw || pw.length < 8) bad('Password must be at least 8 characters long.');
  if (!/[A-Z]/.test(pw)) bad('Password must contain at least one capital letter.');
  if (!/[a-z]/.test(pw)) bad('Password must contain at least one small letter.');
  if (!/\d/.test(pw)) bad('Password must contain at least one number.');
  if (!/[^A-Za-z0-9]/.test(pw)) bad('Password must contain at least one symbol, e.g. ! @ # $.');
  if (email && email.indexOf('@') > 3 && pw.toLowerCase().indexOf(email.split('@')[0].toLowerCase()) >= 0) bad('Password must not contain your email name.');
}

// ---- employee records (staff list) rules - same as the server
const NO_MATCH = "We could not match this work email and staff number to the Department's employee records. Check both are typed correctly, or contact HR / the IT office.";
const isWorkEmail = (e) => !db.emailDomains || db.emailDomains.split(',').some((d) => e.toLowerCase().endsWith('@' + d.trim().toLowerCase()));
const recordFor = (email) => db.directory.find((r) => r.workEmail.toLowerCase() === String(email).toLowerCase());
const mayLogIn = (u) => u.role === 'ADMIN' || !!(recordFor(u.email) && recordFor(u.email).active);
// Per-IP limiter. 'reg' = registration/verification (10 per 15 min). 'login' = FAILED logins (30 per 15 min,
// higher because a whole office can share one public IP) - stops password guessing across many accounts.
function limit(bucket = 'reg', max = 10, record = true) {
  const now = Date.now();
  Object.keys(db.attempts).forEach((k) => { db.attempts[k] = db.attempts[k].filter((t) => now - t < 15 * 60000); if (!db.attempts[k].length) delete db.attempts[k]; });
  const key = bucket === 'reg' ? req.ip : bucket + ':' + req.ip;
  const mine = db.attempts[key] = db.attempts[key] || [];
  if (mine.length >= max) throw new E(429, 'Too many attempts from this computer. Please wait 15 minutes and try again.');
  if (record) mine.push(now);
}
function verifyEmployee(email, staff) {
  const e = String(email || '').trim().toLowerCase();
  if (e.indexOf('@') < 0 || !isWorkEmail(e)) bad(`Use your Department work email address (@${db.emailDomains}).`);
  const r = recordFor(e);
  if (!r || !r.active || String(staff || '').trim().toUpperCase() !== r.staffNumber) {
    audit('REGISTRATION_BLOCKED', !r ? 'Email not in employee records' : !r.active ? 'Employee record is inactive' : 'Staff number did not match', e);
    throw new E(403, NO_MATCH);
  }
  if (db.users.some((u) => u.email.toLowerCase() === e)) throw new E(409, "An account already exists for this work email. Log in, or use 'Forgot password'.");
  return r;
}
const recDto = (r) => Object.assign({}, r, { accountStatus: (db.users.find((u) => u.email.toLowerCase() === r.workEmail.toLowerCase()) || {}).status || null });

// Working-hours calculator (07:30-16:30, Mon-Fri) - same rules as the server.
function addWorking(from, minutes) {
  let t = new Date(from);
  const norm = (d) => {
    const x = new Date(d);
    const startM = 7 * 60 + 30, endM = 16 * 60 + 30;
    for (;;) {
      const wd = x.getDay(), m = x.getHours() * 60 + x.getMinutes();
      if (wd !== 0 && wd !== 6 && m < endM) { if (m < startM) x.setHours(7, 30, 0, 0); return x; }
      x.setDate(x.getDate() + 1); x.setHours(7, 30, 0, 0);
    }
  };
  t = norm(t);
  let left = minutes;
  for (;;) {
    const end = new Date(t); end.setHours(16, 30, 0, 0);
    const avail = (end - t) / 60000;
    if (left <= avail) return new Date(t.getTime() + left * 60000);
    left -= avail;
    const n = new Date(t); n.setDate(n.getDate() + 1); n.setHours(7, 30, 0, 0);
    t = norm(n);
  }
}

// ------------------------------------------------------------ tickets
const find = (tid) => db.tickets.find((t) => t.summary.id === +tid);
function canView(t, u) { return isIT(u) || t.summary.requester.id === u.id; }
function visible(tid, u) { const t = find(tid); if (!t || !canView(t, u)) throw new E(404, 'Ticket was not found.'); return t; }
function perms(t, u) {
  const s = t.summary, it = isIT(u), mgr = isMgr(u);
  const owner = s.requester.id === u.id, asg = !!(s.assignee && s.assignee.id === u.id);
  const finished = s.status === 'CLOSED' || s.status === 'CANCELLED';
  const active = ACTIVE.indexOf(s.status) >= 0;
  const worker = it && (mgr || asg);
  const statuses = worker && !finished ? TR[s.status].filter((x) => x !== 'CANCELLED' || mgr) : [];
  const within = s.resolvedAt && Date.now() - new Date(s.resolvedAt).getTime() < 7 * 864e5;
  const reopenable = (s.status === 'RESOLVED' || s.status === 'CLOSED') && !t.mergedInto && within;
  return {
    canEdit: it && !finished && (mgr || asg || !s.assignee), canAssign: mgr && !finished,
    canTake: it && u.role !== 'ADMIN' && !s.assignee && active, statuses, canComment: (owner || it) && !finished,
    canInternal: it, canLogTime: worker && !finished, canCancel: owner && s.status === 'OPEN',
    canReopen: (owner || worker) && reopenable, canConfirm: owner && s.status === 'RESOLVED',
    canRate: owner && s.rating == null && (s.status === 'RESOLVED' || s.status === 'CLOSED'),
    canMerge: worker && active, canUpload: (owner || it) && !finished,
  };
}
function detail(t, u) {
  const it = isIT(u);
  const d = JSON.parse(JSON.stringify(t));
  d.comments = d.comments.filter((c) => it || !c.internal);
  d.history = d.history.filter((h) => it || !h.internal);
  d.timeLogs = it ? d.timeLogs : [];
  d.totalMinutes = d.timeLogs.reduce((a, l) => a + l.minutes, 0);
  d.onHold = d.summary.status === 'ON_HOLD';
  d.workingMinutesLeft = ACTIVE.indexOf(d.summary.status) >= 0 && d.summary.resolveDue
    ? Math.round((new Date(d.summary.resolveDue) - Date.now()) / 60000 * 9 / 24) : 0;
  d.permissions = perms(t, u);
  return d;
}
function hist(t, u, action, detailText, internal) {
  t.history.push({ id: id(), actor: u ? u.fullName : 'System', action, detail: detailText || null, internal: !!internal, createdAt: iso() });
}
function touch(t) { t.summary.updatedAt = iso(); }
function bump(t) { t.version = (t.version || 0) + 1; touch(t); }
function checkVersion(t, v) {
  if (v != null && v !== t.version) throw new E(409, 'This ticket was changed by someone else while you were viewing it. The page has been refreshed - please check and try again.');
}
const link = (t) => '#/tickets/' + t.summary.id;
function leastBusyTech() {
  const techs = db.users.filter((x) => x.role === 'TECHNICIAN' && x.status === 'ACTIVE');
  let best = null, n = Infinity;
  techs.forEach((x) => {
    const c = db.tickets.filter((t) => t.summary.assignee && t.summary.assignee.id === x.id && ACTIVE.indexOf(t.summary.status) >= 0).length;
    if (c < n) { n = c; best = x; }
  });
  return best;
}
const rank = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };
function listTickets(u, q) {
  const scope = isIT(u) ? (q.get('scope') || 'all') : 'mine';
  const now = Date.now();
  let L = db.tickets.map((t) => t.summary);
  if (scope === 'mine') L = L.filter((s) => s.requester.id === u.id);
  if (scope === 'assigned') L = L.filter((s) => s.assignee && s.assignee.id === u.id);
  if (scope === 'unassigned') L = L.filter((s) => !s.assignee && ACTIVE.indexOf(s.status) >= 0);
  if (scope === 'overdue') L = L.filter((s) => ACTIVE.indexOf(s.status) >= 0 && s.resolveDue && new Date(s.resolveDue) < now);
  const st = q.get('status');
  if (st) L = L.filter((s) => (st === 'active' ? ACTIVE.indexOf(s.status) >= 0 : s.status === st));
  if (q.get('priority')) L = L.filter((s) => s.priority === q.get('priority'));
  if (q.get('categoryId')) { const c = db.meta.categories.find((x) => String(x.id) === q.get('categoryId')); L = L.filter((s) => c && s.category === c.name); }
  if (q.get('assigneeId') && isIT(u)) L = L.filter((s) => s.assignee && String(s.assignee.id) === q.get('assigneeId'));
  const term = (q.get('q') || '').toLowerCase();
  if (term) {
    L = L.filter((s) => {
      const t = find(s.id);
      return [s.number, s.title, t.description, s.requester.name, t.asset && t.asset.assetTag].some((v) => v && String(v).toLowerCase().indexOf(term) >= 0);
    });
  }
  const sort = q.get('sort') || 'newest';
  const by = {
    newest: (a, b) => b.createdAt.localeCompare(a.createdAt), oldest: (a, b) => a.createdAt.localeCompare(b.createdAt),
    priority: (a, b) => rank[a.priority] - rank[b.priority] || String(a.resolveDue).localeCompare(String(b.resolveDue)),
    due: (a, b) => String(a.resolveDue).localeCompare(String(b.resolveDue)), updated: (a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)),
  }[sort] || ((a, b) => b.createdAt.localeCompare(a.createdAt));
  L = L.slice().sort(by);
  const size = Math.min(Math.max(+(q.get('size') || 15), 5), 100), page = Math.max(+(q.get('page') || 0), 0);
  return { items: L.slice(page * size, page * size + size), page, size, total: L.length, totalPages: Math.ceil(L.length / size) };
}

async function ticketAction(t, u, action, b, form) {
  const p = perms(t, u), s = t.summary;
  switch (action) {
    case 'status': {
      checkVersion(t, b.version);
      if (p.statuses.indexOf(b.status) < 0) bad(`A ticket that is ${nice(s.status)} cannot be changed to ${nice(b.status)}.`);
      const old = s.status;
      if (b.status === 'RESOLVED') {
        if (!b.resolutionNotes || b.resolutionNotes.trim().length < 10) bad('Describe the solution (at least 10 characters) before resolving.');
        t.resolutionNotes = b.resolutionNotes.trim(); t.rootCause = b.rootCause || null; s.resolvedAt = iso();
        s.slaBreached = s.resolveDue && new Date(s.resolveDue) < new Date();
      }
      if (b.status === 'CLOSED' || b.status === 'CANCELLED') t.closedAt = iso();
      if (old === 'RESOLVED' && b.status === 'IN_PROGRESS') s.resolvedAt = null;
      if (b.status === 'IN_PROGRESS' && !s.assignee) { s.assignee = ref(u); s.assignedHow = 'SELF'; s.assignedBy = ref(u); s.assignedAt = iso(); hist(t, u, 'Assigned', 'Taken by ' + u.fullName); }
      if (!s.firstResponseAt) s.firstResponseAt = iso();
      s.status = b.status;
      hist(t, u, 'Status changed', nice(old) + ' → ' + nice(b.status) + (b.note ? '. Note: ' + b.note : ''));
      if (s.requester.id !== u.id) notify(s.requester.id, `${s.number} is now ${nice(b.status)}`, b.status === 'RESOLVED' ? 'Your ticket has been resolved: ' + t.resolutionNotes : 'Status changed to ' + nice(b.status) + '.', link(t));
      audit('TICKET_STATUS', `${s.number}: ${nice(old)} → ${nice(b.status)}`);
      bump(t); break;
    }
    case 'assign': {
      checkVersion(t, b.version);
      const self = b.assigneeId === u.id;
      if (!(p.canAssign || (self && p.canTake))) throw new E(403, 'Only a supervisor can assign tickets to other technicians.');
      const tech = user(b.assigneeId);
      if (!tech || !isIT(tech) || tech.role === 'ADMIN') bad('Choose an active technician.');
      if (s.assignee && s.assignee.id === tech.id) bad('The ticket is already assigned to ' + tech.fullName + '.');
      if (s.assignee && !b.reason) bad('Give a reason for reassigning the ticket.');
      const prev = s.assignee;
      s.assignee = ref(tech);
      s.assignedHow = self ? 'SELF' : u.role === 'ADMIN' ? 'ADMIN' : 'SUPERVISOR'; s.assignedBy = ref(u); s.assignedAt = iso();
      if (prev) { hist(t, u, 'Reassigned', prev.name + ' → ' + tech.fullName); hist(t, u, 'Reassignment reason', b.reason, true); }
      else hist(t, u, 'Assigned', self ? 'Taken by ' + tech.fullName : 'Assigned to ' + tech.fullName);
      if (!self) notify(tech.id, 'Ticket assigned to you: ' + s.number, s.title, link(t));
      notify(s.requester.id, s.number + ' has been assigned', tech.fullName + ' will handle your request.', link(t));
      audit('TICKET_ASSIGNED', s.number + ' → ' + tech.email);
      bump(t); break;
    }
    case 'comments': {
      if (!p.canComment) bad('This ticket is closed. Reopen it to add a comment.');
      if (typeof b.body !== 'string' || !b.body.trim()) bad('Write a message.');
      if (b.body.length > 5000) bad('Keep the message under 5000 characters.');
      const internal = !!b.internal && p.canInternal;
      t.comments.push({ id: id(), author: ref(u), body: b.body.trim(), internal, createdAt: iso() });
      if (isIT(u) && !internal && !s.firstResponseAt) s.firstResponseAt = iso();
      if (!internal) {
        if (s.requester.id === u.id) { if (s.assignee) notify(s.assignee.id, 'New reply on ' + s.number, u.fullName + ': ' + b.body.slice(0, 200), link(t)); }
        else notify(s.requester.id, 'IT replied on ' + s.number, u.fullName + ': ' + b.body.slice(0, 200), link(t));
      }
      touch(t); break;
    }
    case 'time':
      if (!p.canLogTime) throw new E(403, 'Only the assigned technician or a supervisor can log time.');
      if (!Number.isInteger(+b.minutes) || +b.minutes < 1 || +b.minutes > 1440) bad('Enter the minutes spent (1 to 1440).');
      t.timeLogs.push({ id: id(), user: u.fullName, minutes: +b.minutes, note: b.note || null, createdAt: iso() });
      break;
    case 'cancel':
      if (!p.canCancel) bad('Only tickets that are still Open can be cancelled.');
      s.status = 'CANCELLED'; t.closedAt = iso();
      hist(t, u, 'Cancelled', b && b.reason ? 'Reason: ' + b.reason : 'Cancelled by the employee');
      audit('TICKET_CANCELLED', s.number); bump(t); break;
    case 'confirm':
      if (!p.canConfirm) bad('Only a resolved ticket can be confirmed.');
      s.status = 'CLOSED'; t.closedAt = iso(); hist(t, u, 'Closed', 'Employee confirmed the problem is fixed'); bump(t); break;
    case 'reopen':
      if (!p.canReopen) bad('This ticket can no longer be reopened (limit is 7 days after it was resolved). Please submit a new ticket.');
      if (!b.reason) bad('Tell us why the problem is not fixed.');
      s.status = s.assignee ? 'IN_PROGRESS' : 'OPEN'; s.resolvedAt = null; t.closedAt = null;
      hist(t, u, 'Reopened', 'Reason: ' + b.reason);
      if (s.assignee) notify(s.assignee.id, s.number + ' was reopened', u.fullName + ': ' + b.reason, link(t));
      audit('TICKET_REOPENED', s.number); bump(t); break;
    case 'rate':
      if (!p.canRate) bad('You can rate a ticket once, after it is resolved.');
      if (!Number.isInteger(b.rating) || b.rating < 1 || b.rating > 5) bad('Choose 1 to 5 stars.');
      s.rating = b.rating; t.ratingComment = b.comment || null; hist(t, u, 'Rated', b.rating + ' out of 5 stars');
      if (s.assignee) notify(s.assignee.id, `You received a ${b.rating}-star rating`, s.number, link(t));
      bump(t); break;
    case 'merge': {
      checkVersion(t, b.version);
      if (!p.canMerge) throw new E(403, 'You do not have permission to do this.');
      const target = db.tickets.find((x) => x.summary.number.toLowerCase() === String(b.targetNumber || '').trim().toLowerCase());
      if (!target) throw new E(404, 'Ticket ' + b.targetNumber + ' was not found.');
      if (target === t) bad('A ticket cannot be merged into itself.');
      if (ACTIVE.indexOf(target.summary.status) < 0) bad('You can only merge into a ticket that is still open.');
      t.mergedInto = target.summary.number; t.mergedIntoId = target.summary.id; s.status = 'CLOSED'; t.closedAt = iso();
      t.resolutionNotes = 'Duplicate - merged into ' + target.summary.number;
      hist(t, u, 'Merged', 'Duplicate of ' + target.summary.number + '. Follow that ticket for updates.');
      hist(target, u, 'Duplicate merged', s.number + ' was merged into this ticket');
      audit('TICKET_MERGED', s.number + ' → ' + target.summary.number); bump(t); break;
    }
    case 'attachments': {
      if (!p.canUpload) bad('Files cannot be added to a closed ticket.');
      const files = form ? form.getAll('files') : [];
      if (!files.length) bad('Choose at least one file.');
      if (t.attachments.length + files.length > 10) bad('A ticket can have at most 10 files.');
      const types = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', pdf: 'application/pdf', docx: 'docx', xlsx: 'xlsx', txt: 'text/plain', log: 'text/plain' };
      for (const f of files) {
        const ext = (f.name.split('.').pop() || '').toLowerCase();
        if (!types[ext]) bad(`"${f.name}" is not allowed. Allowed: JPG, PNG, GIF, PDF, DOCX, XLSX, TXT, LOG.`);
        if (f.size > 5 * 1048576) bad(`"${f.name}" is larger than 5 MB.`);
        const h = new Uint8Array(await f.slice(0, 4).arrayBuffer());
        const okMagic = { jpg: h[0] === 0xFF && h[1] === 0xD8, jpeg: h[0] === 0xFF && h[1] === 0xD8, png: h[0] === 0x89 && h[1] === 0x50,
          gif: h[0] === 0x47 && h[1] === 0x49, pdf: h[0] === 0x25 && h[1] === 0x50, docx: h[0] === 0x50 && h[1] === 0x4B, xlsx: h[0] === 0x50 && h[1] === 0x4B, txt: true, log: true }[ext];
        if (!okMagic) bad(`"${f.name}" does not look like a real .${ext} file.`);
      }
      files.forEach((f) => { t.attachments.push({ id: id(), name: f.name, contentType: f.type, size: f.size, uploadedBy: u.fullName, createdAt: iso() }); hist(t, u, 'File attached', f.name); });
      audit('FILE_UPLOADED', s.number + ': ' + files.length + ' file(s)');
      touch(t); break;
    }
    default: throw new E(404, 'Not found.');
  }
}

function createTicket(u, b) {
  if (typeof b.title !== 'string' || b.title.trim().length < 5 || b.title.trim().length > 150) bad('Title must be 5 to 150 characters.');
  if (typeof b.description !== 'string' || b.description.trim().length < 10 || b.description.trim().length > 5000) bad('Description must be 10 to 5000 characters.');
  if (PRIORITIES.indexOf(b.priority) < 0) bad('Choose a priority.');
  const cat = db.meta.categories.find((c) => c.id === b.categoryId);
  if (!cat) bad('Choose a valid category.');
  let req = u;
  if (b.requesterId && b.requesterId !== u.id) { if (!isIT(u)) throw new E(403, 'Only IT staff can log a ticket on behalf of someone else.'); req = user(b.requesterId); if (!req || req.status !== 'ACTIVE') bad('Choose an active employee.'); }
  const pol = db.meta.sla.find((x) => x.priority === b.priority) || { responseMinutes: 240, resolveMinutes: 1080 };
  const now = new Date(), tid = db.nextTicket++;
  const asset = b.assetId ? db.assets.find((a) => a.id === b.assetId) : null;
  const t = {
    summary: { id: tid, number: `DOE-${now.getFullYear()}-${pad(tid, 5)}`, title: b.title.trim(), category: cat.name, categoryIcon: cat.icon,
      priority: b.priority, status: 'OPEN', requester: ref(req), assignee: null, department: req.department, location: b.location || req.location,
      createdAt: iso(now), updatedAt: iso(now), responseDue: iso(addWorking(now, pol.responseMinutes)), resolveDue: iso(addWorking(now, pol.resolveMinutes)),
      firstResponseAt: null, resolvedAt: null, slaBreached: false, rating: null },
    description: b.description.trim(),
    requesterInfo: { id: req.id, name: req.fullName, email: req.email, phone: req.phone, department: req.department, location: req.location, staffNumber: req.staffNumber },
    createdBy: ref(u), asset: asset ? { id: asset.id, assetTag: asset.assetTag, type: asset.type, makeModel: asset.makeModel } : null,
    contactPhone: b.contactPhone || req.phone, resolutionNotes: null, rootCause: null, ratingComment: null, mergedInto: null, mergedIntoId: null,
    version: 0, closedAt: null, comments: [], history: [], attachments: [], timeLogs: [],
  };
  hist(t, u, 'Created', (u.id === req.id ? 'Ticket submitted' : `Logged by ${u.fullName} on behalf of ${req.fullName}`) + ` (${nice(b.priority)} priority)`);
  const tech = leastBusyTech();
  if (tech) {
    t.summary.assignee = ref(tech); t.summary.assignedHow = 'AUTO'; t.summary.assignedBy = null; t.summary.assignedAt = iso();
    t.history.push({ id: id(), actor: 'System', action: 'Assigned', detail: `Automatically assigned to ${tech.fullName} (lowest workload)`, internal: false, createdAt: iso() });
    notify(tech.id, 'New ticket assigned: ' + t.summary.number, t.summary.title, link(t));
  }
  db.tickets.unshift(t);
  notify(req.id, 'Ticket received: ' + t.summary.number, `We have received your request "${t.summary.title}". Your ticket number is ${t.summary.number}.`, link(t));
  notifyManagers(`New ${b.priority.toLowerCase()} ticket: ${t.summary.number}`, req.fullName + ': ' + t.summary.title, link(t), u.id);
  audit('TICKET_CREATED', t.summary.number + ' - ' + t.summary.title);
  return t;
}

// ------------------------------------------------------------ dashboards & workload (live from data)
function workload() {
  const now = Date.now(), weekAgo = now - 7 * 864e5, monthAgo = now - 30 * 864e5;
  return db.users.filter((u) => (u.role === 'TECHNICIAN' || u.role === 'SUPERVISOR') && u.status === 'ACTIVE').map((u) => {
    const mine = db.tickets.map((t) => t.summary).filter((s) => s.assignee && s.assignee.id === u.id);
    const act = mine.filter((s) => ACTIVE.indexOf(s.status) >= 0);
    const done = mine.filter((s) => s.resolvedAt && new Date(s.resolvedAt) > monthAgo);
    if (u.role === 'SUPERVISOR' && !act.length && !done.length) return null;
    const rated = done.filter((s) => s.rating);
    const hrs = done.length ? done.reduce((a, s) => a + (new Date(s.resolvedAt) - new Date(s.createdAt)) / 36e5, 0) / done.length : 0;
    return { id: u.id, name: u.fullName, role: u.role, open: act.filter((s) => s.status === 'OPEN').length,
      inProgress: act.filter((s) => s.status === 'IN_PROGRESS').length, onHold: act.filter((s) => s.status === 'ON_HOLD').length,
      active: act.length, critical: act.filter((s) => s.priority === 'CRITICAL').length,
      overdue: act.filter((s) => s.status !== 'ON_HOLD' && s.resolveDue && new Date(s.resolveDue) < now).length,
      resolvedThisWeek: done.filter((s) => new Date(s.resolvedAt) > weekAgo).length, resolved30: done.length,
      avgResolutionHours: Math.round(hrs * 10) / 10, slaBreaches30: done.filter((s) => s.slaBreached).length,
      slaCompliance30: done.length ? Math.round(done.filter((s) => !s.slaBreached).length * 1000 / done.length) / 10 : null,
      avgRating: rated.length ? Math.round(rated.reduce((a, s) => a + s.rating, 0) * 10 / rated.length) / 10 : null,
      loadPercent: Math.min(100, Math.round(act.length * 100 / 8)), overloaded: act.length >= 8 };
  }).filter(Boolean);
}
function countBy(list, fn) {
  const m = {};
  list.forEach((x) => { const k = fn(x); m[k] = (m[k] || 0) + 1; });
  return Object.keys(m).map((k) => ({ label: k, count: m[k] })).sort((a, b) => b.count - a.count);
}
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const r1 = (v) => Math.round(v * 10) / 10;
const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const avgHours = (L) => { const x = L.filter((s) => s.resolvedAt); return x.length ? r1(x.reduce((a, s) => a + (new Date(s.resolvedAt) - new Date(s.createdAt)) / 36e5, 0) / x.length) : 0; };
const avgRating = (L) => { const x = L.filter((s) => s.rating); return x.length ? r1(x.reduce((a, s) => a + s.rating, 0) / x.length) : null; };
const slaPct = (L) => (L.length ? r1(L.filter((s) => !s.slaBreached).length * 100 / L.length) : null);
function inRange(v, from, to) { if (!v) return false; const t = new Date(v); return t >= from && t < to; }
function trend(from, to) {
  const S = db.tickets.map((t) => t.summary);
  const days = Math.round((to - from) / 864e5);
  const weekly = days > 45;
  const start = new Date(from);
  if (weekly) start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  const out = [];
  for (let d = new Date(start); d < to; d.setDate(d.getDate() + (weekly ? 7 : 1))) {
    const a = new Date(d), b = new Date(d); b.setDate(b.getDate() + (weekly ? 7 : 1));
    out.push({ label: (weekly ? 'Wk ' : '') + a.getDate() + ' ' + MON[a.getMonth()],
      created: S.filter((s) => inRange(s.createdAt, a, b)).length, resolved: S.filter((s) => inRange(s.resolvedAt, a, b)).length });
  }
  return out;
}
function report(fromStr, toStr) {
  const to0 = toStr ? new Date(toStr + 'T00:00:00') : new Date(new Date().setHours(0, 0, 0, 0));
  const from = fromStr ? new Date(fromStr + 'T00:00:00') : new Date(to0.getTime() - 29 * 864e5);
  if (from > to0) bad('The start date must be before the end date.');
  const to = new Date(to0.getTime() + 864e5);
  const S = db.tickets.map((t) => t.summary);
  const created = S.filter((s) => inRange(s.createdAt, from, to));
  const resolved = S.filter((s) => inRange(s.resolvedAt, from, to));
  const active = S.filter((s) => ACTIVE.indexOf(s.status) >= 0);
  const now = new Date();
  const techs = {};
  created.filter((s) => s.assignee).forEach((s) => { (techs[s.assignee.name] = techs[s.assignee.name] || { a: [], r: [] }).a.push(s); });
  resolved.filter((s) => s.assignee).forEach((s) => { (techs[s.assignee.name] = techs[s.assignee.name] || { a: [], r: [] }).r.push(s); });
  const last30 = S.filter((s) => new Date(s.createdAt) > new Date(Date.now() - 30 * 864e5));
  const rec = (fn) => countBy(last30.filter((s) => fn(s)), fn).filter((x) => x.count >= 3);
  const firstResp = created.filter((s) => s.firstResponseAt);
  return {
    from: dayKey(from), to: dayKey(to0),
    totals: { created: created.length, resolved: resolved.length, activeNow: active.length,
      overdueNow: active.filter((s) => s.status !== 'ON_HOLD' && new Date(s.resolveDue) < now).length,
      unassignedNow: active.filter((s) => !s.assignee).length, avgResolutionHours: avgHours(resolved),
      avgFirstResponseMinutes: firstResp.length ? r1(firstResp.reduce((a, s) => a + (new Date(s.firstResponseAt) - new Date(s.createdAt)) / 6e4, 0) / firstResp.length) : 0,
      slaCompliance: slaPct(resolved), satisfaction: avgRating(resolved), ratings: resolved.filter((s) => s.rating).length,
      cancelled: created.filter((s) => s.status === 'CANCELLED').length },
    byStatus: countBy(created, (s) => nice(s.status)),
    byPriority: ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'].map((p) => ({ label: nice(p), count: created.filter((s) => s.priority === p).length })),
    byCategory: countBy(created, (s) => s.category),
    byDepartment: countBy(created, (s) => s.department || 'Unknown'),
    byTechnician: Object.keys(techs).sort().map((n) => ({ name: n, assigned: techs[n].a.length, resolved: techs[n].r.length,
      avgResolutionHours: avgHours(techs[n].r), slaCompliance: slaPct(techs[n].r), avgRating: avgRating(techs[n].r) }))
      .sort((a, b) => b.resolved - a.resolved),
    ratings: [5, 4, 3, 2, 1].map((n) => ({ label: n + ' star' + (n > 1 ? 's' : ''), count: resolved.filter((s) => s.rating === n).length })),
    trend: trend(from, to),
    rootCauses: countBy(resolved.filter((s) => find(s.id).rootCause), (s) => find(s.id).rootCause),
    recurring: {
      assets: rec((s) => { const t = find(s.id); return t.asset ? t.asset.assetTag + ' · ' + (t.asset.makeModel || t.asset.type) : null; }).filter((x) => x.label !== 'null'),
      locations: rec((s) => (s.location ? s.location + ' · ' + s.category : null)).filter((x) => x.label !== 'null'),
      users: rec((s) => s.requester.name + ' · ' + s.category),
    },
  };
}
function dashboard(u) {
  const S = db.tickets.map((t) => t.summary), now = Date.now();
  const overdue = (s) => s.status !== 'ON_HOLD' && s.resolveDue && new Date(s.resolveDue) < now;
  const qOrder = (a, b) => rank[a.priority] - rank[b.priority] || String(a.resolveDue).localeCompare(String(b.resolveDue));
  if (u.role === 'EMPLOYEE') {
    const mine = S.filter((s) => s.requester.id === u.id);
    return { role: u.role, active: mine.filter((s) => ACTIVE.indexOf(s.status) >= 0).length,
      awaitingConfirmation: mine.filter((s) => s.status === 'RESOLVED').length,
      closed: mine.filter((s) => s.status === 'CLOSED' || s.status === 'CANCELLED').length, total: mine.length,
      recent: mine.slice().sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt))).slice(0, 6),
      popularArticles: db.kb.filter((a) => a.published).sort((a, b) => b.views - a.views).slice(0, 4) };
  }
  const active = S.filter((s) => ACTIVE.indexOf(s.status) >= 0);
  if (u.role === 'TECHNICIAN') {
    const mine = active.filter((s) => s.assignee && s.assignee.id === u.id);
    const today = new Date().toDateString();
    const w = workload().find((x) => x.id === u.id) || {};
    return { role: u.role, myActive: mine.length, myOverdue: mine.filter(overdue).length,
      dueToday: mine.filter((s) => s.resolveDue && new Date(s.resolveDue).toDateString() === today).length,
      unassigned: active.filter((s) => !s.assignee).length, resolvedThisWeek: w.resolvedThisWeek || 0, myRating: w.avgRating,
      queue: mine.slice().sort(qOrder).slice(0, 8), unassignedList: active.filter((s) => !s.assignee).sort(qOrder).slice(0, 5) };
  }
  const today = new Date(new Date().setHours(0, 0, 0, 0)), tomorrow = new Date(today.getTime() + 864e5);
  const res30 = S.filter((s) => s.resolvedAt && new Date(s.resolvedAt) > new Date(Date.now() - 30 * 864e5));
  return Object.assign({}, { role: u.role,
    createdToday: S.filter((s) => inRange(s.createdAt, today, tomorrow)).length,
    resolvedToday: S.filter((s) => inRange(s.resolvedAt, today, tomorrow)).length,
    slaCompliance30: slaPct(res30), satisfaction30: avgRating(res30),
    trend: trend(new Date(today.getTime() - 13 * 864e5), tomorrow), active: active.length, unassigned: active.filter((s) => !s.assignee).length,
    overdue: active.filter(overdue).length, critical: active.filter((s) => s.priority === 'CRITICAL').length,
    pendingUsers: db.users.filter((x) => x.status === 'PENDING').length, byStatus: countBy(active, (s) => nice(s.status)),
    byCategory: countBy(active, (s) => s.category), workload: workload(),
    attention: active.filter((s) => overdue(s) || !s.assignee || s.priority === 'CRITICAL').sort(qOrder).slice(0, 8) });
}


// ------------------------------------------------------------ Smart Assist (machine learning, same method as the server)
// Multinomial Naive Bayes for category + priority, TF-IDF cosine similarity for similar tickets and the outage radar.
const SA = (() => {
  const STOP = new Set(('the and for with not but are was were this that from have has had can cannot cant will would could should please help need my our your you its it is in on at to of a an or be been by as i me we us they them he she his her do does did doing done when since into out up so if than then there here what which who how why also still just any some more very too again good day morning afternoon hello hi thanks thank regards dear kindly assist issue problem problems working work works get got keep keeps time now one new use using used able unable only even after before office im dont doesnt isnt').split(' '));
  const URGENT = new Set('urgent urgently asap emergency exam exams deadline today immediately hod mec minister everyone nobody whole entire outage salaries salary payroll marks meeting virus hacked phishing'.split(' '));
  const WIDE = new Set('everyone nobody whole entire all department block building users staff outage server'.split(' '));
  const RANK = { LOW: 0, MEDIUM: 1, HIGH: 2, CRITICAL: 3 };
  let data = null, model = null, sig = '';
  const stem = (w) => w.length > 5 && w.endsWith('ing') ? w.slice(0, -3) : w.length > 4 && w.endsWith('ed') ? w.slice(0, -2)
    : w.length > 4 && w.endsWith('es') && !w.endsWith('ses') ? w.slice(0, -2) : w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w;
  function tokens(text) {
    const s = String(text || '').toLowerCase().replace(/wi-fi/g, 'wifi').replace(/e-mail/g, 'email').replace(/log in|logon|sign in/g, 'login').replace(/ms /g, 'microsoft ');
    return s.split(/[^a-z0-9]+/).filter((w) => w.length >= 2 && !STOP.has(w) && !/^\d+$/.test(w)).map(stem);
  }
  const display = (text) => { const m = {}; String(text || '').toLowerCase().split(/[^a-z0-9-]+/).forEach((w) => { const t = tokens(w); if (t.length === 1 && !m[t[0]]) m[t[0]] = w; }); return m; };
  function nb(ex, key) {
    const m = { wc: {}, tw: {}, docs: {}, vocab: new Set(), n: 0 };
    ex.forEach((e) => { const l = e[key]; m.docs[l] = (m.docs[l] || 0) + 1; m.wc[l] = m.wc[l] || {};
      e.words.forEach((w) => { m.wc[l][w] = (m.wc[l][w] || 0) + 1; m.tw[l] = (m.tw[l] || 0) + 1; m.vocab.add(w); }); m.n++; });
    m.ll = (l, w) => Math.log((((m.wc[l] || {})[w] || 0) + 1) / ((m.tw[l] || 0) + m.vocab.size + 1));
    m.predict = (words) => {
      const labels = Object.keys(m.docs); if (!labels.length) return [];
      const log = labels.map((l) => { let s = Math.log(m.docs[l] / m.n); words.forEach((w) => { if (m.vocab.has(w)) s += m.ll(l, w); }); return [l, s / 2.5]; });
      const max = Math.max(...log.map((x) => x[1])); const sum = log.reduce((a, x) => a + Math.exp(x[1] - max), 0);
      return log.map(([l, s]) => ({ label: l, p: Math.exp(s - max) / sum })).sort((a, b) => b.p - a.p);
    };
    m.explain = (words, label, max) => [...new Set(words)].filter((w) => m.vocab.has(w) && w.length > 2).map((w) => {
      const others = Object.keys(m.docs).filter((l) => l !== label); const o = others.reduce((a, l) => a + m.ll(l, w), 0) / (others.length || 1);
      return [w, m.ll(label, w) - o]; }).filter((x) => x[1] > 0.4).sort((a, b) => b[1] - a[1]).slice(0, max).map((x) => x[0]);
    return m;
  }
  function tfidf(docs) {
    const df = {}; docs.forEach((d) => new Set(d).forEach((w) => { df[w] = (df[w] || 0) + 1; }));
    const n = Math.max(1, docs.length), idf = {}; Object.keys(df).forEach((w) => { idf[w] = Math.log((n + 1) / (df[w] + 1)) + 1; });
    const def = Math.log(n + 1) + 1;
    return (words) => { const v = {}; words.forEach((w) => { v[w] = (v[w] || 0) + 1; }); let norm = 0;
      Object.keys(v).forEach((w) => { v[w] = (1 + Math.log(v[w])) * (idf[w] || def); norm += v[w] * v[w]; });
      const len = Math.sqrt(norm) || 1; Object.keys(v).forEach((w) => { v[w] /= len; }); return v; };
  }
  const cos = (a, b) => { let d = 0; for (const w in a) if (b[w]) d += a[w] * b[w]; return d; };
  const pct = (p) => Math.round(Math.max(0, Math.min(1, p)) * 100);
  const docText = (t) => t.summary.title + ' ' + t.summary.title + ' ' + t.description;
  const solved = (t) => ['RESOLVED', 'CLOSED'].includes(t.summary.status);
  async function load() { if (!data) data = readJson('smart-data.json'); return data; }
  function build() {
    const s = db.tickets.length + ':' + db.tickets.filter(solved).length;
    if (model && sig === s) return model;
    const ex = data.training.map(([t, c, p]) => ({ words: tokens(t + ' ' + t), category: c, priority: p }));
    const starter = ex.length;
    db.tickets.filter((t) => solved(t) && !t.mergedInto).forEach((t) => ex.push({ words: tokens(docText(t)), category: t.summary.category, priority: t.summary.priority }));
    const docs = ex.map((e) => e.words).concat(db.tickets.map((t) => tokens(docText(t))));
    model = { ex, starter, cat: nb(ex, 'category'), pri: nb(ex, 'priority'), vec: tfidf(docs),
      pb: data.playbooks.map((p) => Object.assign({}, p, { words: tokens(p.title + ' ' + p.title + ' ' + p.keywords) })) };
    sig = s; return model;
  }
  function cv(ex, key) {
    if (ex.length < 10) return 0; const sh = ex.slice(); let seed = 42;
    for (let i = sh.length - 1; i > 0; i--) { seed = (seed * 9301 + 49297) % 233280; const j = Math.floor(seed / 233280 * (i + 1)); [sh[i], sh[j]] = [sh[j], sh[i]]; }
    let ok = 0; for (let f = 0; f < 5; f++) { const tr = sh.filter((_, i) => i % 5 !== f), te = sh.filter((_, i) => i % 5 === f); const m = nb(tr, key);
      te.forEach((e) => { const p = m.predict(e.words); if (p.length && p[0].label === e[key]) ok++; }); }
    return ok / sh.length;
  }
  async function analyse(u, title, description) {
    await load(); const m = build();
    const words = tokens(title + ' ' + title + ' ' + description);
    const out = { ready: words.length >= 2 }; if (!out.ready) return out;
    const cat = m.cat.predict(words); const cats = db.meta.categories.filter((c) => c.active !== false);
    const renames = db.meta.categoryRenames || {};
    const byLabel = (l) => cats.find((x) => x.name.toLowerCase() === l.toLowerCase()) || cats.find((x) => x.id === renames[l.toLowerCase()]);
    const merged = {};
    cat.forEach((s) => { const c = byLabel(s.label); if (c) merged[c.id] = merged[c.id] ? Object.assign(merged[c.id], { p: merged[c.id].p + s.p }) : { c, p: s.p, label: s.label }; });
    const ranked = Object.values(merged).sort((a, b) => b.p - a.p);
    const list = ranked.map((x) => ({ id: x.c.id, name: x.c.name, confidence: pct(x.p) })).slice(0, 3);
    if (list.length) { out.category = list[0]; out.alternatives = list.slice(1); const shown = display(title + ' ' + description);
      out.because = m.cat.explain(words, ranked[0].label, 4).map((w) => shown[w] || w); }
    const pri = m.pri.predict(words); let p = pri[0].label, conf = pri[0].p, reason = null;
    const urgent = [...new Set(words.filter((w) => URGENT.has(w)))], wide = words.filter((w) => WIDE.has(w)).length >= 2;
    if (urgent.length && RANK[p] < 2) { p = 'HIGH'; conf = Math.max(conf, 0.7); reason = 'urgent words: ' + urgent.join(', '); }
    if (wide && urgent.length && RANK[p] < 3 && words.some((w) => ['internet', 'network', 'server', 'down', 'system', 'outage', 'wifi'].includes(w))) {
      p = 'CRITICAL'; conf = Math.max(conf, 0.7); reason = 'affects many people'; }
    out.priority = { value: p, confidence: pct(conf), reason };
    const q = m.vec(words), since = Date.now() - 864e5; let others = 0; const mine = [];
    db.tickets.filter((t) => ['OPEN', 'IN_PROGRESS', 'ON_HOLD'].includes(t.summary.status)).forEach((t) => {
      const own = t.summary.requester.id === u.id; if (!own && new Date(t.summary.createdAt) < since) return;
      if (cos(q, m.vec(tokens(docText(t)))) < 0.3) return;
      if (own) mine.push({ id: t.summary.id, number: t.summary.number, title: t.summary.title, status: t.summary.status }); else others++; });
    out.similarOthers = others; out.myOpenSimilar = mine.slice(0, 3); out.trainedOn = m.ex.length;
    return out;
  }
  async function insight(t) {
    await load(); const m = build(); const q = m.vec(tokens(docText(t)));
    const scored = db.tickets.filter((o) => o !== t && o.summary.status !== 'CANCELLED').map((o) => [o, cos(q, m.vec(tokens(docText(o))))])
      .filter((x) => x[1] >= 0.22).sort((a, b) => b[1] - a[1]);
    const similar = scored.slice(0, 5).map(([o, s]) => ({ id: o.summary.id, number: o.summary.number, title: o.summary.title, status: o.summary.status, similarity: pct(s) }));
    const fixes = [], tech = {}, causes = {}, hours = []; let solvedSimilar = 0;
    scored.forEach(([o, s]) => {
      if (!solved(o)) return; solvedSimilar++;
      const h = o.summary.resolvedAt ? (new Date(o.summary.resolvedAt) - new Date(o.summary.createdAt)) / 36e5 : null;
      if (h != null) hours.push(h); if (o.rootCause) causes[o.rootCause] = (causes[o.rootCause] || 0) + 1;
      if (o.resolutionNotes && !o.mergedInto && fixes.length < 3) fixes.push({ id: o.summary.id, number: o.summary.number, title: o.summary.title, fix: o.resolutionNotes,
        rootCause: o.rootCause, similarity: pct(s), by: o.summary.assignee ? o.summary.assignee.name : null, rating: o.summary.rating,
        confirmed: o.summary.status === 'CLOSED' && o.summary.rating != null, hours: h == null ? null : Math.round(h * 10) / 10,
        notes: o.comments.filter((c) => c.internal).map((c) => c.body).slice(0, 3) });
      if (o.summary.assignee) { const v = tech[o.summary.assignee.id] = tech[o.summary.assignee.id] || [0, 0]; v[0] += s; v[1]++; }
    });
    const total = Object.values(causes).reduce((a, b) => a + b, 0);
    let best = null, bestScore = -1e9;
    db.users.filter((x) => x.role === 'TECHNICIAN' && x.status === 'ACTIVE').forEach((x) => {
      const load = db.tickets.filter((o) => o.summary.assignee && o.summary.assignee.id === x.id && ['OPEN', 'IN_PROGRESS', 'ON_HOLD'].includes(o.summary.status)).length;
      const v = tech[x.id] || [0, 0], score = v[0] * 3 - load * 0.5;
      if (score > bestScore) { bestScore = score; best = { id: x.id, name: x.fullName, solvedSimilar: v[1], activeTickets: load,
        reason: v[1] ? `Solved ${v[1]} similar ticket${v[1] === 1 ? '' : 's'}, ${load} active now` : `No similar tickets solved yet - lightest workload (${load} active)` }; }
    });
    const pb = m.pb.map((p) => [p, cos(q, m.vec(p.words)) + (p.category.toLowerCase() === t.summary.category.toLowerCase() ? 0.08 : 0)]).sort((a, b) => b[1] - a[1]);
    const guides = [];
    for (const [p, s] of pb) { if (guides.length >= 2 || (guides.length && s < 0.2) || (!guides.length && s < 0.12)) break;
      guides.push({ title: p.title, category: p.category, match: pct(Math.min(1, s)), causes: p.causes, steps: p.steps, escalate: p.escalate }); }
    const pc = m.cat.predict(tokens(docText(t)));
    return { similar, fixes, playbooks: guides, solvedSimilar,
      causes: Object.entries(causes).sort((a, b) => b[1] - a[1]).map(([c, n]) => ({ cause: c, count: n, percent: Math.round(100 * n / total) })),
      avgFixHours: hours.length ? Math.round(hours.reduce((a, b) => a + b, 0) / hours.length * 10) / 10 : null,
      bestTechnician: best, predictedCategory: pc.length ? { name: pc[0].label, confidence: pct(pc[0].p) } : null, trainedOn: m.ex.length };
  }
  async function outages() {
    await load(); const m = build(); const since = Date.now() - 864e5;
    const recent = db.tickets.filter((t) => ['OPEN', 'IN_PROGRESS', 'ON_HOLD'].includes(t.summary.status) && new Date(t.summary.createdAt) >= since)
      .sort((a, b) => new Date(a.summary.createdAt) - new Date(b.summary.createdAt));
    const vecs = recent.map((t) => m.vec(tokens(docText(t)))), used = recent.map(() => false), groups = [];
    const common = (arr) => { const c = {}; arr.filter(Boolean).forEach((x) => { c[x] = (c[x] || 0) + 1; }); const e = Object.entries(c).sort((a, b) => b[1] - a[1]); return e.length ? e[0][0] : null; };
    for (let i = 0; i < recent.length; i++) {
      if (used[i]) continue; const mem = [i];
      for (let j = i + 1; j < recent.length; j++) if (!used[j] && mem.some((k) => cos(vecs[k], vecs[j]) >= 0.3)) mem.push(j);
      const people = new Set(mem.map((k) => recent[k].summary.requester.id));
      if (mem.length < 3 || people.size < 2) continue;
      mem.forEach((k) => { used[k] = true; }); const g = mem.map((k) => recent[k]); const sum = {};
      mem.forEach((k) => Object.entries(vecs[k]).forEach(([w, v]) => { sum[w] = (sum[w] || 0) + v; }));
      const terms = Object.entries(sum).filter(([w]) => w.length > 2 && !/\d/.test(w)).sort((a, b) => b[1] - a[1]).slice(0, 3).map((x) => x[0]);
      const place = common(g.map((t) => t.summary.location)), cat = common(g.map((t) => t.summary.category)), dept = common(g.map((t) => t.requesterInfo.department));
      groups.push({ count: g.length, people: people.size, terms, category: cat, location: place, department: dept, firstAt: g[0].summary.createdAt, lastAt: g[g.length - 1].summary.createdAt,
        tickets: g.map((t) => ({ id: t.summary.id, number: t.summary.number, title: t.summary.title, requester: t.summary.requester.name })),
        announcement: `We are aware of a ${String(cat).toLowerCase()} problem (${terms.join(', ')})${place ? ' in ' + place : ''}. IT is working on it - there is no need to log another ticket.` });
    }
    return groups.sort((a, b) => b.count - a.count);
  }
  async function info() {
    await load(); const m = build(); const per = {};
    m.ex.forEach((e) => { per[e.category] = (per[e.category] || 0) + 1; });
    return { trainedOn: m.ex.length, starterExamples: m.starter, learnedFromTickets: m.ex.length - m.starter, vocabulary: m.cat.vocab.size,
      categoryAccuracy: pct(cv(m.ex, 'category')), priorityAccuracy: pct(cv(m.ex, 'priority')),
      method: 'Multinomial Naive Bayes (category, priority) + TF-IDF cosine similarity (similar tickets, outage radar)',
      evaluation: '5-fold cross-validation on ' + m.ex.length + ' labelled tickets', examplesPerCategory: per };
  }
  return { analyse, insight, outages, info };
})();

// Tickets, articles, users and employee records keep a copy of the category / department NAME,
// so a rename must be copied to them or old tickets vanish from filters and reports.
function renamed(isCat, item, oldName) {
  if (isCat) {
    db.tickets.forEach((t) => { if (t.summary.category === oldName) { t.summary.category = item.name; t.summary.categoryIcon = item.icon; } });
    db.kb.forEach((a) => { if (a.categoryId === item.id) a.category = item.name; });
    // Smart Assist's starter examples use the original names - remember the old name so it still maps here.
    if (oldName && oldName !== item.name) (db.meta.categoryRenames = db.meta.categoryRenames || {})[oldName.toLowerCase()] = item.id;
    return;
  }
  db.users.forEach((x) => { if (x.departmentId === item.id) x.department = item.name; });
  db.directory.forEach((r) => { if (r.departmentId === item.id) r.department = item.name; });
  db.tickets.forEach((t) => {
    if (t.summary.department === oldName) t.summary.department = item.name;
    if (t.requesterInfo && t.requesterInfo.department === oldName) t.requesterInfo.department = item.name;
  });
}

// ------------------------------------------------------------ router
async function handle(method, path, q, body, form) {
  const u = me();
  let m;
  // ---- public
  if (path === '/api/auth/csrf') return none();
  if (path === '/api/public/logo') {
    const logo = await req.logoLoader();
    const lm = logo && /^data:([^;]+);base64,(.*)$/.exec(logo);
    return lm ? new Response(Buffer.from(lm[2], 'base64'), { status: 200, headers: { 'Content-Type': lm[1], 'Cache-Control': 'no-cache' } }) : none();
  }
  if (path === '/api/public/info') return ok({ name: 'DoE IT Helpdesk', emailDomains: db.emailDomains });
  if (path === '/api/auth/verify-employee') { limit(); const r = verifyEmployee(body.email, body.staffNumber); return ok({ fullName: r.fullName, department: r.department, jobTitle: r.jobTitle, location: r.location, phone: r.phone }); }
  if (path === '/api/public/departments') return ok(db.meta.departments.filter((d) => d.active).map((d) => ({ id: d.id, name: d.name })));
  if (path === '/api/public/announcements') return ok(db.announcements.filter((a) => a.active && a.severity === 'OUTAGE' && (!a.expiresAt || new Date(a.expiresAt) > new Date())));
  if (path === '/actuator/health') return ok({ status: 'UP', components: { db: { status: 'UP', details: { database: 'Netlify Database' } } } });
  if (path === '/api/auth/login' && method === 'POST') {
    limit('login', 30, false);
    firstAdminLogin(body);
    const x = db.users.find((y) => y.email.toLowerCase() === String(body.email || '').trim().toLowerCase());
    const dev = body.device;
    if (!x) { limit('login', 30); audit('LOGIN_FAILED', 'Unknown email', body.email); recordSignin(null, body.email, false, 'Unknown email', dev); return fail(401, 'Incorrect email or password.', { code: 'BAD_CREDENTIALS' }); }
    if (x.lockedUntil && new Date(x.lockedUntil) > new Date()) { recordSignin(x, x.email, false, 'Account locked', dev); return fail(401, 'Too many failed attempts. Your account is locked for 15 minutes. Ask IT to unlock it.', { code: 'LOCKED' }); }
    if (!checkPassword(x, body.password)) {
      limit('login', 30);
      x.failedAttempts = (x.failedAttempts || 0) + 1;
      recordSignin(x, x.email, false, 'Wrong password', dev);
      if (x.failedAttempts >= 5) { x.lockedUntil = iso(new Date(Date.now() + 15 * 60000)); x.failedAttempts = 0; audit('ACCOUNT_LOCKED', '5 failed login attempts', x.email); return fail(401, 'Too many failed attempts. Your account is locked for 15 minutes.', { code: 'LOCKED' }); }
      audit('LOGIN_FAILED', 'Wrong password (attempt ' + x.failedAttempts + ')', x.email);
      const left = 5 - x.failedAttempts;
      return fail(401, 'Incorrect email or password.' + (left <= 2 ? ` ${left} attempt(s) left before your account is locked.` : ''), { code: 'BAD_CREDENTIALS', attemptsLeft: left });
    }
    const blocked = !mayLogIn(x) ? 'Not on employee records' : x.status !== 'ACTIVE' ? 'Account ' + nice(x.status).toLowerCase() : null;
    if (blocked) recordSignin(x, x.email, false, blocked, dev);
    if (!mayLogIn(x)) { audit('LOGIN_BLOCKED', 'Not an active employee in the employee records', x.email); return fail(401, "You are not listed as an active employee in the Department's records, so you cannot log in. Contact HR or the IT office.", { code: 'NOT_EMPLOYEE' }); }
    if (x.status === 'PENDING') return fail(401, 'Your account is waiting for the System Administrator to approve it.', { code: 'PENDING' });
    if (x.status === 'REJECTED') return fail(401, 'Your registration was not approved. Contact the IT office.', { code: 'REJECTED' });
    if (x.status === 'DEACTIVATED') return fail(401, 'Your account has been deactivated. Contact the IT office.', { code: 'DEACTIVATED' });
    x.failedAttempts = 0; x.lastLoginAt = iso(); startSession(x.id);
    recordSignin(x, x.email, true, null, dev);
    audit('LOGIN', 'Successful login', x.email);
    return ok(meDto(x));
  }
  if (path === '/api/auth/register' && method === 'POST') {
    limit();
    const rec = verifyEmployee(body.email, body.staffNumber);
    passwordPolicy(body.password, rec.workEmail);
    const wants = ['EMPLOYEE', 'TECHNICIAN', 'SUPERVISOR'].indexOf(body.requestedRole) >= 0 ? body.requestedRole : 'EMPLOYEE';
    const nu = { requestedRole: wants, deviceId: null, id: id(), fullName: rec.fullName, staffNumber: rec.staffNumber, email: rec.workEmail, phone: body.phone || rec.phone || null,
      departmentId: rec.departmentId, department: rec.department, location: body.location || rec.location || null, role: 'EMPLOYEE', status: 'PENDING',
      failedAttempts: 0, lastLoginAt: null, createdAt: iso(), mustChangePassword: false, emailNotifications: true, password: hashPassword(body.password) };
    db.users.push(nu);
    audit('REGISTERED', `${nu.fullName} (${nu.staffNumber}) asked for ${nice(wants)} access - verified against employee records`, nu.email);
    const regMsg = `${nu.fullName} (${nu.department}) registered as ${nice(wants)} - verified against employee records - and needs your review.`;
    db.users.filter((x) => x.role === 'ADMIN' && x.status === 'ACTIVE').forEach((x) => notify(x.id, 'New registration waiting for approval', regMsg, '#/users?status=PENDING'));
    return json(201, { message: 'Your details matched the employee records. The System Administrator will review your account - you will be able to log in once it is approved.' });
  }
  if (path === '/api/auth/forgot' && method === 'POST') {
    // No email service is connected, so instead of a reset link the supervisors get an in-app request.
    limit();
    const x = db.users.find((y) => y.email.toLowerCase() === String((body || {}).email || '').trim().toLowerCase());
    if (x && x.status === 'ACTIVE') {
      const msg = `${x.fullName} (${x.email}) asked for a password reset. Reset it under Users.`;
      // Only the System Administrator can reset passwords.
      db.users.filter((y) => y.role === 'ADMIN' && y.status === 'ACTIVE' && y.id !== x.id)
        .forEach((y) => notify(y.id, 'Password reset requested', msg, '#/users?q=' + encodeURIComponent(x.email)));
      audit('PASSWORD_RESET_REQUESTED', 'System Administrator notified', x.email);
    }
    return ok({ message: 'If an active account exists for that email, the System Administrator has been asked to reset your password. You will log in with a default password and choose a new one straight away.' });
  }
  if (path === '/api/auth/reset') bad('This reset link is invalid or has expired. Ask the System Administrator to reset your password.');
  if (path === '/api/auth/logout') { if (u) { audit('LOGOUT', 'User logged out'); recordSignin(u, u.email, true, 'Logged out', body && body.device); } endSession(); return none(); }

  // ---- logged in
  if (u && (u.status !== 'ACTIVE' || !mayLogIn(u))) { endSession(); return fail(401, 'Please log in to continue.'); }
  if (!u) return fail(401, 'Please log in to continue.');
  if (u.mustChangePassword && path.indexOf('/api/auth/') !== 0) return fail(403, 'Please change your temporary password first.', { mustChangePassword: true });
  const it = isIT(u), mgr = isMgr(u), admin = u.role === 'ADMIN';
  const deny = () => fail(403, 'You do not have permission to do this.');
  // Smart Assist
  if (path === '/api/smart/analyse' && method === 'POST') return ok(await SA.analyse(u, String((body || {}).title || '').slice(0, 200), String((body || {}).description || '').slice(0, 4000)));
  if (path.indexOf('/api/smart/') === 0) {
    if (!it) return deny();
    if (path === '/api/smart/outages') return ok(await SA.outages());
    if (path === '/api/smart/model') return ok(await SA.info());
    m = path.match(/^\/api\/smart\/tickets\/(\d+)$/);
    if (m) { const t = find(+m[1]); if (!t) throw new E(404, 'Ticket was not found.'); return ok(await SA.insight(t)); }
  }

  if (path === '/api/auth/me') return ok(meDto(u));
  if (path === '/api/auth/change-password') {
    if (!checkPassword(u, body.currentPassword)) bad('Your current password is incorrect.');
    if (checkPassword(u, body.newPassword)) bad('The new password must be different from the current one.');
    passwordPolicy(body.newPassword, u.email);
    u.password = hashPassword(body.newPassword); u.mustChangePassword = false; u.ownPasswordSet = true; audit('PASSWORD_CHANGED');
    return ok({ message: 'Password changed.' });
  }
  if (path === '/api/auth/profile') { u.phone = body.phone || null; u.location = body.location || null; u.emailNotifications = !!body.emailNotifications; audit('PROFILE_UPDATED'); return ok(meDto(u)); }

  if (path === '/api/meta') {
    const out = { categories: db.meta.categories, departments: db.meta.departments, priorities: db.meta.priorities, statuses: db.meta.statuses, roles: db.meta.roles, sla: db.meta.sla };
    if (it) out.technicians = db.users.filter((x) => (x.role === 'TECHNICIAN' || x.role === 'SUPERVISOR') && x.status === 'ACTIVE').map(ref);
    return ok(out);
  }
  if (path === '/api/meta/employees') {
    if (!it) return deny();
    const t = (q.get('q') || '').toLowerCase();
    return ok(db.users.filter((x) => x.status === 'ACTIVE' && (!t || (x.fullName + x.email + x.staffNumber).toLowerCase().indexOf(t) >= 0)).sort((a, b) => a.fullName.localeCompare(b.fullName)).map(ref));
  }
  if (path === '/api/meta/find-ticket') {
    const t = db.tickets.find((x) => x.summary.number.toLowerCase() === String(q.get('number')).toLowerCase());
    if (!t || !canView(t, u)) throw new E(404, 'Ticket ' + q.get('number') + ' was not found.');
    return ok({ id: t.summary.id });
  }
  if (path === '/api/dashboard') return ok(dashboard(u));
  if (path === '/api/workload') return mgr ? ok(workload()) : deny();
  if (path === '/api/oversight') return mgr ? ok(oversight(q.get('days'))) : deny();
  if (path === '/api/reports/summary') return mgr ? ok(report(q.get('from'), q.get('to'))) : deny();

  // notifications
  if (path === '/api/notifications') { const L = db.notifications[u.id] || []; return ok({ unread: L.filter((n) => !n.read).length, items: L.slice(0, 25) }); }
  if (path === '/api/notifications/read-all') { (db.notifications[u.id] || []).forEach((n) => { n.read = true; }); return none(); }
  if ((m = path.match(/^\/api\/notifications\/(\d+)\/read$/))) { const n = (db.notifications[u.id] || []).find((x) => x.id === +m[1]); if (n) n.read = true; return none(); }

  // announcements
  if (path === '/api/announcements/active') return ok(db.announcements.filter((a) => a.active && (!a.expiresAt || new Date(a.expiresAt) > new Date())));
  if (path.indexOf('/api/announcements') === 0) {
    if (!admin) return deny();
    if (method === 'GET') return ok(db.announcements);
    if (!body || !body.message) { if (method !== 'DELETE') bad('Write the announcement.'); }
    if (method !== 'DELETE') {
      if (String(body.message).length > 500) bad('Keep the announcement under 500 characters.');
      if (SEVERITIES.indexOf(body.severity) < 0) bad('Choose the announcement type.');
    }
    if (method === 'POST') { const a = { id: id(), message: body.message, severity: body.severity, active: !!body.active, expiresAt: body.expiresAt, createdBy: u.fullName, createdAt: iso() }; db.announcements.unshift(a); audit('ANNOUNCEMENT_POSTED', a.severity + ': ' + a.message); return ok(a); }
    m = path.match(/(\d+)$/); const a = m && db.announcements.find((x) => x.id === +m[1]);
    if (!a) throw new E(404, 'Announcement was not found.');
    if (method === 'PUT') { Object.assign(a, { message: body.message, severity: body.severity, active: !!body.active, expiresAt: body.expiresAt }); audit('ANNOUNCEMENT_UPDATED', a.severity + ': ' + a.message); return ok(a); }
    if (method === 'DELETE') { db.announcements = db.announcements.filter((x) => x !== a); audit('ANNOUNCEMENT_DELETED', a.message); return none(); }
  }

  // canned
  if (path.indexOf('/api/canned') === 0) {
    if (!it) return deny();
    if (method === 'GET') return ok(db.canned.slice().sort((a, b) => a.title.localeCompare(b.title)));
    if (method === 'POST') { const c = { id: id(), title: body.title, body: body.body, createdBy: u.fullName }; db.canned.push(c); return ok(c); }
    m = path.match(/(\d+)$/); const c = m && db.canned.find((x) => x.id === +m[1]);
    if (!c) throw new E(404, 'Template was not found.');
    if (method === 'PUT') { c.title = body.title; c.body = body.body; return ok(c); }
    db.canned = db.canned.filter((x) => x !== c); return none();
  }

  // audit
  if (path === '/api/audit') {
    if (!admin) return deny();
    const t = (q.get('q') || '').toLowerCase(), page = +(q.get('page') || 0);
    const L = db.audit.filter((a) => !t || [a.actor, a.action, a.details, a.ipAddress].some((v) => v && v.toLowerCase().indexOf(t) >= 0));
    return ok({ items: L.slice(page * 30, page * 30 + 30), page, size: 30, total: L.length, totalPages: Math.ceil(L.length / 30) });
  }

  // knowledge base pictures (uploaded by IT staff in the article editor)
  if (path === '/api/kb/images' && method === 'POST') {
    if (!it) return deny();
    const file = form && form.get('file');
    if (!file || !file.size) bad('Choose a picture.');
    if (file.size > 450 * 1024) bad('The picture is too big. Use one smaller than 450 KB.');
    const bytes = new Uint8Array(await file.arrayBuffer());
    const type = bytes[0] === 0x89 && bytes[1] === 0x50 ? 'image/png' : bytes[0] === 0xFF && bytes[1] === 0xD8 ? 'image/jpeg' : null;
    if (!type) bad('Use a PNG or JPG picture.');
    const imgs = db.kbImages = db.kbImages || {};
    const key = id();
    imgs[key] = { type, data: Buffer.from(bytes).toString('base64'), by: u.fullName, at: iso() };
    audit('KB_PICTURE_ADDED', Math.round(bytes.length / 1024) + ' KB');
    return ok({ id: key, ref: 'img:' + key });
  }
  if ((m = path.match(/^\/api\/kb\/images\/(\d+)$/))) {
    const x = (db.kbImages || {})[m[1]];
    if (!x) throw new E(404, 'Picture was not found.');
    return ok({ src: 'data:' + x.type + ';base64,' + x.data });
  }
  if (path === '/api/kb/suggest') {
    const words = String(q.get('q') || '').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2 && ['the', 'and', 'not', 'for', 'with', 'working', 'problem', 'when', 'from', 'this', 'that'].indexOf(w) < 0);
    return ok(db.kb.filter((a) => a.published).map((a) => {
      let sc = 0;
      words.forEach((w) => { if (a.title.toLowerCase().indexOf(w) >= 0) sc += 3; if ((a.tags || '').toLowerCase().indexOf(w) >= 0) sc += 2; if ((a.summary || '').toLowerCase().indexOf(w) >= 0) sc += 1; });
      return { a, sc };
    }).filter((x) => x.sc >= 3).sort((x, y) => y.sc - x.sc).slice(0, 3).map((x) => x.a));
  }
  if (path === '/api/kb') {
    if (method === 'GET') {
      const t = (q.get('q') || '').toLowerCase(), cid = q.get('categoryId');
      return ok(db.kb.filter((a) => (it || a.published) && (!cid || String(a.categoryId) === cid) && (!t || [a.title, a.tags, a.summary, a.body].some((v) => v && v.toLowerCase().indexOf(t) >= 0))).sort((a, b) => b.views - a.views));
    }
    if (!it) return deny();
    const cat = db.meta.categories.find((c) => c.id === +body.categoryId);
    const a = { id: id(), title: body.title, categoryId: body.categoryId, category: cat ? cat.name : null, summary: body.summary, body: body.body, tags: body.tags,
      author: u.fullName, published: !!body.published, views: 0, helpfulVotes: 0, createdAt: iso(), updatedAt: iso() };
    if (!a.title || !a.body) bad('Title and article text are required.');
    db.kb.push(a); audit('KB_CREATED', a.title); return ok(a);
  }
  if ((m = path.match(/^\/api\/kb\/(\d+)(\/helpful)?$/))) {
    const a = db.kb.find((x) => x.id === +m[1]);
    if (!a || (!a.published && !it)) throw new E(404, 'Article was not found.');
    if (m[2]) {
      // One "helpful" vote per person per article.
      const votes = (db.kbVotes = db.kbVotes || {})[a.id] = db.kbVotes[a.id] || [];
      if (votes.indexOf(u.id) < 0) { votes.push(u.id); a.helpfulVotes++; }
      return ok(a);
    }
    if (method === 'GET') { a.views++; return ok(a); }
    if (method === 'PUT') {
      if (!it) return deny();
      if (!body.title || !body.body) bad('Title and article text are required.');
      const cat = db.meta.categories.find((c) => c.id === +body.categoryId);
      Object.assign(a, pick(body, ['title', 'summary', 'body', 'tags']), { categoryId: cat ? cat.id : null, category: cat ? cat.name : null, published: !!body.published, updatedAt: iso(), editedBy: u.fullName });
      audit('KB_UPDATED', a.title); return ok(a);
    }
    if (method === 'DELETE') { if (!mgr) return deny(); db.kb = db.kb.filter((x) => x !== a); if (db.kbVotes) delete db.kbVotes[a.id]; audit('KB_DELETED', a.title); return none(); }
  }

  // assets
  const assetDto = (a) => Object.assign({}, a, { ticketCount: db.tickets.filter((t) => t.asset && t.asset.id === a.id).length });
  if (path === '/api/assets/mine') {
    const uid = q.get('userId') && it ? +q.get('userId') : u.id;
    return ok(db.assets.filter((a) => a.assignedTo && a.assignedTo.id === uid));
  }
  if (path.indexOf('/api/assets') === 0) {
    if (!it) return deny();
    const applyAsset = (a) => {
      const owner = body.assignedToId ? user(body.assignedToId) : null;
      Object.assign(a, { assetTag: String(body.assetTag || '').toUpperCase(), type: body.type, makeModel: body.makeModel, serialNumber: body.serialNumber,
        location: body.location, assignedTo: ref(owner), status: body.status, purchaseDate: body.purchaseDate, notes: body.notes });
      if (!a.assetTag) bad('Asset tag is required.');
    };
    if (path === '/api/assets' && method === 'GET') {
      const t = (q.get('q') || '').toLowerCase();
      return ok(db.assets.filter((a) => !t || [a.assetTag, a.makeModel, a.serialNumber, a.location, a.assignedTo && a.assignedTo.name].some((v) => v && v.toLowerCase().indexOf(t) >= 0)).map(assetDto));
    }
    if (path === '/api/assets' && method === 'POST') {
      if (db.assets.some((a) => a.assetTag.toLowerCase() === String(body.assetTag).toLowerCase())) throw new E(409, 'An asset with this tag already exists.');
      const a = { id: id(), createdAt: iso() }; applyAsset(a); db.assets.push(a); audit('ASSET_CREATED', a.assetTag); return ok(assetDto(a));
    }
    m = path.match(/(\d+)$/); const a = m && db.assets.find((x) => x.id === +m[1]);
    if (!a) throw new E(404, 'Asset was not found.');
    if (method === 'GET') return ok({ asset: assetDto(a), tickets: db.tickets.filter((t) => t.asset && t.asset.id === a.id).map((t) => t.summary) });
    if (method === 'PUT') { applyAsset(a); return ok(assetDto(a)); }
    if (method === 'DELETE') { if (!mgr) return deny(); db.assets = db.assets.filter((x) => x !== a); audit('ASSET_REMOVED', a.assetTag); return none(); }
  }

  // employee records
  if (path.indexOf('/api/directory') === 0) {
    if (!admin) return deny();
    if (path === '/api/directory' && method === 'GET') {
      const st = q.get('status') || 'active', t = (q.get('q') || '').toLowerCase();
      const L = db.directory.map(recDto).filter((r) => (st === 'all' || (st === 'inactive' ? !r.active : r.active)) && (st !== 'unregistered' || !r.accountStatus)
        && (!t || (r.fullName + r.workEmail + r.staffNumber).toLowerCase().indexOf(t) >= 0)).sort((a, b) => a.fullName.localeCompare(b.fullName));
      return ok({ items: L, allowedDomains: db.emailDomains });
    }
    const applyRec = (r) => {
      const email = String(body.workEmail || '').trim().toLowerCase(), staff = String(body.staffNumber || '').trim().toUpperCase();
      if (!body.fullName || !staff || !email) bad('Staff number, full name and work email are required.');
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) bad('Enter a valid work email address.');
      if (!isWorkEmail(email)) bad(`Only work email addresses are allowed (@${db.emailDomains}).`);
      if (db.directory.some((o) => o !== r && o.workEmail === email)) throw new E(409, 'Another employee record already uses ' + email + '.');
      if (db.directory.some((o) => o !== r && o.staffNumber === staff)) throw new E(409, 'Another employee record already uses staff number ' + staff + '.');
      const dep = db.meta.departments.find((d) => d.id === body.departmentId);
      const old = r.workEmail;
      Object.assign(r, { staffNumber: staff, fullName: body.fullName, workEmail: email, departmentId: body.departmentId || null, department: dep ? dep.name : null,
        jobTitle: body.jobTitle || null, location: body.location || null, phone: body.phone || null, active: !!body.active });
      const acc = old && db.users.find((x) => x.email === old);
      if (acc) Object.assign(acc, { email, staffNumber: staff, fullName: r.fullName });
    };
    if (path === '/api/directory/import') {
      const file = form && form.get('file');
      if (!file || !file.size) bad('Choose a CSV file.');
      const lines = (await file.text()).replace(/^\uFEFF/, '').split(/\r?\n/);
      let added = 0, updated = 0; const errors = [];
      lines.forEach((line, k) => {
        if (!line.trim() || (k === 0 && /email/i.test(line))) return;
        const c = csvRow(line);
        try {
          if (c.length < 3) bad('needs staff number, full name and work email');
          const staff = c[0].trim().toUpperCase();
          let depId = null;
          if (c[3] && c[3].trim()) {
            let dep = db.meta.departments.find((d) => d.name.toLowerCase() === c[3].trim().toLowerCase());
            if (!dep) { dep = { id: id(), name: c[3].trim(), active: true }; db.meta.departments.push(dep); }
            depId = dep.id;
          }
          const existing = db.directory.find((r) => r.staffNumber === staff);
          const r = existing || { id: id() };
          body = { staffNumber: staff, fullName: c[1].trim(), workEmail: c[2].trim(), departmentId: depId,
            jobTitle: (c[4] || '').trim(), location: (c[5] || '').trim(), phone: (c[6] || '').trim(), active: true };
          applyRec(r);
          if (existing) updated++; else { db.directory.push(r); added++; }
        } catch (e) { errors.push('Row ' + (k + 1) + ': ' + e.message); }
      });
      audit('EMPLOYEE_RECORDS_IMPORTED', `${added} added, ${updated} updated, ${errors.length} errors`);
      return ok({ added, updated, errors });
    }
    if (path === '/api/directory' && method === 'POST') { const r = { id: id() }; applyRec(r); db.directory.push(r); audit('EMPLOYEE_RECORD_ADDED', r.staffNumber + ' ' + r.workEmail); return ok(recDto(r)); }
    m = path.match(/^\/api\/directory\/(\d+)(?:\/(left|rehire))?$/);
    const r = m && db.directory.find((x) => x.id === +m[1]);
    if (!r) throw new E(404, 'Employee record was not found.');
    if (!m[2]) { applyRec(r); audit('EMPLOYEE_RECORD_UPDATED', r.staffNumber + ' ' + r.workEmail); return ok(recDto(r)); }
    if (m[2] === 'left') {
      if (r.workEmail === u.email) bad('You cannot remove your own employee record.');
      r.active = false;
      const acc = db.users.find((x) => x.email === r.workEmail);
      if (acc && acc.role !== 'ADMIN') { acc.status = 'DEACTIVATED'; }
      audit('EMPLOYEE_LEFT', r.staffNumber + ' ' + r.workEmail);
    } else { r.active = true; audit('EMPLOYEE_RECORD_ACTIVATED', r.staffNumber + ' ' + r.workEmail); }
    return ok(recDto(r));
  }

  // users
  if (path.indexOf('/api/users') === 0) {
    if (!admin) return deny();
    const applyUser = (x) => {
      const dep = db.meta.departments.find((d) => d.id === body.departmentId);
      if (body.role && ROLES.indexOf(body.role) < 0) bad('Choose a valid role.');
      if (body.role === 'ADMIN' && !admin) throw new E(403, 'Only a System Administrator can give the Admin role.');
      const newEmail = String(body.email || '').trim().toLowerCase();
      if (db.users.some((o) => o !== x && o.email.toLowerCase() === newEmail)) throw new E(409, 'A user with this email already exists.');
      Object.assign(x, { fullName: body.fullName, staffNumber: String(body.staffNumber || '').toUpperCase(), email: String(body.email || '').toLowerCase(), phone: body.phone || null,
        departmentId: body.departmentId || null, department: dep ? dep.name : null, location: body.location || null, role: body.role || x.role });
      if (!x.fullName || !x.staffNumber || !x.email) bad('Name, staff number and email are required.');
    };
    if (path === '/api/users' && method === 'GET') {
      const st = q.get('status'), rl = q.get('role'), t = (q.get('q') || '').toLowerCase();
      return ok(db.users.filter((x) => (!st || x.status === st) && (!rl || x.role === rl) && (!t || (x.fullName + x.email + x.staffNumber).toLowerCase().indexOf(t) >= 0))
        .sort((a, b) => (a.status === 'PENDING' ? 0 : 1) - (b.status === 'PENDING' ? 0 : 1) || a.fullName.localeCompare(b.fullName)).map(userDto));
    }
    if (path === '/api/users' && method === 'POST') {
      if (db.users.some((x) => x.email.toLowerCase() === String(body.email).toLowerCase())) throw new E(409, 'A user with this email already exists.');
      if (body.role !== 'ADMIN' && !(recordFor(body.email) && recordFor(body.email).active)) bad('This email is not in Employee records. Add the person to Employee records first.');
      passwordPolicy(body.tempPassword, body.email);
      const x = { id: id(), status: 'ACTIVE', createdAt: iso(), mustChangePassword: true, password: hashPassword(body.tempPassword), failedAttempts: 0, emailNotifications: true };
      applyUser(x); db.users.push(x); audit('USER_CREATED', x.email + ' as ' + x.role); return json(201, userDto(x));
    }
    if (path === '/api/users/import') {
      const file = form && form.get('file'), temp = form && form.get('tempPassword');
      if (!file || !file.size) bad('Choose a CSV file.');
      passwordPolicy(temp, null);
      const tempHash = hashPassword(temp);
      let created = 0; const errors = [];
      (await file.text()).replace(/^\uFEFF/, '').split(/\r?\n/).forEach((line, k) => {
        if (!line.trim() || (k === 0 && /email/i.test(line))) return;
        const c = csvRow(line);
        try {
          const email = (c[2] || '').trim().toLowerCase();
          const role = (c[6] || 'EMPLOYEE').trim().toUpperCase() || 'EMPLOYEE';
          if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) bad('invalid email');
          if (ROLES.indexOf(role) < 0) bad('role must be EMPLOYEE, TECHNICIAN, SUPERVISOR or ADMIN');
          if (db.users.some((x) => x.email === email)) bad('user already exists');
          if (role === 'ADMIN' && !admin) bad('Only a System Administrator can give the Admin role.');
          const rec = recordFor(email);
          if (role !== 'ADMIN' && !(rec && rec.active)) bad('This email is not in Employee records. Add the person to Employee records first.');
          const dep = db.meta.departments.find((d) => d.name.toLowerCase() === (c[4] || '').trim().toLowerCase());
          db.users.push({ id: id(), fullName: (c[0] || '').trim() || (rec && rec.fullName), staffNumber: ((c[1] || '').trim() || (rec && rec.staffNumber)).toUpperCase(),
            email, phone: (c[3] || '').trim() || null, departmentId: dep ? dep.id : null, department: dep ? dep.name : null,
            location: (c[5] || '').trim() || null, role, status: 'ACTIVE', failedAttempts: 0, lastLoginAt: null, createdAt: iso(),
            mustChangePassword: true, emailNotifications: true, password: tempHash });
          created++;
        } catch (e) { errors.push('Row ' + (k + 1) + ': ' + e.message); }
      });
      audit('USERS_IMPORTED', `${created} user(s) imported, ${errors.length} error(s)`);
      return ok({ created, errors });
    }
    m = path.match(/^\/api\/users\/(\d+)(?:\/([a-z-]+))?$/);
    const x = m && user(+m[1]);
    if (!x) throw new E(404, 'User was not found.');
    if (x.role === 'ADMIN' && !admin) throw new E(403, 'Only a System Administrator can change an Admin account.');
    const act = m[2];
    if (!act && method === 'PUT') { if (x.id === u.id && body.role && body.role !== x.role) bad('You cannot change your own role.'); applyUser(x); audit('USER_UPDATED', x.email); return ok(userDto(x)); }
    if (act === 'reset-password') {
      if (body.useDefault) {
        if (!db.settings || !db.settings.defaultPasswordHash) bad('No default reset password has been set yet. Set it under Settings → Passwords, or type a temporary password.');
        x.password = db.settings.defaultPasswordHash;
      } else { passwordPolicy(body.password, x.email); x.password = hashPassword(body.password); }
      x.mustChangePassword = true; x.lockedUntil = null; x.failedAttempts = 0;
      notify(x.id, 'Your password was reset', 'Log in with the default password you were given, then choose your own password.', '#/profile?force=1');
      audit('USER_PASSWORD_RESET', x.email + (body.useDefault ? ' (default password)' : ' (temporary password)'));
      return ok({ message: 'Password reset. ' + x.fullName + ' must log in with ' + x.email + ' and the ' + (body.useDefault ? 'default' : 'temporary') + ' password, then choose a new one.' });
    }
    if (x.id === u.id) bad('You cannot change the status of your own account.');
    if (act === 'approve') {
      if (x.status !== 'PENDING') bad('Only pending registrations can be approved.');
      if (!mayLogIn(x)) bad('This person is no longer an active employee in Employee records.');
      const grant = body && ['EMPLOYEE', 'TECHNICIAN', 'SUPERVISOR'].indexOf(body.role) >= 0 ? body.role : (x.requestedRole || 'EMPLOYEE');
      x.role = grant; x.status = 'ACTIVE'; x.approvedBy = u.fullName; x.approvedAt = iso();
      notify(x.id, 'Your account has been approved', `Welcome to the IT Helpdesk. You have ${nice(grant)} access.`, '#/dashboard');
      audit('USER_APPROVE', `${x.email} as ${nice(grant)}${x.requestedRole && x.requestedRole !== grant ? ' (asked for ' + nice(x.requestedRole) + ')' : ''}`);
      return ok(userDto(x));
    }
    else if (act === 'reject') x.status = 'REJECTED';
    else if (act === 'deactivate') x.status = 'DEACTIVATED';
    else if (act === 'activate') { if (!mayLogIn(x)) bad('This person is not an active employee in Employee records. Reactivate their employee record first.'); x.status = 'ACTIVE'; }
    else if (act === 'unlock') { x.lockedUntil = null; x.failedAttempts = 0; }
    else throw new E(404, 'Not found.');
    audit('USER_' + act.toUpperCase(), x.email);
    return ok(userDto(x));
  }

  // admin settings
  if (path.indexOf('/api/admin/') === 0) {
    if (!admin) return deny();
    if (path === '/api/admin/logo') {
      if (method === 'DELETE') { req.logo = null; req.logoChanged = true; audit('LOGO_REMOVED', 'Back to the standard helpdesk icon'); return ok({ ok: true }); }
      const file = form && form.get('file');
      if (!file || !file.size) bad('Choose a logo file.');
      if (file.size > 1024 * 1024) bad('The logo is too big. Use a PNG or JPG smaller than 1 MB.');
      const h = new Uint8Array(await file.slice(0, 4).arrayBuffer());
      const type = h[0] === 0x89 && h[1] === 0x50 && h[2] === 0x4E && h[3] === 0x47 ? 'image/png'
        : h[0] === 0xFF && h[1] === 0xD8 && h[2] === 0xFF ? 'image/jpeg' : null;
      if (!type) bad('Only PNG or JPG images can be used as the logo.');
      const bytes = new Uint8Array(await file.arrayBuffer());
      req.logo = 'data:' + type + ';base64,' + Buffer.from(bytes).toString('base64'); req.logoChanged = true;
      audit('LOGO_CHANGED', 'Uploaded ' + type + ', ' + Math.round(bytes.length / 1024) + ' KB');
      return ok({ ok: true });
    }
    if (path === '/api/admin/default-password') {
      db.settings = db.settings || {};
      if (method === 'GET') return ok({ isSet: !!db.settings.defaultPasswordHash, changedAt: db.settings.defaultPasswordChangedAt || null, changedBy: db.settings.defaultPasswordChangedBy || null });
      passwordPolicy(body.password, null);
      db.settings.defaultPasswordHash = hashPassword(body.password);
      db.settings.defaultPasswordChangedAt = iso(); db.settings.defaultPasswordChangedBy = u.fullName;
      audit('DEFAULT_PASSWORD_CHANGED', 'Default reset password changed');
      return ok({ isSet: true, changedAt: db.settings.defaultPasswordChangedAt, changedBy: u.fullName });
    }
    if (path === '/api/admin/signins') {
      const t = (q.get('q') || '').toLowerCase(), res = q.get('result') || '', dev = q.get('device') || '', page = +(q.get('page') || 0);
      const L = (db.signins || []).filter((x) => (!res || (res === 'ok' ? x.success : !x.success)) && (!dev || x.deviceId === dev)
        && (!t || [x.email, x.name, x.ip, x.os, x.browser, (db.devices || {})[x.deviceId] && db.devices[x.deviceId].name].some((v) => v && String(v).toLowerCase().indexOf(t) >= 0)));
      return ok({ items: L.slice(page * 40, page * 40 + 40).map(signinDto), page, size: 40, total: L.length, totalPages: Math.ceil(L.length / 40) });
    }
    if (path === '/api/admin/devices' && method === 'GET') {
      const D = db.devices || {};
      return ok(Object.keys(D).map((k) => Object.assign({ id: k }, D[k], {
        users: [...new Set((db.signins || []).filter((x) => x.deviceId === k && x.success).map((x) => x.name))].slice(0, 6) }))
        .sort((a, b) => String(b.lastSeen).localeCompare(String(a.lastSeen))));
    }
    if ((m = path.match(/^\/api\/admin\/devices\/([a-z0-9-]{8,64})$/)) && method === 'PUT') {
      const d = (db.devices || {})[m[1]];
      if (!d) throw new E(404, 'Device was not found.');
      const nm = String(body.name || '').trim().slice(0, 80), tag = String(body.assetTag || '').trim().slice(0, 40);
      d.name = nm || null; d.assetTag = tag || null;
      audit('DEVICE_NAMED', `${m[1].slice(0, 8)} → ${nm || '(no name)'}${tag ? ' [' + tag + ']' : ''}`);
      return ok(Object.assign({ id: m[1] }, d));
    }
    if (path === '/api/admin/sla') {
      if (body.resolveMinutes < body.responseMinutes) bad('Resolve time must be longer than response time.');
      const s = db.meta.sla.find((x) => x.priority === body.priority); s.responseMinutes = body.responseMinutes; s.resolveMinutes = body.resolveMinutes;
      audit('SLA_CHANGED', `${body.priority}: respond ${body.responseMinutes} min, resolve ${body.resolveMinutes} min`); return ok(s);
    }
    const isCat = path.indexOf('/api/admin/categories') === 0;
    if (!isCat && path.indexOf('/api/admin/departments') !== 0) return fail(404, 'Not found.');
    const list = isCat ? db.meta.categories : db.meta.departments;
    const fields = isCat ? ['name', 'description', 'icon'] : ['name'];
    m = path.match(/(\d+)$/);
    const name = String(body.name || '').trim();
    if (!name) bad('Name is required.');
    if (name.length > 100) bad('Keep the name under 100 characters.');
    const clean = Object.assign(pick(body, fields), { name, active: !!body.active });
    if (list.some((x) => x.name.toLowerCase() === name.toLowerCase() && (!m || x.id !== +m[1]))) throw new E(409, `"${name}" already exists.`);
    if (m) {
      const it2 = list.find((x) => x.id === +m[1]);
      if (!it2) throw new E(404, (isCat ? 'Category' : 'Department') + ' was not found.');
      const oldName = it2.name;
      Object.assign(it2, clean);
      if (oldName !== it2.name || isCat) renamed(isCat, it2, oldName);
      audit(isCat ? 'CATEGORY_UPDATED' : 'DEPARTMENT_UPDATED', oldName === it2.name ? it2.name : oldName + ' → ' + it2.name);
      return ok(it2);
    }
    const n = Object.assign({ id: id() }, clean); list.push(n);
    audit(isCat ? 'CATEGORY_ADDED' : 'DEPARTMENT_ADDED', n.name); return ok(n);
  }

  // tickets
  if (path === '/api/tickets' && method === 'GET') return ok(listTickets(u, q));
  if (path === '/api/tickets' && method === 'POST') return json(201, detail(createTicket(u, body), u));
  if ((m = path.match(/^\/api\/tickets\/(\d+)(?:\/([a-z]+))?$/))) {
    const t = visible(m[1], u);
    if (!m[2] && method === 'GET') return ok(detail(t, u));
    if (!m[2] && method === 'PUT') {
      checkVersion(t, body.version);
      if (!perms(t, u).canEdit) return deny();
      const s = t.summary, ch = [];
      if (body.title && body.title.trim() !== s.title) { s.title = body.title.trim(); ch.push('title'); }
      const cat = db.meta.categories.find((c) => c.id === body.categoryId);
      if (cat && cat.name !== s.category) { ch.push(`category ${s.category} → ${cat.name}`); s.category = cat.name; s.categoryIcon = cat.icon; }
      if (body.priority && PRIORITIES.indexOf(body.priority) < 0) bad('Choose a valid priority.');
      if (body.title !== undefined && (typeof body.title !== 'string' || body.title.trim().length < 5 || body.title.trim().length > 150)) bad('Title must be 5 to 150 characters.');
      if (body.priority && body.priority !== s.priority) {
        ch.push(`priority ${nice(s.priority)} → ${nice(body.priority)}`); s.priority = body.priority;
        const pol = db.meta.sla.find((x) => x.priority === body.priority);
        s.resolveDue = iso(addWorking(new Date(s.createdAt), pol.resolveMinutes));
      }
      const as = body.assetId ? db.assets.find((a) => a.id === body.assetId) : null;
      if ((as && as.id) !== (t.asset && t.asset.id)) { t.asset = as ? { id: as.id, assetTag: as.assetTag, type: as.type, makeModel: as.makeModel } : null; ch.push('device'); }
      if ((body.location || null) !== (s.location || null)) { s.location = body.location || null; ch.push('location'); }
      if (ch.length) { hist(t, u, 'Updated', 'Changed ' + ch.join(', ')); audit('TICKET_UPDATED', s.number + ': ' + ch.join(', ')); }
      bump(t); return ok(detail(t, u));
    }
    if (m[2] && method === 'POST') { await ticketAction(t, u, m[2], body || {}, form); return ok(detail(t, u)); }
  }
  return fail(404, 'Not found.');
}

/**
 * Run one API request against the shared state.
 * Returns the response plus what changed so the caller can store it.
 */
export async function run(state, logoLoader, { method, path, query, body, form, sid, ip, ua }) {
  db = state;
  db.sessions = db.sessions || {};
  if (!db.attempts || Array.isArray(db.attempts)) db.attempts = {};
  if ((db.kbVersion || 1) < KB_VERSION) syncKb();
  req = { sid, ip: ip || 'unknown', ua: ua || '', newSid: undefined, logo: undefined, logoChanged: false, logoLoader };
  let res;
  try {
    res = await handle(method, path, query, body, form);
  } catch (e) {
    if (e instanceof E) res = fail(e.s, e.message);
    else { console.error(e); res = fail(500, 'Something went wrong. Please try again.'); }
  }
  const out = { res, newSid: req.newSid, logoChanged: req.logoChanged, logo: req.logo };
  db = null;
  return out;
}
