// Booking page extras:
// 1. When another company handles the booking (e.g. Le Ceylan LLC sells, Curative operates), the selling company sees the
//    supplier side read-only: no hotel vouchers, chauffeur log, airport sign or supplier emails. It still sends the invoice
//    and the client voucher, and can add notes for the client on the voucher.
// 2. "Costing summary": one simple screen with cost, selling price and profit, easy to screenshot and approve.
import { S, UI, esc, num, fmt, fx, coById, curCo, totals, flatLines, openModal, closeModal, save, toast, CURS, cfg } from './core.js';
import { EDIT, isOldImport } from './staff.js';
import { asHandler, receiptDoc, showDoc } from './docs.js';
import { savePortalCopy, today, PAY_METHODS } from './core.js';
import { COUNTRIES } from './countries.js';
const NATS = String(COUNTRIES).split('|').map(x => x.split(':')[1]).filter(Boolean);

export const handlerOf = b => b.handledBy || (b.opCompany && b.opCompany !== b.company ? b.opCompany : '');
const viewOnly = b => { const h = handlerOf(b); return !!h && curCo() !== h; };

{ const prev = EDIT.booking; if (prev) EDIT.booking = b => {
  let h = prev(b);
  { const bal = totals(b).sell - (b.payments || []).reduce((x, p) => x + num(p.amount), 0) - (b.credits || []).reduce((x, c) => x + num(c.amount), 0);
    h = h.replace('<button class="btn s" data-act="addItem" data-k="payments">+ Add payment</button>', `<button class="btn s p" data-act="bkPaid">✓ Mark as paid</button> <button class="btn s" data-act="addItem" data-k="payments">+ Add payment</button> <span class="note">${bal > 0.005 ? 'Balance ' + esc(fmt(bal, b.currency)) : '<b style="color:#1E7F4F">Invoice fully paid</b>'}</span>`); }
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
  // emails to the client (direct) or the agent
  const who = b.direct ? 'client' : 'agent';
  h = h.replace(/<div class="row" style="margin:-4px 0 10px;gap:8px">[\s\S]*?<\/div>/, `<div class="row" style="margin:-4px 0 10px;gap:8px"><button class="btn s p" data-act="emailDoc" data-id="confinv">✉ Email confirmation & invoice to ${who}</button><button class="btn s" data-act="emailDoc" data-id="tax">✉ Invoice only</button><button class="btn s" data-act="emailDoc" data-id="vouchers">✉ Confirmation only</button></div>`);
  if (b.direct) h = h.replace(/(<label[^>]*>Client phone)/, `<label>Client email<input data-path="clientEmail" type="email" value="${esc(b.clientEmail || '')}" placeholder="name@example.com"></label>$1`);
  if (isOldImport(b) && b.status !== 'Cancelled') h = h.replace(/(<\/h1><p class="lead">)/, ` <button class="btn s" data-act="bkHideDash" data-id="${b.hideDash ? '0' : '1'}" style="vertical-align:middle;margin-left:6px">${b.hideDash ? 'Show on dashboard' : 'Remove from dashboard'}</button>$1`);
  h = h.replace('<button class="btn p" data-act="saveBooking">Save</button>', '<button class="btn p" data-act="saveBooking">Save</button>' + sumBtn);
  h = h.replace(/(<\/h1><p class="lead">)/, ` <button class="btn s" data-act="costSummary" style="vertical-align:middle;margin-left:8px">📋 Costing summary</button>$1`);
  return h;
}; }

