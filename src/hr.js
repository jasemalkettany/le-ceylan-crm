import { filesField } from "./widgets.js";
import { faceTag, facePick } from './core.js';
import { S, UI, save, toast, esc, num, today, addDays, cfg, coById, tagFor, table, field, inp, sel, area, qMatch, byNew, prettyDate } from './core.js';
import { V, EDIT } from './staff.js';

const go = h => `href="#/${h}"`;
export const BRANCHES = ['UAE', 'Sri Lanka', 'Bali', 'Philippines', 'Lebanon', 'Remote'];
export const DEPTS = ['Management', 'Sales', 'Reservations', 'Operations', 'Finance', 'Marketing', 'HR', 'Drivers & guides', 'Other'];
export const LEAVE_TYPES = ['Annual', 'Sick', 'Unpaid', 'Emergency', 'Maternity / paternity', 'Other'];
const DOCS = [['passportExpiry', 'Passport'], ['visaExpiry', 'Visa / residence'], ['idExpiry', 'Emirates ID / national ID'], ['labourExpiry', 'Labour card / work permit'], ['contractEnd', 'Contract'], ['insuranceExpiry', 'Medical insurance']];
export const empName = id => (S.employees.find(e => e.id === id) || {}).name || '';
export const myEmployee = () => S.employees.find(e => e.userId === S.user?.uid);
const daysBetween = (a, b) => (a && b) ? Math.max(0, Math.round((new Date(b + 'T00:00:00Z') - new Date(a + 'T00:00:00Z')) / 864e5) + 1) : 0;
export const leaveDays = l => num(l.days) || daysBetween(l.from, l.to);
export function leaveTaken(empId, type = 'Annual') { const y = today().slice(0, 4); return S.leaves.filter(l => l.employeeId === empId && l.status === 'Approved' && (l.type || 'Annual') === type && (l.from || '').startsWith(y)).reduce((s, l) => s + leaveDays(l), 0); }
export function expiries(within = 60) {
  const t = today(), end = addDays(t, within), out = [];
  S.employees.filter(e => e.status !== 'Left').forEach(e => DOCS.forEach(([k, l]) => { const d = e[k]; if (d && d <= end) out.push({ e, doc: l, d, late: d < t }); }));
  return out.sort((a, b) => a.d.localeCompare(b.d));
}

