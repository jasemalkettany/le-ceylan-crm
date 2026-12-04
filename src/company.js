/* Company details, like QuickBooks "Account and settings": one page per company with its name, contact, tax numbers,
   bank, invoice template and numbering, and a live preview of the invoice. Saved in settings/main.companies. */
import { S, UI, $, esc, cfg, toast, isAdmin, CURS, today, addDays } from './core.js';
import { db, doc, setDoc, sysSend } from './fb.js';
import { V } from './staff.js';
import { buildDoc } from './docs.js';

const TABS = [['company', 'Company'], ['contact', 'Contact info'], ['tax', 'Tax'], ['bank', 'Bank details'], ['pay', 'Online payments & email'], ['forms', 'Invoice & documents'], ['numbers', 'Numbering']];
const F = {
  company: [['name', 'Company name (short, shown in the CRM)'], ['legalName', 'Legal name (on invoices)'], ['nameAr', 'Arabic name as in the trade licence (shown next to the English name on documents)'], ['companyType', 'Company type, e.g. LLC, (PVT) LTD, PT'], ['country', 'Country'], ['licenceNo', 'Trade licence no.'], ['regNo', 'Registration no.'], ['group', 'Group (Le Ceylan or Curative)'], ['currency', 'Base currency', 'cur'], ['logo', 'Logo image link (leave empty for the standard logo)'], ['color', 'Brand colour', 'color']],
  contact: [['email', 'Company email'], ['resEmail', 'Reservations email (shown on itineraries under For bookings)'], ['phone', 'Phone'], ['whatsapp', 'WhatsApp for agents'], ['web', 'Website'], ['emergency', 'Emergency numbers (vouchers)'], ['address', 'Address', 'area'], ['addressAr', 'Address in Arabic (printed at the bottom of documents)', 'area']],
  tax: [['taxLabel', 'Tax number name', ['TRN', 'VAT No.', 'TIN', 'NPWP', 'Tax ID']], ['trn', 'Tax / VAT registration number'], ['vat', 'VAT %', 'number'], ['vatFrom', 'VAT registered since', 'date']],
  bank: [['bankName', 'Bank name'], ['accName', 'Account name'], ['accNo', 'Account number'], ['iban', 'IBAN'], ['swift', 'SWIFT / BIC'], ['bankBranch', 'Branch'], ['bankCur', 'Account currency'], ['bankCur2', 'Second account currency (optional)'], ['iban2', 'Second account IBAN'], ['accNo2', 'Second account number'], ['bank', 'Other bank accounts (free text)', 'area'], ['payAccounts', 'Payment methods / accounts for receipts, one per line (added to: Credit / debit card, Bank transfer, Wio Bank AED/USD/EUR, Whish, Cash…)', 'area']],
  forms: [['invoiceTitle', 'Invoice title', ['Tax Invoice', 'Invoice', 'Commercial Invoice']], ['payTerms', 'Default payment terms, e.g. Due on receipt'], ['invoiceNotes', 'Notes printed under every invoice', 'area'], ['hideTourNo', 'Hide the tour number on invoices', 'check'], ['hideAgentRef', 'Hide the agent reference on invoices', 'check'], ['hideVatSummary', 'Hide the VAT summary', 'check']],
  pay: [['paypalMe', 'PayPal.me name (e.g. LeCeylan) – the amount is added for each invoice'], ['ziinaLink', 'Ziina payment link (from the Ziina app)'], ['wioLink', 'Wio Business payment link'], ['otherLinkName', 'Other payment link: name shown (e.g. Pay by card, Mashreq, Stripe)'], ['otherLink', 'Other payment link: the link (https://…)'], ['cardFee', 'Card / PayPal fee note, e.g. 3.5% added for card payments'], ['emailFrom', 'Company email that sends bookings, invoices and vouchers'], ['mailVia', 'How it sends', [['gmail', 'Gmail (Google Workspace)'], ['app', 'Mail app (Tasjeel, Outlook)']]], ['emailBcc', 'Copy every email to (BCC)'], ['smtpHost', 'Mail server (e.g. smtp.gmail.com or mail.curativevacations.com)'], ['smtpPort', 'Mail server port (465)'], ['smtpUser', 'Mailbox login (full email)'], ['emailSign', 'Email signature', 'area']],
  numbers: [['short', 'Tour and invoice number prefix, e.g. LCD/{YY}/ ({YY} = year)']],
};
const coList = () => cfg().companies || [];
const sample = co => ({ company: co.id, agent: (S.agents || [])[0]?.id || '', no: (co.short || 'LCD/{YY}/').replace('{YY}', today().slice(2, 4)) + '002624', invoiceNo: (co.short || 'LCD/{YY}/').replace('{YY}', today().slice(2, 4)) + '002624', invoiceDate: today(), dueDate: addDays(today(), 7), invTerms: co.payTerms || 'Due on receipt', currency: co.currency || 'USD', arrival: addDays(today(), 20), departure: addDays(today(), 25), adults: 2, lead: 'Mr. Sample Guest', destinations: ['Sri Lanka'], agentRef: 'REF-01', hotels: [{ name: 'Sample Hotel', checkIn: addDays(today(), 20), checkOut: addDays(today(), 25), category: 'Deluxe Room', meal: 'BB', currency: co.currency || 'USD', rooms: { DBL: { n: 1, rate: 300 } } }], transport: [], activities: [], misc: [], payments: [], credits: [] });
const field = (co, [k, l, t]) => { const v = co[k] ?? '', a = `data-cf="${k}"`;
  if (t === 'area') return `<label class="full">${l}<textarea ${a} rows="3">${esc(v)}</textarea></label>`;
  if (t === 'check') return `<label class="rh-chk full"><input type="checkbox" ${a} ${v ? 'checked' : ''}> ${l}</label>`;
  if (t === 'cur') return `<label>${l}<select ${a}>${CURS.map(x => `<option ${x === v ? 'selected' : ''}>${x}</option>`).join('')}</select></label>`;
  if (Array.isArray(t) && Array.isArray(t[0])) return `<label>${l}<select ${a}>${t.map(([v, n]) => `<option value="${esc(v)}" ${String(co[k] || t[0][0]) === v ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>`;
  if (Array.isArray(t)) return `<label>${l}<input ${a} list="cf_${k}" value="${esc(v)}"><datalist id="cf_${k}">${t.map(x => `<option value="${esc(x)}">`).join('')}</datalist></label>`;
  if (t === 'color') return `<label>${l}<input ${a} type="color" value="${esc(v || '#3F7BAB')}" style="height:38px;padding:2px"></label>`;
  return `<label>${l}<input ${a} type="${t || 'text'}" value="${esc(v)}"></label>`; };

V.company = { title: 'Company details', render(id) {
  if (!isAdmin()) return `<div class="pagehead"><div><h1>No access</h1><p class="lead">Only the admin can change company details.</p></div></div>`;
  const cos = coList(); if (!cos.length) return `<div class="empty">No companies yet. <a href="#/settings">Add them in Settings</a>.</div>`;
  const ci = Math.max(0, cos.findIndex(c => c.id === (UI.cfCo || cos[0].id))); const co = cos[ci]; const tab = UI.cfTab || 'company';
  let prev = ''; try { const d = buildDoc('tax', sample(co)); prev = d?.html || ''; } catch (e) { prev = '<p class="note">Preview not available.</p>'; }
  return `<div class="pagehead"><div><h1>Company details</h1><p class="lead">Names, contacts, tax numbers, bank and invoice layout for each company. Everything here prints on its invoices, vouchers and itineraries.</p></div></div>
  <div class="segm" style="margin-bottom:12px;flex-wrap:wrap">${cos.map(c => `<button class="${c.id === co.id ? 'on' : ''}" data-act="cfCo" data-id="${esc(c.id)}">${esc(c.name || 'New company')}</button>`).join('')}</div>
  <div class="cfwrap"><div class="card"><div class="tabs" style="margin-bottom:12px">${TABS.map(([k, l]) => `<button class="${k === tab ? 'on' : ''}" data-act="cfTab" data-id="${k}">${l}</button>`).join('')}</div>
  <div class="grid" id="cfForm">${F[tab].map(f => field(co, f)).join('')}</div>
  ${tab === 'company' && co.logo ? `<div style="margin-top:10px"><img src="${esc(co.logo)}" alt="" style="max-height:60px"></div>` : ''}
  ${tab === 'pay' ? `<div class="row" style="margin-top:14px;gap:10px;align-items:center"><button class="btn" data-act="mailTest" data-id="${esc(co.id)}">✉ Send a test email to me</button><span class="note">System sending is <b>${cfg().mailServer ? 'ON' : 'OFF'}</b>.</span>${isAdmin() ? `<button class="btn s" data-act="mailServerToggle">${cfg().mailServer ? 'Turn off' : 'Turn on'}</button>` : ''}</div>` : ''}
  <div class="row" style="margin-top:14px"><span class="sp"></span><button class="btn p" data-act="cfSave" data-id="${esc(co.id)}">Save ${esc(co.name || 'company')}</button></div></div>
  <div class="card cfprev"><h2>Invoice preview <span class="sub">sample, updates when you save</span></h2><div class="cfpaper">${prev}</div></div></div>`;
} };

export const CO_A = {
  cfCo(id) { UI.cfCo = id; location.hash = '#/company'; window.LC?.render?.(); },
  cfTab(id) { UI.cfTab = id; window.LC?.render?.(); },
  async mailTest(id, btn) { btn.disabled = true; btn.textContent = 'Sending…'; const co = coList().find(c => c.id === id) || {};
    try { await sysSend({ co: id, to: S.me.email, subject: 'Test email from Le Ceylan CRM – ' + (co.name || ''), text: `This test was sent by the CRM itself from ${co.emailFrom || ''}.\n\n-----\nSYSTEM GENERATED EMAIL`, html: `<p style="font:14px Arial">This test was sent by the CRM itself from <b>${esc(co.emailFrom || '')}</b>.</p><div style="margin-top:22px;border-top:1px solid #D0D5DD;padding-top:6px;font:10px Arial;letter-spacing:.1em;color:#9AA3AF">SYSTEM GENERATED EMAIL</div>` }); toast('Test sent to ' + S.me.email); }
    catch (e) { toast('Not sent: ' + (e.message || e)); } btn.disabled = false; btn.textContent = '✉ Send a test email to me'; },
  async mailServerToggle() { try { await setDoc(doc(db, 'settings', 'main'), { mailServer: !cfg().mailServer }, { merge: true }); toast(cfg().mailServer ? 'System sending turned off' : 'System sending turned on'); } catch (e) { toast('Could not save: ' + (e.code || e.message)); } },
  async cfSave(id, btn) { const cos = JSON.parse(JSON.stringify(coList())); const co = cos.find(c => c.id === id); if (!co) return;
    document.querySelectorAll('#cfForm [data-cf]').forEach(el => { const k = el.dataset.cf; co[k] = el.type === 'checkbox' ? el.checked : el.type === 'number' ? (el.value === '' ? '' : Number(el.value)) : el.value.trim(); });
    if (!co.name) { toast('Add the company name'); return; }
    btn.disabled = true; try { await setDoc(doc(db, 'settings', 'main'), { companies: cos }, { merge: true }); S.settings.companies = cos; try { await setDoc(doc(db, 'settings', 'public'), { pay: publicPay(cos) }, { merge: true }); } catch (e) { } toast('Company details saved'); window.LC?.render?.(); } catch (e) { btn.disabled = false; toast('Could not save: ' + (e.code || e.message)); } },
};

/* payment links shown on the website (Le Ceylan companies only, never Curative) */
export const publicPay = cos => (cos || []).filter(c => !/curative/i.test(c.name || '') && (c.paypalMe || c.ziinaLink || c.wioLink)).map(c => ({ name: c.legalName || c.name || '', paypal: String(c.paypalMe || '').replace(/^https?:\/\/(www\.)?paypal\.me\//i, '').replace(/\/.*$/, ''), ziina: /^https:\/\//.test(c.ziinaLink || '') ? c.ziinaLink : '', wio: /^https:\/\//.test(c.wioLink || '') ? c.wioLink : '', fee: c.cardFee || '' }));
