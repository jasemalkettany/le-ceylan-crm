/* Rate sheet: one editable grid for every rate — hotel rooms (Sri Lanka, Maldives, Bali, any destination), transport,
   tours and full packages — with our profit per line. Agents see the selling price in their own currency. */
import { db, doc, setDoc, deleteDoc, collection } from './fb.js';
import { S, UI, $, esc, num, fmt, today, cfg, toast, LINE_TYPES, MEALS, DEST, CURS, isAdmin } from './core.js';
import { V } from './staff.js';
import { UNITS } from './admin.js';
import { redraw } from './more.js';

const COLS = [['type', 'Type', 90], ['destination', 'Destination', 105], ['city', 'City / area', 100], ['supplier', 'Hotel / supplier', 170], ['service', 'Room / vehicle / package', 210], ['meal', 'Meal', 60], ['validFrom', 'From', 120], ['validTo', 'To', 120], ['unit', 'Unit', 150], ['currency', 'Cur', 70], ['cost', 'Net cost', 95], ['costSaarc', 'SAARC net', 90], ['mkType', 'Profit', 70], ['mk', 'Profit value', 85]];
const fxv = () => ({ ...(cfg().fx || {}), AED: 1 });
const toCur = (v, from, to) => { const r = fxv(); if (from === to) return v; const a = num(r[from]), b = num(r[to]); return a && b ? v * a / b : NaN; };
export const sellOf = x => { const c = num(x.cost); if (num(x.markupPct)) return c * (1 + num(x.markupPct) / 100); if (num(x.markup)) return c + num(x.markup); return NaN; };
const rs = () => (UI.rs = UI.rs || { type: 'Hotel', dest: '', q: '', page: 0, dirty: {}, added: [] });
const rowsOf = () => { const f = rs(); const q = f.q.toLowerCase();
  return [...f.added, ...S.rates.filter(x => (!f.type || x.type === f.type) && (!f.dest || x.destination === f.dest) && (!q || `${x.supplier} ${x.service} ${x.city}`.toLowerCase().includes(q)))
    .sort((a, b) => (a.destination || '').localeCompare(b.destination || '') || (a.supplier || '').localeCompare(b.supplier || '') || (a.service || '').localeCompare(b.service || '') || (a.validFrom || '').localeCompare(b.validFrom || ''))]; };
const cur = (r) => rs().dirty[r._k || r.id] || r;
const cellIn = (r, k, w) => { const v = k === 'mkType' ? (num(r.markupPct) ? 'pct' : 'amt') : k === 'mk' ? (num(r.markupPct) ? r.markupPct : r.markup ?? '') : r[k] ?? '';
  const a = `data-rs="${esc(r._k || r.id)}" data-k="${k}" style="width:${w}px"`;
  if (k === 'type') return `<select ${a}>${[...LINE_TYPES, 'Package'].filter((x, i, l) => l.indexOf(x) === i).map(o => `<option ${o === v ? 'selected' : ''}>${o}</option>`).join('')}</select>`;
  if (k === 'destination') return `<select ${a}>${['', ...DEST].map(o => `<option ${o === v ? 'selected' : ''}>${o}</option>`).join('')}</select>`;
  if (k === 'meal') return `<select ${a}>${['', ...MEALS].map(o => `<option ${o === v ? 'selected' : ''}>${o}</option>`).join('')}</select>`;
  if (k === 'currency') return `<select ${a}>${CURS.map(o => `<option ${o === v ? 'selected' : ''}>${o}</option>`).join('')}</select>`;
  if (k === 'unit') return `<select ${a}>${[...new Set([v, ...UNITS, 'per person (full package)', 'per villa per night', 'per person per stay'].filter(Boolean))].map(o => `<option ${o.toLowerCase() === String(v).toLowerCase() ? 'selected' : ''}>${o}</option>`).join('')}</select>`;
  if (k === 'mkType') return `<select ${a}><option value="amt" ${v === 'amt' ? 'selected' : ''}>Amount</option><option value="pct" ${v === 'pct' ? 'selected' : ''}>%</option></select>`;
  return `<input ${a} ${['cost', 'mk', 'costSaarc'].includes(k) ? 'type="number" step="any"' : k.startsWith('valid') ? 'type="date"' : ''} value="${esc(v)}">`; };

