/* Agent activity: every agent login, page opened and search is written to the agent's own
   agentProfiles/<agentId> record (field "activity", newest last, capped), which agents may already write.
   The CRM page "Agent activity" shows it hour by hour, refreshes every minute, and lists agents who did not log in. */
import { S, UI, esc, today, toast } from './core.js';
import { db, doc, getDoc, setDoc, collection, getDocs } from './fb.js';
import { V } from './staff.js';

const CAP = 400, KEEP = 300;
let lastPage = '', lastPageAt = 0, queue = [], busy = false;
const isAgentMe = () => S.me && S.me.role === 'agent' && S.me.agentId && !S.realMe && !S.me._preview;

export function alog(t, d = '') {
  if (!isAgentMe()) return;
  queue.push({ at: new Date().toISOString(), t, d: String(d).slice(0, 300), u: S.me.name || S.me.email || '', e: S.me.email || '' });
  flush();
}
async function flush() {
  if (busy || !queue.length) return; busy = true;
  const items = queue.splice(0); const aid = S.me.agentId;
  try {
    const ref = doc(db, 'agentProfiles', aid); const s = await getDoc(ref); const cur = s.exists() ? (s.data().activity || []) : [];
    let act = cur.concat(items); if (act.length > CAP) act = act.slice(-KEEP);
    const last = items[items.length - 1];
    const upd = { activity: act, agentId: aid, lastSeen: last.at };
    if (items.some(x => x.t === 'login')) upd.lastLogin = items.filter(x => x.t === 'login').pop().at;
    await setDoc(ref, upd, { merge: true });
  } catch (e) { console.warn('activity not saved', e); }
  busy = false; if (queue.length) flush();
}
/* a page counts once per 2 minutes, so moving around does not flood the log */
export function alogPage(hash) {
  if (!isAgentMe()) return; const p = String(hash || '').replace(/^#\/?/, '').split('?')[0] || 'home';
  if (p === lastPage && Date.now() - lastPageAt < 120000) return; lastPage = p; lastPageAt = Date.now(); alog('page', PAGE[p.split('/')[0]] || p);
}
const PAGE = { home: 'Home', hotels: 'Hotels', rh: 'Hotel search', quotes: 'My quotations', aquote: 'Quotation', bookings: 'My bookings', invoices: 'Invoices', statement: 'Statement', offers: 'Offers', visa: 'Visa', package: 'Package builder', profile: 'Profile', team: 'Team' };

/* ---------- CRM page ---------- */
const T = { login: 'Logged in', page: 'Opened', search: 'Searched', quote: 'Quotation', booking: 'Booking request', logout: 'Logged out' };
const dayOf = iso => { const d = new Date(iso); return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Dubai' }); };
const hmOf = iso => new Date(iso).toLocaleTimeString('en-GB', { timeZone: 'Asia/Dubai', hour: '2-digit', minute: '2-digit' });
const hrOf = iso => new Date(iso).toLocaleTimeString('en-GB', { timeZone: 'Asia/Dubai', hour: '2-digit' });

V.agentActivity = { title: 'Agent activity', render() {
  if (!['admin', 'manager'].includes(S.me?.role)) return `<div class="pagehead"><div><h1>No access</h1></div></div>`;
  if (S.me?.role === 'agent') return '<div class="pagehead"><div><h1>No access</h1></div></div>';
  const d = UI.aaDate || today();
  if (!UI.aaBusy && (!UI.aaAt || Date.now() - UI.aaAt > 60000)) { UI.aaBusy = true; UI.aaAt = Date.now();
    getDocs(collection(db, 'agentProfiles')).then(s => { UI.aaProf = s.docs.map(x => ({ id: x.id, ...x.data() })); }).catch(e => toast('Could not load activity: ' + (e.code || e.message))).finally(() => { UI.aaBusy = false; UI.redraw?.(); }); }
  clearTimeout(UI.aaTimer); UI.aaTimer = setTimeout(() => { if (location.hash.startsWith('#/agentActivity')) { UI.aaAt = 0; UI.redraw?.(); } }, 60000);
  const prof = UI.aaProf; const agents = S.agents || [];
  const name = id => { const a = agents.find(x => x.id === id); return a ? (a.name || a.legal || id) : id; };
  const country = id => agents.find(x => x.id === id)?.country || '';
  const q = (UI.aaQ || '').toLowerCase();
  const rows = (prof || []).flatMap(p => (p.activity || []).map(x => ({ ...x, aid: p.id }))).filter(x => x.at && dayOf(x.at) === d)
    .filter(x => !q || (name(x.aid) + ' ' + x.u + ' ' + x.d).toLowerCase().includes(q)).sort((a, b) => b.at.localeCompare(a.at));
  const active = new Set(rows.map(x => x.aid));
  const logins = rows.filter(x => x.t === 'login').length, searches = rows.filter(x => x.t === 'search').length;
  const portalAgents = agents.filter(a => (S.users || []).some(u => u.role === 'agent' && u.agentId === a.id && u.active !== false));
  const idle = portalAgents.filter(a => !active.has(a.id)).map(a => { const p = (prof || []).find(x => x.id === a.id); return { a, last: p?.lastLogin || p?.lastSeen || '' }; }).sort((x, y) => (y.last || '').localeCompare(x.last || ''));
  const byHour = {}; rows.forEach(x => { const h = hrOf(x.at); (byHour[h] = byHour[h] || []).push(x); });
  const card = (n, l) => `<div class="card" style="padding:14px 18px;flex:1;min-width:150px"><div style="font-size:26px;font-weight:700">${n}</div><div class="note">${l}</div></div>`;
  return `<div class="pagehead"><div><h1>Agent activity</h1><p class="lead">Who logged in to the agent portal, what they opened and searched. Dubai time, refreshes every minute.</p></div>
  <div style="display:flex;gap:8px;align-items:end;flex-wrap:wrap"><label>Day<input type="date" value="${esc(d)}" data-act-change="aaDate"></label><label>Search<input value="${esc(UI.aaQ || '')}" placeholder="Agency, user, destination…" data-act-change="aaQ"></label><button class="btn" data-act="aaRefresh">Refresh</button></div></div>
  ${prof ? '' : '<p class="note">Loading…</p>'}
  <div style="display:flex;gap:12px;flex-wrap:wrap;margin-bottom:16px">${card(active.size, 'agencies active')}${card(logins, 'logins')}${card(searches, 'searches')}${card(idle.length, 'agencies with a login but not active this day')}</div>
  <div class="card" style="padding:0;overflow:hidden"><div class="scroll"><table class="tbl"><thead><tr><th>Time</th><th>Agency</th><th>User</th><th>Action</th><th>Details</th></tr></thead><tbody>
  ${Object.keys(byHour).sort().reverse().map(h => `<tr><td colspan="5" style="background:#EEF3F8;font-weight:700">${esc(h)}:00 – ${esc(h)}:59 · ${byHour[h].length} action${byHour[h].length === 1 ? '' : 's'}</td></tr>` + byHour[h].map(x => `<tr><td>${esc(hmOf(x.at))}</td><td><a href="#/agent/${esc(x.aid)}">${esc(name(x.aid))}</a>${country(x.aid) ? `<div class="note">${esc(country(x.aid))}</div>` : ''}</td><td>${esc(x.u || '')}${x.e && x.e !== x.u ? `<div class="note">${esc(x.e)}</div>` : ''}</td><td>${esc(T[x.t] || x.t)}</td><td>${esc(x.d || '')}</td></tr>`).join('')).join('') || `<tr><td colspan="5" class="note">${prof ? 'No agent activity on this day yet.' : ''}</td></tr>`}
  </tbody></table></div></div>
  <h2 style="margin-top:24px">Not active on ${esc(d)}</h2><p class="note">Agencies with a portal login who did not log in or search that day, with their last visit. Good for follow-up calls.</p>
  <div class="card" style="padding:0;overflow:hidden"><div class="scroll"><table class="tbl"><thead><tr><th>Agency</th><th>Country</th><th>Last visit</th></tr></thead><tbody>
  ${idle.map(({ a, last }) => `<tr><td><a href="#/agent/${esc(a.id)}">${esc(a.name || a.legal || a.id)}</a></td><td>${esc(a.country || '')}</td><td>${last ? esc(dayOf(last) + ' ' + hmOf(last)) : '<span class="note">Never logged in</span>'}</td></tr>`).join('') || '<tr><td colspan="3" class="note">Every agency with a login was active.</td></tr>'}
  </tbody></table></div></div>`;
} };
export const AA_ACTS = {
  aaDate(_, el) { UI.aaDate = el.value || today(); UI.redraw?.(); },
  aaQ(_, el) { UI.aaQ = el.value; UI.redraw?.(); },
  aaRefresh() { UI.aaAt = 0; UI.redraw?.(); },
};