V.employees = { title: 'Employees', render() {
  const br = UI.filter.br || ''; const st = UI.filter.est || 'Active';
  const r = S.employees.filter(qMatch).filter(e => !br || e.branch === br).filter(e => !st || (e.status || 'Active') === st).sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  const exp = expiries(60);
  return `<div class="pagehead"><div><h1>Team directory</h1><p class="lead">Everyone across UAE, Sri Lanka and Bali — contracts, documents and leave in one file.</p></div><a class="btn p" ${go('employee/new')}>+ Add employee</a></div>
  <div class="strip"><a ${go('employees')}><span>Active employees</span><b>${S.employees.filter(e => (e.status || 'Active') === 'Active').length}</b></a><a ${go('leave')}><span>Leave requests waiting</span><b>${S.leaves.filter(l => (l.status || 'Pending') === 'Pending').length}</b></a><a ${go('expiries')} class="${exp.length ? 'hot' : ''}"><span>Documents expiring in 60 days</span><b>${exp.length}</b></a><a ${go('attendance')}><span>Checked in today</span><b>${S.attendance.filter(a => a.date === today()).length}</b></a></div>
  <div class="card"><div class="row" style="margin-bottom:10px">${sel('br', [['', 'All branches'], ...BRANCHES], br, 'data-filter="br" style="width:auto"')}${sel('est', [['', 'All'], 'Active', 'On leave', 'Left'], st, 'data-filter="est" style="width:auto"')}</div>
  ${table(['Name', 'Position', 'Department', 'Branch', 'Company', 'Joined', 'Annual leave left ', 'Status'], r.map(e => `<tr class="click" data-go="employee/${esc(e.id)}"><td><div class="facerow">${faceTag({ ...e, photo: e.photo || S.users.find(u => u.id === e.userId)?.photo })}<div><b>${esc(e.name)}</b><div class="note">${esc(e.email)}</div></div></div></td><td>${esc(e.position)}</td><td>${esc(e.department)}</td><td>${esc(e.branch)}</td><td>${esc(coById(e.company).short || coById(e.company).name)}</td><td>${esc(e.joinDate)}</td><td class="num">${num(e.annualLeave || 30) - leaveTaken(e.id)}</td><td>${tagFor(e.status || 'Active')}</td></tr>`), 'No employees yet.')}</div>`;
} };
EDIT.employee = r => { const mine = S.leaves.filter(l => l.employeeId === r.id).sort(byNew);
  return `<div class="pagehead"><div class="facehead">${faceTag({ ...r, photo: r.photo || S.users.find(u => u.id === r.userId)?.photo }, 'av big')}<div><h1>${esc(r.name || 'New employee')}</h1><p class="lead">${esc([r.position, r.branch].filter(Boolean).join(' · '))}</p>${r.id ? facePick(r.userId, r.id, (r.photo || S.users.find(u => u.id === r.userId)?.photo) ? 'Change photo' : 'Add photo') : '<span class="note">Save first, then add a photo</span>'}</div></div><a class="link" href="#/employees">All employees</a></div>
  <div class="card"><h2>Personal and job</h2><div class="grid">${field('Full name', inp('name', r.name))}${field('Position', inp('position', r.position))}${field('Department', sel('department', DEPTS, r.department))}${field('Branch', sel('branch', BRANCHES, r.branch))}${field('Company (employer)', sel('company', cfg().companies.map(c => [c.id, c.name]), r.company))}${field('Reports to', sel('managerId', [['', '—'], ...S.employees.filter(e => e.id !== r.id).map(e => [e.id, e.name])], r.managerId))}
  ${field('Work email', inp('email', r.email, 'email'))}${field('Phone / WhatsApp', inp('phone', r.phone))}${field('Nationality', inp('nationality', r.nationality))}${field('Date of birth', inp('dob', r.dob, 'date'))}${field('Joining date', inp('joinDate', r.joinDate, 'date'))}${field('Status', sel('status', ['Active', 'On leave', 'Left'], r.status || 'Active'))}
  ${field('Visa sponsored by', sel('visaCompany', [['', 'Same as employer'], ...cfg().companies.map(c => [c.id, c.name])], r.visaCompany))}${field('CRM login', sel('userId', [['', '— none —'], ...S.users.filter(u => u.role !== 'agent').map(u => [u.id, u.name || u.email])], r.userId))}</div></div>
  <div class="card"><h2>Contract and pay</h2><div class="grid">${field('Contract type', sel('contractType', ['Full time', 'Part time', 'Commission', 'Freelance', 'Intern'], r.contractType))}${field('Contract end', inp('contractEnd', r.contractEnd, 'date'))}${field('Probation ends', inp('probationEnd', r.probationEnd, 'date'))}${field('Basic salary', inp('salary', r.salary, 'number', 'step="any"'))}${field('Allowances', inp('allowances', r.allowances, 'number', 'step="any"'))}${field('Salary currency', sel('salaryCur', ['AED', 'LKR', 'IDR', 'PHP', 'USD', 'LBP'], r.salaryCur))}${field('Commission %', inp('commission', r.commission, 'number', 'step="any"'))}${field('Annual leave days', inp('annualLeave', r.annualLeave ?? 30, 'number'))}</div></div>
  <div class="card"><h2>Documents and expiry dates <span class="sub">you get an alert 60 days before anything expires</span></h2><div class="grid">${field('Passport no.', inp('passportNo', r.passportNo))}${DOCS.map(([k, l]) => field(l + ' expiry', inp(k, r[k], 'date'))).join('')}</div>
  <div style="margin-top:12px"><b>Uploaded documents</b> <span class="note">passport, visa, Emirates ID, contract, certificates · up to 8 MB each, press Save after uploading</span>${filesField('files', r.files)}</div>
  <label style="margin-top:10px">Links to documents (Google Drive)<textarea data-f="docLinks" placeholder="One link per line">${esc(r.docLinks)}</textarea></label></div>
  <div class="card"><h2>Emergency contact and notes</h2><div class="grid">${field('Emergency contact', inp('emergency', r.emergency))}${field('Bank / IBAN for salary', inp('bank', r.bank))}</div><label style="margin-top:10px">Notes${area('notes', r.notes)}</label></div>
  ${r.id ? `<div class="card"><h2>Leave <span class="sub">${num(r.annualLeave || 30) - leaveTaken(r.id)} annual days left this year</span></h2>${table(['Type', 'From', 'To', 'Days', 'Status'], mine.map(l => `<tr><td>${esc(l.type)}</td><td>${esc(l.from)}</td><td>${esc(l.to)}</td><td>${leaveDays(l)}</td><td>${tagFor(l.status || 'Pending')}</td></tr>`), 'No leave yet.')}</div>` : ''}
  <div class="row"><button class="btn p" data-act="saveEmployee">Save</button>${r.id ? `<button class="btn" data-act="payslip">Salary slip</button>` : ''}<span class="sp"></span>${r.id ? `<button class="btn d s" data-act="delRec" data-id="employees">Delete</button>` : ''}</div>`; };

