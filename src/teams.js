/* Teams & permissions: admin builds teams (Sales, Operations, Accounting, HR, Managers) under each General Manager or Admin,
   and chooses for every person what they can see (no access / view only / edit / approve) and what they can do. */
import { S, UI, $, esc, cfg, save, toast, table, isAdmin, openModal, closeModal, confirmBtn, ROLES, roleName, nextNo } from './core.js';
import { db, doc, setDoc, createLogin } from './fb.js';
import { V } from './staff.js';

export const AREAS = [['sales', 'Sales', 'Quotations, agents, portal requests'], ['operations', 'Operations', 'Bookings, vouchers, arrivals'], ['rates', 'Rates & supply', 'Hotels, transport, tours, offers'], ['finance', 'Finance', 'Invoices, payments, bills, books'], ['hr', 'HR', 'Employees, leave, documents'], ['contracts', 'Contracts', 'Contracts and templates'], ['admin', 'Admin', 'Settings, website, campaigns']];
export const LEVELS = [['none', 'No access'], ['view', 'View only'], ['edit', 'View & edit'], ['approve', 'Edit & approve']];
export const CANS = [['cost', 'See net cost and profit'], ['salaries', 'See salaries and payroll'], ['del', 'Delete records'], ['export', 'Export and download files'], ['publish', 'Publish rates and offers to agents'], ['payApprove', 'Approve supplier payments'], ['invoice', 'Issue invoices and credit notes'], ['users', 'Manage team logins']];
export const DEPTS = ['Management', 'Personal Assistant', 'Sales', 'Operations', 'Accounting', 'HR', 'Rates & contracting'];
export const TITLES = ['Admin', 'General Manager', 'Manager', 'Personal Assistant to the CEO', 'Team leader', 'Senior executive', 'Executive', 'Assistant', 'Intern'];
// starting permissions for each department; the admin can change any of them per person
const PRESET = {
  Management: { a: { sales: 'approve', operations: 'approve', rates: 'approve', finance: 'approve', hr: 'approve', contracts: 'approve', admin: 'view' }, c: ['cost', 'salaries', 'del', 'export', 'publish', 'payApprove', 'invoice'], role: 'manager' },
  'Personal Assistant': { a: { sales: 'edit', operations: 'edit', rates: 'view', finance: 'view', hr: 'view', contracts: 'view' }, c: ['export'], role: 'staff' },
  Sales: { a: { sales: 'edit', operations: 'view', rates: 'view' }, c: ['export'], role: 'salesexec' },
  Operations: { a: { operations: 'edit', rates: 'view', sales: 'view' }, c: ['cost', 'export'], role: 'operations' },
  Accounting: { a: { finance: 'edit', operations: 'view', sales: 'view' }, c: ['cost', 'export', 'invoice'], role: 'accountant' },
  HR: { a: { hr: 'edit' }, c: ['salaries', 'export'], role: 'staff' },
  'Rates & contracting': { a: { rates: 'edit', contracts: 'view', sales: 'view' }, c: ['cost', 'export'], role: 'dataentry' },
};
const RANK = { none: 0, view: 1, edit: 2, approve: 3 };
const dbSecs = access => { const s = AREAS.map(a => a[0]).filter(k => RANK[access[k]] >= (k === 'rates' ? 2 : 1)); /* view-only rates: the database keeps them read-only too */ if (RANK[access.operations] >= 2 && !s.includes('sales')) s.push('sales'); return s; };
globalThis.__lvl = k => RANK[level(k)] || 0;
const staff = () => (S.users || []).filter(u => u.role !== 'agent');
const teams = () => cfg().teams || [];
const uName = id => { const u = (S.users || []).find(x => x.id === id); return u ? (u.name || u.email) : ''; };
const bosses = () => staff().filter(u => u.role === 'admin' || /general manager|admin/i.test(u.title || ''));
const coName = id => (cfg().companies.find(c => c.id === id) || {}).name || '';

/* what the signed-in person may do: admins everything; others from their access, falling back to their sections */
export function level(k) { const me = S.me || {}; if (me.role === 'admin') return 'approve'; if (me.access && me.access[k]) return me.access[k];
  return (me.sections || []).includes(k) ? 'edit' : 'none'; }
