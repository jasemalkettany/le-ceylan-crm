/* Agent portal: the agency's main login builds its own team (sub-users). Le Ceylan staff only create the agency's main login in the CRM. */
import { db, doc, setDoc, updateDoc, collection, getDocs, query, where, createLogin } from './fb.js';
import { S, UI, $, esc, toast, openModal, closeModal, table } from './core.js';
import { P } from './portal.js';
import { redraw } from './more.js';

export const isAgencyAdmin = () => S.me?.role === 'agent' && S.me?.agentAdmin !== false;
export const agentCan = k => S.me?.role !== 'agent' || S.me?.agentAdmin !== false || !!(S.me?.perms || {})[k];
const PERMS = [['book', 'Request availability and make bookings'], ['quotes', 'Build quotations and itineraries'], ['accounts', 'See invoices, payments and statement'], ['net', 'See our net prices (without your markup)']];
const genPw = () => { const a = 'abcdefghjkmnpqrstuvwxyz', A = 'ABCDEFGHJKLMNPQRSTUVWXYZ', n = '23456789'; const r = s => s[crypto.getRandomValues(new Uint32Array(1))[0] % s.length]; return r(A) + Array.from({ length: 6 }, () => r(a)).join('') + r(n) + r(n) + r(n) + '!'; };
async function loadTeam(force) { if (UI.agTeam && !force) return; try { const s = await getDocs(query(collection(db, 'users'), where('agentId', '==', S.me.agentId))); UI.agTeam = s.docs.map(d => ({ id: d.id, ...d.data() })); } catch (e) { UI.agTeam = []; UI.agTeamErr = e.code || e.message; } redraw(); }

P.myteam = { title: 'My team', render() {
  if (!isAgencyAdmin()) return `<div class="card"><h2>My team</h2><p>Only your agency's main login can add or change team members.</p></div>`;
  if (!UI.agTeam) { loadTeam(); return '<div class="empty">Opening your team…</div>'; }
  const list = UI.agTeam.filter(u => u.id !== S.user?.uid);
  return `<div class="pagehead"><div><h1>My team</h1><p class="lead">Give your staff their own login to this portal and choose what each one can do. Only you can add or remove them.</p></div><button class="btn p" data-act="agtAdd">+ Add team member</button></div>
  ${UI.agTeamErr ? `<div class="card"><p class="note">Your team cannot be opened yet (${esc(UI.agTeamErr)}). Please contact Le Ceylan.</p></div>` : ''}
  <div class="card">${table(['Name', 'Email', 'Mobile', 'Can do', 'Status', ''], list.map(u => `<tr><td><b>${esc(u.name || '')}</b>${u.staffNo ? ` <span class="ref">${esc(u.staffNo)}</span>` : ''}</td><td>${esc(u.email || '')}</td><td>${esc(u.phone || '')}</td><td class="note">${esc(PERMS.filter(([k]) => (u.perms || {})[k]).map(p => p[1]).join(' · ') || 'View offers and hotels only')}</td><td>${u.active === false ? '<span class="tag bad">Suspended</span>' : '<span class="tag ok">Active</span>'}</td><td class="num"><button class="btn s" data-act="agtEdit" data-id="${esc(u.id)}">Edit</button></td></tr>`), 'No team members yet.')}</div>`;
} };
const form = (u = {}) => `<form id="agtForm" style="display:grid;gap:12px"><div class="grid"><label>Full name<input name="name" value="${esc(u.name || '')}" required></label><label>Email (their login)<input name="email" type="email" value="${esc(u.email || '')}" ${u.id ? 'readonly' : 'required'}></label>
  <label>Mobile / WhatsApp<input name="phone" value="${esc(u.phone || '')}"></label>${u.id ? '' : `<label>First password<input name="pw" value="${genPw()}" minlength="10" required style="font-family:monospace"></label>`}</div>
  <div><b style="font-size:12.5px">What they can do</b><div class="checks">${PERMS.map(([k, l]) => `<label><input type="checkbox" name="perm" value="${k}" ${(u.id ? (u.perms || {})[k] : k !== 'net') ? 'checked' : ''}>${l}</label>`).join('')}</div></div>
  ${u.id ? '' : '<p class="note">They sign in with this email and password, then choose their own password.</p>'}
  <div class="row">${u.id ? `<button type="button" class="btn ${u.active === false ? '' : 'd'} s" data-act="agtToggle" data-id="${esc(u.id)}">${u.active === false ? 'Reactivate' : 'Suspend'}</button>` : ''}<span class="sp"></span><button type="button" class="btn" data-act="closeModal">Cancel</button><button type="button" class="btn p" data-act="agtSave" data-id="${esc(u.id || '')}">${u.id ? 'Save' : 'Create login'}</button></div></form>`;
export const AGT_A = {
  agtAdd() { openModal('Add team member', form()); },
  agtEdit(id) { const u = (UI.agTeam || []).find(x => x.id === id); if (u) openModal('Team member', form(u)); },
  async agtSave(id, btn) { const f = $('#agtForm'); if (!f.reportValidity()) return; const d = Object.fromEntries(new FormData(f)); const perms = Object.fromEntries(PERMS.map(([k]) => [k, !!f.querySelector(`input[name=perm][value=${k}]:checked`)]));
    btn.disabled = true;
    try {
      if (id) { await updateDoc(doc(db, 'users', id), { name: d.name.trim(), phone: (d.phone || '').trim(), perms }); closeModal(); toast('Saved'); }
      else { if (d.pw.length < 10 || !/\d/.test(d.pw)) { toast('Password: at least 10 characters with numbers'); btn.disabled = false; return; }
        const email = d.email.trim().toLowerCase(); const uid = await createLogin(email, d.pw);
        await setDoc(doc(db, 'users', uid), { email, name: d.name.trim(), phone: (d.phone || '').trim(), role: 'agent', agentId: S.me.agentId, agentAdmin: false, perms, active: true, pwChangedAt: '2000-01-01T00:00:00.000Z', createdAt: new Date().toISOString(), createdBy: S.user.uid });
        const msg = `Your login to the Le Ceylan agent portal\nLink: https://agents.leceylan.ae\nEmail: ${email}\nPassword: ${d.pw}\nYou will choose your own password when you first sign in.`;
        openModal('Login created', `<textarea id="agtMsg" rows="6" style="width:100%;font-family:monospace">${esc(msg)}</textarea><div class="row" style="margin-top:10px"><span class="sp"></span>${d.phone ? `<a class="btn" target="_blank" rel="noopener" href="https://wa.me/${esc(d.phone.replace(/\D/g, ''))}?text=${encodeURIComponent(msg)}">Send by WhatsApp</a>` : ''}<button class="btn p" data-act="closeModal">Done</button></div>`); }
      loadTeam(true);
    } catch (x) { btn.disabled = false; toast(x.code === 'auth/email-already-in-use' ? 'That email already has a login' : 'Could not save: ' + (x.code || x.message)); } },
  async agtToggle(id, btn) { const u = (UI.agTeam || []).find(x => x.id === id); if (!u) return; btn.disabled = true; try { await updateDoc(doc(db, 'users', id), { active: u.active === false }); closeModal(); toast(u.active === false ? 'Reactivated' : 'Suspended'); loadTeam(true); } catch (x) { btn.disabled = false; toast('Could not save: ' + (x.code || x.message)); } },
};