V.leave = { title: 'Leave', render() {
  const me = myEmployee(); const st = UI.filter.lst || 'Pending';
  const r = S.leaves.filter(l => !st || (l.status || 'Pending') === st).sort((a, b) => (a.from || '').localeCompare(b.from || ''));
  return `<div class="pagehead"><div><h1>Leave</h1><p class="lead">Requests from the team, with approval and balances.</p></div></div>
  ${me ? `<div class="card"><h2>Request leave for yourself <span class="sub">${num(me.annualLeave || 30) - leaveTaken(me.id)} annual days left</span></h2><form id="leaveForm" class="grid">${field('Type', sel('type', LEAVE_TYPES, 'Annual'))}${field('From', inp('from', '', 'date', 'required'))}${field('To', inp('to', '', 'date', 'required'))}${field('Reason', inp('reason', ''))}<div style="align-self:end"><button class="btn p" type="submit">Send request</button></div></form></div>` : ''}
  <div class="card"><div class="row" style="margin-bottom:10px">${sel('lst', [['', 'All'], 'Pending', 'Approved', 'Rejected'], st, 'data-filter="lst" style="width:auto"')}</div>
  ${table(['Employee', 'Type', 'From', 'To', 'Days', 'Reason', 'Status', ''], r.map(l => `<tr><td><b>${esc(empName(l.employeeId))}</b></td><td>${esc(l.type)}</td><td>${esc(l.from)}</td><td>${esc(l.to)}</td><td>${leaveDays(l)}</td><td>${esc(l.reason)}</td><td>${tagFor(l.status || 'Pending')}</td><td class="num">${UI.canHR && (l.status || 'Pending') === 'Pending' ? `<button class="btn s p" data-act="leaveDecide" data-id="${esc(l.id)}" data-k="Approved">Approve</button> <button class="btn s d" data-act="leaveDecide" data-id="${esc(l.id)}" data-k="Rejected">Reject</button>` : ''}</td></tr>`), 'No leave requests here.')}</div>`;
} };

V.attendance = { title: 'Attendance', render() {
  const d = UI.filter.attDate || today(); const me = myEmployee(); const mine = me && S.attendance.find(a => a.employeeId === me.id && a.date === today());
  const rows = S.employees.filter(e => (e.status || 'Active') !== 'Left').sort((a, b) => (a.branch || '').localeCompare(b.branch || '') || (a.name || '').localeCompare(b.name || '')).map(e => { const a = S.attendance.find(x => x.employeeId === e.id && x.date === d); const lv = S.leaves.find(l => l.employeeId === e.id && l.status === 'Approved' && l.from <= d && l.to >= d);
    return `<tr><td><b>${esc(e.name)}</b></td><td>${esc(e.branch)}</td><td>${esc(a?.in || '')}</td><td>${esc(a?.out || '')}</td><td>${lv ? tagFor('Sent').replace(/>[^<]+</, '>On leave<') : a ? tagFor('Active').replace(/>[^<]+</, '>Present<') : '<span class="tag gr">Not checked in</span>'}</td><td class="note">${esc(a?.note || '')}</td></tr>`; });
  return `<div class="pagehead"><div><h1>Attendance</h1><p class="lead">Each person checks in and out from the CRM. Times are their own local time.</p></div></div>
  ${me ? `<div class="card"><h2>Today, ${esc(prettyDate(today()))}</h2><div class="row">${!mine ? `<button class="btn p" data-act="checkIn">Check in</button>` : !mine.out ? `<span>Checked in at <b>${esc(mine.in)}</b></span><button class="btn p" data-act="checkOut">Check out</button>` : `<span>In <b>${esc(mine.in)}</b> · out <b>${esc(mine.out)}</b></span>`}</div></div>` : '<div class="warn">Your login is not linked to an employee file yet. HR can link it in the employee\'s file.</div>'}
  ${UI.canHR ? `<div class="card"><div class="row" style="margin-bottom:10px"><label style="width:200px">Day<input type="date" data-filter="attDate" value="${esc(d)}"></label></div>${table(['Employee', 'Branch', 'In', 'Out', 'Status', 'Note'], rows, 'No employees yet.')}</div>` : ''}`;
} };

