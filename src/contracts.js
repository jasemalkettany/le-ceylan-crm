// Contracts: agents, direct clients, hotels, suppliers, drivers and employees.
// Bilingual, side by side: English on the left, the other party's language on the right.
import { db, doc, setDoc } from './fb.js';
import { S, UI, $, esc, num, today, cfg, coById, toast, save, tagFor, table, field, inp, sel, area, isAdmin, nextNo, confirmBtn } from './core.js';
import { V, EDIT } from './staff.js';
import { redraw } from './more.js';
import { CT_TYPES, CT_LABEL, LANGS2, RTL, langFor, DEFAULT_TPL } from './ctpl.js';

const go = h => `href="#/${h}"`;
const STATUSES = ['Draft', 'Sent', 'Signed', 'Expired', 'Cancelled'];
const nice = d => d ? new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
const soon = d => d && d >= today() && d <= new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10);

/* who may see which contract types (matches the database rules) */
export function ctAllowed() {
  if (isAdmin()) return CT_TYPES;
  const secs = S.me?.sections || ({ staff: ['sales'], salesexec: ['sales'], salesmgr: ['sales', 'rates'], operations: ['operations', 'rates'], accountant: ['finance'], dataentry: ['rates'] }[S.me.role] || ['sales']); const out = [];
  if (secs.includes('sales')) out.push('Agent', 'Client');
  if (secs.includes('rates') || secs.includes('operations')) out.push('Hotel', 'Supplier', 'Driver');
  if (secs.includes('hr')) out.push('Employee');
  return out;
}
const tpl = (type, lang) => { const saved = (S.ctpl || {})[type] || {}; const d = DEFAULT_TPL[type] || { en: [], title: {} }; return { title: (saved.title || {})[lang] || (d.title || {})[lang] || '', paras: saved[lang] || d[lang] || [] }; };

/* the other party, picked from the CRM lists or typed in */
function parties(type) {
  if (type === 'Agent') return (S.agents || []).filter(a => a.type !== 'Direct customer').map(a => ({ id: a.id, name: a.name, country: a.country, address: a.address || '', contact: a.contact || '', email: a.email || '' }));
  if (type === 'Client') return (S.agents || []).filter(a => a.type === 'Direct customer').map(a => ({ id: a.id, name: a.name, country: a.country, address: a.address || '', contact: a.contact || '', email: a.email || '' }));
  if (type === 'Employee') return (S.employees || []).map(e => ({ id: e.id, name: e.name, country: e.nationality || '', address: e.address || '', contact: e.phone || '', email: e.email || '', position: e.position || e.title || '', branch: e.branch || '' }));
  const hotel = type === 'Hotel', drv = type === 'Driver';
  return (S.suppliers || []).filter(s => hotel ? (s.type || 'Hotel') === 'Hotel' : drv ? /driver|transport|transfer/i.test(s.type || '') : (s.type || 'Hotel') !== 'Hotel').map(s => ({ id: s.id, name: s.name, country: s.country || s.destination || '', address: s.address || '', contact: (s.contacts || [])[0]?.name || s.contact || '', email: (s.contacts || [])[0]?.email || s.email || '' }));
}

/* fill {{fields}} from the contract */
function fill(text, c, lang = 'en') {
  const co = coById(c.company) || {};
  const map = { date: nice(c.signDate || today()), 'our.name': co.name || '', 'our.address': (co.address || '').replace(/\n/g, ', '), 'our.country': c.lawCountry || co.country || '', 'our.tax': co.trn || '',
    'party.name': c.partyName || '', 'party.address': (c.partyAddress || '').replace(/\n/g, ', '), 'party.country': c.partyCountry || '', 'party.contact': c.partyContact || '', 'party.email': c.partyEmail || '',
    start: nice(c.startDate), end: c.type === 'Employee' ? (c.endDate ? 'This contract ends on ' + nice(c.endDate) + '.' : '') : nice(c.endDate), currency: c.currency || 'USD', creditDays: c.creditDays || '0',
    payment: c.payment || '', cancellation: c.cancellation || '', commission: c.commission || 'No commission applies unless agreed in writing.', special: c.special || (lang === 'ar' ? 'لا يوجد.' : 'None.'), position: c.position || '', salary: c.salary || '', workplace: c.workplace || '' };
  return String(text || '').replace(/\{\{([a-z.]+)\}\}/gi, (_, k) => map[k] ?? '');
}

