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

/* agent-facing table: conv converts to the agent's currency with markup, money formats */
export function priceTable(o, sell, money) {
  const rows = (o.prices || []).filter(p => PCOLS.some(([k]) => num(p[k]) > 0) && (!p.validTo || p.validTo >= new Date().toISOString().slice(0, 10)));
  if (!rows.length) return '';
  const cols = PCOLS.filter(([k]) => rows.some(p => num(p[k]) > 0));
  const per = (p) => [p.validFrom || p.validTo ? `${p.validFrom || '…'} → ${p.validTo || '…'}` : '', num(p.minPax) ? `min ${num(p.minPax)} people` : ''].filter(Boolean).join(' · ');
  return `<div class="card"><h2>Prices <span class="sub">per person</span></h2><div class="scroll"><table class="pp-tbl"><thead><tr><th></th>${cols.map(([, l, h]) => `<th>${esc(l)}<div class="note" style="font-weight:400">${esc(h)}</div></th>`).join('')}</tr></thead><tbody>
  ${rows.map(p => `<tr><td><b>${esc(p.label || 'Price')}</b>${per(p) ? `<div class="note">${esc(per(p))}</div>` : ''}</td>${cols.map(([k]) => `<td class="num">${num(p[k]) > 0 ? esc(money(sell(num(p[k])))) : '–'}</td>`).join('')}</tr>`).join('')}
  </tbody></table></div><p class="note" style="margin-top:6px">Children and infants share with adults unless shown otherwise. Prices are subject to availability.</p></div>`;
}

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