V.expiries = { title: 'Expiry alerts', render() {
  const r = expiries(90); const c = coExpiries(90);
  return `<div class="pagehead"><div><h1>Expiry alerts</h1><p class="lead">Passports, visas, IDs, work permits, contracts and insurance that expire within 90 days.</p></div></div>
  <div class="card">${table(['Employee', 'Document', 'Expires', 'Branch', ''], r.map(x => `<tr class="click" data-go="employee/${esc(x.e.id)}"><td><b>${esc(x.e.name)}</b></td><td>${esc(x.doc)}</td><td>${esc(x.d)}</td><td>${esc(x.e.branch)}</td><td>${x.late ? tagFor('Overdue').replace(/>[^<]+</, '>Expired<') : tagFor('Pending').replace(/>[^<]+</, '>Renew soon<')}</td></tr>`), 'Nothing expires in the next 90 days.')}</div>
  <div class="card"><h2>Company licences and documents</h2>${table(['Company', 'Document', 'Expires', ''], c.map(x => `<tr class="click" data-go="${esc(x.go)}"><td><b>${esc(x.co.short || x.co.name || '')}</b></td><td>${esc(x.doc)}</td><td>${esc(x.d)}</td><td>${x.late ? '<span class="tag bad">Expired</span>' : '<span class="tag warn">Renew soon</span>'}</td></tr>`), 'No company document expires in the next 90 days.')}</div>`;
} };