function summaryHtml(b0) {
  const b = asHandler(b0); const t = totals(b), cur = b.currency || 'USD', ls = flatLines(b);
  const pax = num(b.adults) + num(b.children) || 1;
  const cv = (v, from, to) => { const x = fx(v, from, to); return isNaN(x) ? '' : fmt(x, to); };
  const sum = (to) => ls.reduce((s, x) => { const v = fx(x.netLocal, x.currency || cur, to); return s + (isNaN(v) ? 0 : v); }, 0);
  const sellA = fx(t.sell, cur, 'AED'), sellU = fx(t.sell, cur, 'USD'), costA = sum('AED'), costU = sum('USD');
  const sec = { hotels: 'Hotels', transport: 'Transport & tours', activities: 'Activities', misc: 'Other' };
  const td = 'padding:5px 7px;border-bottom:1px solid #E5E7EB;font-size:12.5px;vertical-align:top', num_ = td + ';text-align:right;white-space:nowrap';
  const rows = Object.entries(sec).map(([k, l]) => { const g = ls.filter(x => x.sec === k); if (!g.length) return '';
    return `<tr><td colspan="5" style="${td};background:#F3F4F6;font-weight:700">${esc(l)}</td></tr>` + g.map(x => `<tr><td style="${td};white-space:nowrap">${esc(x.date || '')}</td><td style="${td}">${esc(x.desc)}${x.supplierName && !String(x.desc).startsWith(x.supplierName) ? `<div class="note">${esc(x.supplierName)}</div>` : ''}</td><td style="${num_}">${esc(fmt(x.netLocal, x.currency || cur))}</td><td style="${num_}">${esc(cv(x.netLocal, x.currency || cur, 'AED'))}</td><td style="${num_}">${esc(cv(x.netLocal, x.currency || cur, 'USD'))}</td></tr>`).join(''); }).join('');
  const tot = (label, a, u, color) => `<tr><td colspan="3" style="${td};font-weight:700;${color ? 'color:' + color : ''}">${label}</td><td style="${num_};font-weight:700;${color ? 'color:' + color : ''}">${isNaN(a) ? '' : esc(fmt(a, 'AED'))}</td><td style="${num_};font-weight:700;${color ? 'color:' + color : ''}">${isNaN(u) ? '' : esc(fmt(u, 'USD'))}</td></tr>`;
  const pA = sellA - costA, pU = sellU - costU, pct = sellU ? pU / sellU * 100 : 0, pc = pU >= 0 ? '#15803D' : '#B91C1C';
  return `<div style="font-size:14px;min-width:min(720px,90vw)">
  <div style="font-size:18px;font-weight:700">${esc(b.no || '')} · ${esc(b.lead || '')}</div>
  <div class="note" style="margin-bottom:10px">${esc(coById(b.company).name || '')}${handlerOf(b0) && b.company !== handlerOf(b0) ? ' · handled by ' + esc(coById(handlerOf(b0)).name || '') : ''} · ${esc(b.arrival || '')} → ${esc(b.departure || '')} · ${pax} pax · ${esc((b.destinations || []).join(', ') || b.destination || '')} · selling in ${esc(cur)}</div>
  <div class="scroll"><table style="width:100%;border-collapse:collapse"><thead><tr><th style="${td};text-align:left">Date</th><th style="${td};text-align:left">Service / supplier</th><th style="${num_}">Supplier currency</th><th style="${num_}">AED</th><th style="${num_}">USD</th></tr></thead><tbody>
  ${rows}
  ${tot('Total cost', costA, costU)}
  ${tot('Selling price' + (cur !== 'AED' && cur !== 'USD' ? ` (${esc(fmt(t.sell, cur))})` : ''), sellA, sellU)}
  ${tot(`Profit (${pct.toFixed(1)}%)`, pA, pU, pc)}
  ${tot('Selling per person', sellA / pax, sellU / pax)}
  ${tot('Profit per person', pA / pax, pU / pax, pc)}
  </tbody></table></div><p class="note" style="margin-top:6px">Exchange rates from the CRM settings.</p></div>`;
}

