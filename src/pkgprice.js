/* Package prices: one or more price lines per package/offer (season, hotel category or offer),
   each with a price per person for solo traveller, single, double, triple, quadruple and children. */
import { UI, esc, num } from './core.js';

export const PCOLS = [
  ['solo', 'Solo traveller', '1 person travelling alone'],
  ['single', 'Single room', 'per person, min 2 travelling'],
  ['double', 'Double / twin', 'per person, 2 sharing'],
  ['triple', 'Triple', 'per person, 3 sharing'],
  ['quad', 'Quadruple', 'per person, 4 sharing'],
  ['child', 'Child with bed', 'per child'],
  ['childNoBed', 'Child no bed', 'per child'],
  ['infant', 'Infant', 'per infant'],
];
const blank = () => ({ label: '', validFrom: '', validTo: '', minPax: '' });

/* lowest adult price per person across all lines: used as "From" */
export const pkgFrom = r => { const v = []; for (const p of r.prices || []) for (const k of ['double', 'triple', 'quad', 'single', 'solo']) if (num(p[k]) > 0) v.push(num(p[k])); return v.length ? Math.min(...v) : 0; };

/* staff editor card */
export function priceGrid(r) {
  const rows = r.prices || [];
  const cell = (i, k, v) => `<input type="number" step="any" min="0" data-path="prices.${i}.${k}" value="${esc(v ?? '')}" placeholder="–" style="width:100%;min-width:72px">`;
  return `<div class="card"><h2>Package prices <span class="sub">price per person in ${esc(r.currency || 'USD')} · leave empty what you don't sell · add a line per season, hotel category or offer</span></h2>
  ${rows.length ? `<div class="scroll"><table class="pp-tbl"><thead><tr><th style="min-width:150px">Price line</th><th>Valid from</th><th>Valid to</th><th>Min. people</th>${PCOLS.map(([, l, h]) => `<th title="${esc(h)}">${esc(l)}<div class="note" style="font-weight:400">${esc(h)}</div></th>`).join('')}<th></th></tr></thead><tbody>
  ${rows.map((p, i) => `<tr><td><input data-path="prices.${i}.label" value="${esc(p.label || '')}" placeholder="e.g. 4★ hotels / Peak season / Early bird" style="width:100%"></td><td><input type="date" data-path="prices.${i}.validFrom" value="${esc(p.validFrom || '')}"></td><td><input type="date" data-path="prices.${i}.validTo" value="${esc(p.validTo || '')}"></td><td>${cell(i, 'minPax', p.minPax)}</td>${PCOLS.map(([k]) => `<td>${cell(i, k, p[k])}</td>`).join('')}<td><button class="btn s d" data-act="pkgPriceDel" data-id="${i}" title="Remove this line">✕</button></td></tr>`).join('')}
  </tbody></table></div>` : '<p class="note">No price lines yet. Add one to show agents prices for solo, single, double, triple, quadruple and children.</p>'}
  <div class="row" style="margin-top:8px"><button class="btn s" data-act="pkgPriceAdd">+ Add price line</button>${rows.length ? `<button class="btn s" data-act="pkgPriceCopy">Copy last line</button>` : ''}<span class="note">"Price from" fills itself with the lowest adult price when you save.</span></div></div>`;
}