/* ---------- company files, company documents and service requests (like the Shams portal) ---------- */
const CO_DOCS = ['Trade licence', 'Establishment card', 'Memorandum of association', 'Tenancy / Ejari', 'VAT certificate', 'Chamber of commerce', 'Tourism licence', 'Insurance', 'Bank letter', 'Power of attorney', 'Other'];
export const REQ_TYPES = ['Salary certificate', 'Salary transfer letter', 'NOC letter', 'Experience letter', 'New visa', 'Visa renewal', 'Visa cancellation', 'Emirates ID', 'Labour card / work permit', 'Medical insurance', 'Advance on salary', 'Other'];
const coRec = id => (S.hrRecs || []).find(x => x.kind === 'company' && x.company === id);
const coDocs = () => (S.hrRecs || []).filter(x => x.kind === 'companyDoc');
const docState = d => { if (!d) return ['', 'No expiry']; const t = today(); if (d < t) return ['bad', 'Expired']; if (d <= addDays(t, 60)) return ['warn', 'Renew soon']; return ['ok', 'Valid']; };
const stTag = d => { const [c, l] = docState(d); return `<span class="tag ${c === 'bad' ? 'bad' : c === 'warn' ? 'warn' : c === 'ok' ? 'ok' : 'gr'}">${l}</span>`; };
const parseHolders = t => String(t || '').split('\n').map(l => l.split('|').map(x => x.trim())).filter(a => a[0]);
const visaUsed = co => S.employees.filter(e => (e.visaCompany || e.company) === co && (e.status || 'Active') !== 'Left' && e.visaExpiry).length;
/* company and document expiries, used by the alerts page */
export function coExpiries(within = 90) {
  const t = today(), end = addDays(t, within), out = [];
  for (const c of cfg().companies || []) { const r = coRec(c.id) || {}; [['licenceExpiry', 'Trade licence'], ['estExpiry', 'Establishment card']].forEach(([k, l]) => { if (r[k] && r[k] <= end) out.push({ co: c, doc: l, d: r[k], late: r[k] < t, go: 'hrCompany' }); }); }
  for (const d of coDocs()) if (d.expiry && d.expiry <= end) out.push({ co: coById(d.company), doc: d.title || d.category, d: d.expiry, late: d.expiry < t, go: 'hrdoc/' + d.id });
  return out.sort((a, b) => a.d.localeCompare(b.d));
}
V.hrCompany = { title: 'Company', render() {
  const cos = cfg().companies || [];
  const card = c => { const r = coRec(c.id) || {}; const q = num(r.visaQuota), u = visaUsed(c.id); const holders = parseHolders(r.holders); const nd = coDocs().filter(d => d.company === c.id); const ne = S.employees.filter(e => e.company === c.id && (e.status || 'Active') !== 'Left').length;
    return `<div class="card hrco"><div class="row"><h2 style="margin:0">${esc(c.name)}</h2>${stTag(r.licenceExpiry)}<span class="sp"></span>${r.id ? `<a class="btn s" href="#/hrco/${esc(r.id)}">Edit</a>` : `<button class="btn s p" data-act="hrcoOpen" data-id="${esc(c.id)}">Add details</button>`}</div>
    <div class="hrco-stats"><div><span>Employees</span><b>${ne}</b></div><div><span>Visas allocated</span><b>${q || '—'}</b></div><div><span>Visas used</span><b>${u}</b></div><div><span>Visas left</span><b class="${q && u >= q ? 'hot' : ''}">${q ? q - u : '—'}</b></div><div><span>Documents</span><b>${nd.length}</b></div><div><span>Stakeholders</span><b>${holders.length}</b></div></div>
    <div class="kv2">${[['Licence no.', r.licenceNo], ['Licence type', r.licenceType], ['Issued by', r.authority], ['Legal form', r.legalForm], ['Formation date', r.formed], ['Licence expiry', r.licenceExpiry], ['Establishment card', r.estNo], ['Est. card expiry', r.estExpiry], ['Status', r.status || 'Active'], ['Activities', r.activities]].map(([k, v]) => `<div><span>${k}</span><b>${esc(v || '—')}</b></div>`).join('')}</div>
    ${holders.length ? `<h3 style="margin:14px 0 6px">Stakeholders</h3>${table(['Name', 'Role', 'Share', 'Nationality'], holders.map(h => `<tr><td><b>${esc(h[0])}</b></td><td>${esc(h[1] || '')}</td><td>${esc(h[2] || '')}</td><td>${esc(h[3] || '')}</td></tr>`), '')}` : ''}</div>`; };
  return `<div class="pagehead"><div><h1>Company</h1><p class="lead">Licences, formation, visa quota and stakeholders for each company.</p></div><a class="btn" ${go('hrDocs')}>Company documents</a></div>${cos.map(card).join('') || '<div class="empty">Add your companies in Admin first.</div>'}`;
} };
EDIT.hrco = r => { const c = coById(r.company);
  return `<div class="pagehead"><div><h1>${esc(c.name || 'Company')}</h1><p class="lead">Company file</p></div><a class="link" ${go('hrCompany')}>All companies</a></div>
  <div class="card"><h2>Licence and formation</h2><div class="grid">${field('Company', sel('company', (cfg().companies || []).map(x => [x.id, x.name]), r.company))}${field('Licence no.', inp('licenceNo', r.licenceNo))}${field('Licence type', inp('licenceType', r.licenceType, 'text', 'placeholder="Commercial / Tourism / Professional"'))}${field('Issued by', inp('authority', r.authority, 'text', 'placeholder="DET Dubai, SPC Free Zone, BOI…"'))}${field('Legal form', inp('legalForm', r.legalForm, 'text', 'placeholder="LLC, Pvt Ltd, PT PMA…"'))}${field('Formation date', inp('formed', r.formed, 'date'))}${field('Licence issued', inp('licenceIssued', r.licenceIssued, 'date'))}${field('Licence expiry', inp('licenceExpiry', r.licenceExpiry, 'date'))}${field('Establishment card no.', inp('estNo', r.estNo))}${field('Establishment card expiry', inp('estExpiry', r.estExpiry, 'date'))}${field('Status', sel('status', ['Active', 'Under renewal', 'Expired', 'Closed'], r.status || 'Active'))}${field('Visa quota (allocated)', inp('visaQuota', r.visaQuota, 'number'))}</div>
  <label style="margin-top:10px">Licensed activities${area('activities', r.activities)}</label></div>
  <div class="card"><h2>Stakeholders <span class="sub">one per line: Name | Role | Share % | Nationality</span></h2>${area('holders', r.holders, 'placeholder="Jasem Alkettany | Owner & Manager | 100% | Lebanese" style="min-height:110px"')}</div>
  <div class="row"><button class="btn p" data-act="saveHrRec" data-id="hrCompany">Save</button><span class="sp"></span>${r.id ? `<button class="btn d s" data-act="delRec" data-id="employees">Delete</button>` : ''}</div>`; };
