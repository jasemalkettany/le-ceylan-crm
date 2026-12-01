// Agent portal "My bookings": status tabs with counts, search, date filter, Excel download and a cancellation request.
import { S, UI, $, esc, fmt, today, totals, received, tagFor, table, save, openModal, closeModal, toast, download, csv, num } from './core.js';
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
  ${table(['Booking', 'Lead guest', 'Arrival', 'Departure', 'Total ', 'Balance ', 'Status', ''], list.map(b => { const tt = totals(b).sell, bal = tt - received(b), rq = cxReq(b); return `<tr><td><a href="#/agbooking/${esc(b.id)}"><b>${esc(b.no)}</b></a><div class="note">${esc(b.agentRef || '')}</div></td><td>${esc(b.lead)}</td><td>${esc(b.arrival)}</td><td>${esc(b.departure)}</td><td class="num">${esc(fmt(tt, b.currency))}</td><td class="num">${bal > .5 ? `<b>${esc(fmt(bal, b.currency))}</b>` : 'Paid'}</td><td>${tagFor(rq ? 'Cancellation requested' : b.status)}</td><td class="row" style="gap:6px;flex-wrap:nowrap"><button class="btn s" data-act="agentDoc" data-k="itinPlain" data-id="${esc(b.id)}">Itinerary</button><button class="btn s" data-act="agentDoc" data-k="confirm" data-id="${esc(b.id)}">Voucher</button><button class="btn s" data-act="agentDoc" data-k="proforma" data-id="${esc(b.id)}">Invoice</button>${!isCx(b) && !rq && b.status !== 'Cancellation requested' && (b.departure || b.arrival || '') >= t ? `<button class="btn s" data-act="abkCx" data-id="${esc(b.id)}">Cancel…</button>` : ''}</td></tr>`; }), 'No bookings here.')}</div>`;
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

/* ---------- one booking, in sections (like the big B2B portals) ---------- */
const sec = (t, body, open = true) => `<details class="card" ${open ? 'open' : ''} style="padding:0"><summary style="cursor:pointer;padding:14px 18px;font-weight:700;font-size:15px">${t}</summary><div style="padding:0 18px 16px">${body}</div></details>`;
const kv = rows => `<div class="grid" style="gap:10px 18px">${rows.filter(r => r[1] !== undefined && r[1] !== null && r[1] !== '').map(([k, v]) => `<div><span class="note">${esc(k)}</span><div><b>${esc(v)}</b></div></div>`).join('')}</div>`;
P.agbooking = { title: 'Booking', render(id) {
  const b = S.bookings.find(x => x.id === id); if (!b) return `<div class="card empty">Booking not found. <a href="#/bookings">Back to my bookings</a></div>`;
  const t = today(), tt = totals(b).sell, rc = received(b), bal = tt - rc, rq = cxReq(b), cx = isCx(b);
  const nights = b.arrival && b.departure ? Math.round((new Date(b.departure) - new Date(b.arrival)) / 864e5) : '';
  const st = rq ? 'Cancellation requested' : (b.status || 'Under process');
  const lines = (b.flat || []).filter(l => l.desc);
  const pays = (b.payments || []).filter(p => num(p.amount));
  const pl = (b.payLinks || [])[0];
  return `<div class="pagehead"><div><h1>${esc(b.no)} <span style="font-size:15px">${tagFor(st)}</span></h1><p class="lead">${esc(b.lead || '')}${b.arrival ? ' · ' + esc(b.arrival) + ' – ' + esc(b.departure || '') : ''}${(b.destinations || []).length ? ' · ' + esc(b.destinations.join(', ')) : ''}</p></div>
    <div class="row" style="gap:6px;flex-wrap:wrap"><a class="btn" href="#/bookings">← My bookings</a>${!cx && !rq && b.status !== 'Cancellation requested' && (b.departure || b.arrival || '') >= t ? `<button class="btn d" data-act="abkCx" data-id="${esc(b.id)}">✕ Request cancellation</button>` : ''}</div></div>
  <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-bottom:12px">
    <div class="card" style="margin:0"><span class="note">Booking status</span><div style="font-size:18px;font-weight:700">${esc(st)}</div></div>
    <div class="card" style="margin:0"><span class="note">Total</span><div style="font-size:18px;font-weight:700">${esc(fmt(tt, b.currency))}</div></div>
    <div class="card" style="margin:0"><span class="note">Paid</span><div style="font-size:18px;font-weight:700">${esc(fmt(rc, b.currency))}</div></div>
    <div class="card" style="margin:0"><span class="note">Balance</span><div style="font-size:18px;font-weight:700;color:${bal > .5 ? '#B42318' : '#1E7F4F'}">${bal > .5 ? esc(fmt(bal, b.currency)) : 'Paid'}</div>${bal > .5 && pl ? `<a class="btn s p" style="margin-top:6px" target="_blank" rel="noopener" href="${esc(pl.url)}">Pay online</a>` : ''}</div></div>
  ${sec('Booking information', kv([['Booking no.', b.no], ['Your reference', b.agentRef], ['Booked on', (b.createdAt || '').slice(0, 10)], ['Travel dates', b.arrival ? b.arrival + ' – ' + (b.departure || '') : ''], ['Nights', nights], ['Guests', `${num(b.adults)} adult${num(b.adults) === 1 ? '' : 's'}${num(b.children) ? ', ' + num(b.children) + ' child' + (num(b.children) === 1 ? '' : 'ren') : ''}`], ['Destination', (b.destinations || []).join(', ')], ['Arrival flight', b.flightIn], ['Departure flight', b.flightOut]]))}
  ${sec('Hotels & services', ((b.hotelNames || []).length ? `<h3 style="margin:4px 0 8px;font-size:14px">Hotels</h3>${table(['Hotel', 'Room', 'Meal', 'Check-in', 'Check-out'], b.hotelNames.map(h => `<tr><td><b>${esc(h.name)}</b></td><td>${esc([h.category, h.view].filter(Boolean).join(' · '))}</td><td>${esc(h.meal)}</td><td>${esc(h.checkIn)}</td><td>${esc(h.checkOut)}</td></tr>`))}` : '') +
    (lines.length ? `<h3 style="margin:14px 0 8px;font-size:14px">All services</h3>${table(['Date', 'Service', 'Status'], lines.map(l => `<tr><td>${esc(l.date || '')}</td><td>${esc(l.desc)}</td><td>${l.conf ? '<span class="tag ok">Confirmed</span>' : '<span class="tag">Pending</span>'}</td></tr>`))}` : '') || '<p class="note">No services listed yet.</p>')}
  ${sec('Guests', kv([['Lead guest', b.lead], ['Nationality', b.nationality]]) + (b.rooming ? `<div style="margin-top:10px"><span class="note">Rooming list</span><div style="white-space:pre-line">${esc(b.rooming)}</div></div>` : ''), false)}
  ${sec('Payments & transactions', pays.length ? table(['Date', 'Amount '], pays.map(p => `<tr><td>${esc(p.date)}</td><td class="num">${esc(fmt(p.amount, b.currency))}</td></tr>`)) : '<p class="note">No payments received yet.</p>', false)}
  ${sec('Invoices & vouchers', `<div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn" data-act="agentDoc" data-k="proforma" data-id="${esc(b.id)}">Invoice${b.invoiceNo ? ' ' + esc(b.invoiceNo) : ''}</button><button class="btn" data-act="agentDoc" data-k="confirm" data-id="${esc(b.id)}">Confirmation voucher</button><button class="btn" data-act="agentDoc" data-k="itinPlain" data-id="${esc(b.id)}">Itinerary</button></div>`)}
  ${sec('Cancellation policy', b.cancel ? `<p><b>Cancelled</b>${b.cancel.outcome ? ' – ' + esc(b.cancel.outcome) : ''}${b.cancel.amount ? ', ' + esc(fmt(b.cancel.amount, b.currency)) : ''}</p>` : rq ? `<p><b>Cancellation requested</b> on ${esc((rq.createdAt || '').slice(0, 10))}. Our team will reply with any charges.</p>` : (b.terms ? `<div style="white-space:pre-line">${esc(b.terms)}</div>` : '<p class="note">As per the hotel and supplier policies. Ask us before cancelling.</p>'), false)}
  ${b.inclusions || b.exclusions ? sec('Included / not included', `${b.inclusions ? `<b>Included</b><div style="white-space:pre-line;margin-bottom:10px">${esc(b.inclusions)}</div>` : ''}${b.exclusions ? `<b>Not included</b><div style="white-space:pre-line">${esc(b.exclusions)}</div>` : ''}`, false) : ''}`;
} };

/* ---------- my cancellation requests ---------- */
P.cxreqs = { title: 'Cancellation requests', render() {
  const r = (S.requests || []).filter(q => q.kind === 'cancel').sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  return `<div class="pagehead"><div><h1>Cancellation requests</h1><p class="lead">Every cancellation you asked for, and our reply.</p></div><button class="btn" data-act="cxXls">Download Excel</button></div>
  <div class="card">${table(['Requested', 'Booking', 'Guest', 'Travel dates', 'Reason', 'Status', 'Our reply'], r.map(q => `<tr><td>${esc((q.createdAt || '').slice(0, 10))}</td><td>${q.booking ? `<a href="#/agbooking/${esc(q.booking)}"><b>${esc(q.bookingNo || '')}</b></a>` : esc(q.bookingNo || '')}</td><td>${esc(q.lead || '')}</td><td>${esc(q.arrival || '')} – ${esc(q.departure || '')}</td><td class="note">${esc(String(q.notes || '').replace(/^.*Reason: /s, ''))}</td><td>${tagFor(q.status || '')}</td><td class="note">${esc(q.reply || '')}</td></tr>`), 'No cancellation requests.')}</div>`;
} };

/* ---------- credit statement ---------- */
P.credit = { title: 'Credit statement', render() {
  const a = S.myAgent || {}; const t = today();
  const live = S.bookings.filter(b => !isCx(b)); const cur = a.currency || live[0]?.currency || 'USD';
  const used = live.reduce((s, b) => s + Math.max(0, balOf(b)), 0), paid = live.reduce((s, b) => s + received(b), 0), billed = live.reduce((s, b) => s + totals(b).sell, 0);
  const lim = num(a.creditLimit), wallet = num(a.wallet), over = live.filter(b => balOf(b) > .5 && b.dueDate && b.dueDate < t);
  const box = (k, v, c = '') => `<div class="card" style="margin:0"><span class="note">${k}</span><div style="font-size:20px;font-weight:700;${c}">${v}</div></div>`;
  return `<div class="pagehead"><div><h1>Credit statement</h1><p class="lead">Your credit with us at a glance. Amounts in ${esc(cur)}.</p></div><a class="btn" href="#/statement">Full statement of account →</a></div>
  <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin-bottom:12px">
    ${box('Credit limit', lim ? esc(fmt(lim, cur)) : 'Not set')}${box('Used (unpaid invoices)', esc(fmt(used, cur)), used > lim && lim ? 'color:#B42318' : '')}${box('Available credit', lim ? esc(fmt(lim - used, cur)) : '–', lim && lim - used < 0 ? 'color:#B42318' : 'color:#1E7F4F')}${box('Wallet / deposit', esc(fmt(wallet, cur)))}${box('Total billed', esc(fmt(billed, cur)))}${box('Total paid', esc(fmt(paid, cur)))}</div>
  <div class="card"><h2>Open invoices ${over.length ? `<span class="tag" style="background:#FDECEC;color:#B42318">${over.length} overdue</span>` : ''}</h2>${table(['Invoice', 'Booking', 'Guest', 'Due', 'Total ', 'Paid ', 'Balance '], live.filter(b => balOf(b) > .5).sort((x, y) => (x.dueDate || '9').localeCompare(y.dueDate || '9')).map(b => `<tr><td>${esc(b.invoiceNo || '')}</td><td><a href="#/agbooking/${esc(b.id)}">${esc(b.no)}</a></td><td>${esc(b.lead)}</td><td style="${b.dueDate && b.dueDate < t ? 'color:#B42318;font-weight:700' : ''}">${esc(b.dueDate || '')}</td><td class="num">${esc(fmt(totals(b).sell, b.currency))}</td><td class="num">${esc(fmt(received(b), b.currency))}</td><td class="num"><b>${esc(fmt(balOf(b), b.currency))}</b></td></tr>`), 'Nothing open – all paid.')}
  <p class="note" style="margin-top:10px">Need a higher credit limit or a top-up? Contact your account manager.</p></div>`;
} };
AGENTBK_A.cxXls = () => { const r = (S.requests || []).filter(q => q.kind === 'cancel'); download(`cancellation-requests-${today()}.csv`, '\ufeff' + csv([['Requested', 'Booking', 'Guest', 'Arrival', 'Departure', 'Reason', 'Status', 'Reply'], ...r.map(q => [(q.createdAt || '').slice(0, 10), q.bookingNo, q.lead, q.arrival, q.departure, String(q.notes || '').replace(/^.*Reason: /s, ''), q.status, q.reply || ''])])); };
