// Agent portal "My bookings": status tabs with counts, search, date filter, Excel download and a cancellation request.
import { S, UI, $, esc, fmt, today, totals, received, tagFor, table, save, openModal, closeModal, toast, download, csv } from './core.js';
import { P } from './portal.js';

const TABS = [['all', 'All'], ['up', 'Upcoming'], ['now', 'Travelling now'], ['done', 'Completed'], ['cxr', 'Cancellation requested'], ['cx', 'Cancelled'], ['due', 'Payment due']];
const cxReq = b => (S.requests || []).find(q => q.kind === 'cancel' && q.booking === b.id && q.status === 'Cancellation requested');
const isCx = b => /cancel/i.test(b.status || '') && b.status !== 'Cancellation requested';
const balOf = b => totals(b).sell - received(b);
const tabOf = (b, k, t) => k === 'all' ? true : k === 'cx' ? isCx(b) : k === 'cxr' ? (b.status === 'Cancellation requested' || !!cxReq(b)) : isCx(b) ? false
  : k === 'up' ? (b.arrival || '') > t : k === 'now' ? (b.arrival || '') <= t && (b.departure || b.arrival || '') >= t : k === 'done' ? (b.departure || b.arrival || '') < t : k === 'due' ? balOf(b) > .5 : true;
function rows() {
  const f = UI.abk || (UI.abk = { tab: 'all', q: '', from: '', to: '' }), t = today(), q = f.q.trim().toLowerCase();
  return S.bookings.filter(b => (!q || [b.no, b.lead, b.agentRef, b.invoiceNo].join(' ').toLowerCase().includes(q)) && (!f.from || (b.arrival || '') >= f.from) && (!f.to || (b.arrival || '') <= f.to))
    .sort((a, b) => (b.arrival || '').localeCompare(a.arrival || ''));
}
P.bookings = { title: 'My bookings', render() {
  const f = UI.abk || (UI.abk = { tab: 'all', q: '', from: '', to: '' }), t = today(), base = rows(), list = base.filter(b => tabOf(b, f.tab, t));
  const tabs = TABS.map(([k, l]) => { const n = base.filter(b => tabOf(b, k, t)).length; return `<button class="btn s ${f.tab === k ? 'p' : ''}" data-act="abkTab" data-k="${k}">${l} <span class="note" style="color:inherit;opacity:.8">${n}</span></button>`; }).join('');
  return `<div class="pagehead"><div><h1>My bookings</h1><p class="lead">All your bookings with vouchers, invoices and status.</p></div><button class="btn" data-act="abkXls">Download Excel</button></div>
  <div class="row" style="gap:6px;flex-wrap:wrap;margin-bottom:10px">${tabs}</div>
  <div class="card"><div class="row" style="gap:10px;flex-wrap:wrap;margin-bottom:10px"><input id="abkQ" placeholder="Search booking no., guest, your reference" value="${esc(f.q)}" style="flex:1;min-width:220px"><label class="note">Arrival from <input type="date" id="abkFrom" value="${esc(f.from)}"></label><label class="note">to <input type="date" id="abkTo" value="${esc(f.to)}"></label><button class="btn s" data-act="abkFilter">Search</button>${f.q || f.from || f.to ? `<button class="btn s" data-act="abkClear">Clear</button>` : ''}</div>
  ${table(['Booking', 'Lead guest', 'Arrival', 'Departure', 'Total ', 'Balance ', 'Status', ''], list.map(b => { const tt = totals(b).sell, bal = tt - received(b), rq = cxReq(b); return `<tr><td><b>${esc(b.no)}</b><div class="note">${esc(b.agentRef || '')}</div></td><td>${esc(b.lead)}</td><td>${esc(b.arrival)}</td><td>${esc(b.departure)}</td><td class="num">${esc(fmt(tt, b.currency))}</td><td class="num">${bal > .5 ? `<b>${esc(fmt(bal, b.currency))}</b>` : 'Paid'}</td><td>${tagFor(rq ? 'Cancellation requested' : b.status)}</td><td class="row" style="gap:6px;flex-wrap:nowrap"><button class="btn s" data-act="agentDoc" data-k="itinPlain" data-id="${esc(b.id)}">Itinerary</button><button class="btn s" data-act="agentDoc" data-k="confirm" data-id="${esc(b.id)}">Voucher</button><button class="btn s" data-act="agentDoc" data-k="proforma" data-id="${esc(b.id)}">Invoice</button>${!isCx(b) && !rq && b.status !== 'Cancellation requested' && (b.departure || b.arrival || '') >= t ? `<button class="btn s" data-act="abkCx" data-id="${esc(b.id)}">Cancel…</button>` : ''}</td></tr>`; }), 'No bookings here.')}</div>`;
} };