V.hrDocs = { title: 'Company documents', render() {
  const co = UI.filter.hdco || '', st = UI.filter.hdst || '';
  const r = coDocs().filter(d => !co || d.company === co).filter(d => !st || docState(d.expiry)[1] === st).sort((a, b) => (a.expiry || '9999').localeCompare(b.expiry || '9999'));
  return `<div class="pagehead"><div><h1>Company documents</h1><p class="lead">Licences, certificates and contracts with their expiry dates. You get an alert 60 days before anything expires.</p></div><a class="btn p" ${go('hrdoc/new')}>+ Add document</a></div>
  <div class="card"><div class="row" style="margin-bottom:10px">${sel('hdco', [['', 'All companies'], ...(cfg().companies || []).map(c => [c.id, c.name])], co, 'data-filter="hdco" style="width:auto"')}${sel('hdst', [['', 'Any status'], 'Valid', 'Renew soon', 'Expired', 'No expiry'], st, 'data-filter="hdst" style="width:auto"')}</div>
  ${table(['Document', 'Company', 'Number', 'Issued', 'Expires', 'Status', 'File'], r.map(d => `<tr class="click" data-go="hrdoc/${esc(d.id)}"><td><b>${esc(d.title || d.category)}</b><div class="note">${esc(d.category || '')}</div></td><td>${esc(coById(d.company).short || coById(d.company).name || '')}</td><td>${esc(d.number || '')}</td><td>${esc(d.issued || '')}</td><td>${esc(d.expiry || '')}</td><td>${stTag(d.expiry)}</td><td>${d.link ? `<a href="${esc(d.link)}" target="_blank" rel="noopener" onclick="event.stopPropagation()">Open</a>` : ''}</td></tr>`), 'No documents yet. Add the trade licence first.')}</div>`;
} };
EDIT.hrdoc = r => `<div class="pagehead"><div><h1>${esc(r.title || 'New document')}</h1><p class="lead">Company document</p></div><a class="link" ${go('hrDocs')}>All documents</a></div>
  <div class="card"><div class="grid">${field('Company', sel('company', (cfg().companies || []).map(x => [x.id, x.name]), r.company))}${field('Type', sel('category', CO_DOCS, r.category))}${field('Title', inp('title', r.title, 'text', 'placeholder="Trade licence 2026-27"'))}${field('Number', inp('number', r.number))}${field('Issued', inp('issued', r.issued, 'date'))}${field('Expires', inp('expiry', r.expiry, 'date'))}${field('Link (Google Drive)', inp('link', r.link, 'url'))}</div><label style="margin-top:10px">Notes${area('notes', r.notes)}</label></div>
  <div class="row"><button class="btn p" data-act="saveHrRec" data-id="hrDocs">Save</button><span class="sp"></span>${r.id ? `<button class="btn d s" data-act="delRec" data-id="employees">Delete</button>` : ''}</div>`;
