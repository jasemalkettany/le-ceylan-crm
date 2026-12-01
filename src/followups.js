// Follow-ups: quotations sent more than 24 hours ago and not booked or lost, per person, on the dashboard
import { S, UI, esc, fmt, totals, toast, agentName, save } from './core.js';
import { V } from './staff.js';

const H = 3600e3;
const sentAt = q => q.sentAt || (q.status === 'Sent' ? q.updatedAt : '') || '';
export function dueFollowups(uid, now = Date.now()) {
  return (S.quotes || []).filter(q => q.status === 'Sent' && (!uid || q.createdBy === uid) && sentAt(q) && now - Date.parse(sentAt(q)) > 24 * H
    && !(q.fuSnooze && Date.parse(q.fuSnooze) > now) && !(q.fuAt && now - Date.parse(q.fuAt) < 24 * H))
    .sort((a, b) => sentAt(a).localeCompare(sentAt(b)));
}
const age = q => { const h = Math.floor((Date.now() - Date.parse(sentAt(q))) / H); return h < 48 ? h + ' hours' : Math.floor(h / 24) + ' days'; };
function card() {
  const mine = dueFollowups(S.user?.uid); const boss = ['admin', 'manager'].includes(S.me?.role);
  const team = boss ? dueFollowups(null).filter(q => q.createdBy !== S.user?.uid && Date.now() - Date.parse(sentAt(q)) > 72 * H) : [];
  if (!mine.length && !team.length) return '';
  const row = (q, who) => { const t = totals(q); return `<tr><td><a href="#/quote/${esc(q.id)}"><b>${esc(q.no || '')}</b></a></td><td>${esc(agentName(q.agent) || q.clientName || 'Direct client')}</td><td>${esc((q.destinations || []).join(', '))}</td><td class="num">${esc(fmt(t.sell, q.currency || 'AED'))}</td><td style="color:${Date.now() - Date.parse(sentAt(q)) > 72 * H ? '#B42318' : '#B54708'};font-weight:600">${age(q)}</td>${who ? `<td>${esc((S.users || []).find(u => u.id === q.createdBy)?.name || '')}</td>` : `<td style="white-space:nowrap"><button class="btn s p" data-act="fuDone" data-id="${esc(q.id)}">Followed up</button> <button class="btn s" data-act="fuSnooze" data-id="${esc(q.id)}">Tomorrow</button> <button class="btn s" data-act="fuLost" data-id="${esc(q.id)}">Lost</button></td>`}</tr>`; };
  return `<div class="card" style="border-left:4px solid #E8A33D"><h2>My follow-ups <span class="sub">quotations sent more than 24 hours ago, not booked yet</span></h2>
  ${mine.length ? `<div class="scroll"><table class="lines"><thead><tr><th>Quotation</th><th>Agent</th><th>Destination</th><th class="num">Total</th><th>Waiting</th><th></th></tr></thead><tbody>${mine.map(q => row(q)).join('')}</tbody></table></div>` : '<p class="note" style="margin:0">Nothing to follow up. 👍</p>'}
  ${team.length ? `<h3 style="margin:14px 0 6px;font-size:14px">Team – waiting more than 3 days</h3><div class="scroll"><table class="lines"><thead><tr><th>Quotation</th><th>Agent</th><th>Destination</th><th class="num">Total</th><th>Waiting</th><th>Owner</th></tr></thead><tbody>${team.map(q => row(q, 1)).join('')}</tbody></table></div>` : ''}</div>`;
}
{ const d = V.dashboard, r0 = d.render.bind(d); d.render = (...a) => { const h = r0(...a); const c = card(); if (!c) return h; const k = h.indexOf('</div></div>', h.indexOf('class="pagehead"')); return k > 0 ? h.slice(0, k + 12) + c + h.slice(k + 12) : c + h; }; }
const upd = async (id, ch, msg) => { const q = (S.quotes || []).find(x => x.id === id); if (!q) return; if (await save('quotes', { ...q, ...ch }, { silent: true })) { Object.assign(q, ch); toast(msg); window.LC?.render?.(); } };
export const FU_A = {
  fuDone(id) { upd(id, { fuAt: new Date().toISOString(), fuCount: ((S.quotes.find(x => x.id === id) || {}).fuCount || 0) + 1 }, 'Marked as followed up – it comes back in 24 hours if still not booked'); },
  fuSnooze(id) { const t = new Date(); t.setDate(t.getDate() + 1); t.setHours(8, 0, 0, 0); upd(id, { fuSnooze: t.toISOString() }, 'Reminder moved to tomorrow'); },
  fuLost(id) { upd(id, { status: 'Lost', lostAt: new Date().toISOString() }, 'Marked as lost'); },
};
/* for the daily reminder email: everyone's open follow-ups with their email address */
globalThis.LC_followups = () => (S.users || []).filter(u => u.role !== 'agent' && u.active !== false).map(u => ({ name: u.name, email: u.email, items: dueFollowups(u.id).map(q => ({ no: q.no, agent: agentName(q.agent) || q.clientName || 'Direct client', dest: (q.destinations || []).join(', '), total: fmt(totals(q).sell, q.currency || 'AED'), waiting: age(q), late: Date.now() - Date.parse(sentAt(q)) > 72 * H, link: 'https://crm.leceylan.ae/#/quote/' + q.id })) })).filter(x => x.items.length);