V.rateSheet = { title: 'Rate sheet', render() {
  const f = rs(); const all = rowsOf(); const per = 150, pages = Math.max(1, Math.ceil(all.length / per)); f.page = Math.min(f.page, pages - 1);
  const shown = all.slice(f.page * per, f.page * per + per).map(cur); const nDirty = Object.keys(f.dirty).length;
  const show = ['USD', 'AED', 'SAR'];
  return `<div class="pagehead"><div><h1>Rate sheet</h1><p class="lead">Enter net rates and our profit for hotels, transport, tours and full packages. Agents see the selling price in their own currency after you publish.</p></div><div class="row"><button class="btn p" data-act="rsSave" ${nDirty ? '' : 'disabled'}>Save ${nDirty || ''} change${nDirty === 1 ? '' : 's'}</button><button class="btn a" data-act="publishPortal">Publish to agent portal</button></div></div>
  <div class="card"><div class="row" style="flex-wrap:wrap;gap:8px">
    <select data-rsf="type" style="width:auto">${[['', 'All types'], ...[...LINE_TYPES, 'Package'].filter((x, i, l) => l.indexOf(x) === i).map(x => [x, x])].map(([v, l]) => `<option value="${v}" ${v === f.type ? 'selected' : ''}>${l}</option>`).join('')}</select>
    <select data-rsf="dest" style="width:auto">${[['', 'All destinations'], ...DEST.map(x => [x, x])].map(([v, l]) => `<option value="${v}" ${v === f.dest ? 'selected' : ''}>${l}</option>`).join('')}</select>
    <input data-rsf="q" placeholder="Search hotel, room, city…" value="${esc(f.q)}" style="width:220px">
    <span class="note">${all.length} line${all.length === 1 ? '' : 's'}</span><span class="sp"></span>
    <button class="btn s" data-act="rsAdd">+ Add line</button><button class="btn s" data-act="rsPasteOpen">Paste from Excel</button><a class="btn s p" href="#/rateUpload">Upload a contract or rate file</a></div>
  <p class="note" style="margin:8px 0 0">Profit: an amount in the rate's currency, or a %. Leave it empty to use the standard profit rules in Settings. Selling prices below are converted at today's exchange rates.</p></div>
  <div class="card rs-wrap"><div class="scroll"><table class="rs"><thead><tr>${COLS.map(([, l]) => `<th>${l}</th>`).join('')}<th class="num">Selling</th>${show.map(c => `<th class="num">${c}</th>`).join('')}<th></th></tr></thead><tbody>
  ${shown.map(r => { const sp = sellOf(r); return `<tr class="${f.dirty[r._k || r.id] ? 'dirty' : ''}">${COLS.map(([k, , w]) => `<td>${cellIn(r, k, w)}</td>`).join('')}<td class="num"><b>${isNaN(sp) ? '<span class="note">rules</span>' : esc(fmt(sp, r.currency))}</b></td>${show.map(c => `<td class="num">${isNaN(sp) ? '' : esc(fmt(Math.ceil(toCur(sp, r.currency, c)), ''))}</td>`).join('')}<td style="white-space:nowrap"><button class="btn s" data-act="rsDup" data-id="${esc(r._k || r.id)}" title="Duplicate">⧉</button>${isAdmin() ? `<button class="btn s d" data-act="rsDel" data-id="${esc(r._k || r.id)}" title="Delete">✕</button>` : ''}</td></tr>`; }).join('') || `<tr><td colspan="${COLS.length + 5}" class="note">No lines. Add one or paste from Excel.</td></tr>`}
  </tbody></table></div>${pages > 1 ? `<div class="row" style="margin-top:8px">${Array.from({ length: pages }, (_, i) => `<button class="chip ${i === f.page ? 'on' : ''}" data-act="rsPage" data-id="${i}">${i + 1}</button>`).join('')}</div>` : ''}</div>`;
} };