export function can(k) { const me = S.me || {}; if (me.role === 'admin') return true; if (!me.can) return k !== 'users' && (k !== 'salaries' || (me.sections || []).includes('hr')); return !!me.can[k]; }
const accessOf = u => { if (u.role === 'admin') return Object.fromEntries(AREAS.map(([k]) => [k, 'approve'])); if (u.access) return u.access; return Object.fromEntries(AREAS.map(([k]) => [k, (u.sections || []).includes(k) ? 'edit' : 'none'])); };
const cansOf = u => u.role === 'admin' ? CANS.map(c => c[0]) : u.can ? Object.keys(u.can).filter(k => u.can[k]) : ['export'];

V.teams = { title: 'Teams & permissions', render() {
  if (!isAdmin() && !can('users')) return `<div class="pagehead"><div><h1>No access</h1><p class="lead">Only the admin can change teams and permissions.</p></div></div>`;
  const ts = teams(); const inTeam = new Set(ts.flatMap(t => [t.leader, ...(t.members || [])]));
  const card = t => { const mem = (t.members || []).map(id => (S.users || []).find(u => u.id === id)).filter(Boolean);
    return `<div class="card tmcard"><div class="row"><div><span class="tmdept">${esc(t.dept || '')}</span><h3 style="margin:2px 0">${esc(t.name || t.dept)}</h3><div class="note">${t.head ? 'Under ' + esc(uName(t.head)) : 'No GM chosen'}${(t.companies || []).length ? ' · ' + t.companies.map(coName).map(esc).join(', ') : ' · All companies'}</div></div><span class="sp"></span><button class="btn s p" data-act="tmAdd" data-id="${esc(t.id)}">+ Add member</button><button class="btn s" data-act="tmEdit" data-id="${esc(t.id)}">Edit team</button></div>
    <div class="tmlist">${t.leader ? `<div class="tmp lead"><button class="link" data-act="tmPerson" data-id="${esc(t.leader)}"><b>${esc(uName(t.leader))}</b></button><span class="note">Team leader</span></div>` : ''}${mem.filter(u => u.id !== t.leader).map(u => `<div class="tmp"><span><button class="link" data-act="tmPerson" data-id="${esc(u.id)}">${esc(u.name || u.email)}</button>${u.staffNo ? ` <span class="ref">${esc(u.staffNo)}</span>` : ''}<div class="note">${esc(u.email || '')}${u.phone ? ' · ' + esc(u.phone) : ''}</div></span><span class="note">${esc(u.title || roleName(u.role))}</span></div>`).join('') || '<span class="note">No members yet</span>'}</div></div>`; };
  const heads = [...new Set(ts.map(t => t.head || ''))];
  const tree = heads.map(h => `<div class="tmhead"><div class="tmboss"><b>${h ? esc(uName(h)) : 'No GM chosen'}</b><span class="note">${h ? esc(((S.users || []).find(u => u.id === h) || {}).title || 'General Manager') : ''}</span></div><div class="tmgrid">${ts.filter(t => (t.head || '') === h).map(card).join('')}</div></div>`).join('');
  const free = staff().filter(u => !inTeam.has(u.id) && u.role !== 'admin');
  const all = table(['Staff no.', 'Name', 'Job title', 'Team', ...AREAS.map(a => a[1]), ''], staff().map(u => { const ac = accessOf(u); const t = ts.find(x => x.leader === u.id || (x.members || []).includes(u.id));
    return `<tr><td class="ref">${esc(u.staffNo || '—')}</td><td><b>${esc(u.name || u.email)}</b><div class="note">${esc(u.email || '')}${u.phone ? ' · ' + esc(u.phone) : ''}</div>${u.active === false ? ' <span class="tag bad">Suspended</span>' : ''}</td><td>${esc(u.title || roleName(u.role))}</td><td class="note">${esc(t ? t.name || t.dept : '—')}</td>${AREAS.map(([k]) => `<td><span class="lvl ${ac[k] || 'none'}">${esc((LEVELS.find(l => l[0] === (ac[k] || 'none')) || [])[1])}</span></td>`).join('')}<td class="num"><button class="btn s" data-act="tmPerson" data-id="${esc(u.id)}">Permissions</button></td></tr>`; }), 'No team logins yet. Create logins in Team & Users first.');
  return `<div class="pagehead"><div><h1>Teams & permissions</h1><p class="lead">Build the teams under each General Manager or Admin, then choose for each person what they can see and what they can do.</p></div><div class="row">${staff().some(u => !u.staffNo) ? '<button class="btn" data-act="tmNumbers">Give staff numbers to everyone</button>' : ''}<button class="btn" data-act="tmAdd" data-id="">+ Add team member</button><button class="btn p" data-act="tmEdit" data-id="">+ New team</button></div></div>
  ${ts.length ? tree : `<div class="card"><h2>No teams yet</h2><p>Start with the usual teams. You can rename, remove or add more after.</p><button class="btn p" data-act="tmSeed">Create Sales, Operations, Accounting, HR and Managers teams</button></div>`}
  ${free.length ? `<div class="card"><h2>Not in a team yet</h2><div class="tmlist">${free.map(u => `<div class="tmp"><button class="link" data-act="tmPerson" data-id="${esc(u.id)}">${esc(u.name || u.email)}</button><span class="note">${esc(u.title || roleName(u.role))}</span></div>`).join('')}</div></div>` : ''}
  <div class="card"><h2>Who can see what</h2><div class="scroll">${all}</div><p class="note">View only: they can open the pages but cannot save, delete or send. Edit & approve: they can also approve quotations, payments and rates in that area.</p></div>`;
} };

