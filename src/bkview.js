// Booking page extras:
// 1. When another company handles the booking (e.g. Le Ceylan LLC sells, Curative operates), the selling company sees the
//    supplier side read-only: no hotel vouchers, chauffeur log, airport sign or supplier emails. It still sends the invoice
//    and the client voucher, and can add notes for the client on the voucher.
// 2. "Costing summary": one simple screen with cost, selling price and profit, easy to screenshot and approve.
import { S, UI, esc, num, fmt, coById, curCo, totals, flatLines, openModal } from './core.js';
import { EDIT } from './staff.js';
import { asHandler } from './docs.js';
import { COUNTRIES } from './countries.js';
const NATS = String(COUNTRIES).split('|').map(x => x.split(':')[1]).filter(Boolean);

export const handlerOf = b => b.handledBy || (b.opCompany && b.opCompany !== b.company ? b.opCompany : '');
const viewOnly = b => { const h = handlerOf(b); return !!h && curCo() !== h; };

{ const prev = EDIT.booking; if (prev) EDIT.booking = b => {
  let h = prev(b);
  const sumBtn = `<button class="btn" data-act="costSummary">📋 Costing summary</button>`;
  if (viewOnly(b)) {
    const hn = coById(handlerOf(b)).name || 'the operating company';
    // supplier actions out
    h = h.replace(/<button class="btn s" data-act="mailSup"[^>]*>[^<]*<\/button>/g, '')
      .replace(/<button class="btn" data-act="doc" data-id="(hotelv|driverlog|paging)">[^<]*<\/button>/g, '');
    // supplier lines read-only
    h = h.replace(/<input data-path="((?:hotels|transport|activities|misc)\.\d+\.(?:conf|confBy|paid))"([^>]*)>/g, '<input data-path="$1"$2 disabled>');
    const banner = `<div class="card" style="border-left:4px solid var(--indigo)"><h2>Handled by ${esc(hn)}</h2><p class="note" style="margin:0">${esc(hn)} books the hotels, chauffeur and suppliers and sends their vouchers. Here you can see the details, send the invoice and the client voucher, and add notes for the client.</p></div>`;
    const notes = `<div class="card"><h2>Notes for the client <span class="sub">printed on the confirmation voucher</span></h2><textarea data-f="clientNote" rows="3" placeholder="e.g. Your driver will call you one day before arrival">${esc(b.clientNote || '')}</textarea></div>`;
    h = h.replace('<div class="card"><h2>Status and invoice</h2>', banner + notes + '<div class="card"><h2>Status and invoice</h2>');
  } else {
    h = h.replace('<div class="card"><h2>Note on the invoice', `<div class="card"><h2>Notes for the client <span class="sub">printed on the confirmation voucher</span></h2><textarea data-f="clientNote" rows="3" placeholder="e.g. Your driver will call you one day before arrival">${esc(b.clientNote || '')}</textarea></div><div class="card"><h2>Note on the invoice`);
  }
  // nationality on the booking (printed on hotel vouchers)
  const nat = `<label>Nationality<input data-path="nationality" list="natDL" value="${esc(b.nationality || '')}" placeholder="e.g. United Arab Emirates"></label><datalist id="natDL">${NATS.map(n => `<option value="${esc(n)}">`).join('')}</datalist>`;
  h = h.replace(/(<div class="namegrp"><span class="nlab">Lead guest)/, nat + '$1');
  h = h.replace('<button class="btn p" data-act="saveBooking">Save</button>', '<button class="btn p" data-act="saveBooking">Save</button>' + sumBtn);
  h = h.replace(/(<\/h1><p class="lead">)/, ` <button class="btn s" data-act="costSummary" style="vertical-align:middle;margin-left:8px">📋 Costing summary</button>$1`);
  return h;
}; }

function summaryHtml(b0) {
  const b = asHandler(b0); const t = totals(b), cur = b.currency || 'USD', ls = flatLines(b);
  const pax = num(b.adults) + num(b.children) || 1, profit = t.sell - t.net, pct = t.sell ? profit / t.sell * 100 : 0;
  const sec = { hotels: 'Hotels', transport: 'Transport & tours', activities: 'Activities', misc: 'Other' };
  const groups = Object.entries(sec).map(([k, l]) => { const g = ls.filter(x => x.sec === k); return g.length ? [l, g.reduce((s, x) => s + (isNaN(x.net) ? 0 : x.net), 0), g] : null; }).filter(Boolean);
  const row = (a, b2, bold) => `<tr><td style="padding:5px 8px;border-bottom:1px solid #E5E7EB;${bold ? 'font-weight:700' : ''}">${a}</td><td style="padding:5px 8px;border-bottom:1px solid #E5E7EB;text-align:right;white-space:nowrap;${bold ? 'font-weight:700' : ''}">${b2}</td></tr>`;
  return `<div style="font-size:14px;max-width:560px">
  <div style="font-size:18px;font-weight:700">${esc(b.no || '')} · ${esc(b.lead || '')}</div>
  <div class="note" style="margin-bottom:10px">${esc(coById(b.company).name || '')}${handlerOf(b0) && b.company !== handlerOf(b0) ? ' · handled by ' + esc(coById(handlerOf(b0)).name || '') : ''} · ${esc(b.arrival || '')} → ${esc(b.departure || '')} · ${pax} pax · ${esc((b.destinations || []).join(', ') || b.destination || '')}</div>
  <table style="width:100%;border-collapse:collapse">
  ${groups.map(([l, v, g]) => row(`<b>${esc(l)}</b><div class="note">${g.map(x => esc(x.desc)).join('<br>')}</div>`, esc(fmt(v, cur)))).join('')}
  ${row('Total cost', esc(fmt(t.net, cur)), 1)}
  ${row('Selling price', esc(fmt(t.sell, cur)), 1)}
  ${row('Profit', `<span style="color:${profit >= 0 ? '#15803D' : '#B91C1C'}">${esc(fmt(profit, cur))} (${pct.toFixed(1)}%)</span>`, 1)}
  ${row('Selling per person', esc(fmt(t.sell / pax, cur)))}
  ${row('Profit per person', esc(fmt(profit / pax, cur)))}
  </table></div>`;
}

export const BV_A = {
  costSummary() { const b = UI.edit?.rec; if (!b) return; openModal('Costing summary', summaryHtml(b)); },
};
