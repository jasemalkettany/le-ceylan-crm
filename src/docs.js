import { photoTag, hydratePhotos, dayDate, prettyDate, programText } from './core.js';
import { rateTo, payLinks, curLabel, CUR_FONT, occPrices, shownPrices, userName } from './core.js';
import { S, esc, num, fmt, today, addDays, coById, supName, agentName, totals, flatLines, received, inCo, curCo, cfg, openModal, toast, ROOM_TYPES, nightsBetween } from './core.js';
import { routeSvg, driveTime, routeStops } from './geo.js';
import { KNOW } from './know.js';
import { mediaFor } from './media.js';
import { db as fdb, doc as fdoc, setDoc as fset } from './fb.js';

/* ---------- brand per company (Le Ceylan blue / Curative green), from the formats Jasem sent ---------- */
const ABS = p => { try { return new URL(p, location.href).href; } catch (e) { return p; } };
const isCv = co => /curative/i.test((co.group || '') + ' ' + (co.name || ''));
/* default cover photos per destination (free Unsplash licence); Settings can replace them */
const UNS = id => `https://images.unsplash.com/${id}?fm=jpg&q=70&w=1600&auto=format&fit=crop`;
const SL_COVERS = [[/sigiriya|dambulla|habarana|polonnaruwa|anuradhapura/i, 'photo-1711797750174-c3750dd9d7c9'], [/yala|udawalawe|wilpattu|minneriya|kaudulla/i, 'photo-1728455470905-156f4278056a'], [/\bella\b|haputale|bandarawela/i, 'photo-1574611122955-5baa61496637'], [/nuwara eliya|hatton|kitulgala|kithulgala/i, 'photo-1559038300-07cb5d6c3d27'], [/kandy|pinnawala/i, 'photo-1778439802644-729d965c6418'], [/mirissa|weligama|tangalle|unawatuna|galle|hikkaduwa|koggala/i, 'photo-1569670380685-4582bf29a24a'], [/bentota|kalutara|beruwala|ahungalla|negombo|wadduwa|trincomalee|pasikudah|arugam/i, 'photo-1772791615983-c13f6e773082']];
const DEF_COVERS = { Bali: 'photo-1559628233-eb1b1a45564b', Indonesia: 'photo-1559628233-eb1b1a45564b', Maldives: 'photo-1697898109604-e06e88b15271', Thailand: 'photo-1534008897995-27a23e859048', Malaysia: 'photo-1597148543182-830ef7bbb904' };
/* the cover photo follows the places on the tour; Colombo / city tours get the Lotus Tower */
function coverFor(r, ctry) { const own = (cfg().covers || {})[ctry]; if (own) return own;
  if (ctry !== 'Sri Lanka') { const d = DEF_COVERS[ctry] || (/bali|indonesia/i.test(ctry) ? DEF_COVERS.Bali : ''); return d ? UNS(d) : ''; } const pl = [...(r.route || []).flatMap(x => [x.from, x.to]), ...(r.program || []).map(d => d.overnight), ...(r.hotels || []).map(h => h.area || '')].join(' ');
  const hit = SL_COVERS.find(([re]) => re.test(pl)); return UNS(hit ? hit[1] : 'photo-1623595289196-007a22dd8560'); }