export const AGENTBK_A = {
  agLoginEdit(id) { const u = S.users.find(x => x.id === id); if (!u) return;
    openModal('Edit agency login', `<div style="display:grid;gap:10px"><label>Full name<input id="alName" value="${esc(u.name || '')}"></label>
      <label>Agent company<select id="alAgent">${S.agents.slice().sort((a, b) => (a.name || '').localeCompare(b.name || '')).map(a => `<option value="${esc(a.id)}" ${a.id === u.agentId ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></label>
      <label>Login email<input value="${esc(u.email || '')}" readonly></label>
      <p class="note" style="margin:0">The login email can't be changed. To use a new email, suspend this login and create a new one. Company details (address, currency, emails, phone) are edited under Agency details.</p></div>`, `<button class="btn p" data-act="agLoginSave" data-id="${esc(id)}">Save</button>`); },
  async agLoginSave(id) { const u = S.users.find(x => x.id === id); if (!u) return; const name = $('#alName').value.trim(); if (!name) return toast('Enter the name.');
    const agentId = $('#alAgent').value; const ok = await save('users', { ...u, name, agentId }, { silent: true }); if (ok === false) return;
    S.users.filter(x => x.role === 'agent' && x.agentAdmin === false && x.agentId === u.agentId && agentId !== u.agentId).forEach(x => save('users', { ...x, agentId }, { silent: true }));
    closeModal(); toast('Saved'); window.LC?.render(); },
  abkTab(_, el) { UI.abk.tab = el.dataset.k; P.bookings && window.LC?.render(); },
  abkFilter() { Object.assign(UI.abk, { q: $('#abkQ').value, from: $('#abkFrom').value, to: $('#abkTo').value }); window.LC?.render(); },
  abkClear() { Object.assign(UI.abk, { q: '', from: '', to: '' }); window.LC?.render(); },
  abkXls() {
    const t = today(), list = rows().filter(b => tabOf(b, UI.abk.tab, t));
    download(`bookings-${t}.csv`, '﻿' + csv([['Booking no.', 'Your reference', 'Lead guest', 'Arrival', 'Departure', 'Currency', 'Total', 'Paid', 'Balance', 'Status', 'Invoice no.', 'Due date'],
      ...list.map(b => { const tt = totals(b).sell, rc = received(b); return [b.no, b.agentRef, b.lead, b.arrival, b.departure, b.currency, tt.toFixed(2), rc.toFixed(2), (tt - rc).toFixed(2), cxReq(b) ? 'Cancellation requested' : b.status, b.invoiceNo, b.dueDate]; })]));
  },
  abkCx(id) {
    const b = S.bookings.find(x => x.id === id); if (!b) return;
    openModal('Request cancellation', `<p><b>${esc(b.no)}</b> · ${esc(b.lead)} · ${esc(b.arrival)} – ${esc(b.departure)}</p><p class="note">Our team will check the hotel and supplier cancellation policy and reply with any charges before the booking is cancelled.</p><label class="note">Reason</label><textarea id="abkWhy" rows="4" style="width:100%" placeholder="Why is the booking being cancelled?"></textarea>`, `<button class="btn p" data-act="abkCxSend" data-id="${esc(id)}">Send request</button>`);
  },
  async abkCxSend(id) {
    const b = S.bookings.find(x => x.id === id); if (!b) return; const why = $('#abkWhy').value.trim(); if (!why) return toast('Please write the reason.');
    await save('requests', { kind: 'cancel', booking: b.id, bookingNo: b.no, title: `Cancellation request – ${b.no}`, lead: b.lead, arrival: b.arrival, departure: b.departure, adults: b.adults || 0, children: b.children || 0, notes: `Booking ${b.no} (${b.lead})\nReason: ${why}`, agentId: S.me.agentId, byName: S.me.name || S.me.email, status: 'Cancellation requested' }, { silent: true });
    closeModal(); toast('Cancellation request sent. We will reply soon.'); window.LC?.render();
  },
};