const teamForm = t => { const ppl = staff().sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  const opt = (sel, list, empty) => `${empty ? `<option value="">${empty}</option>` : ''}${list.map(u => `<option value="${esc(u.id)}" ${u.id === sel ? 'selected' : ''}>${esc(u.name || u.email)}${u.title ? ' – ' + esc(u.title) : ''}</option>`).join('')}`;
  return `<div style="display:grid;gap:12px"><div class="grid"><label>Team name<input id="tm_name" value="${esc(t.name || '')}" placeholder="e.g. Sales GCC"></label><label>Department<select id="tm_dept">${DEPTS.map(d => `<option ${d === (t.dept || 'Sales') ? 'selected' : ''}>${d}</option>`).join('')}</select></label>
  <label>Reports to (GM or Admin)<select id="tm_head">${opt(t.head, bosses().length ? bosses() : ppl, '— choose —')}</select></label><label>Team leader<select id="tm_leader">${opt(t.leader, ppl, '— none —')}</select></label></div>
  <div><b style="font-size:12.5px">Members</b><div class="checks">${ppl.map(u => `<label><input type="checkbox" name="tm_m" value="${esc(u.id)}" ${(t.members || []).includes(u.id) ? 'checked' : ''}>${esc(u.name || u.email)}</label>`).join('') || '<span class="note">No team logins yet.</span>'}</div></div>
  <div><b style="font-size:12.5px">Companies this team works on</b><div class="checks">${cfg().companies.map(c => `<label><input type="checkbox" name="tm_c" value="${esc(c.id)}" ${!(t.companies || []).length || t.companies.includes(c.id) ? 'checked' : ''}>${esc(c.name)}</label>`).join('')}</div></div>
  <label class="rh-chk"><input type="checkbox" id="tm_apply" ${t.id ? '' : 'checked'}> Give members the usual ${esc(t.dept || 'department')} permissions (you can change each person after)</label>
  <div class="row">${t.id ? `<button class="btn d s" data-act="tmDel" data-id="${esc(t.id)}">Remove team</button>` : ''}<span class="sp"></span><button class="btn" data-act="closeModal">Cancel</button><button class="btn p" data-act="tmSave" data-id="${esc(t.id || '')}">Save team</button></div></div>`; };