export function brand(co) {
  const cv = isCv(co);
  return { cv, color: co.color || (cv ? '#4F7942' : '#3F7BAB'), soft: cv ? '#EEF3EA' : '#EDF3F8', logo: co.logo || ABS(cv ? 'brand/cv-logo.png' : 'brand/lc-logo.png'),
    stamp: co.stamp || (cv ? '' : ABS('brand/lc-stamp.png')), footer: cv ? '' : ABS('brand/lc-footer.png'), emergency: co.emergency || co.phone || '' };
}
const F = 'font-family:CurSym,Arial,Helvetica,sans-serif;color:#1F2A37;font-size:12.5px;line-height:1.5';
const lines = v => String(v || '').split(/\n+/).map(x => x.replace(/^[-•✓✔✗✘x*]\s*/, '').trim()).filter(Boolean);
const dmy = d => d ? d.split('-').reverse().join('/') : '';
const longDate = d => d ? new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric', timeZone: 'UTC' }) : '';
const short = d => d ? new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { day: '2-digit', month: 'short', timeZone: 'UTC' }) : '';
const money = (v, c) => num(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const agentOf = r => r._billCo ? (c => ({ name: c.legalName || c.name || '', address: c.address || '', trn: c.trn || '', email: c.email || '', phone: c.phone || '', contact: c.legalName || c.name || '' }))(coById(r._billCo)) : r.direct && !r.agent ? { name: r.clientName || r.lead || 'Direct client', phone: r.clientPhone || '', address: r.clientPhone || '' } : S.agents.find(x => x.id === r.agent) || (S.myAgent?.id === r.agent ? S.myAgent : {}) || {};
const paxTxt = r => `${num(r.adults)} adult${num(r.adults) === 1 ? '' : 's'}${num(r.children) ? ', ' + num(r.children) + ' child' + (num(r.children) === 1 ? '' : 'ren') : ''}`;
const leadOf = r => String(r.lead || lines(r.rooming)[0] || '').trim();
const guestNames = r => { const l = lines(r.rooming); return l.length ? l.join(' & ') : [r.lead, ...(r.guests || []).map(g => g.name)].filter(Boolean).join(' & '); };

const docTitle = (b, t) => `<div style="font-size:22px;font-weight:700;color:${b.color};margin:4px 0 16px;letter-spacing:.01em">${t}</div>`;
/* company block on the left, logo on the right (QuickBooks-style, as on the Le Ceylan LLC tax invoice) */
function letterhead(co) { const b = brand(co);
  return `<table style="width:100%;border-collapse:collapse;margin-bottom:18px"><tr><td style="vertical-align:top;font-size:11.5px;color:#444"><div style="font-weight:700;font-size:14px;color:#222">${esc(co.name)}${arName(co) ? ` &nbsp;|&nbsp; <span dir="rtl" style="font-family:Tahoma,Arial,sans-serif">${esc(arName(co))}</span>` : ''}</div>${lines(co.address).map(x => `<div>${esc(x)}</div>`).join('')}${co.phone ? `<div>${esc(co.phone)}</div>` : ''}${co.email ? `<div>${esc(co.email)}</div>` : ''}${co.web ? `<div>${esc(co.web)}</div>` : ''}${co.trn ? `<div>${esc(co.taxLabel || 'TRN')} ${esc(co.trn)}</div>` : ''}${co.licenceNo ? `<div>Licence ${esc(co.licenceNo)}</div>` : ''}</td><td style="text-align:right;vertical-align:top"><img src="${esc(b.logo)}" alt="" style="max-height:${b.cv ? 64 : 74}px;max-width:220px"></td></tr></table>`; }
function bankBox(co, extra) {
  // one block per account, all in the same layout (e.g. AED and USD accounts)
  const acc = (iban, cur, accNo) => [['Account holder', co.accName || co.legalName || co.name], ['Bank', co.bankName], ['Account no.', accNo], ['IBAN', iban], ['SWIFT / BIC', co.swift], ['Bank address', co.bankBranch]].filter(([, v]) => v);
  const blocks = [[co.bankCur, co.iban, co.accNo], [co.bankCur2, co.iban2, co.accNo2]].filter(([, i, n]) => i || n).map(([c, i, n]) => `<td style="vertical-align:top;padding-right:24px">${c ? `<div style="font-weight:600;color:#374151;margin-bottom:2px">${esc(c)} account</div>` : ''}<table style="border-collapse:collapse">${acc(i, c, n).map(([k, v]) => `<tr><td style="padding:1px 12px 1px 0;color:#6B7280;white-space:nowrap">${esc(k)}</td><td style="padding:1px 0;color:#374151">${esc(v)}</td></tr>`).join('')}</table></td>`);
  const bank = co.bankName && blocks.length ? `<table style="border-collapse:collapse;font-size:10.5px;line-height:1.45"><tr>${blocks.join('')}</tr></table>` : '';
  const parts = [bank, co.bank ? `<div style="white-space:pre-line;${bank ? 'margin-top:6px' : ''}">${esc(co.bank)}</div>` : ''].filter(Boolean).join('');
  const notes = [co.payTerms ? `Payment terms: ${co.payTerms}` : '', co.invoiceNotes || '', extra || ''].filter(Boolean).join('\n');
  return (parts ? `<div style="margin-top:22px;background:#F6F7F9;border-radius:4px;padding:10px 14px;font-size:10.5px;color:#374151"><div style="font-size:10px;color:#6B7280;text-transform:uppercase;letter-spacing:.04em;margin-bottom:4px">Bank details</div>${parts}</div>` : '') + (notes ? `<div style="margin-top:10px;font-size:11px;color:#4B5563;white-space:pre-line">${esc(notes)}</div>` : ''); }
function stampBox(co, label = 'Authorised by') { const b = brand(co); return `<div style="margin-top:30px;display:flex;align-items:flex-end;gap:16px">${b.stamp ? `<img src="${esc(b.stamp)}" alt="" style="width:120px;opacity:.9">` : '<div style="width:160px;border-bottom:1px solid #999;height:60px"></div>'}<div style="font-size:11px;color:#555">${esc(label)} ${esc(co.name)}<br>Date: ${esc(longDate(today()))}</div></div>`; }
const isLLC = co => /^le ceylan llc$/i.test(String(co.name || '').trim());
const arAddr = co => co.addressAr || (isLLC(co) ? 'مدينة الشارقة للإعلام (شمس)، الشارقة، الإمارات العربية المتحدة' : '');
const arName = co => co.nameAr || (/^le ceylan llc$/i.test(String(co.name || '').trim()) ? 'السيلان ذ.م.م' : '');
function footerLine(co) { const b = brand(co); const addr = lines(co.address).join(', ');
  const l1 = [co.legalName || co.name, addr].filter(Boolean).join(' · '), l2 = [co.phone, co.email, co.web, co.trn ? (co.taxLabel || 'TRN') + ' ' + co.trn : ''].filter(Boolean).join('  |  ');
  return `<div data-ft="1" style="margin-top:30px;border-top:3px solid ${b.color};padding-top:8px;text-align:center;font-size:10.5px;color:#4B5563;line-height:1.6;page-break-inside:avoid">${co.footerText ? esc(co.footerText) : `<b style="color:#1F2A37">${esc(l1)}</b><br>${esc(l2)}`}${arAddr(co) || arName(co) ? `<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;font-size:10.5px;margin-top:2px">${esc([arName(co), arAddr(co)].filter(Boolean).join(' · '))}</div>` : ''}</div>`; }
const metaTbl = rows => `<table style="border-collapse:collapse;margin-left:auto;font-size:12px">${rows.filter(([, v]) => v).map(([k, v]) => `<tr><td style="padding:3px 14px 3px 0;color:#6B7686;text-transform:uppercase;font-size:10.5px;letter-spacing:.03em">${esc(k)}</td><td style="padding:2px 0"><b>${esc(v)}</b></td></tr>`).join('')}</table>`;
const TH = c => `padding:8px 10px;background:${c};color:#fff;text-align:left;font-size:11px;font-weight:700;letter-spacing:.04em;text-transform:uppercase`;
const TD = 'padding:8px 10px;border-bottom:1px solid #E3E6EA;vertical-align:top;font-size:12px';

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
  const title = tax ? (co.invoiceTitle || 'Tax Invoice') : 'Proforma Invoice';
  return letterhead(co) + `${docTitle(b, `${title}`)}
  <table style="width:100%;border-collapse:collapse;margin-bottom:16px"><tr><td style="vertical-align:top;width:55%"><div style="font-size:10.5px;color:#777;text-transform:uppercase">Bill to</div><div style="font-weight:600">${esc(a.name || '')}</div>${lines(a.address).map(x => `<div>${esc(x)}</div>`).join('')}${a.trn ? `<div>TRN ${esc(a.trn)}</div>` : ''}${leadOf(r) ? `<div style="font-size:10.5px;color:#777;text-transform:uppercase;margin-top:12px">Lead guest</div><div style="font-weight:600">${esc(leadOf(r))}</div><div style="color:#555">${esc(paxTxt(r))}</div>` : ''}</td><td style="vertical-align:top">${metaTbl([['Invoice no.', !tax && num(r.invRev) ? `${r.invoiceNo || r.no}/${num(r.invRev) + 1}` : r.invoiceNo], ['Invoice date', dmy(r.invoiceDate || today())], ['Terms', r.invTerms || 'Due on receipt'], ['Due date', dmy(r.dueDate || r.invoiceDate || today())], ...(co.hideTourNo ? [] : [['Tour no.', r.no]]), ...(r.agentRef && !co.hideAgentRef ? [['Your reference', r.agentRef]] : [])])}</td></tr></table>
  <table style="width:100%;border-collapse:collapse"><tr><th style="${TH(b.color)}">DATE</th><th style="${TH(b.color)}">SERVICE</th><th style="${TH(b.color)}">DESCRIPTION</th><th style="${TH(b.color)};text-align:right">QTY</th><th style="${TH(b.color)};text-align:right">RATE</th><th style="${TH(b.color)};text-align:right">AMOUNT</th></tr>
  ${rows.map(x => `<tr><td style="${TD};white-space:nowrap">${esc(dmy(x.date))}</td><td style="${TD}">${esc(x.item)}</td><td style="${TD};white-space:pre-line">${esc(x.desc)}</td><td style="${TD};text-align:right">${x.qty}</td><td style="${TD};text-align:right">${money(x.rate)}</td><td style="${TD};text-align:right">${money(x.amt)}</td></tr>`).join('')}</table>
  <table style="margin:12px 0 0 auto;border-collapse:collapse;min-width:300px;font-size:12px">
  <tr><td style="padding:4px 12px;color:#666">SUBTOTAL</td><td style="padding:4px 0;text-align:right">${money(net)}</td></tr>
  <tr><td style="padding:4px 12px;color:#666">VAT TOTAL</td><td style="padding:4px 0;text-align:right">${money(total - net)}</td></tr>
  <tr><td style="padding:4px 12px;color:#666">TOTAL</td><td style="padding:4px 0;text-align:right">${money(total)}</td></tr>
  ${paid ? `<tr><td style="padding:4px 12px;color:#666">PAYMENTS RECEIVED</td><td style="padding:4px 0;text-align:right">−${money(paid)}</td></tr>` : ''}${cn ? `<tr><td style="padding:4px 12px;color:#666">CREDIT NOTES</td><td style="padding:4px 0;text-align:right">−${money(cn)}</td></tr>` : ''}
  <tr><td style="padding:8px 12px;border-top:2px solid #333;font-weight:600">BALANCE DUE</td><td style="padding:8px 0;border-top:2px solid #333;text-align:right;font-weight:700;font-size:15px">${esc(curLabel(qc))} ${money(bal)}</td></tr>${qc !== 'AED' && !isNaN(rateTo(qc, { currency: 'AED' })) ? `<tr><td colspan="2" style="padding:4px 0;text-align:right;color:#666;font-size:11px">${curLabel('AED')} ${money(total * rateTo(qc, { currency: 'AED' }))} · 1 ${esc(curLabel(qc))} = ${rateTo(qc, { currency: 'AED' }).toFixed(4)} ${curLabel('AED')}</td></tr>` : ''}</table>
  ${(tax || vat) && !co.hideVatSummary ? `<div style="margin-top:18px;font-size:10.5px;color:#666;text-transform:uppercase">VAT summary</div><table style="width:100%;border-collapse:collapse;font-size:11.5px"><tr><td style="${TD}"></td><td style="${TD};text-align:right;color:#666">RATE</td><td style="${TD};text-align:right;color:#666">${esc(curLabel(qc))} VAT</td><td style="${TD};text-align:right;color:#666">${esc(curLabel(qc))} NET</td></tr><tr><td style="${TD}"></td><td style="${TD};text-align:right">VAT @ ${vat}%</td><td style="${TD};text-align:right">${money(total - net)}</td><td style="${TD};text-align:right">${money(net)}</td></tr></table>` : ''}
  ${bankBox(co, r.invoiceNote)}${(() => { const pl = tax || kind === 'proforma' ? payLinks(co, r, bal, qc) : []; return pl.length && bal > .5 ? `<div style="margin-top:12px;border:1px solid #DCE3EC;border-radius:4px;padding:12px 16px;font-size:12px"><div style="font-size:10.5px;color:#777;text-transform:uppercase;margin-bottom:6px">Pay online</div>${pl.map(x => `<div style="margin:3px 0"><b>${esc(x.label)}:</b> <a href="${esc(x.url)}" style="color:${b.color}">${esc(x.url)}</a></div>`).join('')}${co.cardFee ? `<div style="color:#666;margin-top:4px">${esc(co.cardFee)}</div>` : ''}</div>` : ''; })()}`;
}
/* intercompany invoice: the local company that ran the services invoices the billing company (Le Ceylan LLC) at net cost plus USD 10 handling */
function icInvoiceDoc(r) {
  const ic = r.ic || {}; const from = coById(ic.from || r.opCompany), to = coById(ic.to || r.company), b = brand(from), qc = ic.currency || r.currency;
  const t = totals(r), fee = Math.max(0, num(ic.amount) - (t.net || 0)), n = nightsBetween(r.arrival, r.departure);
  const rows = [{ item: 'Ground services', desc: `${(r.destinations || []).join(', ')} tour ${r.no || ''}${n ? ` · ${n + 1} days / ${n} nights` : ''}${r.arrival ? ` · ${short(r.arrival)} – ${short(r.departure)}` : ''}\n${r.lead || ''} · ${paxTxt(r)}`, amt: t.net || num(ic.amount) - fee }, ...(fee ? [{ item: 'Handling fee', desc: 'Local handling and operations', amt: fee }] : [])];
  const total = rows.reduce((a, x) => a + x.amt, 0);
  return letterhead(from) + `${docTitle(b, `Intercompany Invoice`)}
  <table style="width:100%;border-collapse:collapse;margin-bottom:16px"><tr><td style="vertical-align:top;width:55%"><div style="font-size:10.5px;color:#777;text-transform:uppercase">Bill to</div><div style="font-weight:600">${esc(to.legalName || to.name || '')}</div>${lines(to.address).map(x => `<div>${esc(x)}</div>`).join('')}${to.trn ? `<div>TRN ${esc(to.trn)}</div>` : ''}</td><td style="vertical-align:top">${metaTbl([['Invoice', ic.no], ['Date', dmy(ic.date || today())], ['Tour no.', r.no], ['Agent invoice', r.invoiceNo]])}</td></tr></table>
  <table style="width:100%;border-collapse:collapse"><tr><th style="${TH(b.color)}">SERVICE</th><th style="${TH(b.color)}">DESCRIPTION</th><th style="${TH(b.color)};text-align:right">AMOUNT</th></tr>
  ${rows.map(x => `<tr><td style="${TD}">${esc(x.item)}</td><td style="${TD};white-space:pre-line">${esc(x.desc)}</td><td style="${TD};text-align:right">${money(x.amt)}</td></tr>`).join('')}</table>
  <table style="margin:12px 0 0 auto;border-collapse:collapse;min-width:300px"><tr><td style="padding:8px 12px;border-top:2px solid #333;font-weight:600">TOTAL DUE</td><td style="padding:8px 0;border-top:2px solid #333;text-align:right;font-weight:700;font-size:15px">${esc(curLabel(qc))} ${money(total)}</td></tr></table>
  ${bankBox(from)}`;
}
export const credited = r => (r.credits || []).reduce((s, c) => s + num(c.amount), 0);
export function creditNoteDoc(r, i) {
  const c = (r.credits || [])[i]; if (!c) return null; const co = coById(r.company), b = brand(co), a = agentOf(r);
  const no = c.no || `CN-${r.invoiceNo || r.no}-${i + 1}`;
  const h = letterhead(co) + `${docTitle(b, `Credit Note`)}
  <table style="width:100%;border-collapse:collapse;margin-bottom:16px"><tr><td style="vertical-align:top;width:55%"><div style="font-size:10.5px;color:#777;text-transform:uppercase">Credit to</div><div style="font-weight:600">${esc(a.name || '')}</div>${lines(a.address).map(x => `<div>${esc(x)}</div>`).join('')}${a.trn ? `<div>TRN ${esc(a.trn)}</div>` : ''}</td><td style="vertical-align:top">${metaTbl([['Credit note', no], ['Date', dmy(c.date || today())], ['Against invoice', r.invoiceNo], ['Tour no.', r.no]])}</td></tr></table>
  <table style="width:100%;border-collapse:collapse"><tr><th style="${TH(b.color)}">DATE</th><th style="${TH(b.color)}">DESCRIPTION</th><th style="${TH(b.color)};text-align:right">AMOUNT</th></tr>
  <tr><td style="${TD}">${esc(dmy(c.date || today()))}</td><td style="${TD};white-space:pre-line">${esc(c.reason || 'Credit against invoice ' + (r.invoiceNo || ''))}\n${esc(r.lead || '')}</td><td style="${TD};text-align:right">${money(c.amount)}</td></tr></table>
  <table style="margin:12px 0 0 auto;border-collapse:collapse;min-width:300px"><tr><td style="padding:8px 12px;border-top:2px solid #333;font-weight:600">TOTAL CREDIT</td><td style="padding:8px 0;border-top:2px solid #333;text-align:right;font-weight:700;font-size:15px">${esc(r.currency)} ${money(c.amount)}</td></tr></table>
  <p style="margin-top:14px;color:#555">${esc(c.refund ? 'This amount will be refunded to you by ' + c.refund + '.' : 'This credit can be used against your next invoice or refunded on request.')}</p>` + stampBox(co);
  return { title: 'Credit note', fn: no, html: wrap(h + footerLine(co)) };
}
export function receiptDoc(r, i) {
  const p = (r.payments || [])[i]; if (!p) return null; const co = coById(r.company), b = brand(co), a = agentOf(r);
  const no = p.receiptNo || `RC-${r.invoiceNo || r.no}-${i + 1}`;
  const total = totals(r).sell, before = (r.payments || []).slice(0, i + 1).reduce((s, x) => s + num(x.amount), 0);
  const h = letterhead(co) + `${docTitle(b, `Payment Receipt`)}
  <table style="width:100%;border-collapse:collapse;margin-bottom:16px"><tr><td style="vertical-align:top;width:55%"><div style="font-size:10.5px;color:#777;text-transform:uppercase">Received from</div><div style="font-weight:600">${esc(a.name || '')}</div>${lines(a.address).map(x => `<div>${esc(x)}</div>`).join('')}</td><td style="vertical-align:top">${metaTbl([['Receipt', no], ['Date', dmy(p.date || today())], ['Invoice', r.invoiceNo], ['Tour no.', r.no]])}</td></tr></table>
  <div style="background:${b.soft};border-left:4px solid ${b.color};padding:14px 18px;border-radius:4px;display:flex;justify-content:space-between;align-items:center"><div><div style="font-size:10.5px;color:#666;text-transform:uppercase">Amount received</div><div style="font-size:22px;font-weight:700;color:${b.color}">${esc(curLabel(r.currency))} ${money(p.amount)}</div></div><div style="text-align:right;font-size:11.5px">${esc(p.method || '')}${p.ref ? `<br>Ref. ${esc(p.ref)}` : ''}</div></div>
  <table style="width:100%;border-collapse:collapse;margin-top:16px"><tr><th style="${TH(b.color)}">FOR</th><th style="${TH(b.color)};text-align:right">INVOICE TOTAL</th><th style="${TH(b.color)};text-align:right">PAID TO DATE</th><th style="${TH(b.color)};text-align:right">BALANCE</th></tr>
  <tr><td style="${TD}">${esc(r.invoiceNo || r.no || '')} · ${esc(r.lead || '')}</td><td style="${TD};text-align:right">${money(total)}</td><td style="${TD};text-align:right">${money(before)}</td><td style="${TD};text-align:right"><b>${money(total - before - credited(r))}</b></td></tr></table>` + stampBox(co, 'Received by');
  return { title: 'Payment receipt', fn: no, html: wrap(h + footerLine(co)) };
}

/* ---------- vouchers (Le Ceylan blue confirmation voucher / Curative green booking voucher) ---------- */
function voucherShell(co, title, body) { const b = brand(co);
  return letterhead(co) + docTitle(b, esc(title)) + body + `
  <table style="width:100%;border-collapse:collapse;margin-top:16px;background:${b.soft};border-${'left'}:4px solid ${b.color}"><tr><td style="padding:9px 12px;font-weight:700;width:170px;font-size:12px">Emergency numbers</td><td style="padding:9px 12px;font-size:12px">${esc(b.emergency)}</td></tr></table>${footerLine(co)}`; }
const grid4 = rows => `<table style="width:100%;border-collapse:collapse;font-size:12px;border-top:1px solid #E3E6EA">${rows.map(([k1, v1, k2, v2]) => `<tr><td style="padding:7px 10px;border-bottom:1px solid #E3E6EA;color:#6B7686;width:17%">${esc(k1)}</td><td style="padding:7px 10px;border-bottom:1px solid #E3E6EA;width:33%;font-weight:600">${esc(v1 || '')}</td><td style="padding:7px 10px;border-bottom:1px solid #E3E6EA;color:#6B7686;width:17%">${esc(k2 || '')}</td><td style="padding:7px 10px;border-bottom:1px solid #E3E6EA;font-weight:600">${esc(v2 || '')}</td></tr>`).join('')}</table>`;
const subBar = (b, t) => `<div style="margin:20px 0 6px;padding-bottom:5px;border-bottom:2px solid ${b.color};font-size:13px;font-weight:700;color:${b.color};letter-spacing:.02em">${esc(t)}</div>`;
const NOTES_HOTEL = ['The hotel may charge additional mandatory fees payable by the guest directly at the property (e.g. city tax).', 'The hotel may ask for a credit card or cash deposit at check-in as a guarantee for extra services (mini-bar, pay-TV, etc.).', 'Please notify the hotel in advance if you expect to check in after 6 pm.', 'Any amendment to the reservation is treated as a cancellation and new booking, subject to hotel approval.'];
/* the reference suppliers see: when another company handles the services (Curative for Le Ceylan), its own file number, never Le Ceylan's */
export function supRef(r) { if (!r) return ''; const op = r.opCompany; if (!op || op === r.company) return r.no || ''; const x = (S.bookings || []).find(y => y.id === r.linkedTo); return x?.no || String(r.no || '').replace(/^LC[A-Z]*[\/-]?/i, ''); }
function hotelVoucher(r) {
  const co = coById(r.opCompany || r.company), b = brand(co), hs = r.hotelsIncluded === false ? [] : (r.hotels || []);
  if (!hs.length) return '<p>No hotels in this booking.</p>';
  const twin = (S.bookings || []).find(y => y.id && (y.id === r.linkedTo || y.id === r.linkedFrom || y.linkedTo === r.id || (r.id && y.linkedFrom === r.id)));
  const tw = i => { return (twin?.hotels || [])[(r._hOff || 0) + i] || {}; };
  return hs.map((ho0, i) => { const ho = { ...ho0, conf: ho0.conf || tw(i).conf || '', confBy: ho0.confBy || tw(i).confBy || '', bookedBy: ho0.bookedBy || tw(i).bookedBy || r.bookedBy || userName(r.createdBy) || '', availBy: ho0.availBy || tw(i).availBy || '', rateBy: ho0.rateBy || tw(i).rateBy || '' }; const nm = String(ho.name || '').trim().toLowerCase(); const s = S.suppliers.find(x => x.id === ho.supplierId) || S.suppliers.find(x => x.type === 'Hotel' && String(x.name || '').trim().toLowerCase() === nm) || S.suppliers.find(x => x.type === 'Hotel' && nm && String(x.name || '').toLowerCase().includes(nm)) || {}; const n = nightsBetween(ho.checkIn, ho.checkOut);
    const rooms = []; ROOM_TYPES.forEach(([k, l, p]) => { for (let j = 0; j < num(ho.rooms?.[k]?.n); j++) rooms.push({ k, l, p, rate: num(ho.rooms[k].rate ?? ho.rooms[k].cost) }); });
    const nRooms = rooms.filter(x => !['EXB', 'CWB', 'CNB'].includes(x.k)).length;
    const body = grid4([['Guest names', guestNames(r), 'Date', dmy(today())], ['Booking no.', supRef(r), 'Our ref.', supRef(r) + '-H' + ((r._hOff || 0) + i + 1)], ['Hotel', ho.name || s.name, 'Destination', [s.city || ho.city, s.destination || r.destination].filter(Boolean).join(', ')], ['Address', s.address || ho.address || '', 'Hotel tel', s.phone || s.reservationPhone || ho.phone || ''],
      ['Check in', longDate(ho.checkIn), 'Check out', longDate(ho.checkOut)], ['Nights', String(n), 'No. of rooms', `${nRooms || rooms.length} (${paxTxt(r)})`], ['Nationality', r.nationality, 'Meal plan', ho.meal], ['Availability by', ho.availBy || '', 'Special rate by', ho.rateBy || '']])
      + subBar(b, 'Room details') + `<table style="width:100%;border-collapse:collapse;font-size:11.5px"><tr><th style="${TD};text-align:left">#</th><th style="${TD};text-align:left">Room type</th><th style="${TD};text-align:left">Occupancy</th><th style="${TD};text-align:left">Meal</th><th style="${TD};text-align:right">Rate per night</th></tr>${rooms.map((x, j) => `<tr><td style="${TD}">${j + 1}</td><td style="${TD}">${esc([ho.category || (ho.catSel && ho.catSel !== '_other' ? ho.catSel : ''), ho.view].filter(Boolean).join(' · '))}</td><td style="${TD}">${esc(x.l)}</td><td style="${TD}">${esc(ho.meal || '')}</td><td style="${TD};text-align:right">${x.rate ? esc(fmt(x.rate, ho.currency || 'USD')) : ''}</td></tr>`).join('')}</table>`
      + (ho.amenities ? subBar(b, 'Amenities') + `<div style="padding:8px;white-space:pre-line">${esc(ho.amenities)}</div>` : '')
      + (r.notes || ho.notes ? subBar(b, 'Notes & special requests') + `<div style="padding:8px;white-space:pre-line">${esc([ho.notes, r.notes].filter(Boolean).join('\n'))}</div>` : '')
      + subBar(b, 'Bill to') + `<div style="padding:8px;font-size:12px;line-height:1.6"><b>${esc(co.legalName || co.name || '')}</b>${lines(co.address).length ? '<br>' + lines(co.address).map(esc).join(', ') : ''}${co.trn ? `<br>${esc(co.taxLabel || 'TRN')} ${esc(co.trn)}` : ''}${co.regNo ? `<br>Reg. no. ${esc(co.regNo)}` : ''}<br>${[co.phone, co.email].filter(Boolean).map(esc).join(' · ')}</div>`
      + subBar(b, 'Important notes') + `<ul style="margin:6px 0 0 18px;padding:0;font-size:11px">${[`All charges as per contract are billed to ${co.name}. Extras are paid directly by the guest.`, `In case of any issues during check-in or check-out, please contact ${co.name}.`].map(x => `<li style="margin:2px 0">${esc(x)}</li>`).join('')}</ul>`;
    const ai = globalThis.__hvAmend ? globalThis.__hvAmend(r, (r._hOff || 0) + i) : { changes: [] }; const kind = r._vKind || (r.status === 'Cancelled' || ho0.cancelled ? 'cancel' : ai.changes.length ? 'amend' : '');
    const ttl = kind === 'cancel' ? 'Cancellation voucher' : kind === 'amend' ? 'Amendment voucher' : 'Confirmation voucher';
    const out = kind !== 'cancel' ? body : grid4([['Guest names', guestNames(r), 'Date', dmy(today())], ['Booking no.', supRef(r), 'Our ref.', supRef(r) + '-H' + ((r._hOff || 0) + i + 1)], ['Hotel', ho.name || s.name, 'Destination', [s.city || ho.city, s.destination || r.destination].filter(Boolean).join(', ')], ['Check in', longDate(ho.checkIn), 'Check out', longDate(ho.checkOut)], ['Status', 'Cancelled', '', '']])
      + subBar(b, 'Bill to') + `<div style="padding:8px;font-size:12px;line-height:1.6"><b>${esc(co.legalName || co.name || '')}</b>${lines(co.address).length ? '<br>' + lines(co.address).map(esc).join(', ') : ''}<br>${[co.phone, co.email].filter(Boolean).map(esc).join(' · ')}</div>`;
    return `<div style="${i ? 'page-break-before:always;' : ''}">${voucherShell(co, ttl, out)}</div>`; }).join('');
}
function confirmVoucher(r) {
  const co = coById(r.company), b = brand(co), a = agentOf(r), direct = r.direct && !r.agent;
  const TH2 = `padding:8px 10px;background:${b.color};color:#fff;text-align:left;font-size:11px;font-weight:700;letter-spacing:.04em;text-transform:uppercase`;
  const fee = l => /bank|card charge|card fee|bank charge|transfer fee/i.test(l.desc || '');
  const all = flatLines(r).filter(l => !fee(l)), hot = all.filter(l => l.sec === 'hotels'), oth = all.filter(l => l.sec !== 'hotels');
  const bal = totals(r).sell - received(r) - credited(r);
  const st = l => l.conf && !/^confirmed$/i.test(l.conf) ? l.conf : (/cancel/i.test(r.status || '') ? 'Cancelled' : 'Confirmed');
  const rooms = lines(r.rooming);
  const hRows = (r.hotelsIncluded === false ? [] : (r.hotels || [])).map((h, i) => { const s = S.suppliers.find(x => x.id === h.supplierId) || {}; const n = nightsBetween(h.checkIn, h.checkOut); const nr = ROOM_TYPES.reduce((x, [k]) => x + num(h.rooms?.[k]?.n), 0); const l = hot.find(x => x.idx === i) || {};
    return `<tr><td style="${TD};white-space:nowrap">${esc(short(h.checkIn))} – ${esc(dmy(h.checkOut))}</td><td style="${TD}"><b>${esc(h.name || s.name || 'Hotel')}</b>${s.address || h.address || h.city ? `<br><span style="color:#6B7686">${esc(s.address || h.address || h.city)}</span>` : ''}</td><td style="${TD}">${n} night${n === 1 ? '' : 's'}${nr ? ` · ${nr} room${nr === 1 ? '' : 's'}` : ''}${h.category ? ' · ' + esc(h.category) : ''}${h.meal ? ' · ' + esc(h.meal) : ''}</td><td style="${TD}">${esc(st(l))}</td></tr>`; }).join('');
  const body = grid4([[direct ? 'Client' : 'Agent', direct ? (r.clientName || r.lead || a.name) : a.name, 'Date', dmy(today())], ['Tour no.', r.no, direct ? 'Pax' : 'Agent ref.', direct ? paxTxt(r) : r.agentRef], ...(direct ? [] : [['Lead guest', leadOf(r), 'Pax', paxTxt(r)]]), ['Arrival', `${longDate(r.arrival)}${r.flightIn ? ' · ' + r.flightIn : ''}`, 'Departure', `${longDate(r.departure)}${r.flightOut ? ' · ' + r.flightOut : ''}`], ['Nationality', r.nationality, direct ? 'Payment' : 'Status', direct ? (bal <= 0.005 ? 'Paid in full' : 'Balance ' + fmt(bal, r.currency)) : (r.status || 'Confirmed')]])
    + subBar(b, rooms.length ? 'Rooming list' : 'Guest names') + (rooms.length ? `<table style="width:100%;border-collapse:collapse">${rooms.map((g, i) => { const m = g.match(/^\s*(room\s*\d+)\s*[:\-–]\s*(.*)$/i); return `<tr><td style="${TD};width:17%;color:#6B7686">${esc(m ? m[1] : 'Room ' + (i + 1))}</td><td style="${TD};font-weight:600">${esc(m ? m[2] : g)}</td></tr>`; }).join('')}</table>` : `<div style="padding:8px;font-size:12px;font-weight:600">${esc(guestNames(r))}</div>`)
    + (hRows ? subBar(b, 'Hotels') + `<table style="width:100%;border-collapse:collapse"><tr><th style="${TH2}">Dates</th><th style="${TH2}">Hotel</th><th style="${TH2}">Details</th><th style="${TH2}">Status</th></tr>${hRows}</table>` : '')
    + (oth.length ? subBar(b, hRows ? 'Other services' : 'Services') + `<table style="width:100%;border-collapse:collapse"><tr><th style="${TH2}">Date</th><th style="${TH2}">Service</th><th style="${TH2}">Status</th></tr>${oth.map(l => `<tr><td style="${TD};white-space:nowrap">${esc(dmy(l.date))}</td><td style="${TD}">${l.type && l.type !== 'Other' ? `<b>${esc(l.type)}</b> · ` : ''}${esc(l.desc)}</td><td style="${TD}">${esc(st(l))}</td></tr>`).join('')}</table>` : '')
    + ((r.program || []).length ? subBar(b, 'Itinerary') + `<table style="width:100%;border-collapse:collapse;font-size:11.5px">${r.program.map((d, i) => `<tr><td style="${TD};white-space:nowrap;width:90px"><b>Day ${String(i + 1).padStart(2, '0')}</b><br>${esc(short(dayDate(r, i)))}</td><td style="${TD}"><b>${esc(d.title || '')}</b>${d.overnight ? ` · Overnight ${esc(d.overnight)}` : ''}</td></tr>`).join('')}</table>` : '')
    + (r.clientNote ? subBar(b, 'Notes for you') + `<div style="padding:8px;white-space:pre-line;font-size:12px">${esc(r.clientNote)}</div>` : '')
    + subBar(b, 'Important notes') + `<ul style="margin:6px 0 0 18px;padding:0;font-size:11px;line-height:1.7">${['Please carry this voucher and copies of the passports.', 'Hotel check-in from 14:00 and check-out until 12:00 unless arranged otherwise.', 'Any change to the program must be confirmed with us in advance.'].map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
  return voucherShell(co, 'Booking confirmation voucher', body);
}

/* ---------- itinerary (bilingual-ready, as in the Sri Lanka Escape / Grand Tour PDFs) ---------- */
/* itinerary: clean and easy to read, no photos, the company logo and details, in English or in Arabic (one language per document) */

/* Arabic itineraries: every English text is translated to Arabic (Google Translate), cached in the browser; hotel names stay in English */
const AR_KEY = 'lc_ar_cache';
let AR_C = null; const arCache = () => { if (AR_C) return AR_C; try { AR_C = JSON.parse(localStorage.getItem(AR_KEY) || '{}'); } catch (e) { AR_C = {}; } return AR_C; };
const AR_G = { 'Private air-conditioned vehicle with chauffeur': 'سيارة خاصة مكيّفة مع سائق', 'Private air-conditioned vehicle with English-speaking chauffeur guide': 'سيارة خاصة مكيّفة مع سائق مرشد يتحدث الإنجليزية', 'Private air-conditioned vehicle with Arabic-speaking chauffeur guide': 'سيارة خاصة مكيّفة مع سائق مرشد يتحدث العربية', 'English-speaking national guide throughout the tour': 'مرشد سياحي وطني يتحدث الإنجليزية طوال الجولة', 'Arabic-speaking national guide throughout the tour': 'مرشد سياحي وطني يتحدث العربية طوال الجولة', 'Sri Lanka tour': 'رحلة سريلانكا', 'Bali tour': 'رحلة بالي', 'Maldives tour': 'رحلة المالديف', 'Thailand tour': 'رحلة تايلاند', 'Malaysia tour': 'رحلة ماليزيا', 'Indonesia tour': 'رحلة إندونيسيا', 'Sri Lanka': 'سريلانكا', Indonesia: 'إندونيسيا', Bali: 'بالي', Maldives: 'المالديف', Thailand: 'تايلاند', Malaysia: 'ماليزيا', UAE: 'الإمارات', Airport: 'المطار', Colombo: 'كولومبو', Negombo: 'نيجومبو', Kandy: 'كاندي', 'Nuwara Eliya': 'نوارا إليا', Ella: 'إيلا', Bentota: 'بينتوتا', Beruwala: 'بيرووالا', Kalutara: 'كالوتارا', Ahungalla: 'أهونغالا', Hikkaduwa: 'هيكادوا', Galle: 'غالي', Unawatuna: 'أوناواتونا', Mirissa: 'ميريسا', Weligama: 'ويليغاما', Tangalle: 'تانغالي', Koggala: 'كوغالا', Yala: 'يالا', Tissamaharama: 'تيساماهاراما', Sigiriya: 'سيجيريا', Dambulla: 'دامبولا', Habarana: 'هابارانا', Polonnaruwa: 'بولوناروا', Anuradhapura: 'أنورادابورا', Trincomalee: 'ترينكومالي', Pasikudah: 'باسيكودا', Jaffna: 'جافنا', Kitulgala: 'كيتولغالا', Kithulgala: 'كيتولغالا', Hatton: 'هاتون', Haputale: 'هابوتالي', Bandarawela: 'باندارويلا', 'Horton Plains': 'سهول هورتون', Udawalawe: 'أوداوالاوي', Pinnawala: 'بيناوالا', Wellawaya: 'ويلاوايا', Ubud: 'أوبود', Seminyak: 'سيمينياك', Kuta: 'كوتا', 'Nusa Dua': 'نوسا دوا', Jimbaran: 'جيمباران', Uluwatu: 'أولواتو', Sanur: 'سانور', Canggu: 'تشانغو', 'Nusa Penida': 'نوسا بينيدا', Kintamani: 'كينتاماني', Bedugul: 'بيدوغول', 'Gili Trawangan': 'جيلي تراوانغان', Lombok: 'لومبوك', Jakarta: 'جاكرتا', Bangkok: 'بانكوك', Phuket: 'بوكيت', Krabi: 'كرابي', Pattaya: 'باتايا', 'Kuala Lumpur': 'كوالالمبور', Langkawi: 'لنكاوي',
  BB: 'الإفطار', Breakfast: 'الإفطار', 'Meal plans': 'خطط الوجبات', 'Bed and breakfast': 'المبيت مع الإفطار', 'Room only – No meals': 'الغرفة فقط – بدون وجبات', 'Breakfast and dinner': 'الإفطار والعشاء', 'Breakfast, lunch and dinner': 'الإفطار والغداء والعشاء', 'Ocean view': 'إطلالة على المحيط', 'Sea view': 'إطلالة على البحر', 'City view': 'إطلالة على المدينة', 'Mountain view': 'إطلالة على الجبال', 'Lake view': 'إطلالة على البحيرة', 'Pool view': 'إطلالة على المسبح', 'Garden view': 'إطلالة على الحديقة', 'Lagoon view': 'إطلالة على البحيرة الساحلية', 'Hill view': 'إطلالة على التلال', 'River view': 'إطلالة على النهر', HB: 'نصف إقامة (إفطار وعشاء)', 'Half board': 'نصف إقامة (إفطار وعشاء)', FB: 'إقامة كاملة (ثلاث وجبات)', 'Full board': 'إقامة كاملة (ثلاث وجبات)', AI: 'شامل كلياً', 'All inclusive': 'شامل كلياً', RO: 'الغرفة فقط', 'Room only': 'الغرفة فقط', 'Entrance fee': 'رسوم الدخول', 'Entrance fees': 'رسوم الدخول' };
const arOf = s => { s = String(s ?? '').trim(); if (!s || !/[A-Za-z]/.test(s)) return s; return AR_G[s] || (cfg().arDict || {})[s] || arCache()[s] || s; };
function arTexts(r) { const out = []; const add = v => { String(v || '').split('\n').map(x => x.replace(/^\s*[-•]\s*/, '').trim()).filter(x => x && /[A-Za-z]/.test(x)).forEach(x => out.push(x)); };
  [r.title, r.subtitle, ...(r.destinations || []), r.destination, r.inclusions, r.exclusions, r.terms, r.itinerary, r.days].forEach(add);
  (r.program || []).forEach(d => { [d.title, d.description, d.overnight, d.meals].forEach(add); String(d.overnight || '').split(/[,·(]/).forEach(add); });
  (r.route || []).forEach(x => { add(x.from); add(x.to); (x.acts || []).forEach(a => add(a.name)); });
  (r.hotels || []).forEach(h => { add(h.category); add(h.meal); });
  ['Airport', 'Entrance fee', 'Entrance fees', 'BB', 'HB', 'FB', 'AI', 'RO', 'Breakfast', 'Half board', 'Full board', 'All inclusive'].forEach(add);
  return [...new Set(out)]; }
export { arOf };
export async function arPrepList(list) { return arPrep({ inclusions: list.filter(Boolean).join('\n') }); }
export const arMissing = r => arTexts(r).filter(x => !AR_G[x] && !(cfg().arDict || {})[x] && !arCache()[x]);
export const arAll = r => arTexts(r).filter(x => !AR_G[x]).map(x => [x, arOf(x)]);
export async function arPrep(r) { const miss = arMissing(r); if (!miss.length) return true; const c = arCache();
  const one = async q => { try { const j = await (await fetch('https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=ar&dt=t&q=' + encodeURIComponent(q))).json(); const t = (j[0] || []).map(x => x[0]).join('').trim(); if (t) c[q] = t; } catch (e) { } };
  for (let i = 0; i < miss.length; i += 8) await Promise.all(miss.slice(i, i + 8).map(one));
  try { localStorage.setItem(AR_KEY, JSON.stringify(c)); } catch (e) { } return !arMissing(r).length; }

/* stops on the way: a sight named after a place between the start and the end of the day (Colombo → Pinnawala → Kandy) */
const WAY = ['Pinnawala', 'Matale', 'Peradeniya', 'Ramboda', 'Ambuluwawa', 'Hakgala', 'Kithulgala', 'Kitulgala', 'Dambulla', 'Sigiriya', 'Habarana', 'Polonnaruwa', 'Minneriya', 'Kaudulla', 'Anuradhapura', 'Ella', 'Udawalawe', 'Yala', 'Galle', 'Bentota', 'Kosgoda', 'Madu River', 'Balapitiya', 'Hikkaduwa', 'Unawatuna', 'Mirissa', 'Weligama', 'Negombo', 'Kalutara', 'Nuwara Eliya', 'Tanah Lot', 'Tegallalang', 'Kintamani', 'Bedugul', 'Jatiluwih', 'Tirta Empul', 'Mengwi', 'Celuk', 'Ubud', 'Uluwatu'];
const wayOf = n => /galle face/i.test(n || '') ? '' : WAY.find(w => new RegExp('\\b' + w + '\\b', 'i').test(n || '')) || '';
/* about how long a visit takes: [hours, as text] */
const VISIT = [[/pinnawala|elephant orphanage/i, '1½–2'], [/spice/i, '1'], [/temple of the tooth.*city/i, '2–3'], [/temple of the tooth|dalada/i, '1½'], [/train/i, '3'], [/kandy city|city tour.*kandy|kandy.*city/i, '2'], [/peradeniya|botanical/i, '1½–2'], [/ramboda|falls|waterfall/i, '½'], [/tea (factory|estate|plantation)/i, '1'], [/gregory/i, '1'], [/nuwara eliya city|little england/i, '2'], [/hakgala/i, '1½'], [/horton/i, '4'], [/sigiriya|lion rock/i, '3'], [/pidurangala/i, '2'], [/dambulla|cave temple/i, '1½'], [/safari|minneriya|kaudulla|yala|udawalawe|wilpattu/i, '3'], [/polonnaruwa/i, '3'], [/anuradhapura/i, '3–4'], [/village tour/i, '2–3'], [/colombo city|city tour/i, '3'], [/gem|silk|batik|wood ?carv|handicraft|factory|workshop|shopping/i, '1'], [/galle fort|galle/i, '2'], [/turtle/i, '1'], [/madu river|river safari|boat/i, '1½'], [/whale|dolphin/i, '4–5'], [/nine arch/i, '1'], [/little adam/i, '2'], [/ambuluwawa/i, '1½'], [/rafting/i, '2–3'], [/ayurved|spa|massage/i, '1–2'], [/tanah lot/i, '2'], [/tegallalang|rice terrace|jatiluwih/i, '1½'], [/monkey forest/i, '1'], [/tirta empul|temple/i, '1'], [/kecak|dance|show/i, '1½'], [/swing/i, '1½']];
const visitHrs = n => (VISIT.find(([re]) => re.test(n || '')) || [])[1] || '';
const hrsTx = (v, AR) => !v ? '' : AR ? (v === '½' ? 'حوالي نصف ساعة' : v === '1' ? 'حوالي ساعة' : v === '2' ? 'حوالي ساعتين' : `حوالي ${v} ساعات`) : (v === '½' ? 'about 30 minutes' : `about ${v} hour${v === '1' ? '' : 's'}`);
/* "Total for 2 adults and 2 children in 2 double rooms" – the group / family price line */
function grpLabel(r, AR) { const A = num(r.adults) || 0, C = num(r.children) || 0, h = (r.hotels || []).find(x => ['SGL', 'DBL', 'TPL'].some(k => num(x.rooms?.[k]?.n) > 0));
  const RM = [['DBL', 'double', ['غرفة مزدوجة', 'غرفتين مزدوجتين', 'غرف مزدوجة', 'غرفة مزدوجة']], ['SGL', 'single', ['غرفة فردية', 'غرفتين فرديتين', 'غرف فردية', 'غرفة فردية']], ['TPL', 'triple', ['غرفة ثلاثية', 'غرفتين ثلاثيتين', 'غرف ثلاثية', 'غرفة ثلاثية']]];
  const arN = (n, w) => n === 1 ? w[0] : n === 2 ? w[1] : n <= 10 ? `${n} ${w[2]}` : `${n} ${w[3]}`; // Arabic number agreement: 1, 2 (dual), 3–10 (plural), 11+ (singular)
  const rooms = h ? RM.map(([k, en, ar]) => { const n = num(h.rooms?.[k]?.n); return n ? (AR ? arN(n, ar) : `${n} ${en} room${n === 1 ? '' : 's'}`) : ''; }).filter(Boolean) : [];
  if (AR) { const ad = A ? arN(A, ['شخص بالغ', 'شخصين بالغين', 'أشخاص بالغين', 'شخصاً بالغاً']) : ''; const ch = C ? arN(C, ['طفل', 'طفلين', 'أطفال', 'طفلاً']) : '';
    return `السعر الإجمالي ${!A ? 'للمجموعة' : /^\d/.test(ad) ? 'لـ ' + ad : 'ل' + ad}${ch ? ' و' + ch : ''}${rooms.length ? ' في ' + rooms.join(' و') : ''}`; }
  return `Total for ${A ? `${A} adult${A === 1 ? '' : 's'}` : 'the group'}${C ? ` and ${C} child${C === 1 ? '' : 'ren'}` : ''}${rooms.length ? ` in ${rooms.join(' + ')}` : ''}`; }
const IT_L = {
  en: { days: (d, n) => `${d} days · ${n} nights`, price: 'Package price', pp: 'per person in a double room', oS: 'Per person in a single room', oD: 'Per person in a double room', oT: 'Per person in a triple room', oC: 'Per child', oG: 'Total for the group / family', oP: 'Per person', ppS: 'per person in a single room', ppT: 'per person in a triple room', ppX: 'per person', route: 'Your route', itin: 'Day by day', day: 'Day', overnight: 'Overnight', hotels: 'Hotels', similar: 'or similar', nights: 'nights', inc: 'Included', exc: 'Not included', terms: 'Terms & conditions', valid: 'Valid until', book: 'For bookings', feeIn: 'entrance included', feeOut: 'entrance not included', ppl: 'per person', fees: 'Entrance fees', fee: 'Entrance fee', approx: 'approx.' },
  ar: { days: (d, n) => `${d} أيام · ${n} ليالٍ`, price: 'سعر الباقة', pp: 'للشخص في غرفة مزدوجة', oS: 'سعر الشخص في غرفة فردية', oD: 'سعر الشخص في غرفة مزدوجة', oT: 'سعر الشخص في غرفة ثلاثية', oC: 'سعر الطفل', oG: 'السعر الإجمالي للمجموعة / العائلة', oP: 'سعر الشخص', ppS: 'للشخص في غرفة فردية', ppT: 'للشخص في غرفة ثلاثية', ppX: 'للشخص', route: 'مسار الرحلة', itin: 'البرنامج اليومي', day: 'اليوم', overnight: 'المبيت في', hotels: 'الفنادق', similar: 'أو ما يماثله', nights: 'ليالٍ', inc: 'يشمل', exc: 'لا يشمل', terms: 'الشروط والأحكام', valid: 'صالح حتى', book: 'للحجز', feeIn: 'رسوم الدخول مشمولة', feeOut: 'رسوم الدخول غير مشمولة', ppl: 'للشخص', fees: 'رسوم الدخول', fee: 'رسوم دخول', approx: 'تقريباً' } };
function itinDoc(r, priced, brochure, lang = 'en') {
  const co = coById(r.company), b = brand(co), t = brochure ? null : totals(r), qc = r.currency, L = IT_L[lang] || IT_L.en, AR = lang === 'ar';
  // agent copies: their own logo, or no logo; price shown or not
  const AB = r._agentBrand, NOLOGO = !!r._noLogo, SHOWP = priced && !r._noPrice, COVER = (priced || !!AB) && !NOLOGO; if (AB) b.logo = AB.logo || '';
  const T = (en, ar) => !AR ? en : ar ? ar : String(en || '').split('\n').map(l => { const m = l.match(/^(\s*[-•]\s*)?(.*)$/); return (m[1] ? '• ' : '') + arOf(m[2]); }).join('\n'); // Arabic text when given, otherwise translated
  const P = v => AR ? arOf(v) : v;
  const AM = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'], AD = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  const arD = (iso, full) => { if (!iso) return ''; const d = new Date(String(iso).slice(0, 10) + 'T00:00:00Z'); if (isNaN(d)) return iso; return (full ? AD[d.getUTCDay()] + ' ' : '') + d.getUTCDate() + ' ' + AM[d.getUTCMonth()] + (full ? ' ' + d.getUTCFullYear() : ''); };
  const sh = v => AR ? arD(v) : short(v), pd = v => AR ? arD(v, 1) : prettyDate(v);
  const msTxt = (r.misc || []).map(m => (m.desc ? `${m.item && m.item !== 'Other' ? m.item + ': ' : ''}${m.desc}` : (m.item !== 'Other' ? m.item : '')).trim()).filter(Boolean);
  const unMisc = t => msTxt.reduce((x, m) => x.split(m + '. ').join('').split(m + '.').join(''), String(t || '')).replace(/\s{2,}/g, ' ').trim();
  const pr = (r.program || []).map(d => msTxt.length ? { ...d, description: unMisc(d.description) } : d), dest = (r.destinations || []).join(' & ') || r.destination || '';
  const nights = brochure ? num(r.nights) : (r.arrival && r.departure ? nightsBetween(r.arrival, r.departure) : pr.length ? pr.length - 1 : 0);
  const hotels = brochure ? [] : (r.hotelNames || (r.hotelsIncluded === false ? [] : r.hotels || []));
  const C = b.color, BODY = AR ? 'font-family:CurSym,Tajawal,Arial,sans-serif;font-size:14px;line-height:1.7' : 'font-family:CurSym,Arial,Helvetica,sans-serif;font-size:13px;line-height:1.55';
  const keep = x => `<div style="page-break-inside:avoid;break-inside:avoid">${x}</div>`;
  const secs = []; const sec = title => (secs.push(title), `<div style="margin:22px 0 8px;page-break-after:avoid;break-after:avoid;padding-bottom:5px;border-bottom:2px solid ${C};font-size:${AR ? 18 : 16}px;font-weight:700;color:${C}">${title}</div>`);
  let h = `<div dir="${AR ? 'rtl' : 'ltr'}" style="${BODY};color:#1F2A37">`;
  // cover page: a destination photo, our logo on it, and "<Destination> Offer" in the corner
  { const ctry0 = (r.destinations || [])[0] || r.destination || ''; const cov = coverFor(r, ctry0);
    if (COVER && !brochure && cov) { const isCv = brand(coById(r.company)).cv; const lg = AB ? (AB.logoCover === 'NAME' ? '' : AB.logoCover || AB.logo || '') : ABS(isCv ? 'brand/cv-logo-white.png' : 'brand/lc-logo-white.png');
      const bg = /^https?:/.test(cov) ? `<img src="${esc(cov)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover">` : photoTag(cov, 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover');
      h += `<div data-cover="1" dir="${AR ? 'rtl' : 'ltr'}" style="font-family:${AR ? 'Tajawal,' : ''}Poppins,Arial,sans-serif;position:relative;height:268mm;border-radius:6px;overflow:hidden;background:#0F4C5C;page-break-after:always;break-after:page;margin-bottom:12px">${bg}
        <div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.6) 0%,rgba(0,0,0,.25) 18%,rgba(0,0,0,0) 32%,rgba(0,0,0,0) 60%,rgba(0,0,0,.6) 100%)"></div>
        ${!lg ? (AB?.name ? `<div style="position:absolute;top:34px;left:36px;color:#fff;font-size:26px;font-weight:700;text-shadow:0 2px 10px rgba(0,0,0,.5)">${esc(AB.name)}</div>` : '') : AB && !AB.logoCover ? `<div style="position:absolute;top:30px;left:32px;background:rgba(255,255,255,.95);border-radius:10px;padding:10px 14px"><img src="${esc(lg)}" alt="" style="height:62px;max-width:220px;object-fit:contain;display:block"></div>` : AB ? `<img src="${esc(lg)}" alt="" style="position:absolute;top:34px;left:36px;height:80px;max-width:260px;object-fit:contain;filter:drop-shadow(0 1px 2px rgba(0,0,0,.6)) drop-shadow(0 3px 10px rgba(0,0,0,.45))">` : `<img src="${esc(lg)}" alt="" style="position:absolute;top:34px;left:36px;height:80px;filter:drop-shadow(0 1px 2px rgba(0,0,0,.6)) drop-shadow(0 3px 10px rgba(0,0,0,.45))">`}
        <div style="position:absolute;bottom:34px;${AR ? 'left' : 'right'}:36px;text-align:${AR ? 'left' : 'right'};color:#fff;text-shadow:0 2px 10px rgba(0,0,0,.4)">
          <div style="font-size:30px;font-weight:700;line-height:1.1">${esc(AR ? 'رحلة ' + arOf(ctry0) : ctry0 + ' Tour')}</div>
          ${r.arrival ? `<div style="font-size:15px;margin-top:8px">${esc(pd(r.arrival))} – ${esc(pd(r.departure))}</div>` : ''}<div style="font-size:13px;opacity:.9;margin-top:3px">${nights ? esc(L.days(nights + 1, nights)) : ''}${r.no ? ` · ${AR ? 'رقم العرض' : 'Quotation'} <span dir="ltr">${esc(r.no)}</span>` : ''}</div></div></div>%%TOC%%`; } }
  // header: logo and company on one side, trip title on the other
  const head = `<div style="margin:0 0 4px;font-size:12px;font-weight:700;letter-spacing:${AR ? 0 : '.08em'};color:${C};text-transform:${AR ? 'none' : 'uppercase'}">${nights ? L.days(nights + 1, nights) : ''}${dest ? ' · ' + esc(AR ? (r.destinations || [r.destination]).map(arOf).join(' و ') : dest) : ''}</div>
    <div style="font-size:${AR ? 26 : 24}px;font-weight:700;color:#111827;line-height:1.25">${esc(AR && !r.title && !r.titleAr ? 'رحلة ' + (r.destinations || [r.destination]).filter(Boolean).map(arOf).join(' و ') : T(r.title || dest + ' tour', r.titleAr))}</div>${r.subtitle ? `<div style="color:#4B5563;font-size:14px">${esc(T(r.subtitle, r.subtitleAr))}</div>` : ''}${!brochure && r.arrival ? `<div style="color:#4B5563;margin-top:2px">${esc(pd(r.arrival))} – ${esc(pd(r.departure))}</div>` : ''}`;
  // the logo sits on the same line as the tour name
  h += (priced || AB) && !NOLOGO && b.logo ? `<table style="width:100%;border-collapse:collapse;margin:4px 0 0"><tr><td style="vertical-align:middle">${head}</td><td style="vertical-align:middle;text-align:${AR ? 'left' : 'right'};width:210px"><img src="${esc(b.logo)}" alt="" style="max-height:70px;max-width:200px"></td></tr></table>` : `<div style="margin-top:8px">${head}</div>`;
  const price = SHOWP ? (r._priceFrom ? num(r._priceFrom) : t ? t.perPax : num(r.priceFrom)) : 0;
  const pick = SHOWP && !brochure && !r._occ && !r._priceFrom && r.priceShow ? shownPrices(r, t) : null; const occ = pick && pick.length ? pick : SHOWP && !brochure ? (r._occ ? r._occ : !r._priceFrom ? occPrices(r, t) : []) : []; const multi = occ.length > 1 || !!(pick && pick.length);
  if (price && multi) h += `<table style="width:100%;border-collapse:collapse;margin:16px 0 0;background:${C};color:#fff"><tr><td colspan="2" style="padding:12px 18px 4px;font-size:13px">${L.price}</td></tr>${occ.map(o => `<tr><td style="padding:4px 18px;font-size:13px;opacity:.95">${(o.k === 'GRP' ? grpLabel(r, AR) : { SGL: L.oS, DBL: L.oD, TPL: L.oT, CHD: L.oC, PP: L.oP }[o.k])}</td><td style="padding:4px 18px;text-align:${AR ? 'left' : 'right'};font-size:19px;font-weight:700" dir="ltr">${esc(fmt(o.v, qc))}</td></tr>`).join('')}<tr><td colspan="2" style="padding:0 0 8px"></td></tr></table>`;
  else if (price) h += `<table style="width:100%;border-collapse:collapse;margin:16px 0 0;background:${C};color:#fff"><tr><td style="padding:14px 18px;font-size:13px">${L.price}<br><span style="opacity:.85;font-size:12px">${(() => { const occ = new Set((r.hotels || []).flatMap(h => ['SGL', 'DBL', 'TPL'].filter(k => num(h.rooms?.[k]?.n) > 0))); return occ.size === 1 ? (occ.has('SGL') ? L.ppS : occ.has('TPL') ? L.ppT : L.pp) : occ.size > 1 ? L.ppX : L.pp; })()}</span></td><td style="padding:14px 18px;text-align:${AR ? 'left' : 'right'};font-size:24px;font-weight:700" dir="ltr">${esc(fmt(price, qc))}</td></tr></table>`;
  // route map and drive times
  const rt = Array.isArray(r.route) && r.route.length ? r.route : null; const ctry = (r.destinations || [])[0] || r.destination || '';
  const places = rt ? [rt[0].from, ...rt.map(x => x.to)] : ['Airport', ...pr.map(d => String(d.overnight || '').split(/[,·(]/).pop().trim()).filter(Boolean), 'Airport'];
  const drive = i => { const x = rt?.[i]; if (!x || !x.from || !x.to || x.from === x.to) return '';  const arTx = v => v.replace('about', 'حوالي').replace(' km', ' كم').replace('approx.', 'حوالي').replace(/(\S+) hours?/, (m, n) => n + (/½/.test(n) || +n > 2 ? ' ساعات' : ' ساعة')).replace(/(\d+) minutes/, '$1 دقيقة');
    const st = [x.from, ...wayStops(i), x.to]; return AR ? `<div style="color:#4B5563;font-size:12.5px;margin:2px 0 4px">${st.map(v => esc(arOf(v))).join(' ← ')}</div>` : `<div style="color:#4B5563;font-size:12px;margin:2px 0 4px">${st.map(esc).join(' → ')}</div>`; };
  const wayStops = i => { const x = rt?.[i] || {}; const out = []; for (const a of (x.acts || [])) { const w = wayOf(a.name); if (w && w !== x.from && w !== x.to && !out.includes(w) && !String(x.to || '').includes(w) && !String(x.from || '').includes(w)) out.push(w); } return out; };
  const map = routeSvg(places, ctry, C, 420, 380, AR ? arOf : null, { numbered: true });
  // numbered list next to the map, in the same colours, with the days spent there
  const stopsL = routeStops(places, ctry);
  const arTx2 = v => v.replace('about ', '').replace(' km', ' كم').replace('approx. ', '').replace(/(\S+) hours?/, (m, n) => n + (/½/.test(n) || +n > 2 ? ' ساعات' : ' ساعة')).replace(/(\d+) minutes/, '$1 دقيقة');
  // one line per area: number, name, and the drive that gets there (from · km · time)
  const legOf = v => { const x = rt?.[v - 1]; if (!x || !x.from || x.from === x.to) return ''; const via = wayStops(v - 1); return AR ? `من ${arOf(x.from)}${via.length ? ' عبر ' + via.map(arOf).join('، ') : ''}` : `from ${x.from}${via.length ? ' via ' + via.join(', ') : ''}`; const tx = (driveTime(x.from, x.to, x.km).split(' · ')[1] || ''); return AR ? `${'من'} ${arOf(x.from)} · ${num(x.km)} كم · ${arTx2(tx).replace(/^2 ساعة$/, 'ساعتان').replace(/^1 ساعة$/, 'ساعة')}` : `from ${x.from} · ~${num(x.km)} km · ${tx.replace('approx. ', '~')}`; };
  const lrow = (u, v) => `<tr><td style="padding:6px 0;width:30px;vertical-align:middle"><span style="display:inline-block;width:22px;height:22px;line-height:22px;border-radius:50%;background:${u.color};color:#fff;font-weight:700;font-size:12px;text-align:center;font-family:Arial">${u.n}</span></td><td style="padding:6px 4px;vertical-align:middle;font-size:12px;white-space:nowrap"><b style="color:#111827">${esc(AR ? arOf(u.p) : u.p)}</b>${legOf(v) ? ` <span style="color:#6B7280">· ${esc(legOf(v))}</span>` : ''}</td></tr>`;
  const kmAll = (rt || []).reduce((a, x) => a + (x.from && x.to && x.from !== x.to ? num(x.km) : 0), 0);
  const lastV = places.length - 1, lastU = stopsL.find(u => u.visits.includes(lastV));
  const legend = stopsL.map(u => lrow(u, u.visits[0])).join('') + (lastU && lastU.visits[0] !== lastV && legOf(lastV) ? lrow(lastU, lastV) : '') + '';
  // entrance fees: included ones are in the price; the others with their price per person
  const ppx = a => { const v = num(a.price); if (!v) return ''; const k = rateTo(a.cur || 'LKR', r); return isNaN(k) ? fmt(v, a.cur || 'LKR') : fmt(Math.ceil(v * k), qc || 'AED'); };
  const acts = (rt || []).flatMap((x, i) => (x.acts || []).filter(a => a.name).map(a => ({ ...a, day: i })));
  const actsIn = acts.filter(a => (a.fee || 'yes') !== 'no'), actsOut = acts.filter(a => a.fee === 'no');
  const visits = i => { const l = acts.filter(a => a.day === i); return l.length ? `<div style="font-size:12.5px;margin:4px 0">${l.map(a => { const hv = hrsTx(a.hrs || visitHrs(a.name), AR); return `<div>• ${esc(P(a.name))}${hv ? ` <span style="color:#6B7280">· ${esc(hv)}</span>` : ''}</div>`; }).join('')}</div>` : ''; };
  const _old_visits = i => { const l = acts.filter(a => a.day === i); return l.length ? `<div style="font-size:12.5px;margin:4px 0">${l.map(a => `<div>• ${esc(P(a.name))} <span style="color:${a.fee === 'no' ? '#B42318' : '#067647'}">(${a.fee === 'no' ? `${L.feeOut}${ppx(a) ? ': <span dir="ltr">' + esc(ppx(a)) + '</span> ' + L.ppl : ''}` : L.feeIn})</span></div>`).join('')}</div>` : ''; };
  // approximate distances and drive times next to the map
  const legs = (rt || []).map((x, i) => ({ i, x })).filter(({ x }) => x.from && x.to && x.from !== x.to && num(x.km));
  const kmTot = legs.reduce((a, { x }) => a + num(x.km), 0);
  const legTbl = legs.length ? `<table style="width:100%;border-collapse:collapse;font-size:11.5px;margin-top:6px"><tr>${['day', 'route', 'km', 'time'].map((k, j) => `<th style="text-align:${j > 1 ? (AR ? 'left' : 'right') : (AR ? 'right' : 'left')};padding:4px 6px;border-bottom:1px solid #D0D5DD;color:#4B5563;font-weight:600">${AR ? { day: 'اليوم', route: 'الطريق', km: 'المسافة', time: 'مدة القيادة' }[k] : { day: 'Day', route: 'Route', km: 'Distance', time: 'Drive time' }[k]}</th>`).join('')}</tr>${legs.map(({ i, x }) => { const tx = driveTime(x.from, x.to, x.km).split(' · ')[1] || ''; return `<tr><td style="padding:3px 6px;border-bottom:1px solid #EEF0F3">${i + 1}</td><td style="padding:3px 6px;border-bottom:1px solid #EEF0F3">${AR ? esc(arOf(x.from)) + ' ← ' + esc(arOf(x.to)) : esc(x.from) + ' → ' + esc(x.to)}</td><td style="padding:3px 6px;border-bottom:1px solid #EEF0F3;text-align:${AR ? 'left' : 'right'}" dir="ltr">${AR ? '' : '~'}${num(x.km)} ${AR ? 'كم' : 'km'}</td><td style="padding:3px 6px;border-bottom:1px solid #EEF0F3;text-align:${AR ? 'left' : 'right'}">${esc(AR ? arTx2(tx) : tx.replace('approx. ', '~'))}</td></tr>`; }).join('')}<tr><td></td><td style="padding:4px 6px;font-weight:600">${AR ? 'المجموع التقريبي' : 'Total (approx.)'}</td><td style="padding:4px 6px;text-align:${AR ? 'left' : 'right'};font-weight:600" dir="ltr">${AR ? '' : '~'}${kmTot} ${AR ? 'كم' : 'km'}</td><td></td></tr></table><div style="font-size:10.5px;color:#6B7280;margin-top:2px">${AR ? 'المسافات والأوقات تقريبية وقد تختلف حسب حركة السير.' : 'Distances and times are approximate and depend on traffic and stops.'}</div>` : '';
  if (map) h += sec(L.route) + `<div style="page-break-inside:avoid"><table dir="ltr" style="width:100%;border-collapse:collapse"><tr><td style="vertical-align:middle;padding-right:18px" dir="${AR ? 'rtl' : 'ltr'}"><table style="border-collapse:collapse;width:100%">${legend}</table></td><td style="width:48%;vertical-align:middle">${map}</td></tr></table></div>`;
  if (pr.length) h += sec(L.itin) + pr.map((d, i) => `<div style="padding:10px 0;border-bottom:1px solid #E5E7EB;page-break-inside:avoid"><div style="font-size:12px;font-weight:700;color:${C}">${L.day} ${i + 1}${!brochure && dayDate(r, i) ? ' · ' + esc(sh(dayDate(r, i))) : ''}</div><div style="font-size:${AR ? 16 : 15}px;font-weight:700;color:#111827;margin:2px 0">${esc(T(d.title || '', d.titleAr))}</div>${drive(i)}${visits(i)}<div style="white-space:pre-line;color:#1F2A37">${esc(T(d.description || '', d.descriptionAr))}</div>${d.overnight ? `<div style="color:${C};font-weight:600;font-size:12.5px;margin-top:4px">${L.overnight} ${esc(AR ? String(d.overnight).split(/\s*,\s*/).map(arOf).join('، ') : d.overnight)}${d.meals ? ' · ' + esc(P(d.meals)) : ''}</div>` : ''}</div>`).join('');
  else if (r.days || r.itinerary) h += sec(L.itin) + `<div style="white-space:pre-line">${esc(T(brochure ? r.days : r.itinerary))}</div>`;
  if (hotels.length) h += keep(sec(L.hotels) + hotels.map(x => `<div style="padding:8px 0;border-bottom:1px solid #E5E7EB"><div style="font-size:12px;font-weight:700;color:${C}">${x.checkIn ? esc(sh(x.checkIn)) + ' – ' + esc(sh(x.checkOut)) + ' · ' + nightsBetween(x.checkIn, x.checkOut) + ' ' + L.nights : ''}</div><b>${esc(x.name)}</b> ${L.similar}<div style="color:#4B5563">${esc([x.category || (x.catSel && x.catSel !== '_other' ? x.catSel : ''), x.view, x.meal].filter(Boolean).map(P).join(' · '))}</div></div>`).join('') + (() => { const MW = { RO: 'Room only – No meals', BB: 'Bed and breakfast', HB: 'Breakfast and dinner', FB: 'Breakfast, lunch and dinner', AI: 'All inclusive' }; const used = [...new Set(hotels.map(x => String(x.meal || '').toUpperCase()).filter(m => MW[m]))]; return used.length ? `<div style="margin-top:8px;font-size:11px;color:#6B7280">${esc(AR ? arOf('Meal plans') : 'Meal plans')}: ${used.map(m => `${m} = ${esc(P(MW[m]))}`).join(' · ')}</div>` : ''; })());
  else if ((brochure && r.hotels) || r._hotelsText) h += keep(sec(L.hotels) + `<div style="white-space:pre-line">${esc(r._hotelsText || r.hotels)}</div>`);
  const list = (v, ok) => lines(v).map(x => `<div style="padding:3px 0"><span style="color:${ok ? '#067647' : '#B42318'};font-weight:700;margin-${AR ? 'left' : 'right'}:8px">${ok ? '✓' : '✗'}</span>${esc(x)}</div>`).join('');
  // one table of entrance fees: each visit once, included or its price per person
  const feeRows = []; const seen = new Set(); acts.forEach(a => { const k = String(a.name).trim().toLowerCase(); if (seen.has(k)) return; seen.add(k); feeRows.push(a); });
  if (feeRows.length && !brochure) h += keep(sec(L.fees) + `<table style="width:100%;border-collapse:collapse;font-size:12.5px"><tr><th style="text-align:${AR ? 'right' : 'left'};padding:6px 8px;background:${C};color:#fff;font-weight:600">${AR ? 'الزيارة' : 'Visit'}</th><th style="text-align:${AR ? 'left' : 'right'};padding:6px 8px;background:${C};color:#fff;font-weight:600">${L.fees}</th></tr>${feeRows.map(a => `<tr><td style="padding:5px 8px;border-bottom:1px solid #EEF0F3">${esc(P(a.name))}</td><td style="padding:5px 8px;border-bottom:1px solid #EEF0F3;text-align:${AR ? 'left' : 'right'};color:${a.fee === 'no' ? '#B42318' : '#067647'}">${a.fee === 'no' ? (ppx(a) ? `<span dir="ltr">${esc(ppx(a))}</span> ${L.ppl}` : (AR ? 'غير مشمولة' : 'Not included')) : (AR ? 'مشمولة' : 'Included')}</td></tr>`).join('')}</table>`);
  const incExtra = actsIn.length && !actsOut.length ? `\n${L.fees}` : '';
  const excExtra = actsOut.length ? `\n${L.fees}` : '';
  const inc0 = T(r.inclusions, r.inclusionsAr), exc1 = T(r.exclusions, r.exclusionsAr);
  const noFee = v => String(v || '').split('\n').filter(l => !/entrance fee|رسوم الدخول/i.test(l)).join('\n'); const exc0 = acts.length ? noFee(exc1) : exc1;
  if (inc0 || incExtra) h += keep(sec(L.inc) + list((acts.length ? noFee(inc0) : (inc0 || '')) + incExtra, true));
  if (exc0 || excExtra) h += keep(sec(L.exc) + list((exc0 || '') + excExtra, false));
  const terms = T(r.terms, r.termsAr);
  { const ctry1 = (r.destinations || [])[0] || r.destination || ''; const kn = KNOW[ctry1] || (/bali/i.test(dest) ? KNOW.Bali : null);
    if (kn && !brochure) { const i = AR ? 1 : 0; const nm = AR ? arOf(ctry1) : ctry1; const al = AR ? 'right' : 'left';
      h += `<div style="page-break-before:always;break-before:page"></div>` + sec(AR ? 'تعرّف على ' + nm : 'Know ' + nm)
        + `<table style="width:100%;border-collapse:separate;border-spacing:6px;margin:0 -6px">${[0, 4].map(o => `<tr>${kn.facts.slice(o, o + 4).map(f => `<td style="background:#F5F1E8;border-radius:6px;padding:8px 10px;vertical-align:top;width:25%"><div style="font-size:9.5px;color:#8A6A35;text-transform:${AR ? 'none' : 'uppercase'};letter-spacing:${AR ? 0 : '.08em'}">${esc(AR ? f[2] : f[0])}</div><div style="font-size:11.5px;font-weight:700;margin-top:2px">${esc(AR ? f[3] : f[1])}</div></td>`).join('')}</tr>`).join('')}</table>`
        + `<p style="font-size:12.5px;line-height:1.6;color:#374151;margin:10px 0 12px">${esc(kn.about[i])}</p>`
        + `<table style="width:100%;border-collapse:separate;border-spacing:8px 0;margin:0 -8px 12px;page-break-inside:avoid"><tr><td style="background:#ECF7F1;border-radius:6px;padding:10px 14px;vertical-align:top;width:50%"><div style="font-weight:700;color:#0B7A4B;margin-bottom:4px">✓ ${AR ? 'افعل' : 'Do'}</div>${kn.dos.map(x => `<div style="font-size:12px;padding:2px 0">• ${esc(x[i])}</div>`).join('')}</td><td style="background:#FCEFEA;border-radius:6px;padding:10px 14px;vertical-align:top"><div style="font-weight:700;color:#B4441F;margin-bottom:4px">✗ ${AR ? 'لا تفعل' : "Don't"}</div>${kn.donts.map(x => `<div style="font-size:12px;padding:2px 0">• ${esc(x[i])}</div>`).join('')}</td></tr></table>`
        + `<div style="page-break-inside:avoid"><div style="font-size:14px;font-weight:700;color:${C};margin:4px 0 6px">${AR ? 'كلمات مفيدة' : 'Words to learn'}</div><table style="width:100%;border-collapse:collapse;font-size:12px"><tr>${[AR ? 'العربية' : 'English', AR ? kn.lang[1] : kn.lang[0], AR ? 'النطق' : 'Say it'].map(x => `<th style="background:${C};color:#fff;text-align:${al};padding:6px 8px;font-weight:600">${x}</th>`).join('')}</tr>${kn.words.map(w => `<tr><td style="padding:5px 8px;border-bottom:1px solid #EEF0F3">${esc(AR ? w[1] : w[0])}</td><td style="padding:5px 8px;border-bottom:1px solid #EEF0F3;font-weight:600;color:${C}" dir="ltr">${esc(w[2])}</td><td style="padding:5px 8px;border-bottom:1px solid #EEF0F3;color:#6B7280;font-style:italic" dir="ltr">${esc(w[3])}</td></tr>`).join('')}</table></div>`; } }
  if (priced && terms) h += keep(sec(L.terms) + `<div style="white-space:pre-line;font-size:12.5px;color:#374151">${esc(terms)}</div>`);
  if (priced && t && r.validUntil) h += `<p style="color:#4B5563">${L.valid} <span dir="ltr">${esc(longDate(r.validUntil))}</span>.</p>`;
  if (AB && !NOLOGO && (AB.phone || AB.email)) h += `<table style="width:100%;border-collapse:collapse;margin-top:22px;background:#F3F6F9;border-${AR ? 'right' : 'left'}:4px solid ${C}"><tr><td style="padding:12px 16px;font-size:15px;font-weight:700;color:${C}">${esc(AB.name || L.book)}</td><td style="padding:12px 16px;text-align:${AR ? 'left' : 'right'};font-size:13px;line-height:1.6" dir="ltr"><b>${esc(AB.phone || '')}</b><br>${esc(AB.email || '')}</td></tr></table>`;
  else if (priced && !AB && !NOLOGO) h += `<table style="width:100%;border-collapse:collapse;margin-top:22px;background:#F3F6F9;border-${AR ? 'right' : 'left'}:4px solid ${C}"><tr><td style="padding:12px 16px;font-size:15px;font-weight:700;color:${C}">${L.book}${AR && !b.cv ? ' · السيلان للوجهات' : ''}</td><td style="padding:12px 16px;text-align:${AR ? 'left' : 'right'};font-size:13px;line-height:1.6" dir="ltr"><b>${esc(co.phone || '')}</b><br>${esc(co.resEmail || (b.cv ? co.email : 'reservation@leceylan.me') || '')}${co.web ? '<br>' + esc(co.web) : ''}</td></tr></table>`;
  const toc = secs.length ? `<div style="page-break-after:always;break-after:page;padding-top:10px"><div style="font-size:${AR ? 26 : 28}px;font-weight:700;color:${C}">${AR ? 'محتويات رحلتك' : 'Your journey'}</div><div style="color:#6B7280;font-size:13px;margin:4px 0 18px">${AR ? 'كل ما يخص رحلتك في هذا الملف' : 'Everything about your trip, in this file'}</div>${secs.map((x, n) => `<div style="display:flex;align-items:baseline;gap:16px;padding:12px 0;border-bottom:1px solid #EEF0F3"><span style="font-size:24px;font-weight:700;color:#E8A33D;width:44px" dir="ltr">${String(n + 1).padStart(2, '0')}</span><span style="font-size:16px;font-weight:600;color:#1F2A37">${x}</span></div>`).join('')}</div>` : '';
  return h.replace('%%TOC%%', toc) + '</div>';
}

/* ---------- airport paging sign and chauffeur log sheet ---------- */
function pagingDoc(r) {
  const d = ((r.destinations || [])[0] || r.destination || '').toLowerCase();
  const k = /bali|indonesia/.test(d) ? 'bali' : /maldiv/.test(d) ? 'maldives' : 'srilanka';
  const names = lines(r.paging || r.rooming).length ? lines(r.paging || r.rooming) : [r.lead || ''];
  const fs = names.length > 3 ? 54 : names.length > 1 ? 68 : 84; const bd = brand(coById(r.company));
  return `<style>.pgsign{position:relative;width:100%;aspect-ratio:297/210;overflow:hidden;background-size:100% 100%;background-repeat:no-repeat;font-family:Calibri,'Segoe UI',Arial,sans-serif}@media print{html,body{margin:0!important;padding:0!important;width:297mm;height:210mm;overflow:hidden}.pgsign{position:fixed;left:0;top:0;width:297mm;height:210mm;aspect-ratio:auto;margin:0}}</style><div class="pgsign" style="background-image:url('${esc(ABS('brand/paging-' + k + (bd.cv ? '-plain' : '') + '.jpg'))}')">${bd.cv ? `<img src="${esc(bd.logo)}" style="position:absolute;left:5%;top:5%;height:14%;max-width:28%;object-fit:contain;object-position:left center">` : ''}<div style="position:absolute;left:4%;right:4%;top:19%;bottom:31%;font-weight:700;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;color:${bd.cv ? bd.color : '#3F95D7'};font-size:${fs}px;line-height:1.25">${names.map((n, i) => `${i ? `<div>&amp;</div>` : ''}<div>${esc(n)}</div>`).join('')}</div></div>`;
}
function driverLog(r) {
  const co = coById(r.company), b = brand(co), pr = r.program || [], n = nightsBetween(r.arrival, r.departure);
  const dest = (r.destinations || []).join(' & ') || r.destination || '';
  const box = (k, v) => `<td style="padding:6px;border:1px solid #CCD3CC;font-weight:600;background:${b.soft};width:12%">${esc(k)}</td><td style="padding:6px;border:1px solid #CCD3CC;white-space:pre-line">${esc(v || '')}</td>`;
  const tr = r.transport?.[0] || {};
  const th = `padding:6px;border:1px solid #CCD3CC;background:${b.color};color:#fff;font-size:10.5px;text-align:left`, tdc = 'padding:6px;border:1px solid #CCD3CC;vertical-align:top;height:34px';
  const blank = (nc, n) => Array.from({ length: n }, () => `<tr>${Array.from({ length: nc }, () => `<td style="${tdc}"></td>`).join('')}</tr>`).join('');
  const notes = lines(r.driverNotes).length ? lines(r.driverNotes) : [`Meet the guests at the airport arrival hall with a name board.`, `Sightseeing is transport only unless entrance fees are listed as included.`, `Record start and end KM every day and fill the shopping list for every shop stop. Keep all receipts.`, `Any change to the program or incident – inform the office immediately on ${b.emergency}.`];
  return letterhead(co) + docTitle(b, 'Chauffeur log sheet') + `<div style="color:#4B5563;margin:-10px 0 12px">${esc(dest)}${n ? ` · ${n + 1} days / ${n} nights` : ''} · ${esc(short(r.arrival))} – ${esc(longDate(r.departure))}</div>
  <table style="width:100%;border-collapse:collapse;font-size:11px"><tr>${box('Guest name', guestNames(r))}${box('Pax', paxTxt(r))}${box('Booking ref', supRef(r))}</tr><tr>${box('Chauffeur name', r.driverName)}${box('Chauffeur mobile', r.driverMobile)}${box('Vehicle no.', r.vehicleNo)}</tr><tr>${box('Vehicle type', r.vehicleType || tr.vehicle)}${box('Arrival flight', [r.flightIn, longDate(r.arrival)].filter(Boolean).join('\n'))}${box('Departure flight', [r.flightOut, longDate(r.departure)].filter(Boolean).join('\n'))}</tr></table>
  <div style="font-weight:700;margin:14px 0 4px">Daily log</div><table style="width:100%;border-collapse:collapse;font-size:10.5px"><tr>${['Day', 'Date', 'Route', 'Program', 'Overnight', 'Start KM', 'End KM', 'Total KM', 'Remarks'].map(x => `<th style="${th}">${x}</th>`).join('')}</tr>
  ${(pr.length ? pr : [{}]).map((d, i) => `<tr><td style="${tdc}">${String(i + 1).padStart(2, '0')}</td><td style="${tdc};white-space:nowrap">${esc(short(dayDate(r, i)))}</td><td style="${tdc}">${esc(d.title || '')}</td><td style="${tdc}">${esc((d.description || '').slice(0, 140))}</td><td style="${tdc}">${esc(d.overnight || '—')}</td><td style="${tdc}"></td><td style="${tdc}"></td><td style="${tdc}"></td><td style="${tdc}"></td></tr>`).join('')}
  <tr><td colspan="7" style="${tdc};text-align:right;font-weight:700;height:auto">TOTAL KM</td><td style="${tdc}"></td><td style="${tdc}"></td></tr></table>
  <div style="font-weight:700;margin:16px 0 4px;page-break-before:auto">Shopping list</div><table style="width:100%;border-collapse:collapse;font-size:10.5px"><tr>${['Date', 'Shop name', 'Location / city', 'Type (gems, tea, spices…)', 'Time in', 'Time out', 'Pax', 'Purchase amount', 'Shop stamp / sign'].map(x => `<th style="${th}">${x}</th>`).join('')}</tr>${blank(9, 5)}</table>
  <div style="font-weight:700;margin:16px 0 4px">Expenses paid by chauffeur</div><table style="width:100%;border-collapse:collapse;font-size:10.5px"><tr>${['Date', 'Description (parking, highway toll…)', 'Amount', 'Receipt (Y/N)', 'Remarks'].map(x => `<th style="${th}">${x}</th>`).join('')}</tr>${blank(5, 5)}<tr><td colspan="2" style="${tdc};text-align:right;font-weight:700;height:auto">TOTAL</td><td style="${tdc}"></td><td colspan="2" style="${tdc}"></td></tr></table>
  <div style="font-weight:700;margin:16px 0 4px">Notes for the chauffeur</div><ul style="margin:0 0 0 18px;padding:0">${notes.map(x => `<li style="margin:2px 0">${esc(x)}</li>`).join('')}</ul>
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
  const h = letterhead(co) + docTitle(b, 'Salary slip · ' + esc(mName)) + `
  <div style="font-size:10.5px;font-weight:700;color:${b.color};letter-spacing:.08em;margin-bottom:4px">EMPLOYEE DETAILS</div><table style="width:100%;border-collapse:collapse;margin-bottom:18px">${kvr('Employee name', e.name)}${kvr('Designation', e.position)}${kvr('Pay period', `${short(from)} – ${longDate(to)}`)}${kvr('Employment start date', longDate(e.joinDate))}${kvr('Monthly salary', `${cur} ${money(monthly)}`)}${e.bank ? kvr('Paid to', e.bank) : ''}</table>
  <div style="font-size:10.5px;font-weight:700;color:${b.color};letter-spacing:.08em;margin-bottom:4px">SALARY CALCULATION</div><table style="width:100%;border-collapse:collapse"><tr><th style="${TH(b.color)}">Description</th><th style="${TH(b.color)}">Calculation</th><th style="${TH(b.color)};text-align:right">Amount (${esc(cur)})</th></tr>
  ${row('Monthly salary', num(e.allowances) ? `Basic ${money(e.salary)} + allowances ${money(e.allowances)}` : 'Fixed monthly salary', money(monthly))}${full ? '' : row('Daily rate', `${money(monthly)} ÷ 30`, money(daily)) + row('Paid days', `${short(from)} – ${short(to)} (${paidDays} calendar day${paidDays === 1 ? '' : 's'})`, money(basePay))}${num(p.unpaid) ? row('Unpaid leave', `${p.unpaidNote || ''} (${num(p.unpaid)} day${num(p.unpaid) === 1 ? '' : 's'})`, '—') : ''}${add ? row('Additions', p.addNote || 'Commission / bonus', money(add)) : ''}${ded ? row('Deductions', p.dedNote || 'Advance / deductions', '−' + money(ded)) : ''}</table>
  <table style="width:100%;border-collapse:collapse;margin-top:12px"><tr><td style="background:${b.color};color:#fff;padding:10px 14px;font-weight:700;letter-spacing:.04em">NET SALARY PAYABLE</td><td style="background:${b.soft};padding:10px 14px;text-align:right;font-size:18px;font-weight:700;color:${b.color}">${esc(cur)} ${money(net)}</td></tr></table>
  ${full ? '' : `<p style="font-size:10.5px;color:#666;margin-top:10px">Payroll basis: prorated on a 30-day monthly salary basis. Weekends within the paid period are included in the calendar-day count.${p.note ? ' ' + esc(p.note) : ''}</p>`}${stampBox(co, 'Authorised by')}${footerLine(co)}`;
  return { title: 'Salary slip', fn: `${(e.name || 'employee').replace(/\W+/g, '_')}_-_${mName.replace(' ', '_')}_-_Salary_Slip`, html: wrap(h), net };
}

/* ---------- quotation (kept simple, with letterhead) ---------- */
function quoteDoc(r, pr) { const co = coById(r.company), b = brand(co), t = totals(r);
  return (pr ? letterhead(co) + `${docTitle(b, `Quotation`)}` : '') + itinDoc(r, pr, false); }

const wrap = h => `<div style="${F}">${h}</div>`;
/* a document as a real PDF file (for email attachments), A4 with 12 mm margins */
export async function docPdf(d) {
  const mod = await import('html2pdf.js'); const h2p = mod.default || mod;
  const box = document.createElement('div'); box.style.cssText = 'width:186mm;background:#fff'; const sy = scrollY; box.innerHTML = d.html; document.body.appendChild(box);
  try { await hydratePhotos(box); await Promise.all([...box.querySelectorAll('img')].map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; })));
    const opts = { margin: 12, image: { type: 'jpeg', quality: 0.98 }, html2canvas: { scale: 3.2, useCORS: true, backgroundColor: '#ffffff', letterRendering: true }, jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }, pagebreak: { mode: ['css', 'legacy'], avoid: ['tr', 'table', '[style*="page-break-inside:avoid"]'] } };
    const cov = box.querySelector('[data-cover="1"]');
    if (!cov) return await h2p().set(opts).from(box).outputPdf('blob');
    // the cover photo fills the whole first page, edge to edge; the rest keeps its margins
    const cbox = document.createElement('div'); cbox.style.cssText = 'position:fixed;left:-10000px;top:0;width:210mm;background:#fff'; document.body.appendChild(cbox);
    cov.remove(); cov.style.height = '297mm'; cov.style.borderRadius = '0'; cov.style.margin = '0'; cov.style.pageBreakAfter = 'auto'; cbox.appendChild(cov);
    try { const m = await import('html2canvas'); const h2c = m.default || m; const canvas = await h2c(cbox, { scale: 2, useCORS: true, backgroundColor: '#ffffff' });
      const pdf = await h2p().set(opts).from(box).toPdf().get('pdf');
      pdf.insertPage(1); pdf.setPage(1); pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, 210, 297);
      return pdf.output('blob'); } finally { cbox.remove(); }
  } finally { box.remove(); scrollTo(0, sy); } }
/* Curative's side of a Le Ceylan booking: every document in Curative's name, billed to Le Ceylan LLC at net + USD 10 */
const IC_FEE_USD = 10;
export function asHandler(r) {
  const view = curCo(); const own = coById(view); const opMine = r.opCompany && r.opCompany !== r.company && view === r.opCompany;
  if (!opMine && !(r.linkedFrom && /curative/i.test(coById(r.company).name || ''))) return r;
  const k = rateTo('USD', r); const fee = IC_FEE_USD * (isNaN(k) ? 1 : k);
  if (r.linkedFrom) return { ...r, markupMethod: 'fixed', markup: fee, discountPct: 0, sellTotal: undefined, flat: undefined };
  const llc = r.company; const { sellTotal, flat, ...rest } = r;
  return { ...rest, company: r.opCompany, opCompany: '', _billCo: llc, agent: '', direct: false, no: supRef(r), agentRef: r.no || '', invoiceNo: r.ic?.no || ('CV/' + String(r.no || '').replace(/^LC[A-Z]*[\/-]?/i, '')), invoiceDate: r.ic?.date || r.invoiceDate, invoiceItems: [], invoiceLines: '', markupMethod: 'fixed', markup: fee, discountPct: 0, payments: (r.ic?.paid ? [{ amount: r.ic.paid, date: r.ic.paidDate }] : []), credits: [] };
}
export function buildDoc(kind, r) {
  r = asHandler(r);
  // a hotel cancelled or moved to another hotel prints only on its own cancellation voucher
  if (kind !== 'hotelv' && (r.hotels || []).some(h => h.cancelled)) r = { ...r, hotels: r.hotels.filter(h => !h.cancelled).sort((x, y) => String(x.checkIn || '').localeCompare(String(y.checkIn || ''))) };
  const T = { itinPrice: 'Itinerary with price & logo', itinPlain: 'Itinerary without price & logo', itinBrochure: 'Itinerary brochure', itinPriceAr: 'Itinerary in Arabic, with price & logo', itinPlainAr: 'Itinerary in Arabic, without price & logo', itinBrochureAr: 'Itinerary brochure in Arabic', quotePrice: 'Quotation', quoteNoPrice: 'Tour proposal', proforma: 'Proforma invoice', tax: 'Tax invoice', icinv: 'Intercompany invoice', confirm: 'Confirmation voucher', hotelv: 'Hotel vouchers', paging: 'Airport paging sign', driverlog: 'Chauffeur log sheet' };
  let h = '';
  const lang = /Ar$/.test(kind) ? 'ar' : 'en'; const k0 = kind.replace(/Ar$/, '');
  if (k0.startsWith('itin')) h = itinDoc(r, k0 !== 'itinPlain', k0 === 'itinBrochure', lang);
  else if (kind === 'quotePrice' || kind === 'quoteNoPrice') h = quoteDoc(r, kind === 'quotePrice');
  else if (kind === 'proforma' || kind === 'tax') h = invoiceDoc(r, kind);
  else if (kind === 'icinv') h = icInvoiceDoc(r);
  else if (kind === 'confirm') h = confirmVoucher(r);
  else if (kind === 'hotelv') h = hotelVoucher(r);
  else if (kind === 'paging') return { title: T.paging, fn: (r.no || 'sign') + '-paging', html: pagingDoc(r), page: 'A4 landscape', margin: '0' };
  else if (kind === 'driverlog') h = driverLog(r);
  if (h && !h.includes('data-ft') && !/itinPlain/.test(kind) && !r._agentBrand && !r._noLogo) h += footerLine(coById(kind === 'icinv' ? (r.ic?.from || r.opCompany) : r.company));
  const safe = x => String(x || '').replace(/[\/\\:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim();
  const ctry = (r.destinations || [])[0] || r.destination || '';
  const qn = String(r.no || r.code || '').replace(/^PF-/, 'QT-'); const dd = r.arrival ? new Date(r.arrival + 'T00:00:00').toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '';
  if (/^itin|^quote/.test(kind)) { const fn = [qn, safe(ctry), dd, /Ar$/.test(kind) ? 'Arabic' : '', /Plain|NoPrice/.test(kind) ? 'no price' : ''].filter(Boolean).join(' - '); return { title: T[kind] || 'Document', fn, html: wrap(h), kind, rec: r }; }
  const fn = /^(proforma|tax)$/.test(kind) ? [kind === 'tax' ? 'INV' : 'PI', safe(r.invoiceNo || r.no) + (kind === 'proforma' && num(r.invRev) ? ' - ' + (num(r.invRev) + 1) : ''), safe(leadOf(r))].filter(Boolean).join(' - ') : (r.no || r.code || 'document') + '-' + kind;
  return { title: T[kind] || 'Document', fn, html: wrap(h), kind, rec: r };
}

/* statement of account: opening balance, debit / credit / running balance with DR and CR */
export function statement(agentId, from = '', to = '') {
  const a = S.agents.find(x => x.id === agentId) || (S.myAgent?.id === agentId ? S.myAgent : {}) || {};
  const bk = S.bookings.filter(b => b.agent === agentId && inCo(b)); const ev = []; const CXL = { refundable: 'Refundable', nonref: 'Non refundable', partial: 'Partially refunded', nocharge: 'Cancelled with no charge' };
  bk.forEach(b => { if (b.invoiceNo) ev.push({ d: b.invoiceDate || b.arrival || '', v: b.invoiceNo, t: `Invoice · ${b.no} · ${b.lead || ''}`, dr: totals(b).sell, cr: 0, c: b.currency });
    (b.payments || []).forEach((p, i) => ev.push({ d: p.date || '', v: p.receiptNo || `RC-${b.invoiceNo || b.no}-${i + 1}`, t: `Payment received${p.method ? ' · ' + p.method : ''}${p.ref ? ' · ' + p.ref : ''}`, dr: 0, cr: num(p.amount), c: b.currency }));
    (b.credits || []).forEach((c, i) => ev.push({ d: c.date || '', v: c.no || `CN-${b.invoiceNo || b.no}-${i + 1}`, t: `Credit note · ${c.reason || b.no}`, dr: 0, cr: num(c.amount), c: b.currency }));
    if (b.status === 'Cancelled') { const x = b.cancel || {}, sell = b.invoiceNo ? totals(b).sell : 0, charge = x.outcome === 'nonref' ? num(x.amount) : x.outcome === 'partial' ? Math.max(0, sell - num(x.amount)) : 0;
      ev.push({ d: (x.decidedAt || x.at || '').slice(0, 10), v: 'CX-' + (b.invoiceNo || b.no), t: `Cancelled · ${b.no} · ${CXL[x.outcome] || 'Cancelled'}${x.outcome === 'nonref' ? ' · charge ' + money(num(x.amount)) : (x.outcome === 'partial' || x.outcome === 'refundable') && num(x.amount) ? ' · refund ' + money(num(x.amount)) : ''}`, dr: 0, cr: Math.max(0, sell - charge), c: b.currency }); } });
  ev.sort((x, y) => x.d.localeCompare(y.d)); const curs = [...new Set(ev.map(e => e.c))];
  const co = coById(curCo() || bk[0]?.company || cfg().companies[0]?.id), b = brand(co);
  const drcr = v => `${money(Math.abs(v))} ${v >= 0 ? 'DR' : 'CR'}`;
  const h = letterhead(co) + `${docTitle(b, `Statement of Account`)}` + curs.map(c => {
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
export function showDoc(d) { if (!d) return; cur = d; const it = /^itin/.test(d.kind || ''); const ar = /Ar$/.test(d.kind || '');
  if (ar && d.rec && arMissing(d.rec).length && !d._tr) { openModal(d.title, '<div class="empty">Translating the itinerary to Arabic…</div>'); arPrep(d.rec).then(() => { if (cur === d) showDoc({ ...buildDoc(d.kind, d.rec), _tr: 1 }); }); return; }
  openModal(d.title, `<div style="max-width:820px;margin:auto">${d.html}</div>`, `${it ? `<span class="segm"><button class="btn s ${ar ? '' : 'p'}" data-act="docLang" data-id="en">English</button><button class="btn s ${ar ? 'p' : ''}" data-act="docLang" data-id="ar">العربية</button></span>${ar ? '<button class="btn s" data-act="arEdit">Correct the Arabic</button>' : ''}` : ''}<button class="btn s" data-act="printDoc">Print</button><button class="btn s p" data-act="pdfDoc">⬇ Download PDF</button>`); hydratePhotos(document.querySelector('#mbody')); }
export function arEdit() { if (!cur?.rec) return; const rows = arAll(cur.rec); const back = cur;
  openModal('Correct the Arabic', `<p class="note">Fix any line once and it is used in every itinerary from now on, for the whole team.</p><div style="display:grid;gap:10px;max-height:60vh;overflow:auto">${rows.map(([en, a], i) => `<label style="display:grid;gap:4px"><span class="note">${esc(en)}</span><textarea dir="rtl" rows="${en.length > 90 ? 3 : 1}" data-en="${esc(en)}" class="arFix" style="font-family:Tajawal,Arial;font-size:14px">${esc(a)}</textarea></label>`).join('')}</div>`, `<button class="btn" data-act="arBack">Back</button><button class="btn p" data-act="arSave">Save Arabic</button>`); cur = back; }
export function arBack() { if (cur) showDoc({ ...buildDoc(cur.kind, cur.rec), _tr: 1 }); }
export async function arSave() { const d = { ...(cfg().arDict || {}) }; document.querySelectorAll('.arFix').forEach(t => { const v = t.value.trim(); if (v && v !== t.dataset.en) d[t.dataset.en] = v; });
  try { await fset(fdoc(fdb, 'settings', 'main'), { arDict: d }, { merge: true }); if (S.settings) S.settings.arDict = d; toast('Arabic saved'); arBack(); } catch (e) { toast('Could not save: ' + (e.code || e.message)); } }
export function docLang(lang) { if (!cur?.kind || !cur.rec) return; showDoc(buildDoc(cur.kind.replace(/Ar$/, '') + (lang === 'ar' ? 'Ar' : ''), cur.rec)); }
export function printDoc() {
  if (!cur) return; const w = window.open('', '_blank');
  if (!w) { toast('Allow pop-ups to print'); return; }
  w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(cur.fn)}</title><link href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;600;700&family=Tajawal:wght@400;700&display=swap" rel="stylesheet"><style>${CUR_FONT}@page{size:${cur.page || 'A4'};margin:0}body{margin:0;padding:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}img{max-width:100%}</style></head><body>${(() => { if (cur.margin === '0') return cur.html; const inner = document.querySelector('#mbody')?.innerHTML || cur.html; const tmp = document.createElement('div'); tmp.innerHTML = inner; const cov = tmp.querySelector('[data-cover]'); let covH = '';
      // the cover photo fills the whole first page, edge to edge
      if (cov) { cov.style.height = '296.5mm'; cov.style.borderRadius = '0'; cov.style.margin = '0'; covH = cov.outerHTML; cov.remove(); }
      return covH + `<table style="width:100%;border-collapse:collapse"><thead><tr><td style="height:12mm;padding:0"></td></tr></thead><tfoot><tr><td style="height:12mm;padding:0"></td></tr></tfoot><tbody><tr><td style="padding:0 12mm">${tmp.innerHTML}</td></tr></tbody></table>`; })()}</body></html>`);
  w.document.close(); setTimeout(() => { w.focus(); w.print(); }, 800);
}

/* PDF inside the app: build the real PDF, show it page by page, and save it straight to Downloads (no new window) */
let pdfCur = null;
export async function pdfShow(html, name, blob) {
  const fn = String(name || 'document').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 90) + '.pdf';
  openModal(fn, '<div class="empty">Making the PDF…</div>');
  try { if (!blob) blob = await docPdf({ html }); } catch (e) { toast('Could not make the PDF: ' + (e.message || e)); return; }
  if (pdfCur?.url) URL.revokeObjectURL(pdfCur.url); pdfCur = { blob, fn, url: URL.createObjectURL(blob) };
  openModal(fn, `<iframe class="pdfview" src="${pdfCur.url}#view=FitH" title="${esc(fn)}"></iframe>`, `<button class="btn s p" data-act="pdfSave">⬇ Download</button>`); }
export function pdfSave() { if (!pdfCur) return; const a = document.createElement('a'); a.href = pdfCur.url; a.download = pdfCur.fn; document.body.appendChild(a); a.click(); a.remove(); toast('Saved to Downloads: ' + pdfCur.fn); }
export function pdfDoc() { if (!cur) return; const d = cur; pdfShow(document.querySelector('#mbody')?.innerHTML || d.html, d.fn || d.title); }