/* ---------- list ---------- */
V.contracts = { title: 'Contracts', render() {
  const ok = ctAllowed(); const f = UI.ctf || ''; const list = (S.contracts || []).filter(c => ok.includes(c.type) && (!f || c.type === f)).sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  const exp = (S.contracts || []).filter(c => c.status === 'Signed' && soon(c.endDate));
  return `<div class="pagehead"><div><h1>Contracts</h1><p class="lead">Agents, clients, hotels, suppliers, drivers and employees, in English and the other party's language.</p></div><div class="row">${ok.map(t => `<a class="btn s" href="#/contract/new?type=${t}">+ ${esc(CT_LABEL[t].replace(/ (agreement|contract)$/i, ''))}</a>`).join('')}</div></div>
  ${exp.length ? `<div class="card hot"><b>${exp.length} signed contract${exp.length > 1 ? 's' : ''} end${exp.length > 1 ? '' : 's'} within 30 days:</b> ${exp.map(c => `<a href="#/contract/${esc(c.id)}">${esc(c.partyName)}</a> (${nice(c.endDate)})`).join(', ')}</div>` : ''}
  <div class="row" style="margin:10px 0"><select data-act-change="ctFilter" aria-label="Contract type" style="width:auto"><option value="">All types</option>${ok.map(t => `<option ${t === f ? 'selected' : ''} value="${t}">${esc(CT_LABEL[t])}</option>`).join('')}</select><span class="note">${list.length} contract${list.length === 1 ? '' : 's'}</span><span class="sp"></span>${isAdmin() ? `<a class="btn s" ${go('ctemplates')}>Edit templates</a>` : ''}</div>
  <div class="card">${table(['No.', 'Type', 'With', 'Company', 'Languages', 'Valid', 'Status'], list.map(c => `<tr class="click" onclick="location.hash='#/contract/${esc(c.id)}'"><td class="ref">${esc(c.no || '')}</td><td>${esc(CT_LABEL[c.type] || c.type)}</td><td><b>${esc(c.partyName)}</b><div class="note">${esc(c.partyCountry || '')}</div></td><td>${esc(coById(c.company).name || '')}</td><td>English${c.lang2 ? ' + ' + esc(LANGS2[c.lang2]) : ''}</td><td class="note">${c.startDate ? nice(c.startDate) : ''}${c.endDate ? ' – ' + nice(c.endDate) : ''}</td><td>${c.status === 'Signed' && c.endDate && c.endDate < today() ? tagFor('Expired') : tagFor(c.status || 'Draft')}</td></tr>`), 'No contracts yet. Start one with the buttons above.')}</div>`;
} };