V.hrRequests = { title: 'Service requests', render() {
  const me = myEmployee(); const st = UI.filter.hrst || 'Pending';
  const r = (S.hrReqs || []).filter(x => !st || (x.status || 'Pending') === st).sort(byNew);
  return `<div class="pagehead"><div><h1>Service requests</h1><p class="lead">Letters, visas, IDs and other requests to HR.</p></div></div>
  ${me ? `<div class="card"><h2>New request</h2><form id="hrReqForm" class="grid">${field('Request', sel('type', REQ_TYPES, 'Salary certificate'))}${field('Needed by', inp('needBy', '', 'date'))}${field('Details', inp('details', '', 'text', 'placeholder="Addressed to, bank name, purpose…"'))}<div style="align-self:end"><button class="btn p" type="submit">Send to HR</button></div></form></div>` : ''}
  <div class="card"><div class="row" style="margin-bottom:10px">${sel('hrst', [['', 'All'], 'Pending', 'In progress', 'Done', 'Rejected'], st, 'data-filter="hrst" style="width:auto"')}</div>
  ${table(['Employee', 'Request', 'Details', 'Needed by', 'Sent', 'Status', ''], r.map(x => `<tr><td><b>${esc(empName(x.employeeId))}</b></td><td>${esc(x.type)}</td><td>${esc(x.details || '')}</td><td>${esc(x.needBy || '')}</td><td>${esc((x.createdAt || '').slice(0, 10))}</td><td>${tagFor(x.status || 'Pending')}</td><td class="num">${UI.canHR && !['Done', 'Rejected'].includes(x.status) ? `${(x.status || 'Pending') === 'Pending' ? `<button class="btn s" data-act="hrReqSet" data-id="${esc(x.id)}" data-k="In progress">Start</button> ` : ''}<button class="btn s p" data-act="hrReqSet" data-id="${esc(x.id)}" data-k="Done">Done</button> <button class="btn s d" data-act="hrReqSet" data-id="${esc(x.id)}" data-k="Rejected">Reject</button>` : ''}</td></tr>`), 'No requests here.')}</div>`;
} };

export const HR_A = {
  async saveHrRec(back) { const r = UI.edit.rec; if (!r.company) { toast('Choose the company'); return; } r.kind = r.kind || (UI.edit.kind === 'hrco' ? 'company' : 'companyDoc');
    if (r.kind === 'company' && !r.id) { const ex = coRec(r.company); if (ex) r.id = ex.id; }
    const id = await save('employees', r); if (id) location.hash = '#/' + back; },
  hrcoOpen(co) { UI.hrcoNew = co; location.hash = '#/hrco/new'; },
  async hrReqSet(id, el) { const x = (S.hrReqs || []).find(r => r.id === id); if (!x) return; await save('leaves', { ...x, status: el.dataset.k, decidedBy: S.user.uid, decidedAt: new Date().toISOString() }, { silent: true }); toast('Updated'); },
};

/* each employee's own file: contract, leave balance and their documents (read only) */
V.myfile = { title: 'My file', render() {
  if (!UI.myEmp && !UI.myEmpBusy) { UI.myEmpBusy = true; import('./fb.js').then(async ({ db, collection, query, where, getDocs }) => { try { const s = await getDocs(query(collection(db, 'employees'), where('userId', '==', S.user.uid))); UI.myEmp = s.docs[0] ? { id: s.docs[0].id, ...s.docs[0].data() } : { none: true }; } catch (e) { UI.myEmp = { none: true }; } UI.myEmpBusy = false; UI.redraw?.(); }); }
  const e = UI.myEmp; if (!e) return '<div class="empty">Opening your file…</div>';
  if (e.none) return `<div class="pagehead"><div><h1>My file</h1><p class="lead">Your employee file is not linked to your login yet. Ask HR to link it.</p></div><a class="btn p" href="#/leave">Apply for leave</a></div>`;
  const kv = rows => `<div class="kv">${rows.filter(x => x[1]).map(([k, v]) => `<div><span>${k}</span><b>${esc(v)}</b></div>`).join('')}</div>`;
  return `<div class="pagehead"><div><h1>${esc(e.name || 'My file')}</h1><p class="lead">${esc([e.position, e.department, e.branch].filter(Boolean).join(' · '))}</p></div><a class="btn p" href="#/leave">Apply for leave</a></div>
  <div class="g2"><div class="card"><h2>Job and contract</h2>${kv([['Position', e.position], ['Department', e.department], ['Joining date', e.joinDate], ['Contract type', e.contractType], ['Contract end', e.contractEnd], ['Probation ends', e.probationEnd], ['Annual leave days', String(num(e.annualLeave || 30))]])}</div>
  <div class="card"><h2>My documents</h2>${(e.files || []).length ? `<div class="files">${e.files.map(f => `<span class="fchip">📄 ${esc(f.name || 'File')}</span>`).join('')}</div><p class="note">Ask HR for a copy of any document.</p>` : '<p class="note">No documents uploaded yet.</p>'}${kv([['Passport no.', e.passportNo]])}</div></div>`;
} };