export const RS_A = {
  rsAdd() { const f = rs(); const k = 'n' + Date.now().toString(36); f.added.unshift({ _k: k, type: f.type || 'Hotel', destination: f.dest || '', currency: f.dest === 'Maldives' || f.dest === 'Sri Lanka' ? 'USD' : f.dest === 'Bali' || f.dest === 'Indonesia' ? 'IDR' : 'USD', unit: f.type === 'Package' ? 'per person (full package)' : f.type === 'Hotel' ? 'per room per night' : 'per car', validFrom: today(), validTo: '' }); f.dirty[k] = f.added[0]; redraw(); },
  rsDup(id) { const f = rs(); const src = cur(f.added.find(x => x._k === id) || S.rates.find(x => x.id === id)); if (!src) return; const k = 'n' + Date.now().toString(36); const { id: _, ...rest } = src; const n = { ...rest, _k: k }; f.added.unshift(n); f.dirty[k] = n; redraw(); },
  async rsDel(id) { const f = rs(); if (id.startsWith('n')) { f.added = f.added.filter(x => x._k !== id); delete f.dirty[id]; redraw(); return; }
    if (!confirm('Delete this rate line?')) return; try { await deleteDoc(doc(db, 'rates', id)); S.rates = S.rates.filter(x => x.id !== id); delete f.dirty[id]; toast('Deleted'); redraw(); } catch (e) { toast('Could not delete: ' + (e.code || '')); } },
  rsPage(i) { rs().page = +i; redraw(); },
  async rsSave(_, btn) { const f = rs(); const list = Object.entries(f.dirty); if (!list.length) return; if (btn) { btn.disabled = true; btn.textContent = 'Saving…'; } let ok = 0;
    for (const [k, r] of list) { if (!r.supplier || !r.service) continue; const { _k, ...rec } = r; const sup = S.suppliers.find(s => (s.name || '').toLowerCase() === (rec.supplier || '').toLowerCase()); if (sup) rec.supplierId = sup.id;
      rec.cost = num(rec.cost); rec.updatedAt = new Date().toISOString(); rec.approved = rec.approved ?? true;
      try { const ref = rec.id ? doc(db, 'rates', rec.id) : doc(collection(db, 'rates')); const { id, ...data } = rec; await setDoc(ref, data, { merge: true }); const i = S.rates.findIndex(x => x.id === ref.id); if (i >= 0) S.rates[i] = { ...data, id: ref.id }; else S.rates.push({ ...data, id: ref.id }); ok++; delete f.dirty[k]; f.added = f.added.filter(x => x._k !== k); } catch (e) { toast('Could not save: ' + (e.code || e.message)); break; } }
    const skipped = Object.keys(f.dirty).length; toast(`${ok} line${ok === 1 ? '' : 's'} saved${skipped ? ` · ${skipped} need hotel/supplier and room/service` : ''}. Publish to update the agent portal.`); redraw(); },
  rsPasteOpen() { import('./core.js').then(({ openModal }) => openModal('Paste rates from Excel', `<p class="note">Copy the rows from Excel with the header row, then paste here. Columns can be in any order: Type, Destination, City, Hotel (or Supplier), Room (or Service), Meal, From, To, Unit, Currency, Net (or Cost), Profit, Profit %.</p><textarea id="rsPaste" style="min-height:220px;font-family:monospace"></textarea>`, `<button class="btn p" data-act="rsPasteGo">Add these lines</button>`)); },
  rsPasteGo() { const f = rs(); const t = ($('#rsPaste')?.value || '').trim(); if (!t) return; const L = t.split(/\r?\n/).map(l => l.split('\t'));
    const H = L.shift().map(h => h.trim().toLowerCase()); const ix = (...n) => H.findIndex(h => n.some(x => h === x || h.startsWith(x)));
    const m = { type: ix('type'), destination: ix('destination', 'country'), city: ix('city', 'area'), supplier: ix('hotel', 'supplier', 'resort'), service: ix('room', 'service', 'vehicle', 'package'), meal: ix('meal', 'board'), validFrom: ix('from', 'valid from', 'start'), validTo: ix('to', 'valid to', 'end'), unit: ix('unit'), currency: ix('currency', 'cur'), cost: ix('net', 'cost', 'rate'), costSaarc: ix('saarc'), markup: ix('profit', 'markup'), markupPct: ix('profit %', 'markup %', '%') };
    const d = v => { v = String(v || '').trim(); const a = v.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/); return a ? `${a[3]}-${a[2].padStart(2, '0')}-${a[1].padStart(2, '0')}` : v; };
    let n = 0; for (const c of L) { if (!c.join('').trim()) continue; const r = { _k: 'n' + Date.now().toString(36) + n }; for (const [k, i] of Object.entries(m)) if (i >= 0) r[k] = (c[i] || '').trim();
      r.validFrom = d(r.validFrom); r.validTo = d(r.validTo); r.cost = num(String(r.cost || '').replace(/,/g, '')); if (r.markupPct) { r.markupPct = num(String(r.markupPct).replace('%', '')); delete r.markup; } else if (r.markup) r.markup = num(r.markup);
      r.type = r.type || f.type || 'Hotel'; r.currency = (r.currency || 'USD').toUpperCase(); f.added.push(r); f.dirty[r._k] = r; n++; }
    import('./core.js').then(({ closeModal }) => closeModal()); toast(`${n} lines added. Check them, then Save.`); redraw(); },
};
// edits in the grid and the filters
document.addEventListener('change', e => { const el = e.target; const f = rs();
  if (el.dataset?.rsf) { f[el.dataset.rsf] = el.value; f.page = 0; redraw(); return; }
  const id = el.dataset?.rs; if (!id) return; const base = f.dirty[id] || { ...(f.added.find(x => x._k === id) || S.rates.find(x => x.id === id) || {}) }; const k = el.dataset.k, v = el.value;
  if (k === 'mkType') { const val = num(base.markupPct) || num(base.markup); if (v === 'pct') { base.markupPct = val; delete base.markup; } else { base.markup = val; delete base.markupPct; } }
  else if (k === 'mk') { const pct = el.closest('tr')?.querySelector('[data-k="mkType"]')?.value === 'pct'; if (pct) { base.markupPct = v === '' ? '' : num(v); delete base.markup; } else { base.markup = v === '' ? '' : num(v); delete base.markupPct; } }
  else base[k] = k === 'cost' ? num(v) : k === 'costSaarc' ? (v === '' ? '' : num(v)) : v;
  f.dirty[id] = base; const ai = f.added.findIndex(x => x._k === id); if (ai >= 0) f.added[ai] = base;
  el.closest('tr')?.classList.add('dirty'); const sv = document.querySelector('[data-act="rsSave"]'); if (sv) { const n = Object.keys(f.dirty).length; sv.disabled = !n; sv.textContent = `Save ${n} change${n === 1 ? '' : 's'}`; }
  const sp = sellOf(base), tr = el.closest('tr'); if (tr) { const tds = tr.querySelectorAll('td.num'); if (tds[0]) tds[0].innerHTML = isNaN(sp) ? '<span class="note">rules</span>' : `<b>${esc(fmt(sp, base.currency))}</b>`; ['USD', 'AED', 'SAR'].forEach((c, i) => { if (tds[i + 1]) tds[i + 1].textContent = isNaN(sp) ? '' : fmt(Math.ceil(toCur(sp, base.currency, c)), ''); }); }
});