/* ---------- one contract ---------- */
EDIT.contract = c => {
  const ok = ctAllowed(); if (!ok.includes(c.type)) return '<div class="empty">You do not have access to this contract.</div>';
  const ps = parties(c.type); const l2 = c.lang2 || '';
  const en = (c.body?.en || tpl(c.type, 'en').paras).join('\n\n'), tx = (c.body?.l2 || (l2 ? tpl(c.type, l2).paras : [])).join('\n\n');
  const emp = c.type === 'Employee', ours = ['Hotel', 'Supplier', 'Driver'].includes(c.type);
  return `<div class="pagehead"><div><h1>${esc(CT_LABEL[c.type])}${c.no ? ' ' + esc(c.no) : ''}</h1><p class="lead">${esc(c.partyName || 'Choose who this contract is with')}</p></div><div class="row">${tagFor(c.status || 'Draft')}<button class="btn" data-act="saveContract">Save</button><button class="btn p" data-act="ctPdf">Download PDF</button><a class="link" ${go('contracts')}>All contracts</a></div></div>
  <div class="card"><h2>Parties</h2><div class="grid">${field('Our company', sel('company', (cfg().companies || []).map(x => [x.id, x.name]), c.company))}
    ${field(emp ? 'Employee' : 'Pick from the CRM', `<select data-act-change="ctParty"><option value="">${ps.length ? 'Choose…' : 'Nothing in the CRM yet. Type the details below'}</option>${ps.map(p => `<option value="${esc(p.id)}" ${p.id === c.partyId ? 'selected' : ''}>${esc(p.name)}${p.country ? ' · ' + esc(p.country) : ''}</option>`).join('')}</select>`)}
    ${field('Name', inp('partyName', c.partyName))}${field('Country', inp('partyCountry', c.partyCountry, 'text', 'data-country'))}${field('Contact person', inp('partyContact', c.partyContact))}${field('Email', inp('partyEmail', c.partyEmail, 'email'))}</div>
    <div class="grid" style="margin-top:10px">${field('Address', area('partyAddress', c.partyAddress))}</div></div>
  <div class="card"><h2>Terms</h2><div class="grid">${field('Date of agreement', inp('signDate', c.signDate || today(), 'date'))}${field(emp ? 'Start date' : 'Valid from', inp('startDate', c.startDate, 'date'))}${field(emp ? 'End date (leave empty if open-ended)' : 'Valid until', inp('endDate', c.endDate, 'date'))}
    ${emp ? `${field('Position', inp('position', c.position))}${field('Workplace / branch', inp('workplace', c.workplace))}${field('Monthly salary', inp('salary', c.salary, 'text', 'placeholder="e.g. Dh 6,000 plus commission"'))}` : `${field('Currency', inp('currency', c.currency || 'USD'))}${field(ours ? 'We pay within (days)' : 'Credit days', inp('creditDays', c.creditDays, 'number'))}`}
    ${field('Law of (country)', inp('lawCountry', c.lawCountry || '', 'text', `data-country placeholder="${esc(coById(c.company).country || '')}"`))}</div>
    <div class="grid" style="margin-top:10px">${field('Payment terms', area('payment', c.payment, 'placeholder="e.g. 30% deposit on confirmation, balance 14 days before arrival."'))}${emp ? '' : field('Cancellation terms', area('cancellation', c.cancellation, 'placeholder="e.g. Free cancellation up to 15 days before arrival; 50% within 14 days; no-show 100%."'))}${ours ? field('Commission', area('commission', c.commission)) : ''}${field('Special terms', area('special', c.special))}</div></div>
  <div class="card"><h2>Wording <span class="sub">English on the left, the second language on the right of the PDF</span></h2>
    <div class="grid">${field('Second language', `<select data-act-change="ctLang">${Object.entries(LANGS2).map(([k, v]) => `<option value="${k}" ${k === l2 ? 'selected' : ''}>${esc(v)}${k && k === langFor(c.partyCountry) ? ' (suggested)' : ''}</option>`).join('')}</select>`)}<div class="row" style="align-items:flex-end"><button class="btn s" data-act="ctReset">Reload wording from the template</button></div></div>
    <p class="note">Leave a blank line between paragraphs. Keep the same number of paragraphs in both languages so they line up. Fields in {{double brackets}} fill in automatically.</p>
    <div class="grid" style="grid-template-columns:1fr 1fr;margin-top:8px">${field('English', `<textarea id="ctEn" rows="22">${esc(en)}</textarea>`)}${l2 ? field(LANGS2[l2], `<textarea id="ctL2" rows="22" dir="${RTL.includes(l2) ? 'rtl' : 'ltr'}" lang="${l2}">${esc(tx)}</textarea>`) : '<div class="note" style="align-self:center">English only. Choose a second language above to add it.</div>'}</div>
    ${l2 && !tx.trim() ? `<p class="warnline">There is no ${esc(LANGS2[l2])} wording yet. Paste a translation, or ask me to draft one and have a native speaker check it.</p>` : ''}</div>
  <div class="card"><h2>Status</h2><div class="grid">${field('Status', sel('status', STATUSES, c.status || 'Draft'))}${field('Signed copy (Google Drive link)', inp('signedUrl', c.signedUrl, 'url', 'placeholder="https://drive.google.com/…"'))}${field('Internal notes', area('notes', c.notes))}</div>${c.signedUrl ? `<p style="margin:10px 0 0"><a class="link" href="${esc(c.signedUrl)}" target="_blank" rel="noopener">Open the signed copy</a></p>` : ''}</div>
  ${c.id && isAdmin() ? `<div class="row"><span class="sp"></span><button class="btn d s" data-act="delRec" data-id="contracts">Delete contract</button></div>` : ''}`;
};

