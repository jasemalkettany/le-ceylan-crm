// Changes and messages on a quotation, between the agent and our team.
// Each message is a small record in "requests" (kind qMsg), which both sides are already allowed to write.
// The agent asks for changes or confirms; our team sees it everywhere (bar at the top, the quotation turns orange, the dashboard counts it) and answers.
import { db, doc, collection, setDoc, updateDoc, sysSend } from './fb.js';
import { S, UI, esc, toast, save, agentName, tagFor, cfg } from './core.js';

export const isMsg = r => r && r.kind === 'qMsg';
export const msgsOf = qid => (S.requests || []).filter(r => isMsg(r) && r.quoteId === qid).sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
const at = r => String(r.createdAt || '');

/* the status of a quotation, with what the agent did on it */
export function qState(q) {
  if (['Booked', 'Lost'].includes(q.status)) return q.status;
  const ag = msgsOf(q.id).filter(m => m.from === 'agent' && m.action !== 'msg'); const last = ag[ag.length - 1];
  if (last && at(last) > String(q.sharedAt || '')) return last.action === 'confirm' ? 'Agent confirmed' : 'Amendment requested';
  if (q.sharedAt) return 'Shared with agent';
  return q.status || 'Draft';
}
export const Q_STATES = ['Draft', 'Sent', 'Shared with agent', 'Amendment requested', 'Agent confirmed', 'Booked', 'Lost'];
export function qTag(s) { return s === 'Amendment requested' ? `<span class="tag amend">${esc(s)}</span>` : s === 'Agent confirmed' ? `<span class="tag ok">${esc(s)}</span>` : s === 'Shared with agent' ? `<span class="tag acc">${esc(s)}</span>` : tagFor(s); }
export const unreadAgent = () => (S.requests || []).filter(r => isMsg(r) && r.from === 'agent' && r.status === 'New request');

/* the thread, for both sides */
export function thread(qid, mine) { const ms = msgsOf(qid);
  return ms.length ? `<div class="qthread">${ms.map(m => { const me = m.from === mine; const lab = m.action === 'amend' ? 'Changes requested' : m.action === 'confirm' ? 'Confirmed' : '';
    return `<div class="qmsg ${me ? 'me' : ''} ${m.action || ''}"><div class="qmeta"><b>${esc(m.from === 'agent' ? (m.byName || agentName(m.agentId) || 'Agent') : (m.byName || 'Le Ceylan'))}</b> · ${esc(at(m).slice(0, 16).replace('T', ' '))}${lab ? ` · <span class="tag ${m.action === 'confirm' ? 'ok' : 'amend'}">${lab}</span>` : ''}</div><div>${esc(m.text || '').replace(/\n/g, '<br>')}</div></div>`; }).join('')}</div>` : '<p class="note">No messages yet.</p>'; }

export async function sendMsg({ quoteId, sqId, no, agentId, from, text, action = 'msg' }) {
  const ref = doc(collection(db, 'requests')); const now = new Date().toISOString();
  const rec = { kind: 'qMsg', quoteId, sqId: sqId || '', no: no || '', agentId, from, action, text, byName: S.me?.name || '', title: (action === 'amend' ? 'Changes requested on ' : action === 'confirm' ? 'Confirmed ' : 'Message on ') + (no || 'quotation'), status: from === 'agent' ? 'New request' : 'Sent', createdAt: now, updatedAt: now };
  await setDoc(ref, rec); (S.requests = S.requests || []).push({ id: ref.id, ...rec }); return ref.id;
}

/* staff: messages on this quotation are read once someone opens it */
export function markRead(qid) { for (const m of msgsOf(qid)) if (m.from === 'agent' && m.status === 'New request') { m.status = 'Seen'; save('requests', { ...m, status: 'Seen', seenBy: S.me?.name || '' }, { silent: true }).catch(() => { }); } }

/* staff: the coloured box and the conversation on the quotation page */
export function staffPanel(q) { if (!q.id || (!q.sharedAt && !msgsOf(q.id).length)) return ''; const st = qState(q); const ms = msgsOf(q.id); const last = [...ms].reverse().find(m => m.from === 'agent');
  return `${st === 'Amendment requested' || st === 'Agent confirmed' ? `<div class="qalert ${st === 'Agent confirmed' ? 'ok' : ''}"><b>${st === 'Agent confirmed' ? '✓ The agent confirmed this quotation' : '✎ The agent asked for changes'}</b>${last?.text ? `<div>"${esc(last.text)}"</div>` : ''}<div class="note">${esc(last?.byName || agentName(q.agent))} · ${esc(at(last || {}).slice(0, 16).replace('T', ' '))}${st === 'Amendment requested' ? ' · make the changes, then press "Show in agent portal" again to send the new version' : ' · press "Agent confirmed → Book" to make the booking'}</div></div>` : ''}
  <div class="card"><h2>Messages with the agent ${qTag(st)}</h2>${thread(q.id, 'staff')}<div class="qreply"><textarea id="qmText" rows="2" placeholder="Write to ${esc(agentName(q.agent) || 'the agent')}…"></textarea><button class="btn p" data-act="qmSend">Send</button></div></div>`; }

