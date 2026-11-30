import { photoTag, hydratePhotos, dayDate, prettyDate, programText } from './core.js';
import { rateTo } from './core.js';
import { S, esc, num, fmt, today, addDays, coById, supName, agentName, totals, flatLines, received, inCo, curCo, cfg, openModal, toast, ROOM_TYPES, nightsBetween } from './core.js';
import { routeSvg, driveTime } from './geo.js';
import { mediaFor } from './media.js';

/* ---------- brand per company (Le Ceylan blue / Curative green), from the formats Jasem sent ---------- */
const ABS = p => { try { return new URL(p, location.href).href; } catch (e) { return p; } };
const isCv = co => /curative/i.test((co.group || '') + ' ' + (co.name || ''));
export function brand(co) {
  const cv = isCv(co);
  return { cv, color: co.color || (cv ? '#4F7942' : '#3F7BAB'), soft: cv ? '#EEF3EA' : '#EDF3F8', logo: co.logo || ABS(cv ? 'brand/cv-logo.png' : 'brand/lc-logo.png'),
    stamp: co.stamp || (cv ? '' : ABS('brand/lc-stamp.png')), footer: cv ? '' : ABS('brand/lc-footer.png'), emergency: co.emergency || co.phone || '' };
}
const F = 'font-family:Poppins,Arial,Helvetica,sans-serif;color:#2B3B52;font-size:12px;line-height:1.45';
const lines = v => String(v || '').split(/\n+/).map(x => x.replace(/^[-•✓✔✗✘x*]\s*/, '').trim()).filter(Boolean);
const dmy = d => d ? d.split('-').reverse().join('/') : '';
const longDate = d => d ? new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric', timeZone: 'UTC' }) : '';
const short = d => d ? new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { day: '2-digit', month: 'short', timeZone: 'UTC' }) : '';
const money = (v, c) => num(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const agentOf = r => S.agents.find(x => x.id === r.agent) || (S.myAgent?.id === r.agent ? S.myAgent : {}) || {};
const paxTxt = r => `${num(r.adults)} adult${num(r.adults) === 1 ? '' : 's'}${num(r.children) ? ', ' + num(r.children) + ' child' + (num(r.children) === 1 ? '' : 'ren') : ''}`;
const guestNames = r => { const l = lines(r.rooming); return l.length ? l.join(' & ') : (r.lead || ''); };

/* company block on the left, logo on the right (QuickBooks-style, as on the Le Ceylan LLC tax invoice) */
function letterhead(co) { const b = brand(co);
  return `<table style="width:100%;border-collapse:collapse;margin-bottom:18px"><tr><td style="vertical-align:top;font-size:11.5px;color:#444"><div style="font-weight:700;font-size:14px;color:#222">${esc(co.name)}</div>${lines(co.address).map(x => `<div>${esc(x)}</div>`).join('')}${co.phone ? `<div>${esc(co.phone)}</div>` : ''}${co.email ? `<div>${esc(co.email)}</div>` : ''}${co.web ? `<div>${esc(co.web)}</div>` : ''}${co.trn ? `<div>TRN ${esc(co.trn)}</div>` : ''}</td><td style="text-align:right;vertical-align:top"><img src="${esc(b.logo)}" alt="" style="max-height:${b.cv ? 64 : 74}px;max-width:220px"></td></tr></table>`; }
function bankBox(co) { return co.bank ? `<div style="margin-top:26px;background:#F1F2F4;border-radius:4px;padding:12px 16px;font-size:11px;color:#333;white-space:pre-line">${esc(co.bank)}</div>` : ''; }
function stampBox(co, label = 'Authorised by') { const b = brand(co); return `<div style="margin-top:30px;display:flex;align-items:flex-end;gap:16px">${b.stamp ? `<img src="${esc(b.stamp)}" alt="" style="width:120px;opacity:.9">` : '<div style="width:160px;border-bottom:1px solid #999;height:60px"></div>'}<div style="font-size:11px;color:#555">${esc(label)} ${esc(co.name)}<br>Date: ${esc(longDate(today()))}</div></div>`; }
function footerLine(co) { const b = brand(co);
  return b.footer && !co.footerText ? `<div style="margin-top:28px"><img src="${esc(b.footer)}" alt="" style="width:100%;display:block;border-radius:3px"></div>`
    : `<div style="margin-top:28px;background:${b.color};color:#fff;text-align:center;font-size:10.5px;padding:8px;border-radius:3px">${esc(co.footerText || [co.name, (co.address || '').split('\n').pop(), co.phone, co.email, co.web].filter(Boolean).join(' | '))}</div>`; }
const metaTbl = rows => `<table style="border-collapse:collapse;margin-left:auto;font-size:11.5px">${rows.filter(([, v]) => v).map(([k, v]) => `<tr><td style="padding:2px 14px 2px 0;color:#777;text-transform:uppercase;font-size:10.5px">${esc(k)}</td><td style="padding:2px 0"><b>${esc(v)}</b></td></tr>`).join('')}</table>`;
const TH = c => `padding:7px 8px;background:${c};color:#fff;text-align:left;font-size:10.5px;font-weight:600;letter-spacing:.03em`;
const TD = 'padding:7px 8px;border-bottom:1px solid #E3E6EA;vertical-align:top';

/* ---------- invoices, credit notes, receipts (QuickBooks layout) ---------- */
function invoiceRows(r) {
  const t = totals(r), dest = (r.destinations || []).join(' & ') || r.destination || '';
  if (r.invoiceLines === 'services') return flatLines(r).map(l => ({ date: l.date, item: l.type, desc: l.desc, qty: 1, rate: l.sell, amt: l.sell }));
  if ((r.invoiceItems || []).length) return r.invoiceItems.map(x => ({ date: x.date || r.invoiceDate, item: x.item || '', desc: x.desc || '', qty: num(x.qty) || 1, rate: num(x.rate), amt: (num(x.qty) || 1) * num(x.rate) }));
  const n = nightsBetween(r.arrival, r.departure);
  return [{ date: r.arrival || r.invoiceDate, item: 'Tour package', desc: `${dest}${n ? ` ${n + 1} days / ${n} nights` : ''}${r.arrival ? ` · ${short(r.arrival)} – ${short(r.departure)}` : ''}\n${r.lead || ''} · ${paxTxt(r)}${r.agentRef ? `\nYour ref: ${r.agentRef}` : ''}`, qty: 1, rate: t.sell, amt: t.sell }];
}
function invoiceDoc(r, kind) {
  const co = coById(r.company), b = brand(co), a = agentOf(r), qc = r.currency, tax = kind === 'tax';
  const rows = invoiceRows(r), total = rows.reduce((s, x) => s + x.amt, 0), vat = tax ? num(co.vat) : 0, net = vat ? total / (1 + vat / 100) : total;
  const paid = received(r), cn = credited(r), bal = total - paid - cn;
  const title = tax ? 'Tax Invoice' : 'Proforma Invoice';
  return letterhead(co) + `<div style="font-size:20px;color:${b.color};margin:0 0 14px">${title}</div>
  <table style="width:100%;border-collapse:collapse;margin-bottom:16px"><tr><td style="vertical-align:top;width:55%"><div style="font-size:10.5px;color:#777;text-transform:uppercase">Bill to</div><div style="font-weight:600">${esc(a.name || '')}</div>${lines(a.address).map(x => `<div>${esc(x)}</div>`).join('')}${a.trn ? `<div>TRN ${esc(a.trn)}</div>` : ''}</td><td style="vertical-align:top">${metaTbl([['Invoice', r.invoiceNo], ['Date', dmy(r.invoiceDate || today())], ['Due date', dmy(r.dueDate || r.invoiceDate || today())], ['Tour no.', r.no]])}</td></tr></table>
  <table style="width:100%;border-collapse:collapse"><tr><th style="${TH(b.color)}">DATE</th><th style="${TH(b.color)}">SERVICE</th><th style="${TH(b.color)}">DESCRIPTION</th><th style="${TH(b.color)};text-align:right">QTY</th><th style="${TH(b.color)};text-align:right">RATE</th><th style="${TH(b.color)};text-align:right">AMOUNT</th></tr>
  ${rows.map(x => `<tr><td style="${TD};white-space:nowrap">${esc(dmy(x.date))}</td><td style="${TD}">${esc(x.item)}</td><td style="${TD};white-space:pre-line">${esc(x.desc)}</td><td style="${TD};text-align:right">${x.qty}</td><td style="${TD};text-align:right">${money(x.rate)}</td><td style="${TD};text-align:right">${money(x.amt)}</td></tr>`).join('')}</table>
  <table style="margin:12px 0 0 auto;border-collapse:collapse;min-width:300px;font-size:12px">
  <tr><td style="padding:4px 12px;color:#666">SUBTOTAL</td><td style="padding:4px 0;text-align:right">${money(net)}</td></tr>
  <tr><td style="padding:4px 12px;color:#666">VAT TOTAL</td><td style="padding:4px 0;text-align:right">${money(total - net)}</td></tr>
  <tr><td style="padding:4px 12px;color:#666">TOTAL</td><td style="padding:4px 0;text-align:right">${money(total)}</td></tr>
  ${paid ? `<tr><td style="padding:4px 12px;color:#666">PAYMENTS RECEIVED</td><td style="padding:4px 0;text-align:right">−${money(paid)}</td></tr>` : ''}${cn ? `<tr><td style="padding:4px 12px;color:#666">CREDIT NOTES</td><td style="padding:4px 0;text-align:right">−${money(cn)}</td></tr>` : ''}
  <tr><td style="padding:8px 12px;border-top:2px solid #333;font-weight:600">BALANCE DUE</td><td style="padding:8px 0;border-top:2px solid #333;text-align:right;font-weight:700;font-size:15px">${esc(qc)} ${money(bal)}</td></tr></table>
  ${tax || vat ? `<div style="margin-top:18px;font-size:10.5px;color:#666;text-transform:uppercase">VAT summary</div><table style="width:100%;border-collapse:collapse;font-size:11.5px"><tr><td style="${TD}"></td><td style="${TD};text-align:right;color:#666">RATE</td><td style="${TD};text-align:right;color:#666">${esc(qc)} VAT</td><td style="${TD};text-align:right;color:#666">${esc(qc)} NET</td></tr><tr><td style="${TD}"></td><td style="${TD};text-align:right">VAT @ ${vat}%</td><td style="${TD};text-align:right">${money(total - net)}</td><td style="${TD};text-align:right">${money(net)}</td></tr></table>` : ''}
  ${bankBox(co)}`;
}
export const credited = r => (r.credits || []).reduce((s, c) => s + num(c.amount), 0);
export function creditNoteDoc(r, i) {
  const c = (r.credits || [])[i]; if (!c) return null; const co = coById(r.company), b = brand(co), a = agentOf(r);
  const no = c.no || `CN-${r.invoiceNo || r.no}-${i + 1}`;
  const h = letterhead(co) + `<div style="font-size:20px;color:${b.color};margin:0 0 14px">Credit Note</div>
  <table style="width:100%;border-collapse:collapse;margin-bottom:16px"><tr><td style="vertical-align:top;width:55%"><div style="font-size:10.5px;color:#777;text-transform:uppercase">Credit to</div><div style="font-weight:600">${esc(a.name || '')}</div>${lines(a.address).map(x => `<div>${esc(x)}</div>`).join('')}${a.trn ? `<div>TRN ${esc(a.trn)}</div>` : ''}</td><td style="vertical-align:top">${metaTbl([['Credit note', no], ['Date', dmy(c.date || today())], ['Against invoice', r.invoiceNo], ['Tour no.', r.no]])}</td></tr></table>
  <table style="width:100%;border-collapse:collapse"><tr><th style="${TH(b.color)}">DATE</th><th style="${TH(b.color)}">DESCRIPTION</th><th style="${TH(b.color)};text-align:right">AMOUNT</th></tr>
  <tr><td style="${TD}">${esc(dmy(c.date || today()))}</td><td style="${TD};white-space:pre-line">${esc(c.reason || 'Credit against invoice ' + (r.invoiceNo || ''))}\n${esc(r.lead || '')}</td><td style="${TD};text-align:right">${money(c.amount)}</td></tr></table>
  <table style="margin:12px 0 0 auto;border-collapse:collapse;min-width:300px"><tr><td style="padding:8px 12px;border-top:2px solid #333;font-weight:600">TOTAL CREDIT</td><td style="padding:8px 0;border-top:2px solid #333;text-align:right;font-weight:700;font-size:15px">${esc(r.currency)} ${money(c.amount)}</td></tr></table>
  <p style="margin-top:14px;color:#555">${esc(c.refund ? 'This amount will be refunded to you by ' + c.refund + '.' : 'This credit can be used against your next invoice or refunded on request.')}</p>` + stampBox(co);
  return { title: 'Credit note', fn: no, html: wrap(h) };
}
export function receiptDoc(r, i) {
  const p = (r.payments || [])[i]; if (!p) return null; const co = coById(r.company), b = brand(co), a = agentOf(r);
  const no = p.receiptNo || `RC-${r.invoiceNo || r.no}-${i + 1}`;
  const total = totals(r).sell, before = (r.payments || []).slice(0, i + 1).reduce((s, x) => s + num(x.amount), 0);
  const h = letterhead(co) + `<div style="font-size:20px;color:${b.color};margin:0 0 14px">Payment Receipt</div>
  <table style="width:100%;border-collapse:collapse;margin-bottom:16px"><tr><td style="vertical-align:top;width:55%"><div style="font-size:10.5px;color:#777;text-transform:uppercase">Received from</div><div style="font-weight:600">${esc(a.name || '')}</div>${lines(a.address).map(x => `<div>${esc(x)}</div>`).join('')}</td><td style="vertical-align:top">${metaTbl([['Receipt', no], ['Date', dmy(p.date || today())], ['Invoice', r.invoiceNo], ['Tour no.', r.no]])}</td></tr></table>
  <div style="background:${b.soft};border-left:4px solid ${b.color};padding:14px 18px;border-radius:4px;display:flex;justify-content:space-between;align-items:center"><div><div style="font-size:10.5px;color:#666;text-transform:uppercase">Amount received</div><div style="font-size:22px;font-weight:700;color:${b.color}">${esc(r.currency)} ${money(p.amount)}</div></div><div style="text-align:right;font-size:11.5px">${esc(p.method || '')}${p.ref ? `<br>Ref. ${esc(p.ref)}` : ''}</div></div>
  <table style="width:100%;border-collapse:collapse;margin-top:16px"><tr><th style="${TH(b.color)}">FOR</th><th style="${TH(b.color)};text-align:right">INVOICE TOTAL</th><th style="${TH(b.color)};text-align:right">PAID TO DATE</th><th style="${TH(b.color)};text-align:right">BALANCE</th></tr>
  <tr><td style="${TD}">${esc(r.invoiceNo || r.no || '')} · ${esc(r.lead || '')}</td><td style="${TD};text-align:right">${money(total)}</td><td style="${TD};text-align:right">${money(before)}</td><td style="${TD};text-align:right"><b>${money(total - before - credited(r))}</b></td></tr></table>` + stampBox(co, 'Received by');
  return { title: 'Payment receipt', fn: no, html: wrap(h) };
}

/* ---------- vouchers (Le Ceylan blue confirmation voucher / Curative green booking voucher) ---------- */
function voucherShell(co, title, body) { const b = brand(co);
  return `<div style="text-align:center;margin-bottom:8px"><img src="${esc(b.logo)}" alt="" style="max-height:${b.cv ? 60 : 70}px"></div>${b.cv ? `<div style="text-align:center;font-size:10.5px;color:#555;margin-bottom:8px">${esc([co.name, ...(lines(co.address))].map(x => x.replace(/[,\s]+$/, '')).join(' · '))}</div>` : ''}
  <div style="background:${b.color};color:#fff;text-align:center;font-weight:600;letter-spacing:.06em;padding:6px;font-size:12px">${esc(title.toUpperCase())}</div>${body}
  <table style="width:100%;border-collapse:collapse;margin-top:12px;border:1px solid ${b.color}"><tr><td style="padding:7px 10px;font-weight:600;width:170px">Emergency numbers:</td><td style="padding:7px 10px">${esc(b.emergency)}</td></tr></table>${footerLine(co)}`; }
const grid4 = rows => `<table style="width:100%;border-collapse:collapse;font-size:11.5px">${rows.map(([k1, v1, k2, v2]) => `<tr><td style="padding:5px 8px;border-bottom:1px solid #E3E6EA;font-weight:600;width:16%">${esc(k1)}</td><td style="padding:5px 8px;border-bottom:1px solid #E3E6EA;width:40%">${esc(v1 || '')}</td><td style="padding:5px 8px;border-bottom:1px solid #E3E6EA;font-weight:600;width:16%">${esc(k2 || '')}</td><td style="padding:5px 8px;border-bottom:1px solid #E3E6EA">${esc(v2 || '')}</td></tr>`).join('')}</table>`;
const subBar = (b, t) => `<div style="background:${b.color};color:#fff;text-align:center;font-weight:600;letter-spacing:.05em;padding:5px;font-size:11px;margin-top:14px">${esc(t.toUpperCase())}</div>`;
const NOTES_HOTEL = ['The hotel may charge additional mandatory fees payable by the guest directly at the property (e.g. city tax).', 'The hotel may ask for a credit card or cash deposit at check-in as a guarantee for extra services (mini-bar, pay-TV, etc.).', 'Please notify the hotel in advance if you expect to check in after 6 pm.', 'Any amendment to the reservation is treated as a cancellation and new booking, subject to hotel approval.'];
function hotelVoucher(r) {
  const co = coById(r.opCompany || r.company), b = brand(co), hs = r.hotelsIncluded === false ? [] : (r.hotels || []);
  if (!hs.length) return '<p>No hotels in this booking.</p>';
  return hs.map((ho, i) => { const s = S.suppliers.find(x => x.id === ho.supplierId) || {}; const n = nightsBetween(ho.checkIn, ho.checkOut);
    const rooms = []; ROOM_TYPES.forEach(([k, l, p]) => { for (let j = 0; j < num(ho.rooms?.[k]?.n); j++) rooms.push({ k, l, p, rate: num(ho.rooms[k].rate ?? ho.rooms[k].cost) }); });
    const nRooms = rooms.filter(x => !['EXB', 'CWB', 'CNB'].includes(x.k)).length;
    const body = grid4([['Guest names', guestNames(r), 'Date', dmy(today())], ['Booking no.', ho.conf || r.no, 'Our ref.', (r.no || '') + '-H' + (i + 1)], ['Hotel', ho.name || s.name, 'Destination', [s.city || ho.city, s.destination || r.destination].filter(Boolean).join(', ')], ['Address', s.address, 'Hotel tel', s.phone],
      ['Check in', `${longDate(ho.checkIn)} – from ${s.checkIn || '14:00'}`, 'Check out', `${longDate(ho.checkOut)} – until ${s.checkOut || '12:00'}`], ['Nights', String(n), 'No. of rooms', `${nRooms || rooms.length} (${paxTxt(r)})`], ['Nationality', r.nationality, 'Meal plan', ho.meal]])
      + subBar(b, 'Room details') + `<table style="width:100%;border-collapse:collapse;font-size:11.5px"><tr><th style="${TD};text-align:left">#</th><th style="${TD};text-align:left">Booking no.</th><th style="${TD};text-align:left">Room type</th><th style="${TD};text-align:left">Occupancy</th><th style="${TD};text-align:left">Meal</th>${b.cv ? `<th style="${TD};text-align:right">Rate</th>` : ''}</tr>${rooms.map((x, j) => `<tr><td style="${TD}">${j + 1}</td><td style="${TD}">${esc(ho.conf || '')}</td><td style="${TD}">${esc(ho.category || '')}</td><td style="${TD}">${esc(x.l)}</td><td style="${TD}">${esc(ho.meal || '')}</td>${b.cv ? `<td style="${TD};text-align:right">${x.rate ? esc(fmt(x.rate, ho.currency || 'USD')) : ''}</td>` : ''}</tr>`).join('')}</table>`
      + (r.notes || ho.notes ? subBar(b, 'Special requests') + `<div style="padding:8px;white-space:pre-line">${esc([ho.notes, r.notes].filter(Boolean).join('\n'))}</div>` : '')
      + subBar(b, 'Important notes') + `<ul style="margin:6px 0 0 18px;padding:0;font-size:11px">${[...NOTES_HOTEL, `All charges as per contract are billed to ${co.name}. Extras are paid directly by the guest.`, `In case of any issues during check-in or check-out, please contact ${co.name}.`].map(x => `<li style="margin:2px 0">${esc(x)}</li>`).join('')}</ul>`;
    return `<div style="${i ? 'page-break-before:always;' : ''}">${voucherShell(co, b.cv ? 'Hotel booking voucher' : 'Hotel confirmation voucher', body)}</div>`; }).join('');
}
function confirmVoucher(r) {
  const co = coById(r.company), b = brand(co), a = agentOf(r);
  const body = grid4([['Agent', a.name, 'Date', dmy(today())], ['Tour no.', r.no, 'Agent ref.', r.agentRef], ['Guest names', guestNames(r), 'Pax', paxTxt(r)], ['Arrival', `${longDate(r.arrival)}${r.flightIn ? ' · ' + r.flightIn : ''}`, 'Departure', `${longDate(r.departure)}${r.flightOut ? ' · ' + r.flightOut : ''}`], ['Nationality', r.nationality, 'Status', r.status || 'Confirmed']])
    + subBar(b, 'Services') + `<table style="width:100%;border-collapse:collapse;font-size:11.5px"><tr><th style="${TD};text-align:left">Date</th><th style="${TD};text-align:left">Service</th><th style="${TD};text-align:left">Details</th><th style="${TD};text-align:left">Confirmation</th></tr>${flatLines(r).map(l => `<tr><td style="${TD};white-space:nowrap">${esc(dmy(l.date))}</td><td style="${TD}">${esc(l.type)}</td><td style="${TD}">${esc(l.desc)}</td><td style="${TD}">${esc(l.conf || 'Confirmed')}</td></tr>`).join('')}</table>`
    + ((r.program || []).length ? subBar(b, 'Itinerary') + `<table style="width:100%;border-collapse:collapse;font-size:11.5px">${r.program.map((d, i) => `<tr><td style="${TD};white-space:nowrap;width:90px"><b>Day ${String(i + 1).padStart(2, '0')}</b><br>${esc(short(dayDate(r, i)))}</td><td style="${TD}"><b>${esc(d.title || '')}</b>${d.overnight ? ` · Overnight ${esc(d.overnight)}` : ''}</td></tr>`).join('')}</table>` : '')
    + subBar(b, 'Important notes') + `<ul style="margin:6px 0 0 18px;padding:0;font-size:11px">${['Please carry this voucher and a copy of the passports.', 'Hotel check-in from 14:00 and check-out until 12:00 unless arranged otherwise.', 'Any change to the program must be confirmed with us in advance.'].map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
  return voucherShell(co, 'Booking confirmation voucher', body);
}

/* ---------- itinerary (bilingual-ready, as in the Sri Lanka Escape / Grand Tour PDFs) ---------- */
function itinDoc(r, priced, brochure) {
  const co = coById(r.company), b = brand(co), t = brochure ? null : totals(r), qc = r.currency;
  const pr = r.program || [], dest = (r.destinations || []).join(' & ') || r.destination || '';
  const nights = brochure ? num(r.nights) : (r.arrival && r.departure ? nightsBetween(r.arrival, r.departure) : pr.length ? pr.length - 1 : 0);
  // photos: the ones attached, then the itinerary's hotels, then other hotels in the same places, then the destination cover
  const hotelPics = (brochure ? [] : (r.hotels || [])).flatMap(x => { const sp = S.suppliers.find(y => y.id === x.supplierId); return [...((sp && sp.photos) || []), ...((mediaFor(x.name) || {}).photos || [])].slice(0, 1); });
  const placeNames = [...new Set([...(r.route || []).map(x => x.to), ...pr.map(d => String(d.overnight || '').split(/[,·(]/).pop().trim())].filter(x => x && !/airport/i.test(x)).map(x => x.toLowerCase()))];
  const placePics = placeNames.flatMap(pl => { const names = [...new Set((S.rates || []).filter(x => x.type === 'Hotel' && String(x.city || '').toLowerCase() === pl).map(x => x.supplier))]; for (const n of names) { const m = mediaFor(n); if (m?.photos?.length) return [m.photos[0]]; } return []; });
  const cover = /indonesia|bali/i.test((r.destinations || []).join(' ') + (r.destination || '')) ? 'img/bali.jpg' : /sri lanka/i.test((r.destinations || []).join(' ') + (r.destination || '')) ? 'img/srilanka.jpg' : 'img/hero.jpg';
  const pics = [...(r.photos || []), ...pr.flatMap(d => d.photos || []), ...placePics, ...hotelPics, new URL(cover, location.href).href].filter((x, i, a) => x && a.indexOf(x) === i).slice(0, 3);
  const ar = (en, a) => a ? `<td style="vertical-align:top;text-align:right;direction:rtl;width:48%;font-family:Tajawal,Arial">${a}</td>` : '';
  const hotels = brochure ? [] : (r.hotelNames || (r.hotelsIncluded === false ? [] : r.hotels || []));
  let h = (pics.length ? `<table style="width:100%;border-collapse:collapse;margin-bottom:14px"><tr>${pics.map((p, i) => `<td style="padding:0 ${i < pics.length - 1 ? 4 : 0}px 0 0;width:${i ? 25 : 50}%">${photoTag(p, 'width:100%;height:200px;object-fit:cover;display:block')}</td>`).join('')}</tr></table>` : '')
    + `<table style="width:100%;border-collapse:collapse"><tr><td style="vertical-align:bottom"><div style="font-size:10px;letter-spacing:.2em;color:${b.color};font-weight:600">${nights ? `${nights + 1} DAYS · ${nights} NIGHTS` : ''}</div><div style="font:400 24px Georgia,serif;color:#222">${esc(r.title || dest + ' tour')}</div>${r.subtitle ? `<div style="font-style:italic;color:${b.color}">${esc(r.subtitle)}</div>` : ''}${!brochure && r.arrival ? `<div style="color:#777;font-size:11px">${esc(prettyDate(r.arrival))} – ${esc(prettyDate(r.departure))}</div>` : ''}</td>${priced ? `<td style="text-align:center;width:180px"><img src="${esc(b.logo)}" style="max-height:60px"></td>` : ''}${r.titleAr ? `<td style="text-align:right;direction:rtl;vertical-align:bottom;font-family:Tajawal,Arial"><div style="font-size:22px">${esc(r.titleAr)}</div></td>` : ''}</tr></table>`;
  const price = priced ? (t ? t.perPax : num(r.priceFrom)) : 0;
  if (price) h += `<div style="background:${b.color};color:#fff;margin:14px 0;padding:14px 18px;display:flex;justify-content:space-between;align-items:center"><div style="font-size:11px">Package price<br>per person in double room</div><div style="font-size:22px;font-weight:700">${esc(fmt(price, qc))}</div><div style="font-size:11px;text-align:right;direction:rtl">سعر الباقة<br>للشخص في غرفة مزدوجة</div></div>`;
  const sec = (en, a) => `<table style="width:100%;border-collapse:collapse;margin-top:18px;border-bottom:1px solid ${b.color}"><tr><td style="font:400 17px Georgia,serif;color:${b.color};padding-bottom:4px">${en}</td><td style="text-align:right;direction:rtl;font-size:16px;color:${b.color}">${a}</td></tr></table>`;
  // route: from the costing days (from → to with km), else the overnight places of the programme
  const rt = Array.isArray(r.route) && r.route.length ? r.route : null; const ctry = (r.destinations || [])[0] || r.destination || '';
  const places = rt ? [rt[0].from, ...rt.map(x => x.to)] : [/indonesia|bali/i.test(ctry) ? 'Airport' : 'Airport', ...pr.map(d => String(d.overnight || '').split(/[,·(]/).pop().trim()).filter(Boolean), 'Airport'];
  const drive = i => { const x = rt?.[i]; if (!x || !x.from || !x.to || x.from === x.to) return ''; const t = driveTime(x.from, x.to, x.km); return t ? `<div style="color:#5B6B7B;font-size:11px;margin:1px 0 3px">🚗 ${esc(x.from)} → ${esc(x.to)} · ${esc(t)}</div>` : ''; };
  const map = routeSvg(places, ctry, b.color, 560, 340);
  // entrance fees: included ones are part of the price; the others are shown with their price per person
  const ppx = a => { const v = num(a.price); if (!v) return ''; const rt = rateTo(a.cur || 'LKR', r); return isNaN(rt) ? fmt(v, a.cur || 'LKR') : fmt(Math.ceil(v * rt), qc || 'AED'); };
  const acts = (rt || []).flatMap((x, i) => (x.acts || []).filter(a => a.name).map(a => ({ ...a, day: i })));
  const actsIn = acts.filter(a => (a.fee || 'yes') !== 'no'), actsOut = acts.filter(a => a.fee === 'no');
  const visits = i => { const l = acts.filter(a => a.day === i); return l.length ? `<div style="font-size:11px;margin:3px 0 2px">${l.map(a => `<span style="display:inline-block;margin:0 10px 2px 0">• ${esc(a.name)} <span style="color:${a.fee === 'no' ? '#B3261E' : '#2E7D32'}">(${a.fee === 'no' ? `entrance not included${ppx(a) ? ': ' + esc(ppx(a)) + ' per person' : ''}` : 'entrance included'})</span></span>`).join('')}</div>` : ''; };
  if (map) h += sec('Your route', 'مسار الرحلة') + `<div style="padding-top:10px;page-break-inside:avoid">${map}</div>`;
  if (pr.length) h += sec('Itinerary', 'البرنامج') + pr.map((d, i) => `<table style="width:100%;border-collapse:collapse;border-bottom:1px solid #E6E9EE;page-break-inside:avoid"><tr><td style="vertical-align:top;padding:10px 0;${d.descriptionAr ? 'width:50%' : ''}"><div style="font-size:10px;font-weight:700;color:${b.color};letter-spacing:.06em">DAY ${String(i + 1).padStart(2, '0')}${!brochure && dayDate(r, i) ? ' · ' + esc(short(dayDate(r, i))) : ''}</div><div style="font-weight:600;margin:2px 0">${esc(d.title || '')}</div>${drive(i)}${visits(i)}<div style="white-space:pre-line;color:#444">${esc(d.description || '')}</div>${d.overnight ? `<div style="color:${b.color};font-size:11px;margin-top:3px">Overnight ${esc(d.overnight)}${d.meals ? ' · ' + esc(d.meals) : ''}</div>` : ''}</td>${ar('', d.descriptionAr ? `<div style="font-weight:600">${esc(d.titleAr || '')}</div><div>${esc(d.descriptionAr)}</div>` : '')}</tr></table>`).join('');
  else if (r.days || r.itinerary) h += sec('Itinerary', 'البرنامج') + `<div style="white-space:pre-line;padding-top:8px">${esc(brochure ? r.days : r.itinerary)}</div>`;
  if (hotels.length) h += sec('Hotels', 'الفنادق') + hotels.map(x => `<div style="padding:8px 0;border-bottom:1px solid #E6E9EE"><div style="font-size:10px;font-weight:700;color:${b.color}">${x.checkIn ? esc(short(x.checkIn)) + ' – ' + esc(short(x.checkOut)) + ' · ' + nightsBetween(x.checkIn, x.checkOut) + ' nights' : ''}</div><b>${esc(x.name)}</b> or similar<div style="color:#666">${esc([x.category, x.meal].filter(Boolean).join(' · '))}</div></div>`).join('');
  else if (brochure && r.hotels) h += sec('Hotels', 'الفنادق') + `<div style="white-space:pre-line;padding-top:8px">${esc(r.hotels)}</div>`;
  const list = (v, ok) => lines(v).map(x => `<div style="padding:3px 0"><span style="color:${ok ? b.color : '#C0392B'};font-weight:700;margin-right:8px">${ok ? '✓' : '✗'}</span>${esc(x)}</div>`).join('');
  const incExtra = actsIn.length ? `\nEntrance fees: ${[...new Set(actsIn.map(a => a.name))].join(', ')}` : '';
  const excExtra = actsOut.map(a => `\nEntrance fee, ${a.name}${ppx(a) ? ': ' + ppx(a) + ' per person' : ''}`).join('');
  const exc0 = actsOut.length ? String(r.exclusions || '').split('\n').filter(l => !/^\s*[-•]?\s*entrance fees?\s*$/i.test(l)).join('\n') : r.exclusions;
  if (r.inclusions || incExtra) h += sec('Included', 'يشمل') + `<div style="padding-top:6px">${list((r.inclusions || '') + incExtra, true)}</div>`;
  if (exc0 || excExtra) h += sec('Not included', 'لا يشمل') + `<div style="padding-top:6px">${list((exc0 || '') + excExtra, false)}</div>`;
  if (priced && r.terms) h += sec('Terms & conditions', 'الشروط والأحكام') + `<div style="white-space:pre-line;padding-top:6px;font-size:11px;color:#444">${esc(r.terms)}</div>`;
  if (priced && t && r.validUntil) h += `<p style="color:#777">Valid until ${esc(longDate(r.validUntil))}.</p>`;
  if (priced) h += `<table style="width:100%;border-collapse:collapse;margin-top:20px;border:1px solid ${b.color};background:${b.soft}"><tr><td style="padding:12px 16px;font:400 15px Georgia,serif;color:${b.color}">For bookings</td><td style="padding:12px;text-align:center;font-size:11.5px"><b>${esc(co.phone || '')}</b><br>${esc(co.email || '')}</td><td style="padding:12px 16px;text-align:right;direction:rtl;color:${b.color};font-size:14px">${b.cv ? 'للحجز' : 'للحجز · السيلان للوجهات'}</td></tr></table>`;
  return h;
}

/* ---------- airport paging sign and driver log sheet ---------- */
function pagingDoc(r) {
  const d = ((r.destinations || [])[0] || r.destination || '').toLowerCase();
  const k = /bali|indonesia/.test(d) ? 'bali' : /maldiv/.test(d) ? 'maldives' : 'srilanka';
  const names = lines(r.paging || r.rooming).length ? lines(r.paging || r.rooming) : [r.lead || ''];
  const fs = names.length > 3 ? 40 : 54;
  return `<div style="position:relative;width:100%;aspect-ratio:1.414;background:url('${esc(ABS('brand/paging-' + k + '.jpg'))}') center/contain no-repeat;font-family:Calibri,'Segoe UI',Arial,sans-serif"><div style="position:absolute;left:4%;right:4%;top:20%;bottom:30%;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;color:#3F95D7;font-size:${fs}px;line-height:1.25">${names.map((n, i) => `${i ? `<div>&amp;</div>` : ''}<div>${esc(n)}</div>`).join('')}</div></div>`;
}
function driverLog(r) {
  const co = coById(r.opCompany || r.company), b = brand(co), pr = r.program || [], n = nightsBetween(r.arrival, r.departure);
  const dest = (r.destinations || []).join(' & ') || r.destination || '';
  const box = (k, v) => `<td style="padding:6px;border:1px solid #CCD3CC;font-weight:600;background:${b.soft};width:12%">${esc(k)}</td><td style="padding:6px;border:1px solid #CCD3CC;white-space:pre-line">${esc(v || '')}</td>`;
  const tr = r.transport?.[0] || {};
  const th = `padding:6px;border:1px solid #CCD3CC;background:${b.color};color:#fff;font-size:10.5px;text-align:left`, tdc = 'padding:6px;border:1px solid #CCD3CC;vertical-align:top;height:34px';
  const blank = (nc, n) => Array.from({ length: n }, () => `<tr>${Array.from({ length: nc }, () => `<td style="${tdc}"></td>`).join('')}</tr>`).join('');
  const notes = lines(r.driverNotes).length ? lines(r.driverNotes) : [`Meet the guests at the airport arrival hall with a name board.`, `Sightseeing is transport only unless entrance fees are listed as included.`, `Record start and end KM every day and fill the shopping list for every shop stop. Keep all receipts.`, `Any change to the program or incident – inform the office immediately on ${b.emergency}.`];
  return `<table style="width:100%;border-collapse:collapse;margin-bottom:10px"><tr><td><img src="${esc(b.logo)}" style="max-height:56px"></td><td style="text-align:right"><div style="font-size:18px;font-weight:700;color:#333">DRIVER LOG SHEET</div><div style="color:#666">${esc(dest)}${n ? ` | ${n + 1} Days / ${n} Nights` : ''} | ${esc(short(r.arrival))} – ${esc(longDate(r.departure))}</div></td></tr></table>
  <table style="width:100%;border-collapse:collapse;font-size:11px"><tr>${box('Guest name', guestNames(r))}${box('Pax', paxTxt(r))}${box('Booking ref', r.no)}</tr><tr>${box('Driver name', r.driverName)}${box('Driver mobile', r.driverMobile)}${box('Vehicle no.', r.vehicleNo)}</tr><tr>${box('Vehicle type', r.vehicleType || tr.vehicle)}${box('Arrival flight', [r.flightIn, longDate(r.arrival)].filter(Boolean).join('\n'))}${box('Departure flight', [r.flightOut, longDate(r.departure)].filter(Boolean).join('\n'))}</tr></table>
  <div style="font-weight:700;margin:14px 0 4px">Daily log</div><table style="width:100%;border-collapse:collapse;font-size:10.5px"><tr>${['Day', 'Date', 'Route', 'Program', 'Overnight', 'Start KM', 'End KM', 'Total KM', 'Remarks'].map(x => `<th style="${th}">${x}</th>`).join('')}</tr>
  ${(pr.length ? pr : [{}]).map((d, i) => `<tr><td style="${tdc}">${String(i + 1).padStart(2, '0')}</td><td style="${tdc};white-space:nowrap">${esc(short(dayDate(r, i)))}</td><td style="${tdc}">${esc(d.title || '')}</td><td style="${tdc}">${esc((d.description || '').slice(0, 140))}</td><td style="${tdc}">${esc(d.overnight || '—')}</td><td style="${tdc}"></td><td style="${tdc}"></td><td style="${tdc}"></td><td style="${tdc}"></td></tr>`).join('')}
  <tr><td colspan="7" style="${tdc};text-align:right;font-weight:700;height:auto">TOTAL KM</td><td style="${tdc}"></td><td style="${tdc}"></td></tr></table>
  <div style="font-weight:700;margin:16px 0 4px;page-break-before:auto">Shopping list</div><table style="width:100%;border-collapse:collapse;font-size:10.5px"><tr>${['Date', 'Shop name', 'Location / city', 'Type (gems, tea, spices…)', 'Time in', 'Time out', 'Pax', 'Purchase amount', 'Shop stamp / sign'].map(x => `<th style="${th}">${x}</th>`).join('')}</tr>${blank(9, 5)}</table>
  <div style="font-weight:700;margin:16px 0 4px">Expenses paid by driver</div><table style="width:100%;border-collapse:collapse;font-size:10.5px"><tr>${['Date', 'Description (parking, highway toll…)', 'Amount', 'Receipt (Y/N)', 'Remarks'].map(x => `<th style="${th}">${x}</th>`).join('')}</tr>${blank(5, 5)}<tr><td colspan="2" style="${tdc};text-align:right;font-weight:700;height:auto">TOTAL</td><td style="${tdc}"></td><td colspan="2" style="${tdc}"></td></tr></table>
  <div style="font-weight:700;margin:16px 0 4px">Notes for the driver</div><ul style="margin:0 0 0 18px;padding:0">${notes.map(x => `<li style="margin:2px 0">${esc(x)}</li>`).join('')}</ul>
  <div style="font-weight:700;margin:16px 0 4px">Remarks / guest feedback</div>${'<div style="border-bottom:1px solid #999;height:24px"></div>'.repeat(3)}
  <table style="width:100%;border-collapse:collapse;margin-top:30px;font-size:11px"><tr>${['Driver signature & date', 'Checked by (operations)', 'Approved for payment'].map(x => `<td style="padding:0 10px"><div style="border-top:1px solid #333;padding-top:4px">${x}</div></td>`).join('')}</tr></table>
  <div style="margin-top:18px;text-align:center;font-size:10.5px;color:#666">${esc([co.name, co.phone, co.email].filter(Boolean).join(' · '))}</div>`;
}

/* ---------- salary slip (prorated on a 30-day month, as on Saif's October slip) ---------- */
export function salarySlip(e, p) {
  const co = coById(e.company) || cfg().companies[0] || {}, b = brand(co), cur = e.salaryCur || co.currency || 'AED';
  const monthly = num(e.salary) + num(e.allowances), daily = monthly / 30;
  const [y, m] = (p.month || today().slice(0, 7)).split('-').map(Number); const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const from = p.from || `${y}-${String(m).padStart(2, '0')}-01`, to = p.to || `${y}-${String(m).padStart(2, '0')}-${last}`;
  const days = nightsBetween(from, to) + 1, full = days >= last && !num(p.unpaid);
  const paidDays = Math.max(0, days - num(p.unpaid)), basePay = full ? monthly : daily * paidDays;
  const add = num(p.additions), ded = num(p.deductions), net = basePay + add - ded;
  const mName = new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const row = (a, c, v) => `<tr><td style="${TD}">${esc(a)}</td><td style="${TD}">${esc(c)}</td><td style="${TD};text-align:right">${v}</td></tr>`;
  const kvr = (k, v) => `<tr><td style="padding:7px 10px;border-bottom:1px solid #E3E6EA;font-weight:600;width:38%">${esc(k)}</td><td style="padding:7px 10px;border-bottom:1px solid #E3E6EA">${esc(v || '')}</td></tr>`;
  const h = `<table style="width:100%;border-collapse:collapse;margin-bottom:20px"><tr><td><img src="${esc(b.logo)}" style="max-height:64px"><div style="font-size:11px;color:#555;margin-top:4px"><b>${esc(co.name)}</b><br>${esc((co.address || '').split('\n').slice(-1)[0] || '')}<br>${esc([co.phone, co.email].filter(Boolean).join(' | '))}</div></td><td style="text-align:right;vertical-align:top"><div style="font-size:20px;font-weight:700;color:${b.color};letter-spacing:.04em">SALARY SLIP</div><div style="color:#777;letter-spacing:.1em;font-size:11px">${esc(mName.toUpperCase())}</div></td></tr></table>
  <div style="font-size:10.5px;font-weight:700;color:${b.color};letter-spacing:.08em;margin-bottom:4px">EMPLOYEE DETAILS</div><table style="width:100%;border-collapse:collapse;margin-bottom:18px">${kvr('Employee name', e.name)}${kvr('Designation', e.position)}${kvr('Pay period', `${short(from)} – ${longDate(to)}`)}${kvr('Employment start date', longDate(e.joinDate))}${kvr('Monthly salary', `${cur} ${money(monthly)}`)}${e.bank ? kvr('Paid to', e.bank) : ''}</table>
  <div style="font-size:10.5px;font-weight:700;color:${b.color};letter-spacing:.08em;margin-bottom:4px">SALARY CALCULATION</div><table style="width:100%;border-collapse:collapse"><tr><th style="${TH(b.color)}">Description</th><th style="${TH(b.color)}">Calculation</th><th style="${TH(b.color)};text-align:right">Amount (${esc(cur)})</th></tr>
  ${row('Monthly salary', num(e.allowances) ? `Basic ${money(e.salary)} + allowances ${money(e.allowances)}` : 'Fixed monthly salary', money(monthly))}${full ? '' : row('Daily rate', `${money(monthly)} ÷ 30`, money(daily)) + row('Paid days', `${short(from)} – ${short(to)} (${paidDays} calendar day${paidDays === 1 ? '' : 's'})`, money(basePay))}${num(p.unpaid) ? row('Unpaid leave', `${p.unpaidNote || ''} (${num(p.unpaid)} day${num(p.unpaid) === 1 ? '' : 's'})`, '—') : ''}${add ? row('Additions', p.addNote || 'Commission / bonus', money(add)) : ''}${ded ? row('Deductions', p.dedNote || 'Advance / deductions', '−' + money(ded)) : ''}</table>
  <table style="width:100%;border-collapse:collapse;margin-top:12px"><tr><td style="background:${b.color};color:#fff;padding:10px 14px;font-weight:700;letter-spacing:.04em">NET SALARY PAYABLE</td><td style="background:${b.soft};padding:10px 14px;text-align:right;font-size:18px;font-weight:700;color:${b.color}">${esc(cur)} ${money(net)}</td></tr></table>
  ${full ? '' : `<p style="font-size:10.5px;color:#666;margin-top:10px">Payroll basis: prorated on a 30-day monthly salary basis. Weekends within the paid period are included in the calendar-day count.${p.note ? ' ' + esc(p.note) : ''}</p>`}${stampBox(co, 'Authorised by')}${footerLine(co)}`;
  return { title: 'Salary slip', fn: `${(e.name || 'employee').replace(/\W+/g, '_')}_-_${mName.replace(' ', '_')}_-_Salary_Slip`, html: wrap(h), net };
}

/* ---------- quotation (kept simple, with letterhead) ---------- */
function quoteDoc(r, pr) { const co = coById(r.company), b = brand(co), t = totals(r);
  return (pr ? letterhead(co) + `<div style="font-size:20px;color:${b.color};margin:0 0 14px">Quotation</div>` : '') + itinDoc(r, pr, false); }

const wrap = h => `<div style="${F}">${h}</div>`;
export function buildDoc(kind, r) {
  const T = { itinPrice: 'Itinerary with price & logo', itinPlain: 'Itinerary without price & logo', itinBrochure: 'Itinerary brochure', quotePrice: 'Quotation', quoteNoPrice: 'Tour proposal', proforma: 'Proforma invoice', tax: 'Tax invoice', confirm: 'Confirmation voucher', hotelv: 'Hotel vouchers', paging: 'Airport paging sign', driverlog: 'Driver log sheet' };
  let h = '';
  if (kind.startsWith('itin')) h = itinDoc(r, kind !== 'itinPlain', kind === 'itinBrochure');
  else if (kind === 'quotePrice' || kind === 'quoteNoPrice') h = quoteDoc(r, kind === 'quotePrice');
  else if (kind === 'proforma' || kind === 'tax') h = invoiceDoc(r, kind);
  else if (kind === 'confirm') h = confirmVoucher(r);
  else if (kind === 'hotelv') h = hotelVoucher(r);
  else if (kind === 'paging') return { title: T.paging, fn: (r.no || 'sign') + '-paging', html: pagingDoc(r), page: 'A4 landscape', margin: '0' };
  else if (kind === 'driverlog') h = driverLog(r);
  const fn = (kind.match(/proforma|tax/) && r.invoiceNo ? r.invoiceNo.replace(/\//g, '-') : r.no || r.code || 'document') + '-' + kind;
  return { title: T[kind] || 'Document', fn, html: wrap(h) };
}

/* statement of account: opening balance, debit / credit / running balance with DR and CR */
export function statement(agentId, from = '', to = '') {
  const a = S.agents.find(x => x.id === agentId) || (S.myAgent?.id === agentId ? S.myAgent : {}) || {};
  const bk = S.bookings.filter(b => b.agent === agentId && b.status !== 'Cancelled' && inCo(b)); const ev = [];
  bk.forEach(b => { if (b.invoiceNo) ev.push({ d: b.invoiceDate || b.arrival || '', v: b.invoiceNo, t: `Invoice · ${b.no} · ${b.lead || ''}`, dr: totals(b).sell, cr: 0, c: b.currency });
    (b.payments || []).forEach((p, i) => ev.push({ d: p.date || '', v: p.receiptNo || `RC-${b.invoiceNo || b.no}-${i + 1}`, t: `Payment received${p.method ? ' · ' + p.method : ''}${p.ref ? ' · ' + p.ref : ''}`, dr: 0, cr: num(p.amount), c: b.currency }));
    (b.credits || []).forEach((c, i) => ev.push({ d: c.date || '', v: c.no || `CN-${b.invoiceNo || b.no}-${i + 1}`, t: `Credit note · ${c.reason || b.no}`, dr: 0, cr: num(c.amount), c: b.currency })); });
  ev.sort((x, y) => x.d.localeCompare(y.d)); const curs = [...new Set(ev.map(e => e.c))];
  const co = coById(curCo() || bk[0]?.company || cfg().companies[0]?.id), b = brand(co);
  const drcr = v => `${money(Math.abs(v))} ${v >= 0 ? 'DR' : 'CR'}`;
  const h = letterhead(co) + `<div style="font-size:20px;color:${b.color};margin:0 0 10px">Statement of Account</div>` + curs.map(c => {
    const all = ev.filter(e => e.c === c), open = all.filter(e => from && e.d < from).reduce((s, e) => s + e.dr - e.cr, 0), inR = all.filter(e => (!from || e.d >= from) && (!to || e.d <= to));
    let bal = open, tdr = 0, tcr = 0;
    return `<table style="width:100%;border-collapse:collapse;margin:6px 0;font-size:11.5px;border:1px solid #333"><tr><td style="padding:6px 8px"><b>ACCOUNT</b> ${esc(a.code || '')} ${esc(a.name || '')} (${esc(c)})</td><td style="padding:6px 8px;text-align:right"><b>FROM</b> ${esc(dmy(from || all[0]?.d || ''))} &nbsp; <b>TO</b> ${esc(dmy(to || today()))}</td></tr></table>
    <table style="width:100%;border-collapse:collapse;font-size:11px;border:1px solid #333"><tr>${['DATE', 'VOUCHER', 'DESCRIPTION', `DEBIT ${c}`, `CREDIT ${c}`, `BALANCE ${c}`].map((x, i) => `<th style="${TH(b.color)};${i > 2 ? 'text-align:right' : ''}">${x}</th>`).join('')}</tr>
    <tr><td style="${TD}"></td><td style="${TD}"></td><td style="${TD};text-align:center">* OPENING ACCOUNT BALANCE *</td><td style="${TD};text-align:right">${open > 0 ? money(open) : ''}</td><td style="${TD};text-align:right">${open < 0 ? money(-open) : ''}</td><td style="${TD};text-align:right">${drcr(open)}</td></tr>
    ${inR.map(e => { bal += e.dr - e.cr; tdr += e.dr; tcr += e.cr; return `<tr><td style="${TD};white-space:nowrap">${esc(dmy(e.d))}</td><td style="${TD}">${esc(e.v)}</td><td style="${TD}">${esc(e.t)}</td><td style="${TD};text-align:right">${e.dr ? money(e.dr) : ''}</td><td style="${TD};text-align:right">${e.cr ? money(e.cr) : ''}</td><td style="${TD};text-align:right">${drcr(bal)}</td></tr>`; }).join('')}
    <tr><td colspan="3" style="${TD};text-align:center;font-weight:700">* REQUESTED PERIOD TOTALS *</td><td style="${TD};text-align:right;font-weight:700">${money(tdr)}</td><td style="${TD};text-align:right;font-weight:700">${money(tcr)}</td><td style="${TD};text-align:right;font-weight:700">${drcr(bal)}</td></tr></table>`; }).join('') + (ev.length ? '' : '<p>No invoices yet.</p>') + bankBox(co);
  return { title: 'Statement of account', fn: 'SOA-' + (a.name || 'agent').replace(/\W+/g, '-'), html: wrap(h) };
}

let cur = null;
export function showDoc(d) { if (!d) return; cur = d; openModal(d.title, `<div style="max-width:820px;margin:auto">${d.html}</div>`, `<button class="btn s p" data-act="printDoc">Print or save as PDF</button>`); hydratePhotos(document.querySelector('#mbody')); }
export function printDoc() {
  if (!cur) return; const w = window.open('', '_blank');
  if (!w) { toast('Allow pop-ups to print'); return; }
  w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(cur.fn)}</title><link href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;600;700&family=Tajawal:wght@400;700&display=swap" rel="stylesheet"><style>@page{size:${cur.page || 'A4'};margin:${cur.margin ?? '12mm'}}body{margin:0;padding:${cur.margin === '0' ? '0' : '8px'};-webkit-print-color-adjust:exact;print-color-adjust:exact}img{max-width:100%}</style></head><body>${document.querySelector('#mbody')?.innerHTML || cur.html}</body></html>`);
  w.document.close(); setTimeout(() => { w.focus(); w.print(); }, 800);
}
