/* Filters for packages and offers: number of nights, number of people, and what the guests want to do. */
import { UI, esc, num } from './core.js';

export const ACTS = [
  ['beach', 'Beach', /beach|coast|mirissa|bentota|weligama|tangalle|galle|unawatuna|gili|nusa|phuket|krabi|langkawi|pattaya|island|lagoon|maldiv/i],
  ['wildlife', 'Wildlife & safari', /wildlife|safari|yala|udawalawe|elephant|minneriya|leopard|komodo|whale|turtle/i],
  ['culture', 'Culture & temples', /culture|cultural|temple|heritage|sigiriya|dambulla|kandy|polonnaruwa|anuradhapura|history|ayutthaya|palace|unesco/i],
  ['tea', 'Tea country & hills', /tea|hill|nuwara|ella|hatton|highland|genting|cameron|mountain|volcano|kintamani/i],
  ['adventure', 'Adventure', /adventure|rafting|kithulgala|hike|hiking|trek|knuckles|surf|dive|diving|snorkel|zip|atv|rafting/i],
  ['family', 'Family', /family|kids|children|sunway|theme park|zoo|waterpark|safari world/i],
  ['honeymoon', 'Honeymoon', /honeymoon|romance|romantic|couple/i],
  ['city', 'City & shopping', /city|colombo|bangkok|kuala lumpur|shopping|jakarta|singapore|mall/i],
  ['wellness', 'Wellness & yoga', /wellness|ayurveda|yoga|spa|retreat|slow|healing/i],
];
const NIGHTS = [['', 'Any length'], ['1-4', 'Up to 4 nights'], ['5-7', '5 to 7 nights'], ['8-10', '8 to 10 nights'], ['11-99', '11 nights or more']];
const textOf = o => [o.title, o.summary, o.route, o.badge, o.body, ...(o.tags || []), ...(o.program || []).flatMap(d => [d.title, d.overnight, d.description])].join(' ');
export const actsOf = o => { const t = textOf(o); return ACTS.filter(([, , re]) => re.test(t)).map(([k]) => k); };
/* does the package have a price for this many people travelling together? */
const fitsPax = (o, pax) => { if (!pax) return true; const ps = o.prices || []; if (!ps.length) return true;
  return ps.some(p => { const m = String(p.label || '').match(/\((\d+)\s*-\s*(\d+)/); if (m) return pax >= +m[1] && pax <= +m[2]; const lo = num(p.minPax) || 1; return pax >= lo; }) || pax > 6; };
export const pf = () => (UI.pf = UI.pf || { n: '', pax: '', acts: [] });
export function pkgFilt(list, get = x => x) { const f = pf(); const [lo, hi] = f.n ? f.n.split('-').map(Number) : [0, 0];
  return list.filter(x => { const o = get(x); const n = num(o.nights);
    if (f.n && n && (n < lo || n > hi)) return false;
    if (!fitsPax(o, num(f.pax))) return false;
    if ((f.acts || []).length) { const a = actsOf(o); if (!f.acts.every(k => a.includes(k))) return false; }
    return true; }); }
/* the bar: shows only the activities that some package in the list has */
export function pkgFilterBar(all, get = x => x, shown) { const f = pf(); const have = new Set(all.flatMap(x => actsOf(get(x))));
  const acts = ACTS.filter(([k]) => have.has(k) || (f.acts || []).includes(k)); const any = f.n || num(f.pax) || (f.acts || []).length;
  return `<div class="fbar"><label>Length<select data-act-change="pfSet" data-k="n">${NIGHTS.map(([v, l]) => `<option value="${v}" ${v === f.n ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
  <label>People travelling<input type="number" min="1" max="40" value="${esc(f.pax || '')}" placeholder="Any" data-act-change="pfSet" data-k="pax" style="width:110px;min-width:0"></label>
  <span class="note" style="align-self:center">${shown != null ? `${shown} of ${all.length} shown` : ''}</span>${any ? `<button class="btn s" data-act="pfClear" style="margin-left:auto">Clear filters</button>` : ''}
  ${acts.length ? `<div class="fb-acts"><span class="note" style="align-self:center">Things to do:</span>${acts.map(([k, l]) => `<button class="chip ${(f.acts || []).includes(k) ? 'on' : ''}" data-act="pfAct" data-id="${k}">${esc(l)}</button>`).join('')}</div>` : ''}</div>`; }
export const PF_A = redraw => ({
  pfSet(_, el) { pf()[el.dataset.k] = el.value; redraw(); },
  pfAct(k) { const f = pf(); f.acts = (f.acts || []).includes(k) ? f.acts.filter(x => x !== k) : [...(f.acts || []), k]; redraw(); },
  pfClear() { UI.pf = { n: '', pax: '', acts: [] }; redraw(); },
});
