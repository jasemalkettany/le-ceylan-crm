/* Work log: start / lunch / back / finish buttons, sign-in and sign-out times, and idle periods for every staff member.
   One record per person per day in "attendance" (id wl_<uid>_<date>); only the admin sees the report. */
import { S, UI, esc, num, today, table, isAdmin, toast } from './core.js';
import { db, doc, getDoc, setDoc, collection, query, where, getDocs } from './fb.js';
import { V } from './staff.js';
import { geoInit, geoInfo, nowTrue, hmIn, dayIn, myTz } from './where.js';

const IDLE_MIN = 5;                      // no mouse/keyboard for 5 minutes counts as inactive
const hm = d => hmIn(d);
const wlToday = () => dayIn(nowTrue());
const did = (uid, date) => `wl_${uid}_${date}`;
let last = Date.now(), idleFrom = 0, timer = null, beat = null, cur = null;

async function load() { const id = did(S.user.uid, wlToday()); if (cur && cur.id === id) return cur; const s = await getDoc(doc(db, 'attendance', id)).catch(() => null);
  cur = s && s.exists() ? { id, ...s.data() } : { id, userId: S.user.uid, name: S.me?.name || S.me?.email || '', date: wlToday(), kind: 'worklog', events: [], idle: [] }; return cur; }
async function put(patch) { try { const r = await load(); const g = geoInfo(); Object.assign(r, patch, { name: S.me?.name || S.me?.email || '', userId: S.user.uid, date: r.date, kind: 'worklog', tz: myTz(), country: g?.country || r.country || '', city: g?.city || r.city || '', net: g?.net || r.net || '', ip: g?.ip || r.ip || '' }); if (g?.vpn) r.vpnSeen = true; const { id, ...data } = r; await setDoc(doc(db, 'attendance', id), JSON.parse(JSON.stringify(data))); drawBar(); } catch (e) { console.warn('worklog', e); } }
async function ev(type, extra = {}) { const r = await load(); const t = nowTrue(); r.events = [...(r.events || []), { type, t: hm(t), at: t.toISOString(), ip: geoInfo()?.ip || '' }]; const p = { events: r.events, ...extra }; await put(p); }

export function wlStart(tries = 0) { if (!S.user || !S.me) { if (tries < 40) setTimeout(() => wlStart(tries + 1), 500); return; } if (!isStaffMe()) return; if (wlStart.on === S.user.uid) return; wlStart.on = S.user.uid; cur = null; last = Date.now(); idleFrom = 0; geoInit().then(() => ev('signin', {})).then(async () => { const r = await load(); if (!r.firstIn) put({ firstIn: hm(nowTrue()) }); });
  ['pointerdown', 'pointermove', 'keydown', 'scroll', 'touchstart', 'wheel'].forEach(e => addEventListener(e, act, { passive: true, capture: true }));
  clearInterval(timer); timer = setInterval(tick, 30000); clearInterval(beat); beat = setInterval(() => put({ lastSeen: hm(nowTrue()) }), 5 * 60000); drawBar(); }
export async function wlSignOut(reason = 'signout') { wlStart.on = ''; if (!S.user || !isStaffMe()) return; await closeIdle(); await ev(reason, { lastOut: hm(nowTrue()) }); clearInterval(timer); clearInterval(beat); }
const isStaffMe = () => S.me && S.me.role !== 'agent';
function act() { const now = Date.now(); if (idleFrom) closeIdle(); last = now; }
function tick() { if (!idleFrom && Date.now() - last >= IDLE_MIN * 60000) idleFrom = last; }
async function closeIdle() { if (!idleFrom) return; const sk = nowTrue() - Date.now(); const from = new Date(idleFrom + sk), to = nowTrue(); idleFrom = 0; const mins = Math.round((to - from) / 60000); if (mins < IDLE_MIN) return; const r = await load(); r.idle = [...(r.idle || []), { from: hm(from), to: hm(to), mins }]; await put({ idle: r.idle, idleMins: (r.idle || []).reduce((a, x) => a + num(x.mins), 0) }); }

/* the buttons in the top bar */
export async function drawBar() { const el = document.getElementById('workbar'); if (!el || !S.user) return; const r = cur || await load().catch(() => null); if (!r) return;
  const st = r.finished ? 'done' : r.onLunch ? 'lunch' : r.onBreak ? 'break' : r.started ? 'on' : 'off';
  el.innerHTML = st === 'off' ? `<button class="btn s p" data-act="wlGo" data-id="start">▶ Start work</button>`
    : st === 'on' ? `<span class="note">Started ${esc(r.started)}</span><button class="btn s" data-act="wlGo" data-id="break">☕ Break</button><button class="btn s" data-act="wlGo" data-id="lunch">🍽 Lunch</button><button class="btn s" data-act="wlGo" data-id="finish">■ Finish</button>`
    : st === 'break' ? `<span class="note">On a break since ${esc(r.breakOut)}</span><button class="btn s p" data-act="wlGo" data-id="breakEnd">Back from break</button>`
    : st === 'lunch' ? `<span class="note">At lunch since ${esc(r.lunchOut)}</span><button class="btn s p" data-act="wlGo" data-id="back">Back from lunch</button>`
    : `<span class="note">Finished ${esc(r.finished)}</span>`; }