export const QCHAT_A = {
  async qmSend(_, btn) { const q = UI.edit?.rec; const el = document.getElementById('qmText'); const text = (el?.value || '').trim(); if (!q?.id || !text) { toast('Write the message first'); return; } if (btn) btn.disabled = true;
    try { await sendMsg({ quoteId: q.id, sqId: 'sq_' + q.id, no: q.no, agentId: q.agent, from: 'staff', text }); el.value = ''; toast('Sent to the agent'); UI.redraw?.(); } catch (e) { toast('Not sent: ' + (e.code || e.message)); } finally { if (btn) btn.disabled = false; } },
};

/* staff: a bar at the top of every page while an agent's request is waiting */
let shown = new Set();
export function staffBar() { let bar = document.getElementById('qmBar'); const un = unreadAgent();
  if (!un.length) { bar?.remove(); return; }
  if (!bar) { bar = document.createElement('div'); bar.id = 'qmBar'; document.body.appendChild(bar); }
  const top = un.sort((a, b) => at(b).localeCompare(at(a)))[0]; const q = (S.quotes || []).find(x => x.id === top.quoteId);
  bar.innerHTML = `<span>🔔</span><b>${esc(top.byName || agentName(top.agentId))}${top.action === 'confirm' ? ' confirmed ' : top.action === 'amend' ? ' asked for changes on ' : ' wrote on '}${esc(top.no || q?.no || 'a quotation')}</b><span class="qmtx">${esc((top.text || '').slice(0, 90))}</span>${un.length > 1 ? `<span class="note">+${un.length - 1} more</span>` : ''}<a class="btn s p" href="#/quote/${esc(top.quoteId)}">Open</a>`;
  for (const m of un) if (!shown.has(m.id)) { shown.add(m.id); if (shown.size > un.length || document.visibilityState === 'visible') toast(`${m.byName || 'Agent'}: ${m.action === 'amend' ? 'changes requested' : m.action === 'confirm' ? 'confirmed' : 'new message'} on ${m.no || 'a quotation'}`); }
}

/* staff: new visa requests from agents pop up at the top, and one email goes to reservations (sent once, by the first team member online) */
const vzSent = new Set();
const rgSent = new Set();
function signupWatch() { for (const g of (S.registrations || []).filter(g => (g.status || 'New request') === 'New request' && !g.notifiedAt)) { if (rgSent.has(g.id)) continue; rgSent.add(g.id); const to = (cfg().portal || {}).email || 'reservation@leceylan.me';
    updateDoc(doc(db, 'registrations', g.id), { notifiedAt: new Date().toISOString() }).then(() => { const text = `New agent sign-up from the website:\n\nAgency: ${g.agency || ''}\nName: ${g.name || ''}\nEmail: ${g.email || ''}\nPhone: ${g.phone || ''}\nCountry: ${g.country || ''}\nCurrency: ${g.currency || ''}\nLicence / IATA: ${g.license || ''}\n\nReview it in the CRM: https://crm.leceylan.ae/#/registrations`;
      toast('🆕 New agent sign-up: ' + (g.agency || '')); return sysSend({ to, subject: `New agent sign-up – ${g.agency || ''}`, text, html: text.replace(/\n/g, '<br>') }); }).catch(e => console.warn('signup notify', e)); } }
export function visaWatch() { signupWatch(); const nw = (S.visaRequests || []).filter(v => (v.status || 'New request') === 'New request'); let bar = document.getElementById('vzBar');
  if (!nw.length) { bar?.remove(); } else { if (!bar) { bar = document.createElement('div'); bar.id = 'vzBar'; document.body.appendChild(bar); } const v = nw.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))[0];
    bar.innerHTML = `<span>🛂</span><b>New visa request: ${esc(v.name || '')} · ${esc(v.country || '')}</b><span class="note">${esc(v.agentName || agentName(v.agentId) || '')}${nw.length > 1 ? ` · +${nw.length - 1} more` : ''}</span><a class="btn s p" href="#/visareq">Open</a>`; }
  for (const v of nw) { if (v.notifiedAt || vzSent.has(v.id)) continue; vzSent.add(v.id);
    const to = (cfg().portal || {}).email || 'reservation@leceylan.me';
    updateDoc(doc(db, 'visaRequests', v.id), { notifiedAt: new Date().toISOString(), notifiedBy: S.me?.name || '' }).then(() => {
      const f = v.form || {}; const rows = [['Agent', v.agentName || agentName(v.agentId) || ''], ['Visa', v.country || ''], ['Traveller', v.name || ''], ['Nationality', v.nationality || ''], ['Date of birth', f.dob || ''], ['Place of birth', f.birthPlace || ''], ['Passport', f.passportNo || ''], ['Arrival', v.travelDate || ''], ['Files', String(v.fileCount || 0)]];
      const text = 'New visa request from the agent portal:\n\n' + rows.map(r => r[0] + ': ' + r[1]).join('\n') + '\n\nOpen it in the CRM: https://crm.leceylan.ae/#/visareq';
      return sysSend({ to, subject: `New visa request – ${v.country || ''} – ${v.name || ''} (${v.agentName || ''})`, text, html: text.replace(/\n/g, '<br>') }); }).catch(e => console.warn('visa notify', e)); }
}