const fname = b => 'Costing - ' + String(b.no || 'quote').replace(/[\\/]/g, '-') + (b.lead ? ' - ' + b.lead : '');
const dl = (blob, name) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000); };
export const BV_A = {
  bkPaid() { const b = UI.edit?.rec; if (!b) return; const bal = Math.round((totals(b).sell - (b.payments || []).reduce((x, p) => x + num(p.amount), 0) - (b.credits || []).reduce((x, c) => x + num(c.amount), 0)) * 100) / 100;
    if (bal <= 0.005) return toast('This invoice is already fully paid.');
    openModal('Mark as paid', `<p>Invoice <b>${esc(b.invoiceNo || b.no)}</b> · balance <b>${esc(fmt(bal, b.currency))}</b></p>
      <div style="display:grid;gap:10px"><label style="display:flex;align-items:center;gap:8px;font-weight:600"><input type="radio" style="width:auto;margin:0" name="pdk" value="full" checked onchange="document.getElementById('pdAmtW').style.display='none'"> Fully paid (${esc(fmt(bal, b.currency))})</label>
      <label style="display:flex;align-items:center;gap:8px;font-weight:600"><input type="radio" style="width:auto;margin:0" name="pdk" value="part" onchange="document.getElementById('pdAmtW').style.display='block'"> Partially paid</label>
      <label id="pdAmtW" style="display:none">Amount received (${esc(b.currency)})<input id="pdAmt" type="number" step="any" max="${bal}"></label>
      <div class="grid"><label>Date<input id="pdDate" type="date" value="${today()}"></label><label>Method<select id="pdMethod">${PAY_METHODS(coById(b.company)).map(m => `<option>${m}</option>`).join('')}</select></label></div>
      <label>Reference<input id="pdRef" placeholder="Bank ref, cheque no., link ID…"></label></div>`, `<button class="btn p" data-act="bkPaidGo">Save and issue receipt</button>`); },
  async bkPaidGo() { const b = UI.edit?.rec; if (!b) return; const bal = Math.round((totals(b).sell - (b.payments || []).reduce((x, p) => x + num(p.amount), 0) - (b.credits || []).reduce((x, c) => x + num(c.amount), 0)) * 100) / 100;
    const full = document.querySelector('input[name="pdk"]:checked')?.value !== 'part'; const amt = full ? bal : num(document.getElementById('pdAmt').value);
    if (!(amt > 0)) return toast('Enter the amount received.'); if (amt > bal + 0.005) return toast('That is more than the balance of ' + fmt(bal, b.currency) + '.');
    (b.payments = b.payments || []).push({ date: document.getElementById('pdDate').value || today(), amount: amt, method: document.getElementById('pdMethod').value, ref: document.getElementById('pdRef').value.trim() });
    const i = b.payments.length - 1; const d = receiptDoc(b, i); if (d) b.payments[i].receiptNo = d.fn;
    if (bal - amt <= 0.005) b.paidAt = b.payments[i].date;
    const id = await save('bookings', b); if (!id) return; await savePortalCopy(b).catch(() => { }); if (UI.edit) UI.edit.dirty = false;
    closeModal(); toast(bal - amt <= 0.005 ? 'Invoice closed – fully paid' : 'Part payment saved'); window.LC?.render(); if (d) setTimeout(() => document.querySelector(`[data-act="emailReceipt"][data-id="${i}"]`)?.click(), 400); },
  qAgentNew(name) { const cos = (cfg().companies || []).filter(c => !/sri lanka|bali/i.test(c.name || '') || /curative/i.test(c.name || '')); const f = (k, l, t = 'text', v = '', ex = '') => `<label>${l}<input id="na_${k}" type="${t}" value="${esc(v)}" ${ex}></label>`;
    openModal('New agent', `<div class="grid">${f('name', 'Agency name', 'text', name)}${f('contact', 'Contact person')}${f('email', 'Email', 'email')}${f('phone', 'Phone / WhatsApp', 'tel')}${f('country', 'Country', 'text', '', 'data-country')}<label>Billing currency<select id="na_currency">${CURS.map(c => `<option ${c === 'AED' ? 'selected' : ''}>${c}</option>`).join('')}</select></label><label>Billed by<select id="na_company">${cos.map(c => `<option value="${esc(c.id)}" ${c.id === (UI.edit?.rec?.company || curCo()) ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label></div><p class="note">Saved to Travel Agents & Customers. Add the rest of the details there later.</p>`, `<button class="btn" data-act="closeModal">Cancel</button><button class="btn p" data-act="qAgentSave">Save & use</button>`); },
  async qAgentSave() { const g = k => (document.getElementById('na_' + k)?.value || '').trim(); if (!g('name')) { toast('Add the agency name'); return; }
    const a = { name: g('name'), contact: g('contact'), email: g('email').toLowerCase(), phone: g('phone'), country: g('country'), currency: g('currency') || 'AED', company: g('company'), type: 'Travel Agent', tier: 'A' };
    const id = await save('agents', a, { silent: true }); if (!id) return; closeModal(); const q = UI.edit?.rec; if (q) { q.agent = id; q.direct = false; if (!q.currency || !q.items?.length) q.currency = a.currency; UI.edit.unsaved = true; } toast('Agent added – remember to save the quotation'); window.LC?.render?.(); },
  costSummary() { const b = UI.edit?.rec; if (!b) return; openModal('Costing summary', `<div id="csBox" style="background:#fff;padding:10px">${summaryHtml(b)}</div>`, `<button class="btn" data-act="csPdf">⬇ Save as PDF</button><button class="btn p" data-act="csPic">⬇ Save as picture</button>`); },
  async csPdf(_, btn) { const b = UI.edit?.rec; if (!b) return; if (btn) btn.disabled = true;
    try { const { docPdf } = await import('./docs.js'); const blob = await docPdf({ html: summaryHtml(b).replace('min-width:min(720px,90vw)', 'width:100%') }); dl(blob, fname(b) + '.pdf'); } catch (e) { console.error(e); } if (btn) btn.disabled = false; },
  async csPic(_, btn) { const el = document.getElementById('csBox'); const b = UI.edit?.rec; if (!el || !b) return; if (btn) btn.disabled = true;
    try { const m = await import('html2canvas'); const h2c = m.default || m; const c = await h2c(el, { scale: 2, backgroundColor: '#ffffff', useCORS: true }); c.toBlob(bl => dl(bl, fname(b) + '.png'), 'image/png'); } catch (e) { console.error(e); } if (btn) btn.disabled = false; },
};