const personForm = u => { const ac = accessOf(u), cs = cansOf(u); const cos = u.companies || [];
  return `<div style="display:grid;gap:14px"><div class="grid"><label>Job title<select id="pp_title">${TITLES.map(x => `<option ${x === (u.title || (u.role === 'admin' ? 'Admin' : '')) ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
  <label>System role<select id="pp_role">${ROLES.map(([v, l]) => `<option value="${v}" ${u.role === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
  <label>Mobile / WhatsApp<input id="pp_phone" value="${esc(u.phone || '')}"></label><label>Staff no.<input value="${esc(u.staffNo || '')}" readonly></label><label>Reports to<select id="pp_to"><option value="">— nobody —</option>${staff().filter(x => x.id !== u.id).map(x => `<option value="${esc(x.id)}" ${x.id === u.reportsTo ? 'selected' : ''}>${esc(x.name || x.email)}</option>`).join('')}</select></label></div>
  <div><b style="font-size:12.5px">What they can see</b><table class="tbl lvlt"><tr><th>Area</th>${LEVELS.map(l => `<th>${l[1]}</th>`).join('')}</tr>${AREAS.map(([k, l, d]) => `<tr><td><b>${l}</b><div class="note">${d}</div></td>${LEVELS.map(([v]) => `<td><input type="radio" name="pp_${k}" value="${v}" ${(ac[k] || 'none') === v ? 'checked' : ''}></td>`).join('')}</tr>`).join('')}</table></div>
  <div><b style="font-size:12.5px">What they can do</b><div class="checks">${CANS.map(([k, l]) => `<label><input type="checkbox" name="pp_can" value="${k}" ${cs.includes(k) ? 'checked' : ''}>${l}</label>`).join('')}</div></div>
  <div><b style="font-size:12.5px">Companies</b><div class="checks">${cfg().companies.map(c => `<label><input type="checkbox" name="pp_co" value="${esc(c.id)}" ${!cos.length || cos.includes(c.id) ? 'checked' : ''}>${esc(c.name)}</label>`).join('')}</div></div>
  ${u.role === 'admin' ? '<p class="note">Admins always see and do everything.</p>' : ''}
  <div class="row"><span class="sp"></span><button class="btn" data-act="closeModal">Cancel</button><button class="btn p" data-act="ppSave" data-id="${esc(u.id)}">Save permissions</button></div></div>`; };

const withPreset = (u, dept) => { const p = PRESET[dept]; if (!p || u.role === 'admin') return u; const access = Object.fromEntries(AREAS.map(([k]) => [k, p.a[k] || 'none']));
  return { ...u, access, can: Object.fromEntries(CANS.map(([k]) => [k, p.c.includes(k)])), sections: dbSecs(access), role: ['admin', 'manager'].includes(u.role) ? u.role : p.role }; };
async function saveTeams(list) { S.settings.teams = list; await setDoc(doc(db, 'settings', 'main'), { teams: list }, { merge: true }); }

const genPw = () => { const a = 'abcdefghjkmnpqrstuvwxyz', A = 'ABCDEFGHJKLMNPQRSTUVWXYZ', n = '23456789'; const r = s => s[crypto.getRandomValues(new Uint32Array(1))[0] % s.length]; return r(A) + Array.from({ length: 6 }, () => r(a)).join('') + r(n) + r(n) + r(n) + '!'; };
const memberForm = t => `<form id="tmNew" style="display:grid;gap:12px"><div class="grid">
  <label>Full name<input name="name" required></label><label>Work email (their login)<input name="email" type="email" required></label>
  <label>Mobile / WhatsApp<input name="phone" placeholder="+971 …"></label><label>Job title<select name="title">${TITLES.filter(x => x !== 'Admin').map(x => `<option ${x === 'Executive' ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
  <label>Team<select name="team"><option value="">— no team —</option>${teams().map(x => `<option value="${esc(x.id)}" ${x.id === t?.id ? 'selected' : ''}>${esc(x.name || x.dept)}</option>`).join('')}</select></label>
  <label>First password<input name="pw" value="${genPw()}" minlength="10" required style="font-family:monospace"></label></div>
  <p class="note">They sign in with this email and password, then the CRM asks them to choose their own password straight away. A unique staff number is given automatically. Permissions start as usual for the team's department; change them after with Permissions.</p>
  <div class="row"><span class="sp"></span><button type="button" class="btn" data-act="closeModal">Cancel</button><button type="button" class="btn p" data-act="tmCreate">Create login</button></div></form>`;
const staffNo = async () => 'LC-' + String(await nextNo('staffNo', '', 0)).replace(/^0+(?=\d{4})/, '');

export const TEAMS_A = {
  tmAdd(id) { const t = teams().find(x => x.id === id); openModal('Add team member' + (t ? ' – ' + (t.name || t.dept) : ''), memberForm(t)); },
  async tmCreate(_, btn) { const f = $('#tmNew'); if (!f.reportValidity()) return; const d = Object.fromEntries(new FormData(f)); d.email = d.email.trim().toLowerCase();
    if (d.pw.length < 10 || !/[a-z]/i.test(d.pw) || !/\d/.test(d.pw)) { toast('Password: at least 10 characters with letters and numbers'); return; }
    if ((S.users || []).some(u => (u.email || '').toLowerCase() === d.email)) { toast('That email already has a login'); return; }
    btn.disabled = true; btn.textContent = 'Creating…';
    try { const t = teams().find(x => x.id === d.team); const uid = await createLogin(d.email, d.pw); const no = await staffNo();
      let u = { email: d.email, name: d.name.trim(), phone: d.phone.trim(), title: d.title, staffNo: no, role: 'staff', active: true, team: t?.id || '', reportsTo: t ? (t.leader || t.head || '') : '', companies: t?.companies || [], pwChangedAt: '2000-01-01T00:00:00.000Z', createdAt: new Date().toISOString(), createdBy: S.user.uid };
      u = withPreset(u, t?.dept || 'Sales'); if (/general manager|^manager/i.test(d.title)) u.role = 'manager';
      await setDoc(doc(db, 'users', uid), u);
      if (t && !(t.members || []).includes(uid)) await saveTeams(teams().map(x => x.id === t.id ? { ...x, members: [...(x.members || []), uid] } : x));
      const msg = `Welcome to the Le Ceylan CRM.\nLink: https://crm.leceylan.ae\nStaff no.: ${no}\nEmail: ${d.email}\nPassword: ${d.pw}\nYou will choose your own password when you first sign in.`;
      openModal('Login created', `<p><b>${esc(d.name)}</b> can sign in now. Send them these details:</p><textarea id="tmMsg" rows="7" style="font-family:monospace;width:100%">${esc(msg)}</textarea>
        <div class="row" style="margin-top:10px"><span class="sp"></span>${d.phone ? `<a class="btn" target="_blank" rel="noopener" href="https://wa.me/${esc(d.phone.replace(/\D/g, ''))}?text=${encodeURIComponent(msg)}">Send by WhatsApp</a>` : ''}<button class="btn" data-act="tmCopy">Copy</button><button class="btn p" data-act="closeModal">Done</button></div>`);
    } catch (x) { btn.disabled = false; btn.textContent = 'Create login'; toast(x.code === 'auth/email-already-in-use' ? 'That email already has a login' : 'Could not create: ' + (x.code || x.message)); } },
  tmCopy() { const t = $('#tmMsg'); if (!t) return; t.select(); navigator.clipboard?.writeText(t.value); toast('Copied'); },
  async tmNumbers(_, btn) { btn.disabled = true; const list = staff().filter(u => !u.staffNo).sort((a, b) => __cs(a.createdAt).localeCompare(__cs(b.createdAt)));
    for (const u of list) await save('users', { ...u, staffNo: await staffNo() }, { silent: true }); toast(list.length + ' staff numbers given'); },
  async tmSeed() { const list = [['Managers', 'Management'], ['Sales', 'Sales'], ['Operations', 'Operations'], ['Accounting', 'Accounting'], ['HR', 'HR']].map(([name, dept], i) => ({ id: 't' + Date.now().toString(36) + i, name, dept, head: S.user?.uid || '', leader: '', members: [], companies: [] }));
    try { await saveTeams(list); toast('Teams created'); UI.redraw?.(); location.hash = '#/teams'; } catch (e) { toast('Could not save: ' + (e.code || e.message)); } },
  tmEdit(id) { const t = teams().find(x => x.id === id) || {}; openModal(t.id ? 'Edit team' : 'New team', teamForm(t)); },
  async tmSave(id, btn) { const name = $('#tm_name').value.trim(), dept = $('#tm_dept').value; if (!name) { toast('Name the team'); return; }
    const members = [...document.querySelectorAll('input[name=tm_m]:checked')].map(i => i.value); const all = cfg().companies.map(c => c.id); const cos = [...document.querySelectorAll('input[name=tm_c]:checked')].map(i => i.value);
    const t = { id: id || 't' + Date.now().toString(36), name, dept, head: $('#tm_head').value, leader: $('#tm_leader').value, members, companies: cos.length === all.length ? [] : cos };
    if (t.leader && !members.includes(t.leader)) t.members.unshift(t.leader);
    btn.disabled = true;
    try { const list = teams().filter(x => x.id !== t.id).concat(t); await saveTeams(list);
      for (const uid of t.members) { const u = (S.users || []).find(x => x.id === uid); if (!u) continue; let nu = { ...u, team: t.id, reportsTo: uid === t.leader ? t.head : (t.leader || t.head), companies: t.companies.length ? t.companies : (u.companies || []) };
        if (uid === t.leader && !u.title) nu.title = 'Team leader';
        if ($('#tm_apply')?.checked) nu = withPreset(nu, dept); await save('users', nu, { silent: true }); }
      closeModal(); toast('Team saved'); } catch (e) { btn.disabled = false; toast('Could not save: ' + (e.code || e.message)); } },
  async tmDel(id, btn) { if (!confirmBtn(btn, 'Click again to remove the team')) return; try { await saveTeams(teams().filter(x => x.id !== id)); closeModal(); toast('Team removed'); } catch (e) { toast('Could not save: ' + (e.code || e.message)); } },
  tmPerson(id) { const u = (S.users || []).find(x => x.id === id); if (!u) return; openModal('Permissions – ' + (u.name || u.email), personForm(u)); },
  async ppSave(id, btn) { const u = (S.users || []).find(x => x.id === id); if (!u) return; const role = $('#pp_role').value;
    const access = Object.fromEntries(AREAS.map(([k]) => [k, (document.querySelector(`input[name=pp_${k}]:checked`) || {}).value || 'none']));
    const on = new Set([...document.querySelectorAll('input[name=pp_can]:checked')].map(i => i.value)); const all = cfg().companies.map(c => c.id); const cos = [...document.querySelectorAll('input[name=pp_co]:checked')].map(i => i.value);
    if (!cos.length) { toast('Tick at least one company'); return; }
    if (S.user?.uid === id && role !== 'admin' && u.role === 'admin') { toast('You cannot remove your own admin role'); return; }
    const nu = { ...u, role, title: $('#pp_title').value, phone: $('#pp_phone').value.trim(), reportsTo: $('#pp_to').value, access, can: Object.fromEntries(CANS.map(([k]) => [k, on.has(k)])), sections: dbSecs(access), companies: cos.length === all.length ? [] : cos };
    btn.disabled = true; if (await save('users', nu, { silent: true })) { closeModal(); toast('Permissions saved'); } else btn.disabled = false; },
};

/* after each page draws: view-only areas cannot save or delete; switched-off actions are hidden */
export function applyPerms(main, area) {
  if (!S.me || S.me.role === 'admin' || !main) return;
  const lv = level(area); main.classList.toggle('ro', lv === 'view');
  const hide = sel => main.querySelectorAll(sel).forEach(el => { el.style.display = 'none'; });
  if (lv === 'view') { main.querySelectorAll('input,select,textarea').forEach(el => { if (!el.dataset.filter && !el.matches('[data-act-change^="bk"],#q,[type=search]') && !el.closest('.row:not(.card .row)')?.querySelector('[data-filter]')) el.disabled = true; });
    hide('[data-act^="save"],[data-act*="Save"],[data-act*="Del"],[data-act*="del"],[data-act^="rm"],[data-act*="Issue"],[data-act*="Approve"],[data-act*="approve"],[data-act="bkNew"],[data-act="bkNewMenu"],[data-act*="Record"],[data-act*="Publish"],[data-act*="publish"]'); }
  if (lv !== 'approve') hide('[data-act*="Approve"],[data-act*="approve"]');
  if (!can('del')) hide('[data-act*="Del"],[data-act*="del"],[data-act^="rm"],[data-act*="remove"]');
  if (!can('export')) hide('[data-act="qb"],[data-act*="csv"],[data-act*="Csv"],[data-act*="export"],[data-act*="Export"],[data-act*="download"]');
  if (!can('publish')) hide('[data-act*="Publish"],[data-act*="publish"]');
  if (!can('invoice')) hide('[data-act="icIssue"],[data-act*="credit"],[data-act*="Credit"]');
  if (!can('payApprove')) hide('[data-act*="payApprove"],[data-act*="approvePay"]');
}

/* self-repair: when the admin opens the CRM, every staff login gets the database sections that match its access
   (operations staff with edit rights also need 'sales' to save quotations and add agents) */
let secFixed = false;
setInterval(async () => { if (secFixed || !S.me || S.me.role !== 'admin' || S.me._preview || !(S.users || []).length) return; secFixed = true; let n = 0;
  for (const u of S.users) { if (!u.id || u.role === 'agent' || u.role === 'admin' || !u.access) continue; const want = dbSecs(u.access); const have = u.sections || [];
    if (want.some(x => !have.includes(x))) { try { await setDoc(doc(db, 'users', u.id), { sections: [...new Set([...have, ...want])] }, { merge: true }); n++; } catch (e) { console.warn('sections', u.email, e); } } }
  if (n) toast(`Access updated for ${n} team member${n > 1 ? 's' : ''}. They can save now (refresh once).`); }, 3000);