/* ---------- templates (admin) ---------- */
V.ctemplates = { title: 'Contract templates', render() {
  if (!isAdmin()) return '<div class="empty">Only the admin can edit templates.</div>';
  const t = UI.ctT || 'Agent', l = UI.ctL || 'en'; const cur = tpl(t, l);
  return `<div class="pagehead"><div><h1>Contract templates</h1><p class="lead">The standard wording for each contract type and language. New contracts start from these.</p></div><a class="link" ${go('contracts')}>All contracts</a></div>
  <div class="card"><div class="grid">${field('Contract type', `<select data-act-change="ctTType">${CT_TYPES.map(x => `<option value="${x}" ${x === t ? 'selected' : ''}>${esc(CT_LABEL[x])}</option>`).join('')}</select>`)}${field('Language', `<select data-act-change="ctTLang"><option value="en" ${l === 'en' ? 'selected' : ''}>English</option>${Object.entries(LANGS2).filter(([k]) => k).map(([k, v]) => `<option value="${k}" ${k === l ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select>`)}${field('Title', `<input id="ctTitle" value="${esc(cur.title)}" ${RTL.includes(l) ? 'dir="rtl"' : ''}>`)}</div>
  <p class="note">Available fields: {{date}} {{our.name}} {{our.address}} {{our.country}} {{party.name}} {{party.address}} {{party.country}} {{party.contact}} {{start}} {{end}} {{currency}} {{creditDays}} {{payment}} {{cancellation}} {{commission}} {{special}} {{position}} {{salary}} {{workplace}}</p>
  <textarea id="ctBody" rows="26" ${RTL.includes(l) ? 'dir="rtl"' : ''} lang="${l}">${esc(cur.paras.join('\n\n'))}</textarea>
  ${!cur.paras.length ? `<p class="warnline">No ${esc(l === 'en' ? 'English' : LANGS2[l])} wording yet for this type. Paste a translation here; keep the same number of paragraphs as the English.</p>` : ''}
  <div class="row" style="margin-top:12px"><button class="btn p" data-act="ctTSave">Save template</button><span class="note">English has ${tpl(t, 'en').paras.length} paragraphs${l !== 'en' ? `; this language has ${cur.paras.length}` : ''}.</span></div></div>`;
} };

/* ---------- PDF ---------- */
function pdf(c) {
  const co = coById(c.company) || {}; const l2 = c.lang2 || ''; const rtl = RTL.includes(l2);
  const en = (c.body?.en || tpl(c.type, 'en').paras).map(p => fill(p, c)); const tx = (c.body?.l2 || []).map(p => fill(p, c, l2));
  const n = Math.max(en.length, tx.length); const tEn = tpl(c.type, 'en').title || CT_LABEL[c.type], tL = l2 ? tpl(c.type, l2).title : '';
  const rows = Array.from({ length: n }, (_, i) => `<tr><td>${esc(en[i] || '')}</td>${l2 ? `<td class="l2" dir="${rtl ? 'rtl' : 'ltr'}" lang="${l2}">${esc(tx[i] || '')}</td>` : ''}</tr>`).join('');
  const sig = (a, b) => `<div class="sig"><div><b>${esc(a)}</b><span>Name / الاسم</span><span>Signature / التوقيع</span><span>Date / التاريخ</span></div><div><b>${esc(b)}</b><span>Name / الاسم</span><span>Signature / التوقيع</span><span>Date / التاريخ</span></div></div>`.replace(/ \/ [^<]+/g, l2 === 'ar' ? m => m : '');
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(tEn)} ${esc(c.no || '')} – ${esc(c.partyName || '')}</title><style>
  @page{size:A4;margin:16mm}body{font-family:Arial,'Noto Sans','Noto Sans Arabic','Noto Sans Sinhala','Noto Sans Tamil',sans-serif;color:#1d2b38;font-size:11pt;line-height:1.45}
  header{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:3px solid #3C79A9;padding-bottom:10px;margin-bottom:14px}header img{height:46px}header .co{text-align:right;font-size:9pt;color:#555}
  h1{font-size:17pt;color:#2C5C82;margin:0 0 4px;display:flex;justify-content:space-between;gap:20px}h1 span[dir=rtl]{font-size:17pt}
  .meta{font-size:9pt;color:#666;margin-bottom:12px}table{width:100%;border-collapse:collapse}td{vertical-align:top;padding:6px 10px;border-bottom:1px solid #e3e8ee;width:${l2 ? '50%' : '100%'}}td.l2{border-left:1px solid #e3e8ee}td[dir=rtl]{text-align:right;font-size:11.5pt}
  .sig{display:grid;grid-template-columns:1fr 1fr;gap:30px;margin-top:30px;page-break-inside:avoid}.sig div{display:flex;flex-direction:column;gap:22px}.sig span{border-top:1px solid #999;padding-top:4px;font-size:9pt;color:#555}
  footer{margin-top:20px;font-size:8.5pt;color:#888;text-align:center}</style></head><body>
  <header><img src="${location.origin}/logo.png" alt=""><div class="co"><b>${esc(co.name || '')}</b><br>${esc(co.address || '').replace(/\n/g, '<br>')}${co.trn ? '<br>TRN ' + esc(co.trn) : ''}${co.phone ? '<br>' + esc(co.phone) : ''}${co.email ? ' · ' + esc(co.email) : ''}</div></header>
  <h1><span>${esc(tEn)}</span>${tL ? `<span dir="${rtl ? 'rtl' : 'ltr'}" lang="${l2}">${esc(tL)}</span>` : ''}</h1><div class="meta">${esc(c.no || '')} · ${esc(c.partyName || '')}${c.partyCountry ? ' · ' + esc(c.partyCountry) : ''}</div>
  <table>${rows}</table>${sig(co.name || 'The Company', c.partyName || 'The other party')}
  ${l2 && l2 !== 'ar' ? '' : ''}<footer>${l2 ? 'Both language versions have equal force. If they differ, the English version applies.' + (l2 === 'ar' ? ' / النسختان متساويتان في القوة، وفي حال الاختلاف تُعتمد النسخة الإنجليزية.' : '') : ''}</footer>
  <script>onload=()=>setTimeout(()=>print(),300)<\/script></body></html>`;
  const w = window.open('', '_blank'); if (!w) { toast('Allow pop-ups to download the PDF'); return; } w.document.write(html); w.document.close();
}

/* ---------- actions ---------- */
const splitParas = t => String(t || '').split(/\n\s*\n/).map(x => x.trim()).filter(Boolean);
function grabBody(c) { const en = $('#ctEn'), l2 = $('#ctL2'); c.body = c.body || {}; if (en) c.body.en = splitParas(en.value); if (l2) c.body.l2 = splitParas(l2.value); }
export const CT_A = {
  ctFilter(_, el) { UI.ctf = el.value; redraw(); },
  ctParty(_, el) { const c = UI.edit?.rec; if (!c) return; const p = parties(c.type).find(x => x.id === el.value); if (!p) return;
    grabBody(c); Object.assign(c, { partyId: p.id, partyName: p.name, partyCountry: p.country, partyAddress: p.address, partyContact: p.contact, partyEmail: p.email });
    if (c.type === 'Employee') Object.assign(c, { position: c.position || p.position, workplace: c.workplace || p.branch });
    if (!c.id && !c.lang2Set) { c.lang2 = langFor(p.country); c.body.l2 = c.lang2 ? tpl(c.type, c.lang2).paras : []; }
    if (!c.currency) { const ag = (S.agents || []).find(a => a.id === p.id); if (ag?.currency) c.currency = ag.currency; }
    redraw(); },
  ctLang(_, el) { const c = UI.edit?.rec; if (!c) return; grabBody(c); c.lang2 = el.value; c.lang2Set = true; c.body.l2 = c.lang2 ? tpl(c.type, c.lang2).paras : []; redraw(); },
  ctReset(_, btn) { const c = UI.edit?.rec; if (!c || !confirmBtn(btn, 'Click again to replace the wording')) return; c.body = { en: tpl(c.type, 'en').paras, l2: c.lang2 ? tpl(c.type, c.lang2).paras : [] }; redraw(); },
  async saveContract() { const c = UI.edit?.rec; if (!c) return; grabBody(c); if (!c.partyName) { toast('Add who the contract is with'); return; } if (!c.company) { toast('Choose our company'); return; }
    if (!c.no) c.no = await nextNo('ct', 'CT-', 1000); const id = await save('contracts', c); if (id && !c.id) { c.id = id; history.replaceState(null, '', '#/contract/' + id); } },
  async ctPdf() { const c = UI.edit?.rec; if (!c) return; grabBody(c); if (!c.partyName) { toast('Add who the contract is with first'); return; } pdf(c); },
  ctTType(_, el) { UI.ctT = el.value; redraw(); },
  ctTLang(_, el) { UI.ctL = el.value; redraw(); },
  async ctTSave(_, btn) { const t = UI.ctT || 'Agent', l = UI.ctL || 'en'; const all = JSON.parse(JSON.stringify(S.ctpl || {})); all[t] = all[t] || {}; all[t][l] = splitParas($('#ctBody').value); all[t].title = { ...(all[t].title || {}), [l]: $('#ctTitle').value.trim() };
    btn.disabled = true; try { await setDoc(doc(db, 'settings', 'contracts'), { tpl: all, updatedAt: new Date().toISOString() }); S.ctpl = all; toast('Template saved'); } catch (e) { toast('Could not save: ' + (e.code || e.message)); } btn.disabled = false; },
};
export function blankContract(params) {
  const type = CT_TYPES.includes(params?.type) ? params.type : 'Agent'; const co = (cfg().companies || [])[0]?.id || '';
  return { type, company: co, status: 'Draft', signDate: today(), lang2: '', currency: type === 'Employee' ? '' : 'USD', creditDays: type === 'Agent' ? 0 : 30, body: { en: tpl(type, 'en').paras, l2: [] } };
}