export const WL_A = {
  async wlGo(kind) { const t = hm(nowTrue());
    if (kind === 'start') await ev('start', { started: t });
    if (kind === 'lunch') await ev('lunch', { onLunch: true, lunchOut: t });
    if (kind === 'back') { const r = await load(); await ev('back', { onLunch: false, lunchIn: t, lunchMins: num(r.lunchMins) + minsBetween(r.lunchOut, t) }); }
    if (kind === 'break') await ev('break', { onBreak: true, breakOut: t });
    if (kind === 'breakEnd') { const r = await load(); const m = minsBetween(r.breakOut, t); await ev('breakEnd', { onBreak: false, breaks: [...(r.breaks || []), { from: r.breakOut, to: t, mins: m }], breakMins: num(r.breakMins) + m }); }
    if (kind === 'finish') { if (!confirm('Finish work for today?')) return; await ev('finish', { finished: t }); }
    toast({ start: 'Good morning – work started ' + t, lunch: 'Enjoy your lunch', back: 'Welcome back', break: 'Break started ' + t, breakEnd: 'Welcome back', finish: 'Work finished at ' + t }[kind] || 'Saved'); },
  wlDay(_, el) { UI.wlDate = el.value; UI.redraw?.(); },
  wlRefresh() { UI.wlFor = ''; UI.redraw?.(); },
};
const minsBetween = (a, b) => { if (!a || !b) return 0; const [h1, m1] = a.split(':').map(Number), [h2, m2] = b.split(':').map(Number); return Math.max(0, h2 * 60 + m2 - (h1 * 60 + m1)); };
const hmm = n => n ? `${Math.floor(n / 60)}h ${String(n % 60).padStart(2, '0')}m` : '—';

/* admin report */
V.worklog = { title: 'Work log', render() {
  if (!isAdmin()) return '<div class="pagehead"><div><h1>No access</h1><p class="lead">Only the admin sees the work log.</p></div></div>';
  const d = UI.wlDate || today();
  if (UI.wlFor === d && Date.now() - (UI.wlAt || 0) > 60000) UI.wlFor = '';
  if (UI.wlFor !== d && !UI.wlBusy) { UI.wlAt = Date.now(); UI.wlBusy = true; getDocs(query(collection(db, 'attendance'), where('date', '==', d))).then(s => { UI.wlRows = s.docs.map(x => ({ id: x.id, ...x.data() })).filter(x => x.kind === 'worklog'); UI.wlFor = d; }).catch(e => { UI.wlRows = []; UI.wlFor = d; toast('Could not load: ' + (e.code || e.message)); }).finally(() => { UI.wlBusy = false; UI.redraw?.(); }); }
  const rows = UI.wlFor === d ? UI.wlRows || [] : null;
  const staff = (S.users || []).filter(u => u.role !== 'agent' && u.active !== false);
  const list = staff.map(u => ({ u, r: (rows || []).find(x => x.userId === u.id) })).sort((a, b) => (a.u.name || '').localeCompare(b.u.name || ''));
  const outs = r => (r.events || []).filter(e => /signout|timeout/.test(e.type)).map(e => e.t + (e.type === 'timeout' ? ' (auto)' : ''));
  const ins = r => (r.events || []).filter(e => e.type === 'signin').map(e => e.t);
  const worked = r => { if (!r.started) return 0; const end = r.finished || (d === today() ? hmIn(nowTrue(), r.tz || myTz()) : r.lastOut || r.lastSeen); return Math.max(0, minsBetween(r.started, end) - num(r.lunchMins) - num(r.breakMins)); };
  return `<div class="pagehead"><div><h1>Work log</h1><p class="lead">Start, lunch and finish times, sign-ins, sign-outs and inactive time (no mouse or keyboard for ${IDLE_MIN}+ minutes). Times are each person\'s local time (by their internet connection), taken from the server clock. Only you can see this.</p></div><div class="row"><label style="width:180px">Day<input type="date" value="${esc(d)}" data-act-change="wlDay"></label><button class="btn s" data-act="wlRefresh">Refresh</button></div></div>
  ${rows === null ? '<div class="empty">Loading…</div>' : `<div class="card">${table(['Employee', 'Started', 'Lunch', 'Breaks', 'Finished', 'Worked', 'Signed in', 'Signed out', 'Inactive'], list.map(({ u, r }) => r ? `<tr><td><b>${esc(u.name || u.email)}</b><div class="note">${(l => l ? '📍 ' + esc(l) : '')([[r.city, r.country].filter(Boolean).join(', '), r.net].filter(Boolean).join(' · ') || r.tz || '')}${r.vpnSeen ? ' · <b style="color:#A83E3B">VPN</b>' : ''}</div></td><td>${esc(r.started || '—')}</td><td>${r.lunchOut ? esc(r.lunchOut) + ' – ' + esc(r.lunchIn || '…') + (num(r.lunchMins) ? ` <span class="note">(${hmm(num(r.lunchMins))})</span>` : '') : '—'}</td><td>${(r.breaks || []).length || r.onBreak ? `<b>${hmm(num(r.breakMins))}</b><div class="note">${(r.breaks || []).map(b => `${esc(b.from)}–${esc(b.to)}`).join(', ')}${r.onBreak ? (r.breaks || []).length ? ', ' : '' : ''}${r.onBreak ? 'on a break since ' + esc(r.breakOut) : ''}</div>` : '—'}</td><td>${esc(r.finished || '—')}</td><td><b>${hmm(worked(r))}</b></td><td class="note">${esc(ins(r).join(', ') || '—')}</td><td class="note">${esc(outs(r).join(', ') || '—')}</td><td>${(r.idle || []).length ? `<b>${hmm(num(r.idleMins))}</b><div class="note">${(r.idle || []).map(i => `${esc(i.from)}–${esc(i.to)} (${i.mins}m)`).join(', ')}</div>` : '—'}</td></tr>` : `<tr><td><b>${esc(u.name || u.email)}</b></td><td colspan="8"><span class="tag gr">Not signed in</span></td></tr>`), 'No staff logins yet.')}</div>`}`;
} };
