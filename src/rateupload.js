/* Upload rates: a step-by-step page to load a contract or rate sheet from Excel, CSV or pasted cells.
   1 what it is · 2 details shared by all lines · 3 the file · 4 which column is which · 5 check and edit · 6 import */
import { S, UI, $, esc, num, fmt, toast, LINE_TYPES, MEALS, DEST, CURS } from './core.js';
import { V } from './staff.js';

const KINDS = [
  ['Hotel', 'Hotel contract', 'Rooms and meal plans with their rates per period', 'per room per night'],
  ['Transfer', 'Transport', 'Vehicles, routes, rate per km or per trip', 'per vehicle'],
  ['Activity', 'Tours, activities & entrance fees', 'Excursions and entrance tickets, per person or per group', 'per person'],
  ['Guide', 'Guides', 'National or local guides per day', 'per day'],
  ['Other', 'Other', 'Anything else: visas, meals, extras', 'per person'],
];
const FIELDS = [['', '— skip —'], ['supplier', 'Hotel / supplier'], ['service', 'Room / service'], ['meal', 'Meal plan'], ['validFrom', 'Valid from'], ['validTo', 'Valid to'], ['cost', 'Net rate'], ['costSaarc', 'SAARC net'], ['currency', 'Currency'], ['unit', 'Charged per'], ['city', 'City / area'], ['destination', 'Destination'], ['type', 'Type'], ['notes', 'Notes'], ['markup', 'Our profit (amount)']];
const GUESS = { supplier: /^(supplier|hotel|hotelname|property|vendor|company)$/, service: /^(service|room|roomtype|roomcategory|category|vehicle|tour|activity|description|item)$/, meal: /^(meal|meals|mealplan|board|basis)$/, validFrom: /^(validfrom|from|start|startdate|datefrom)$/, validTo: /^(validto|to|end|enddate|until|dateto)$/, cost: /^(cost|net|netrate|rate|price|amount|dbl|double)$/, costSaarc: /saarc/, currency: /^(currency|cur|ccy)$/, unit: /^(unit|per|charged|chargedper)$/, city: /^(city|area|location|town)$/, destination: /^(destination|country)$/, type: /^(type|servicetype)$/, notes: /^(notes|note|remarks|conditions)$/, markup: /^(markup|profit)$/ };
const iso = v => { if (!v) return ''; if (v instanceof Date) return new Date(v.getTime() - v.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); const s = String(v).trim(); let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/); if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`; m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})$/); if (m) return `${m[3].length === 2 ? '20' + m[3] : m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; const d = new Date(s); return isNaN(d) ? s : new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
/* a period written in a column header, e.g. "01 Nov 26 – 22 Dec 26", "1/11/2026-22/12/2026", "Nov 01 - Dec 22 2026" */
function periodOf(h) {
  const s = String(h || '').replace(/[–—]/g, '-').trim(); const yr = (s.match(/20\d\d/) || [])[0];
  const dm = [...s.matchAll(/(\d{1,2})\s*(?:st|nd|rd|th)?[\s.\/-]*([A-Za-z]{3,})[a-z]*(?:[\s.,']*(\d{4}|\d{2}(?![\d\s]*[A-Za-z])))?/g)].map(m => MON[m[2].slice(0, 3).toLowerCase()] ? [+m[1], MON[m[2].slice(0, 3).toLowerCase()], m[3]] : null).filter(Boolean);
  const md = dm.length >= 2 ? dm : [...s.matchAll(/([A-Za-z]{3,})[a-z]*\s+(\d{1,2})(?:,?\s*(\d{2,4}))?/g)].map(m => MON[m[1].slice(0, 3).toLowerCase()] ? [+m[2], MON[m[1].slice(0, 3).toLowerCase()], m[3]] : null).filter(Boolean);
  let a, b;
  if (md.length >= 2) { const y = x => x ? (String(x).length === 2 ? '20' + x : x) : (yr || String(new Date().getFullYear())); a = [md[0][0], md[0][1], y(md[0][2] || md[1][2])]; b = [md[1][0], md[1][1], y(md[1][2])]; if (!md[0][2] && !md[1][2] && a[1] > b[1]) a[2] = String(+b[2] - 1); }
  else { const n = [...s.matchAll(/(\d{1,2})[\/.](\d{1,2})[\/.](\d{2,4})/g)]; if (n.length < 2) return null; const y = x => x.length === 2 ? '20' + x : x; a = [+n[0][1], +n[0][2], y(n[0][3])]; b = [+n[1][1], +n[1][2], y(n[1][3])]; }
  const f = ([d, m, y]) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`; return { from: f(a), to: f(b) };
}
const st = () => (UI.rup = UI.rup || { step: 1, kind: 'Hotel', d: { destination: 'Sri Lanka', currency: 'USD', unit: 'per room per night', approval: 'live' }, rows: [], head: [], map: {}, matrix: false });
const keyOf = h => String(h || '').toLowerCase().replace(/[^a-z]/g, '');

function parseTable(head, body) {
  const s = st(); s.head = head.map(h => String(h ?? '').trim()); s.body = body.filter(r => r.some(c => String(c ?? '').trim()));
  const per = s.head.map(periodOf); s.matrix = per.filter(Boolean).length >= 1 && !s.head.some(h => /valid|from/i.test(h));
  s.periods = per; s.map = {}; s.head.forEach((h, i) => { if (per[i] && s.matrix) return; const k = keyOf(h); const f = Object.keys(GUESS).find(x => GUESS[x].test(k)); if (f && !Object.values(s.map).includes(f)) s.map[i] = f; });
  if (!Object.values(s.map).includes('service')) { const i = s.head.findIndex((h, j) => !per[j] && s.map[j] == null); if (i >= 0) s.map[i] = 'service'; }
  s.step = 4; build(); UI.redraw?.();
}
/* turn the table into rate lines, using the shared details for anything the file does not say */
function build() {
  const s = st(), d = s.d, out = [];
  for (const row of s.body || []) {
    const base = { type: s.kind, destination: d.destination, city: d.city || '', supplier: d.supplier || '', currency: d.currency, unit: d.unit, validFrom: d.validFrom || '', validTo: d.validTo || '', meal: d.meal || '', notes: '' };
    Object.entries(s.map).forEach(([i, f]) => { if (!f) return; let v = row[i]; if (f === 'validFrom' || f === 'validTo') v = iso(v); else if (f === 'cost' || f === 'costSaarc' || f === 'markup') v = v === '' || v == null ? '' : num(String(v).replace(/[^\d.\-]/g, '')); else v = String(v ?? '').trim(); if (v !== '' && v != null) base[f] = f === 'meal' || f === 'currency' ? String(v).toUpperCase() : v; });
    if (s.matrix) s.periods.forEach((p, i) => { if (!p) return; const v = num(String(row[i] ?? '').replace(/[^\d.\-]/g, '')); if (v) out.push({ ...base, validFrom: p.from, validTo: p.to, cost: v }); });
    else out.push(base);
  }
  out.forEach(r => { const t = LINE_TYPES.find(x => x.toLowerCase() === String(r.type || '').toLowerCase()); r.type = t || s.kind; r.err = !r.supplier ? 'Hotel / supplier missing' : !r.service ? 'Room / service missing' : !num(r.cost) ? 'Rate missing' : r.validFrom && r.validTo && r.validTo < r.validFrom ? 'Dates reversed' : ''; });
  s.rows = out;
}
const stepper = s => `<div class="rup-steps">${['What', 'Details', 'File', 'Columns', 'Check', 'Import'].map((l, i) => `<span class="${i + 1 === s.step ? 'on' : i + 1 < s.step ? 'done' : ''}"><em>${i + 1 < s.step ? '✓' : i + 1}</em>${l}</span>`).join('')}</div>`;
V.rateUpload = { title: 'Upload rates', render() {
  const s = st(), d = s.d;
  let body = '';
  if (s.step === 1) body = `<div class="card"><h2>What are you uploading?</h2><div class="rup-kinds">${KINDS.map(([k, t, sub]) => `<button class="rup-kind ${s.kind === k ? 'on' : ''}" data-act="rupKind" data-id="${k}"><b>${t}</b><span class="note">${sub}</span></button>`).join('')}</div><div class="row" style="margin-top:14px"><span class="sp"></span><button class="btn p" data-act="rupStep" data-id="2">Next →</button></div></div>`;
  if (s.step === 2) { const f = (k, l, t = 'text', extra = '') => `<label>${l}<input data-rupd="${k}" type="${t}" value="${esc(d[k] || '')}" ${extra}></label>`;
    body = `<div class="card"><h2>Details shared by every line <span class="sub">fill what is the same for the whole file; columns in the file win over these</span></h2><div class="grid">
    <label>Destination<select data-rupd="destination">${DEST.map(x => `<option ${x === d.destination ? 'selected' : ''}>${x}</option>`).join('')}</select></label>${f('city', 'City / area', 'text', 'placeholder="e.g. Kandy"')}${f('supplier', s.kind === 'Hotel' ? 'Hotel name' : 'Supplier', 'text', `list="rupSup" placeholder="${s.kind === 'Hotel' ? 'e.g. Cinnamon Citadel Kandy' : 'optional'}"`)}
    <label>Currency<select data-rupd="currency">${CURS.map(x => `<option ${x === d.currency ? 'selected' : ''}>${x}</option>`).join('')}</select></label>${f('unit', 'Charged per', 'text', 'list="rupUnits"')}${s.kind === 'Hotel' ? `<label>Meal plan (if one for all)<select data-rupd="meal"><option value="">From the file</option>${MEALS.map(x => `<option ${x === d.meal ? 'selected' : ''}>${x}</option>`).join('')}</select></label>` : ''}
    ${f('validFrom', 'Valid from', 'date')}${f('validTo', 'Valid to', 'date')}${f('source', 'Contract / offer name', 'text', 'placeholder="e.g. Winter 26/27 contract, code W2627"')}</div>
    <datalist id="rupSup">${S.suppliers.map(x => `<option value="${esc(x.name)}">`).join('')}</datalist><datalist id="rupUnits">${['per room per night', 'per person per night', 'per person', 'per vehicle', 'per trip', 'per km', 'per day', 'per group'].map(x => `<option value="${x}">`).join('')}</datalist>
    <div class="row" style="margin-top:14px"><button class="btn" data-act="rupStep" data-id="1">← Back</button><span class="sp"></span><button class="btn p" data-act="rupStep" data-id="3">Next →</button></div></div>`; }
  if (s.step === 3) body = `<div class="card"><h2>The rates</h2><div class="g2"><div class="drop" id="rupDrop"><b>Drop an Excel or CSV file here</b><br>or <label class="link" style="display:inline;cursor:pointer">choose a file<input type="file" id="rupFile" accept=".xlsx,.xls,.csv" hidden></label><div class="note" style="margin-top:6px">The first row must be the column titles. A contract with the periods across the top (one column per period) works too.</div></div>
    <div><label>Or paste the cells from Excel, with the title row<textarea id="rupPaste" rows="7" placeholder="Room	Meal	01 Nov – 22 Dec 26	23 Dec 26 – 10 Jan 27&#10;Deluxe Room	BB	120	180"></textarea></label><button class="btn" data-act="rupPaste" style="margin-top:6px">Use pasted cells</button></div></div>
    <p class="note" style="margin-top:10px"><a href="#" data-act="rupTemplate">Download a blank template</a> · PDF contracts: forward them to your email and the daily rate check loads them, or ask Claude.</p>
    <div class="row" style="margin-top:10px"><button class="btn" data-act="rupStep" data-id="2">← Back</button></div></div>`;
  if (s.step === 4) body = `<div class="card"><h2>Which column is which? <span class="sub">${s.matrix ? `${s.periods.filter(Boolean).length} period columns found: each one becomes a rate with its dates` : 'we guessed; change any that are wrong'}</span></h2>
    <div class="rup-map">${s.head.map((h, i) => s.matrix && s.periods[i] ? `<div class="rup-col per"><b>${esc(h)}</b><span class="note">${esc(s.periods[i].from)} → ${esc(s.periods[i].to)}</span></div>` : `<div class="rup-col"><b>${esc(h || 'Column ' + (i + 1))}</b><select data-rupmap="${i}">${FIELDS.map(([k, l]) => `<option value="${k}" ${s.map[i] === k ? 'selected' : ''}>${l}</option>`).join('')}</select><span class="note">${esc(String((s.body[0] || [])[i] ?? '').slice(0, 30))}</span></div>`).join('')}</div>
    <div class="row" style="margin-top:14px"><button class="btn" data-act="rupStep" data-id="3">← Back</button><span class="sp"></span><button class="btn p" data-act="rupStep" data-id="5">Check ${s.rows.length} lines →</button></div></div>`;
  if (s.step === 5) { const bad = s.rows.filter(r => r.err).length;
    body = `<div class="card"><h2>Check and edit <span class="sub">${s.rows.length} lines${bad ? ` · <span style="color:#B42318">${bad} need a fix</span>` : ' · all good'}</span></h2>
    <div class="scroll" style="max-height:480px"><table class="tbl rup-tbl"><thead><tr><th>Hotel / supplier</th><th>Room / service</th><th>Meal</th><th>From</th><th>To</th><th class="num">Net</th><th>Cur</th><th>Per</th><th></th></tr></thead><tbody>${s.rows.map((r, i) => `<tr class="${r.err ? 'err' : ''}">${['supplier', 'service', 'meal', 'validFrom', 'validTo', 'cost', 'currency', 'unit'].map(k => `<td><input data-rupcell="${i}" data-k="${k}" value="${esc(r[k] ?? '')}" ${k.startsWith('valid') ? 'type="date"' : k === 'cost' ? 'type="number" step="any"' : ''}></td>`).join('')}<td>${r.err ? `<span class="note" style="color:#B42318">${esc(r.err)}</span> ` : ''}<button class="icon" data-act="rupDel" data-id="${i}" aria-label="Remove line">✕</button></td></tr>`).join('')}</tbody></table></div>
    <div class="row" style="margin-top:14px"><button class="btn" data-act="rupStep" data-id="4">← Back</button><span class="sp"></span><button class="btn p" data-act="rupStep" data-id="6" ${s.rows.length ? '' : 'disabled'}>Next →</button></div></div>`; }
  if (s.step === 6) { const ok = s.rows.filter(r => !r.err);
    body = `<div class="card"><h2>Import</h2><p>${ok.length} line${ok.length === 1 ? '' : 's'} ready${s.rows.length - ok.length ? `, ${s.rows.length - ok.length} with errors are left out` : ''}.</p>
    <label class="rh-chk"><input type="radio" name="rupAp" value="live" data-rupd="approval" ${d.approval !== 'check' ? 'checked' : ''}> Live now: agents see them after you press Publish on the rate sheet</label>
    <label class="rh-chk"><input type="radio" name="rupAp" value="check" data-rupd="approval" ${d.approval === 'check' ? 'checked' : ''}> Waiting approval: a manager checks them first</label>
    <div class="row" style="margin-top:14px"><button class="btn" data-act="rupStep" data-id="5">← Back</button><span class="sp"></span><button class="btn p big" data-act="rupGo" ${ok.length ? '' : 'disabled'}>Import ${ok.length} rates</button></div></div>`; }
  return `<div class="pagehead"><div><h1>Upload rates</h1><p class="lead">Load a hotel contract, transport or tour rates from Excel in a few steps.</p></div><a class="btn" href="#/rateSheet">Rate sheet</a></div>${stepper(s)}${body}`;
} };
export const RUP_A = {
  rupKind(k) { const s = st(); s.kind = k; s.d.unit = (KINDS.find(x => x[0] === k) || [])[3] || s.d.unit; UI.redraw?.(); },
  rupStep(n) { const s = st(); n = +n; if (n === 4 && !s.head.length) { toast('Add the file or paste the cells first'); return; } if (n >= 4) build(); s.step = n; UI.redraw?.(); scrollTo(0, 0); },
  async rupFileRead(file) { try { const XLSX = await import('xlsx'); const wb = XLSX.read(await file.arrayBuffer(), { cellDates: true, raw: /\.csv$/i.test(file.name) }); const aoa = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' });
    const hi = aoa.findIndex(r => r.filter(c => String(c).trim()).length >= 2); if (hi < 0) { toast('No table found in that file'); return; } st().fileName = file.name; parseTable(aoa[hi], aoa.slice(hi + 1)); } catch (e) { console.error(e); toast('Could not read that file'); } },
  rupPaste() { const t = ($('#rupPaste')?.value || '').trim(); if (!t) { toast('Paste the cells first'); return; } const L = t.split(/\r?\n/).map(l => l.split('\t')); if (L.length < 2) { toast('Paste the title row and at least one line'); return; } parseTable(L[0], L.slice(1)); },
  rupDel(i) { st().rows.splice(+i, 1); UI.redraw?.(); },
  async rupTemplate(_, el, e) { e?.preventDefault?.(); const XLSX = await import('xlsx'); const ws = XLSX.utils.aoa_to_sheet([['Hotel', 'Room', 'Meal', 'Valid from', 'Valid to', 'Net rate', 'Currency', 'Charged per', 'SAARC net', 'Notes'], ['Cinnamon Citadel Kandy', 'Superior Room (DBL)', 'BB', '2026-11-01', '2027-04-30', 85, 'USD', 'per room per night', '', '']]); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Rates'); XLSX.writeFile(wb, 'Le Ceylan rate template.xlsx'); },
  async rupGo() { const s = st(); const ok = s.rows.filter(r => !r.err).map(({ err, ...r }) => ({ ...r, cost: num(r.cost), source: s.d.source || s.fileName || 'Uploaded rates', ...(s.d.approval === 'check' ? { approved: false } : {}) }));
    if (!ok.length) return; UI.pendingRates = ok; await window.LC.importRates(); UI.rup = null; location.hash = '#/rateSheet'; },
};
document.addEventListener('change', e => { const el = e.target; const s = UI.rup; if (!s) return;
  if (el.dataset?.rupd) { s.d[el.dataset.rupd] = el.value; if (s.step >= 4) build(); }
  else if (el.dataset?.rupmap != null) { s.map[el.dataset.rupmap] = el.value; build(); UI.redraw?.(); }
  else if (el.dataset?.rupcell != null) { const r = s.rows[+el.dataset.rupcell]; if (r) { r[el.dataset.k] = el.dataset.k === 'cost' ? num(el.value) : el.value; r.err = !r.supplier ? 'Hotel / supplier missing' : !r.service ? 'Room / service missing' : !num(r.cost) ? 'Rate missing' : ''; } }
  else if (el.id === 'rupFile' && el.files?.[0]) RUP_A.rupFileRead(el.files[0]);
});
document.addEventListener('dragover', e => { if (e.target.closest?.('#rupDrop')) { e.preventDefault(); e.target.closest('#rupDrop').classList.add('over'); } });
document.addEventListener('drop', e => { const d = e.target.closest?.('#rupDrop'); if (!d) return; e.preventDefault(); d.classList.remove('over'); const f = e.dataTransfer.files[0]; if (f) RUP_A.rupFileRead(f); });