/* ---------- agent-facing prices: one neat box per package level, one line per travel period ---------- */
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dd = d => { const [y, m, x] = String(d || '').split('-'); return y && m && x ? { y, t: `${+x} ${MON[+m - 1]}` } : null; };
export const periodText = (a, b) => { const x = dd(a), y = dd(b); if (!x && !y) return 'All year'; if (!x) return 'Until ' + y.t + ' ' + y.y; if (!y) return 'From ' + x.t + ' ' + x.y; return x.y === y.y ? `${x.t} – ${y.t} ${y.y}` : `${x.t} ${x.y} – ${y.t} ${y.y}`; };
const TIER = [[/^regular|^standard|^3/i, 'std', 'Standard package', 'Comfortable 3★–4★ hotels'], [/^5/i, 'five', '5-star package', '5★ hotels'], [/^lux/i, 'lux', 'Luxury package', 'Luxury and boutique hotels']];
/* columns: [key, title, people sharing (for a profit per group), note] */
export const TCOLS = [['solo', 'Solo', 1, '1 traveller'], ['single', 'Single', 2, 'own room'], ['double', 'Double', 2, 'per person'], ['triple', 'Triple', 3, 'per person']];
const LBL = /^(.*?)\s*hotels?\s*·\s*private\s+(car|van)\s*\((\d+)\s*-\s*(\d+)/i;
/* [{ key, name, sub, cols, rows: [{ period, v: { solo, single, double, triple } }] }] */
export function tierData(o) {
  const t0 = new Date().toISOString().slice(0, 10);
  const rows = (o.prices || []).filter(p => PCOLS.some(([k]) => num(p[k]) > 0) && (!p.validTo || p.validTo >= t0));
  if (!rows.length) return [];
  const per = p => (p.validFrom || '') + '|' + (p.validTo || '');
  if (rows.every(p => LBL.test(p.label || ''))) {
    const by = {};
    for (const p of rows) { const m = p.label.match(LBL); const nm = m[1].trim(); const t = TIER.find(([re]) => re.test(nm)) || [null, nm.toLowerCase().replace(/\W+/g, ''), nm + ' package', nm + ' hotels'];
      const g = by[t[1]] = by[t[1]] || { key: t[1], name: t[2], sub: t[3], ord: TIER.indexOf(t), per: {} }; const q = g.per[per(p)] = g.per[per(p)] || { a: p.validFrom, b: p.validTo, v: {} };
      const car = m[2].toLowerCase() === 'car', lo = num(m[3]);
      if (car) for (const k of ['solo', 'single', 'double']) { if (num(p[k]) > 0 && !q.v[k]) q.v[k] = num(p[k]); }
      if (!car && lo <= 4 && num(p.triple) > 0) q.v.triple = num(p.triple);
      if (!car && !q.v.triple && num(p.triple) > 0) q.v.triple = num(p.triple); }
    return Object.values(by).sort((x, y) => (x.ord < 0 ? 9 : x.ord) - (y.ord < 0 ? 9 : y.ord)).map(g => ({ key: g.key, name: g.name, sub: g.sub, cols: TCOLS.filter(([k]) => Object.values(g.per).some(q => q.v[k])),
      rows: Object.values(g.per).sort((x, y) => String(x.a).localeCompare(String(y.a))).map(q => ({ period: periodText(q.a, q.b), v: q.v })) }));
  }
  /* any other package: one box per price line name, one line per period */
  const by = {};
  for (const p of rows) { const nm = (p.label || 'Package price').trim(); const g = by[nm] = by[nm] || { key: nm.toLowerCase().replace(/\W+/g, '').slice(0, 24) || 'p', name: nm, sub: num(p.minPax) > 1 ? `minimum ${num(p.minPax)} people` : '', per: [] };
    g.per.push({ period: periodText(p.validFrom, p.validTo), v: Object.fromEntries(PCOLS.filter(([k]) => num(p[k]) > 0).map(([k]) => [k, num(p[k])])) }); }
  const PEOPLE = { solo: 1, single: 2, double: 2, triple: 3, quad: 4, child: 2, childNoBed: 2, infant: 2 };
  return Object.values(by).map(g => ({ key: g.key, name: g.name, sub: g.sub, cols: PCOLS.filter(([k]) => g.per.some(q => q.v[k])).map(([k, l, h]) => [k, l.replace(' traveller', '').replace(' room', '').replace(' / twin', ''), PEOPLE[k] || 2, h.replace('per person, ', '')]), rows: g.per }));
}
/* fmt(v, people) gives the price text in the agent's currency (with their profit when shown).
   sel: the package levels picked for the PDF (all when empty) */
export function priceTable(o, fmt, sel) {
  const ts = tierData(o); if (!ts.length) return '';
  const on = k => !sel || !sel.length || sel.includes(k); const many = ts.length > 1;
  const sl = ts.some(t => ['std', 'five', 'lux'].includes(t.key));
  return `<div class="card ptiers"><div class="pt-head"><div><h2>Package prices</h2><p class="note">Price per person${sl ? ' · solo, single and double travel by private car, triple by private van' : ''}</p></div>${many ? `<div class="pt-pick"><span class="note">In your PDF:</span>${ts.map(t => `<label class="chip ${on(t.key) ? 'on' : ''}"><input type="checkbox" data-act-change="tierTog" data-id="${esc(t.key)}" data-k="${esc(o.id)}" ${on(t.key) ? 'checked' : ''}> ${esc(t.name)}</label>`).join('')}</div>` : ''}</div>
  <div class="pt-grid">${ts.map(t => `<div class="ptier ${on(t.key) ? '' : 'off'}"><div class="pt-name"><b>${esc(t.name)}</b>${t.sub ? `<span>${esc(t.sub)}</span>` : ''}</div><table class="pt-tbl"><thead><tr><th>Travel dates</th>${t.cols.map(([, l, , h]) => `<th class="num">${esc(l)}<small>${esc(h)}</small></th>`).join('')}</tr></thead><tbody>${t.rows.map(r => `<tr><td>${esc(r.period)}</td>${t.cols.map(([k, , n]) => `<td class="num">${r.v[k] ? esc(fmt(r.v[k], n)) : '–'}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`).join('')}</div>
  <p class="note" style="margin:8px 0 0">Children and infants share with adults unless shown otherwise. Prices are subject to hotel availability.</p></div>`;
}
/* the same boxes, ready for the PDF: [{ name, sub, cols:[title, note], rows:[{ period, cells:[text] }] }] */
export function tierPdf(o, fmt, sel) { return tierData(o).filter(t => !sel || !sel.length || sel.includes(t.key)).map(t => ({ name: t.name, sub: t.sub, cols: t.cols.map(([, l, , h]) => [l, h]), rows: t.rows.map(r => ({ period: r.period, cells: t.cols.map(([k, , n]) => r.v[k] ? fmt(r.v[k], n) : '–') })) })); }

export const PKG_A = {
  pkgPriceAdd() { const r = UI.edit?.rec; if (!r) return; (r.prices = r.prices || []).push(blank()); UI.edit.dirty = true; UI.redraw?.(); },
  pkgPriceCopy() { const r = UI.edit?.rec; if (!r || !(r.prices || []).length) return; r.prices.push({ ...r.prices[r.prices.length - 1], label: '' }); UI.edit.dirty = true; UI.redraw?.(); },
  pkgPriceDel(i) { const r = UI.edit?.rec; if (!r) return; (r.prices || []).splice(+i, 1); UI.edit.dirty = true; UI.redraw?.(); },
};

/* ---------- day plans: the car is shared, so the price per person depends on the group size ---------- */
const DP_CURS = ['USD', 'IDR', 'LKR', 'AED', 'EUR', 'MVR', 'THB', 'MYR'];
/* cheapest set of cars for n people: the smallest car that fits, otherwise as many of the biggest as needed */
const carsFor = (cars, n) => { const ok = cars.filter(c => num(c.maxPax) > 0 && num(c.cost) > 0); if (!ok.length) return null;
  const fit = ok.filter(c => num(c.maxPax) >= n).sort((a, b) => num(a.cost) - num(b.cost))[0]; if (fit) return { cost: num(fit.cost), txt: fit.name || 'Car' };
  const big = ok.slice().sort((a, b) => num(b.maxPax) - num(a.maxPax))[0]; const k = Math.ceil(n / num(big.maxPax)); return { cost: k * num(big.cost), txt: `${k} × ${big.name || 'car'}` }; };
export const dayPrices = r => { const cars = r.cars || []; const top = Math.min(15, Math.max(4, ...cars.map(c => num(c.maxPax)))); const out = [];
  for (let n = 1; n <= top; n++) { const c = carsFor(cars, n); if (!c && !num(r.ppCost)) break; out.push({ n, car: c ? c.txt : '', pp: Math.ceil(((c ? c.cost : 0) / n + num(r.ppCost)) * 100) / 100 }); } return out; };
const dpTable = r => { const rows = dayPrices(r); const cur = r.priceCur || 'USD';
  if (!rows.length) return '<p class="note">Add a car with its cost to see the price per person.</p>';
  return `<div class="scroll"><table class="pp-tbl"><thead><tr><th>People</th>${rows.map(x => `<th class="num">${x.n}</th>`).join('')}${num(r.childPP) ? '<th class="num">Child</th>' : ''}</tr></thead><tbody>
  <tr><td>Car</td>${rows.map(x => `<td class="num note">${esc(x.car)}</td>`).join('')}${num(r.childPP) ? '<td></td>' : ''}</tr>
  <tr><td><b>Per person (${esc(cur)})</b></td>${rows.map(x => `<td class="num"><b>${esc(x.pp.toLocaleString('en', { maximumFractionDigits: 2 }))}</b></td>`).join('')}${num(r.childPP) ? `<td class="num"><b>${esc(num(r.childPP).toLocaleString('en'))}</b></td>` : ''}</tr></tbody></table></div>`; };
export function dayPriceCard(r) {
  const cars = r.cars || [];
  return `<div class="card"><h2>Price per person <span class="sub">net cost · the car is divided by the number of people · tickets and meals are per person</span></h2>
  <div class="grid"><label>Currency<select data-f="priceCur">${DP_CURS.map(c => `<option ${c === (r.priceCur || 'USD') ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
  <label>Per person costs (tickets, lunch, guide share)<input type="number" step="any" data-f="ppCost" value="${esc(r.ppCost ?? '')}" placeholder="0"></label>
  <label>Child price per person (optional)<input type="number" step="any" data-f="childPP" value="${esc(r.childPP ?? '')}" placeholder="–"></label></div>
  <div style="margin-top:10px"><b style="font-size:12.5px">Cars for this day</b>
  ${cars.map((c, i) => `<div class="row" style="gap:8px;margin-top:6px"><input data-path="cars.${i}.name" value="${esc(c.name || '')}" placeholder="Car, e.g. Avanza" style="flex:2"><input type="number" data-path="cars.${i}.maxPax" value="${esc(c.maxPax ?? '')}" placeholder="max people" style="flex:1"><input type="number" step="any" data-path="cars.${i}.cost" value="${esc(c.cost ?? '')}" placeholder="cost for the day" style="flex:1"><button class="btn s d" data-act="dpCarDel" data-id="${i}">✕</button></div>`).join('')}
  <div class="row" style="margin-top:6px"><button class="btn s" data-act="dpCarAdd">+ Add car</button></div></div>
  <div id="dpTable" style="margin-top:12px">${dpTable(r)}</div></div>`;
}
document.addEventListener('input', e => { if (!e.target.closest?.('#main') || !document.getElementById('dpTable')) return; setTimeout(() => { const r = UI.edit?.rec, t = document.getElementById('dpTable'); if (r && t) t.innerHTML = dpTable(r); }, 0); });
document.addEventListener('change', e => { if (!document.getElementById('dpTable')) return; setTimeout(() => { const r = UI.edit?.rec, t = document.getElementById('dpTable'); if (r && t) t.innerHTML = dpTable(r); }, 0); });
Object.assign(PKG_A, {
  dpCarAdd() { const r = UI.edit?.rec; if (!r) return; (r.cars = r.cars || []).push({ name: '', maxPax: '', cost: '' }); UI.edit.dirty = true; UI.redraw?.(); },
  dpCarDel(i) { const r = UI.edit?.rec; if (!r) return; (r.cars || []).splice(+i, 1); UI.edit.dirty = true; UI.redraw?.(); },
});
