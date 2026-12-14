// Costing (quotation) builder: Start → Routing & activities → Hotels → Miscellaneous → Quote & book.
// Routing, vehicle, guide and activities are kept as the team enters them; the money lines the rest of the
// system reads (transport, activities, hotels, misc) are rebuilt from them by syncCost().
import { regionOf, regionPlaces, isRegionPlace, placeName, hubOf } from './regions.js';
import { db, doc, getDoc, setDoc, collection } from './fb.js';
import { PRICE_SHOW, isSaarc, moreNet } from './core.js';
import { S, UI, esc, num, fmt, today, addDays, cfg, coById, field, table, ROOM_TYPES, nightsBetween, CURS, DEST, totals, rateTo, openModal, closeModal, toast, personFields, splitName, finalPP, SUPP_PER, suppQty, suppNet, occPrices } from './core.js';
import { programBuilder } from './widgets.js';
import { buildDoc } from './docs.js';
import { toursFor, DAY_TOURS } from './daytours.js';
import { mapDiv, gmapFrame, driveTime, GEO_MORE, geoCountry, kmApprox } from './geo.js';

export const CSTEPS = ['Start', 'Routing & activities', 'Hotels', 'Miscellaneous', 'Quote & book'];
const CUR_SHORT = ['LKR', 'USD', 'AED', 'EUR', 'IDR', 'SAR', 'QAR', 'KWD', 'OMR', 'BHD', 'GBP'];
const curList = v => [...new Set([...CUR_SHORT, ...(v ? [v] : [])])];
const P = (path, val, type = 'text', extra = '') => `<input data-path="${path}" type="${type}" value="${esc(val ?? '')}" ${extra}>`;
const PS = (path, opts, val, extra = '') => `<select data-path="${path}" ${extra}>${opts.map(o => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}" ${String(v) === String(val ?? '') ? 'selected' : ''}>${esc(l)}</option>`; }).join('')}</select>`;
const PA = (path, val, extra = '') => `<textarea data-path="${path}" ${extra}>${esc(val ?? '')}</textarea>`;
export const help = t => `<button type="button" class="qhelp" data-act="qHelp" data-id="${esc(t)}" aria-label="More about this">?</button>`;
const pax = q => num(q.adults) + num(q.children);
const nice = d => d ? new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }) : '';

/* ---------- Sri Lanka distances and vehicles (from the Sri Lanka builder settings) ---------- */
let kitP = null, kitLoading = false;
function kit() {
  if (kitP) return kitP;
  if (!kitLoading) { kitLoading = true; getDoc(doc(db, 'settings', 'srilanka')).then(s => { const t = s.exists() ? s.data() : (window.LC_SLSAMPLE || {}); kitP = window.LC_parseKit ? window.LC_parseKit(t) : { km: {}, vehicles: [] }; UI.redraw?.(); }).catch(() => { kitP = window.LC_parseKit && window.LC_SLSAMPLE ? window.LC_parseKit(window.LC_SLSAMPLE) : { km: {}, vehicles: [] }; UI.redraw?.(); }); }
  return { km: {}, vehicles: [], areas: [] };
}
const kmOf = (a, b, dest) => { a = hubOf(a); b = hubOf(b); if (!a || !b) return ''; if (a === b) return ''; const key = [a, b].sort().join('|'); const g = geoCountry(dest); const v = (g ? 0 : num(kit().km?.[key])) || num(cfg().extraKm?.[key]) || (g ? num(kmApprox(a, b, g)) : 0); return v || ''; };
const PLACES_SL = ['Airport', 'Colombo', 'Negombo', 'Kandy', 'Dambulla', 'Sigiriya', 'Habarana', 'Polonnaruwa', 'Anuradhapura', 'Trincomalee', 'Pasikudah', 'Nuwara Eliya', 'Hatton', 'Ella', 'Kithulgala', 'Yala', 'Udawalawe', 'Tangalle', 'Mirissa', 'Weligama', 'Galle', 'Hikkaduwa', 'Bentota', 'Kalutara', 'Jaffna'];
const places = () => [...new Set([...PLACES_SL, ...(cfg().extraPlaces || []), ...Object.keys(kit().km || {}).flatMap(x => x.split('|'))])].sort((a, b) => a === 'Airport' ? -1 : b === 'Airport' ? 1 : a.localeCompare(b));
/* national guide rate: the rate sheet's guide rate for the destination, otherwise the package builder's rate per day */
function guideRate(q) { const d = (q.destinations || [])[0] || q.destination || 'Sri Lanka'; const r = (S.rates || []).filter(x => /guide/i.test((x.type || '') + ' ' + (x.service || '')) && /national/i.test((x.service || '') + ' ' + (x.supplier || '')) && (!x.destination || x.destination === d) && num(x.cost) > 0).sort((a, b) => String(b.validTo || '').localeCompare(String(a.validTo || '')))[0];
  const k = kit(); return r ? { day: num(r.cost), cur: r.currency || 'USD', room: num(k.guideRoom) } : { day: num(k.guideDay) || 60, cur: k.currency || 'USD', room: num(k.guideRoom) }; }
const VEH = () => { const k = kit().vehicles || []; const base = k.length ? k.map(v => ({ name: v.name, max: v.max, perKm: v.perKm })) : [{ name: 'Car', max: 2, perKm: 0.40 }, { name: 'KDH van', max: 9, perKm: 0.50 }, { name: 'Minibus', max: 19, perKm: 0.70 }];
  for (const c of [{ name: '35-seater coach', max: 35, perKm: 1.10 }, { name: '50-seater coach', max: 50, perKm: 1.40 }]) if (!base.some(v => v.max === c.max)) base.push(c);
  return base; };

/* areas next to each other share one hotel block */
const CLUSTERS = [['Sigiriya', 'Dambulla', 'Habarana', 'Kandalama', 'Minneriya', 'Giritale'], ['Polonnaruwa'], ['Kandy', 'Knuckles', 'Matale'], ['Nuwara Eliya', 'Hatton', 'Dickoya / Hatton', 'Hatton / Dickoya'], ['Ella', 'Ella / Demodara', 'Bandarawela'], ['Yala', 'Tissamaharama', 'Kataragama'], ['Udawalawe'], ['Galle', 'Galle Fort', 'Unawatuna', 'Koggala', 'Galle (Koggala)', 'Galle (Habaraduwa)', 'Habaraduwa', 'Hikkaduwa', 'Ahangama'], ['Mirissa', 'Weligama'], ['Tangalle', 'Tangalla', 'Dickwella', 'Rekawa'], ['Bentota', 'Balapitiya', 'Kalutara', 'Ahungalla', 'Induruwa', 'Beruwala'], ['Colombo', 'Colombo Airport / Kotugoda'], ['Negombo', 'Airport'], ['Trincomalee', 'Nilaveli'], ['Pasikudah', 'Kalkudah'], ['Kithulgala'], ['Anuradhapura'], ['Jaffna'], ['Wilpattu']];
const clusterOf = p => { const c = CLUSTERS.find(c => c.some(x => x.toLowerCase() === String(p || '').toLowerCase())); return c ? c : [p]; };
const sameArea = (a, b) => clusterOf(a).includes(b) || clusterOf(b).includes(a);

/* ---------- Bali: fixed transfer and tour prices per vehicle (from the Bali transport rate sheet) ---------- */
export const isBali = q => /bali|indonesia/i.test((q.destinations || [])[0] || q.destination || '');
const PLACES_BALI = ['Airport', 'Kuta', 'Legian', 'Seminyak', 'Canggu', 'Jimbaran', 'Nusa Dua', 'Uluwatu', 'Sanur', 'Ubud', 'Kintamani', 'Bedugul', 'Munduk', 'Lovina', 'Amed', 'Candidasa', 'Sidemen', 'Tanah Lot', 'Padang Bai', 'Sanur harbour', 'Nusa Penida', 'Gili Trawangan'];
const lc = x => String(x || '').toLowerCase().trim();
export function baliRates() {
  return (S.rates || []).filter(r => ['Transfer', 'Tour'].includes(r.type) && /bali|indonesia/i.test(`${r.destination} ${r.city}`) && r.approved !== false && (!r.validTo || r.validTo >= today())).map(r => {
    const m = String(r.service || '').match(/^(.+?)\s*[→>-]+\s*(.+?)\s*·\s*(.+)$/), t = String(r.service || '').match(/^(.+?)\s*·\s*([^·]+)$/);
    const vehicle = r.vehicle || (m ? m[3] : t ? t[2] : '') || '', from = r.from || (m ? m[1] : ''), to = r.to || (m ? m[2] : '');
    return { id: r.id, name: r.service, vehicle: vehicle.trim(), from: from.trim(), to: to.trim(), pax: num(r.pax), cost: num(r.cost), currency: r.currency || 'IDR', kind: r.kind || r.type };
  });
}
const baliVeh = () => [...new Set(baliRates().map(r => r.vehicle).filter(Boolean))].sort();
/* Bali places in the rate sheet are written in different ways ("Uluwatu / Ungasan", "Padma Resort Ubud", "Karengasem").
   A place matches when one name contains the other. When the exact route is missing we use the same route the other way,
   then a nearby area in the same zone, and mark the price as an estimate. */
const BALI_ALIAS = { karengasem: 'karangasem', 'sanur harbour': 'sanur', 'padang bai': 'karangasem', candidasa: 'karangasem', sidemen: 'karangasem', lempuyang: 'karangasem', amed: 'amed', singaraja: 'lovina', munduk: 'bedugul', 'hanging garden': 'ubud', kintamani: 'ubud' };
const BALI_ZONE = [['uluwatu', 'ungasan', 'jimbaran', 'nusa dua', 'bukit'], ['kuta', 'legian', 'seminyak', 'airport', 'tuban'], ['canggu', 'tanah lot', 'kerobokan'], ['ubud', 'kintamani', 'hanging garden', 'gianyar', 'taman safari'], ['bedugul', 'munduk', 'singaraja', 'lovina'], ['karangasem', 'amed', 'candidasa', 'sidemen', 'padang bai', 'lempuyang'], ['sanur']];
const bnorm = x => { const v = lc(x).replace(/\s+/g, ' '); return BALI_ALIAS[v] || v; };
const bparts = x => lc(x).split('/').map(t => bnorm(t.trim())).filter(Boolean);
const bmatch = (rateName, place) => { const p = bnorm(place); return !!p && bparts(rateName).some(t => t === p || t.includes(p) || p.includes(t)); };
const BALI_NEAR = { canggu: ['seminyak', 'kuta'], 'tanah lot': ['canggu', 'kuta'], kerobokan: ['seminyak', 'kuta'], sanur: ['kuta', 'nusa dua'] };
const bexact = (n, p) => bparts(n).includes(bnorm(p));
const bzone = place => { const p = bnorm(place); const z = BALI_ZONE.find(z => z.some(t => t === p || p.includes(t) || t.includes(p))) || [p]; return [p, ...z.filter(t => t !== p), ...(BALI_NEAR[z[0]] || BALI_NEAR[p] || [])]; };
function baliPick(q, r) { const v = q.veh?.type; const all = baliRates().filter(x => !v || lc(x.vehicle) === lc(v));
  r.svcEst = '';
  if (!r.from || !r.to) return null;
  if (lc(r.from) !== lc(r.to)) {
    const tf = all.filter(x => !/full ?day|tour/i.test(x.name)), legIn = (L, a, b) => L.find(x => x.from && x.to && bexact(x.from, a) && bexact(x.to, b)) || L.find(x => x.from && x.to && bmatch(x.from, a) && bmatch(x.to, b)), leg = (a, b) => legIn(tf, a, b);
    let hit = leg(r.from, r.to) || leg(r.to, r.from); if (hit) return hit;
    for (const a of bzone(r.from)) for (const b of bzone(r.to)) { hit = leg(a, b) || leg(b, a); if (hit) { r.svcEst = `estimate – no rate for ${r.from} → ${r.to}, using ${hit.name}`; return hit; } }
    return null;
  }
  const same = all.find(x => /full ?day/i.test(x.name) && x.from && x.to && bexact(x.from, r.to) && bexact(x.to, r.to)); if (same) return same;
  return all.find(x => !x.to && /full ?day|tour/i.test(x.name) && bmatch(x.name, r.to)) || all.find(x => /full ?day/i.test(x.name) && bmatch(x.name, r.to)) || all.find(x => /full ?day/i.test(x.name)) || null; }

/* ---------- money lines from routing, hotels and misc ---------- */
export function syncCost(q) {
  if (!q || !Array.isArray(q.route)) return;
  const n = q.route.length; q.route.forEach((r, i) => { r.date = addDays(q.arrival, i); });
  const v = q.veh = q.veh || {}; const km = q.route.reduce((s, r) => s + num(r.km), 0);
  const tr = [];
  if (q.transportIncluded !== false && isBali(q)) {
    q.route.forEach((r, i) => { if (!r.svcManual && !r.svcNone) { const p = baliPick(q, r); r.svc = p ? p.id : ''; } const x = r.svc && baliRates().find(y => y.id === r.svc);
      if (x) tr.push({ auto: true, desc: `Day ${i + 1}: ${r.svcEst && !num(r.svcPrice) ? `${r.from} → ${r.to} (${r.svcEst})` : x.name}`, vehicle: x.vehicle, method: 'fixed', qty: num(r.cars) || 1, price: num(r.svcPrice) || x.cost, currency: x.currency, date: r.date });
      else if (num(r.svcPrice)) tr.push({ auto: true, desc: `Day ${i + 1}: ${[r.from, r.to].filter(Boolean).join(' → ')}${r.trip ? ' + day trip to ' + r.trip : ''}`, vehicle: q.veh?.type || '', method: 'fixed', qty: num(r.cars) || 1, price: num(r.svcPrice), currency: 'IDR', date: r.date }); });
  } else if (q.transportIncluded !== false) {
    if (v.type) tr.push({ auto: true, desc: `${v.type} · ${km} km · ${n} day${n === 1 ? '' : 's'}`, vehicle: v.type, method: 'mileage', km, perKm: num(v.perKm), days: 0, perDay: 0, extras: 0, currency: v.cur || 'USD', date: q.arrival });
    if (num(v.bata)) tr.push({ auto: true, desc: 'Chauffeur bata (allowance)', method: 'fixed', qty: num(v.bataDays) || n, price: num(v.bata), currency: v.bataCur || 'LKR', date: q.arrival });
    if (v.guide && num(v.guideDay)) tr.push({ auto: true, desc: 'National guide', method: 'fixed', qty: num(v.guideDays) || n, price: num(v.guideDay), currency: v.guideCur || 'USD', date: q.arrival });
    if (v.guide && num(v.guideRoom)) tr.push({ auto: true, desc: 'National guide accommodation', method: 'fixed', qty: num(v.guideNights) || Math.max(0, n - 1), price: num(v.guideRoom), currency: v.guideCur || 'USD', date: q.arrival });
  }
  q.transport = [...tr, ...(q.transport || []).filter(t => !t.auto && !q.route)];
  const acts = [], opt = [];
  const sa = isSaarc(q.nationality), A = Math.max(1, num(q.adults) || 1), C = num(q.children);
  q.route.forEach((r, i) => (r.acts || []).forEach(a => { if (!a.name) return;
    // SAARC guests pay the SAARC rate when the rate sheet has one; switching the nationality switches the price (unless typed by hand)
    if (a.priceStd !== undefined && (num(a.price) === num(a.priceStd) || num(a.price) === num(a.priceSaarc))) a.price = sa && num(a.priceSaarc) ? num(a.priceSaarc) : num(a.priceStd);
    const line = { date: r.date, name: a.name, per: a.per || 'person', pax: a.per === 'group' ? pax(q) : A, kids: a.per === 'group' ? 0 : C, childPrice: a.priceChild ?? '', price: num(a.price), currency: a.cur || 'LKR', qty: 1 }; if (a.fee === 'no') opt.push(line); else acts.push(line); }));
  q.activities = acts; q.optFees = opt;
  q.misc = (q.misc || []).map(m => ({ ...m, qty: m.per === 'group' ? 1 : pax(q) }));
  q.destination = (q.destinations || [])[0] || q.destination || '';
  if (isBali(q)) { if (!q.inclusions || q.inclusions === SL_INC) q.inclusions = BALI_INC; if (!q.exclusions || q.exclusions === SL_EXC) q.exclusions = BALI_EXC; }
  else guideInc(q, !!(q.transportIncluded !== false && v.guide));
}
/* the chauffeur guide and national guide lines in the inclusions follow the language chosen on Transport (English and Arabic) */
const LANG_AR = { English: 'الإنجليزية', Arabic: 'العربية' };
export const chLine = (lang, nat) => nat ? 'Private air-conditioned vehicle with chauffeur' : `Private air-conditioned vehicle with ${lang || 'English'}-speaking chauffeur guide`;
export const natLine = lang => `${lang || 'English'}-speaking national guide throughout the tour`;
const chLineAr = (lang, nat) => nat ? 'سيارة خاصة مكيّفة مع سائق' : `سيارة خاصة مكيّفة مع سائق مرشد يتحدث ${LANG_AR[lang] || 'الإنجليزية'}`;
const natLineAr = lang => `مرشد سياحي وطني يتحدث ${LANG_AR[lang] || 'الإنجليزية'} طوال الجولة`;
function guideInc(q, on) { const v = q.veh || {};
  if (!v.chLang) v.chLang = /arabic[- ]speaking/i.test(q.inclusions || '') ? 'Arabic' : 'English';
  const fix = (txt, rx, ch, nat) => { const ls = String(txt || '').split('\n'); let at = ls.findIndex(l => rx.test(l)); const keep = ls.filter(l => !rx.test(l));
    if (at < 0) { at = keep.findIndex(l => /transfer|vehicle|انتقال|تنقل|سيارة/i.test(l)); at = at < 0 ? keep.length : at + 1; } else at = Math.min(at, keep.length);
    keep.splice(at, 0, ...[ch, nat].filter(Boolean)); return keep.join('\n').replace(/^\n+|\n+$/g, ''); };
  q.inclusions = fix(q.inclusions, /chauffeur|national guide/i, chLine(v.chLang, on), on ? natLine(v.guideLang || v.chLang) : '');
  if (q.inclusionsAr) q.inclusionsAr = fix(q.inclusionsAr, /سائق|مرشد/, chLineAr(v.chLang, on), on ? natLineAr(v.guideLang || v.chLang) : ''); }

/* hotel blocks from the routing: one block per run of nights in the same area */
function stays(q) {
  const nights = nightsBetween(q.arrival, q.departure) || Math.max(0, (q.route || []).length - 1); const out = [];
  (q.route || []).slice(0, nights).forEach((r, i) => { const place = r.to || r.from; const last = out[out.length - 1];
    if (last && sameArea(last.area, place)) { last.checkOut = addDays(q.arrival, i + 1); last.n++; } else out.push({ area: place, checkIn: addDays(q.arrival, i), checkOut: addDays(q.arrival, i + 1), n: 1 }); });
  return out;
}
/* the route and the dates must agree: when the route has more nights than arrival → departure, say so and offer the fix */
function nightsWarn(q) { const rn = Math.max(0, (q.route || []).length - 1), dn = nightsBetween(q.arrival, q.departure); if (!q.arrival || !rn || !dn || rn === dn) return '';
  const want = addDays(q.arrival, rn); return `<div class="warn" style="margin-bottom:10px">The route has <b>${rn} night${rn > 1 ? 's' : ''}</b> but the dates give <b>${dn}</b> (${esc(nice(q.arrival))} → ${esc(nice(q.departure))})${rn > dn ? ', so the last places have no hotel' : ''}. <button class="btn s p" data-act="rtFitDates">Set departure to ${esc(nice(want))}</button></div>`; }
export function syncHotels(q) {
  const st = stays(q); const old = q.hotels || []; const used = new Set();
  const take = f => { const j = old.findIndex((o, k) => !used.has(k) && f(o)); if (j < 0) return null; used.add(j); return old[j]; };
  const plan = st.map(s => take(o => o.area === s.area && o.checkIn === s.checkIn)); // same place, same date first
  q.hotels = st.map((s, i) => { const h = plan[i] || take(o => o.area === s.area) || take(o => sameArea(o.area, s.area)); // then the same place on another date
    return h ? { ...h, checkIn: s.checkIn, checkOut: s.checkOut, area: s.area } : { area: s.area, checkIn: s.checkIn, checkOut: s.checkOut, name: '', supplierId: '', category: '', meal: 'BB', currency: 'USD', rooms: {}, dest: (q.destinations || [])[0] || 'Sri Lanka' }; });
}
/* hotels follow the route by themselves: when the route or dates change, the blocks are rebuilt and the hotels already chosen stay where the place is the same */
export function hotelsFollow(q) { const want = stays(q).map(s => s.area + s.checkIn + s.checkOut).join(','); const have = (q.hotels || []).map(h => h.area + h.checkIn + h.checkOut).join(','); if (want !== have) { syncHotels(q); return true; } return false; }
const routeSig = q => JSON.stringify([q.arrival, (q.route || []).map(r => [r.from, r.to, r.kind, r.trip, r.via, (r.acts || []).map(a => a.name)])]);
/* the day-by-day follows the route too, unless someone has edited the days by hand */
/* what the agent may see of a quotation: the itinerary and our selling prices, never our costs */
function portalRec(q, t) { const occ = (occPrices(q, t) || []).filter(o => isFinite(o.v) && o.v > 0).map(o => ({ k: o.k, v: Math.round(o.v * 100) / 100 }));
  return JSON.parse(JSON.stringify({ title: q.title || '', titleAr: q.titleAr || '', subtitle: q.subtitle || '', destinations: q.destinations || [], destination: q.destination || '', arrival: q.arrival || '', departure: q.departure || '', company: q.company || '', currency: q.currency || 'AED', no: q.no || '', lead: q.lead || '', adults: num(q.adults), children: num(q.children), validUntil: q.validUntil || '',
    program: (q.program || []).map(d => ({ title: d.title || '', description: d.description || '', overnight: d.overnight || '', meals: d.meals || '', photos: (d.photos || []).slice(0, 3) })),
    route: (q.route || []).map(r => ({ from: r.from || '', to: r.to || '', km: r.km || '', kind: r.kind || '', trip: r.trip || '' })),
    hotelsIncluded: q.hotelsIncluded !== false, hotels: (q.hotelsIncluded === false ? [] : q.hotels || []).map(h => ({ name: h.name || '', category: h.category || (h.catSel && h.catSel !== '_other' ? h.catSel : ''), view: h.view || '', meal: h.meal || '', checkIn: h.checkIn || '', checkOut: h.checkOut || '', area: h.area || '', rooms: Object.fromEntries(['SGL', 'DBL', 'TPL'].map(k => [k, { n: num(h.rooms?.[k]?.n) }])) })),
    inclusions: q.inclusions || '', exclusions: q.exclusions || '', inclusionsAr: q.inclusionsAr || '', exclusionsAr: q.exclusionsAr || '', terms: q.terms || '', termsAr: q.termsAr || '', misc: (q.misc || []).map(m => ({ item: m.item || '', desc: m.desc || '' })),
    perPax: Math.round(num(t.perPax) * 100) / 100, total: Math.round(num(t.sell) * 100) / 100, occ })); }
export function daysFollow(q) { const sig = routeSig(q); if (!(q.program || []).length) { q.program = daysFromRoute(q); q.progSig = sig; q.progAuto = JSON.stringify(q.program); return; }
  if (q.progSig === sig) return; if (q.progAuto && q.progAuto === JSON.stringify(q.program)) { q.program = daysFromRoute(q); q.progSig = sig; q.progAuto = JSON.stringify(q.program); return; }
  if (renameDays(q, sig)) return; overnightFollow(q); q.progStale = true; }
/* whatever else changed, each night's place follows the route: the day's overnight and the place at the start of its title */
export function overnightFollow(q) {
  const nights = nightsBetween(q.arrival, q.departure) || Math.max(0, (q.route || []).length - 1); let ch = false;
  const swapped = {};
  q.program = (q.program || []).map((d, i) => { const r = (q.route || [])[i]; if (!r) return d;
    // a travel day out of a place that was swapped earlier: "Nusa Dua to Ubud" becomes "Seminyak to Ubud"
    const from = String(r.from || '').trim(); const was = Object.keys(swapped).find(k => swapped[k].toLowerCase() === from.toLowerCase());
    if (was && from.toLowerCase() !== String(r.to || '').trim().toLowerCase() && d.title && new RegExp(escRx(was), 'i').test(d.title)) { d = { ...d, title: String(d.title).replace(new RegExp(escRx(was), 'i'), from) }; ch = true; }
    if (i >= nights) return d; const place = String(r.to || r.from || '').trim(); const ov = String(d.overnight || '').trim();
    if (!place || !ov || ov.toLowerCase() === place.toLowerCase() || /airport/i.test(place)) return d;
    const isArea = !ov.includes(','); const oldPlace = isArea ? ov : ov.split(',').pop().trim(); if (!oldPlace || oldPlace.toLowerCase() === place.toLowerCase()) return d;
    ch = true; swapped[oldPlace] = place; const rx = new RegExp(escRx(oldPlace), 'i');
    return { ...d, overnight: isArea ? place : ov.replace(rx, place), title: d.title == null ? d.title : String(d.title).replace(rx, place) }; });
  return ch; }
/* days edited by hand: when the route only swapped one place for another (same days, same trips), put the new place name into the days and keep the edits */
const escRx = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export function renameDays(q, sig) {
  let old; try { old = JSON.parse(q.progSig || ''); } catch (e) { return false; }
  const nw = JSON.parse(sig); if (!Array.isArray(old) || old[0] !== nw[0] || (old[1] || []).length !== nw[1].length) return false;
  const map = {};
  const pair = (a, b) => { a = String(a || '').trim(); b = String(b || '').trim(); if (a === b) return true; if (!a || !b || /^airport$/i.test(a) || /^airport$/i.test(b)) return false; if (map[a] && map[a] !== b) return false; map[a] = b; return true; };
  for (let i = 0; i < nw[1].length; i++) { const o = old[1][i] || [], n = nw[1][i];
    if (!pair(o[0], n[0]) || !pair(o[1], n[1]) || (o[2] || '') !== (n[2] || '') || !pair(o[3], n[3]) || !pair(o[4], n[4]) || JSON.stringify(o[5] || []) !== JSON.stringify(n[5] || [])) return false; }
  const keys = Object.keys(map); if (!keys.length) return false;
  if (new Set(Object.values(map)).size !== keys.length) return false; // two places merged into one: leave it to the person
  const rx = new RegExp(keys.sort((a, b) => b.length - a.length).map(escRx).join('|'), 'gi');
  const low = Object.fromEntries(keys.map(k => [k.toLowerCase(), map[k]]));
  const sw = t => t == null ? t : String(t).replace(rx, m => low[m.toLowerCase()] || m);
  q.program = (q.program || []).map(d => ({ ...d, title: sw(d.title), description: sw(d.description), overnight: sw(d.overnight) }));
  q.progSig = sig; q.progStale = false; return true; }

/* ---------- step 1: start ---------- */
function agentBox(q) {
  const a = S.agents.find(x => x.id === q.agent);
  return `<label>Agent ${help('Choose Direct client for a guest who books with us directly, or type part of the agency name or number and pick it from the list.')}<input list="agentDL" id="agentPick" placeholder="Direct client or search agent…" value="${esc(q.direct ? 'Direct client' : a ? `${a.name}${a.code ? ' · ' + a.code : ''}` : '')}" autocomplete="off"><datalist id="agentDL"><option value="Direct client">No agent, the guest books with us</option><option value="+ New agent…">Add an agency that is not in the list</option>${S.agents.filter(x => x.type !== 'Direct customer' || true).sort((x, y) => (x.name || '').localeCompare(y.name || '')).map(x => `<option value="${esc(x.name)}${x.code ? ' · ' + esc(x.code) : ''}">${esc(x.country || '')}</option>`).join('')}</datalist></label>${q.direct ? `${personFields(q, 'client', 'Client name')}<label>Client phone <span class="note">(optional)</span>${P('clientPhone', q.clientPhone, 'tel', 'placeholder="+971 …"')}</label>` : ''}`;
}
function start(q) {
  const ds = q.destinations || [];
  return `<div class="card"><div class="row" style="margin-bottom:10px;flex-wrap:wrap;gap:6px"><b style="margin-right:4px">Destination</b>${DEST.filter(d => d !== 'Other').map(d => `<button class="chip ${ds.includes(d) ? 'on' : ''}" data-act="toggleDest" data-id="${esc(d)}">${esc(d)}</button>`).join('')}${ds.length ? (ds.length === 1 && !UI.multiDest ? '<button class="chip" data-act="multiDestOn">+ combine with another country</button>' : '') : '<span class="note" style="color:#B45309">Choose the country first</span>'}</div><div class="grid">${agentBox(q)}${field('Billing currency', PS('currency', curList(q.currency), q.currency))}${field('Agent reference', P('agentRef', q.agentRef, 'text', 'placeholder="Optional"'))}</div>
  <div class="grid" style="margin-top:6px"><label>Nationality ${help('Leave empty or type Other if not known yet.')}${P('nationality', q.nationality, 'text', 'placeholder="Country or Other"')}</label>${field('Arrival', P('arrival', q.arrival, 'date'))}${field('Departure', P('departure', q.departure, 'date'))}${field('Adults', P('adults', q.adults, 'number', 'min="0"'))}${field('Children', P('children', q.children, 'number', 'min="0"'))}${field('Children ages', P('childAges', q.childAges, 'text', 'placeholder="e.g. 4, 9"'))}${field('Rooms', P('roomsN', q.roomsN, 'number', 'min="0"'))}</div>
  <p class="note" style="margin-top:6px">${(() => { const n = nightsBetween(q.arrival, q.departure); return n ? `${n} night${n === 1 ? '' : 's'} / ${n + 1} days · ${pax(q)} guests` : 'Add the arrival and departure dates.'; })()}</p>
  </div>`;
}

/* ---------- step 2: routing & activities ---------- */
/* what a day is: travel to another place, a day tour where they stay, or a day tour to another place and back */
export const dayKind = (r, i) => r.kind || (r.trip ? 'trip' : i > 0 && r.from && r.to === r.from ? 'local' : 'move');
function actOpts(q) {
  const names = new Set(); (S.rates || []).filter(r => ['Activity', 'Entrance', 'Tour', 'Excursion'].includes(r.type)).forEach(r => names.add(r.service));
  (kit().areas || []).forEach(a => String(a.freeItems || '').split(',').map(x => x.trim()).filter(Boolean).forEach(x => names.add(x)));
  ((q && q.destinations && q.destinations.length ? q.destinations : ['Sri Lanka'])).forEach(d => toursFor(d).forEach(t => names.add(t[0])));
  return [...names].filter(Boolean).sort();
}
function routing(q) {
  const bali = isBali(q); const gc = geoCountry((q.destinations || [])[0]); const pl = bali ? PLACES_BALI : gc ? Object.keys(GEO_MORE[gc]) : places(); const opt = ['', ...[...new Set([...pl, ...(gc ? [] : cfg().extraPlaces || [])])], ...(bali || gc ? [] : regionPlaces()), ['_new', '+ New place…']];
  if (!(q.route || []).length) return `<div class="card empty"><b>No route yet</b><br>Start with day 1. Each new day starts where the last one ended.<div style="margin-top:12px"><button class="btn p" data-act="rtAdd">+ Day 1</button></div></div>`;
  const days = q.route.map((r, i) => { const kd = dayKind(r, i); const radio = (v, l) => `<label class="rdot"><input type="radio" name="rtk${i}" data-path="route.${i}.kind" value="${v}" ${kd === v ? 'checked' : ''}><span>${l}</span></label>`;
    const via = r.via || [];
    return `<div class="rt-day"><div class="rt-head"><b>Day ${i + 1}</b><span class="note">${esc(nice(addDays(q.arrival, i)))}</span><span class="sp"></span><span class="note">Overnight: <b>${esc(i === q.route.length - 1 && /airport/i.test(r.to || '') ? 'departure' : (kd === 'move' ? r.to : r.from) || '—')}</b></span><button class="icon" data-act="rtDel" data-id="${i}" aria-label="Remove day">✕</button></div>
    ${i > 0 ? `<div class="rt-kind">${radio('move', 'Travel to another city')}${radio('local', `Day tour in ${esc(r.from || 'the same city')}`)}${radio('trip', 'Day tour to another city, back the same night')}</div>` : ''}
    <div class="rt-grid">${kd === 'move' ? `<label>From${PS(`route.${i}.from`, opt, r.from)}</label><label>To${PS(`route.${i}.to`, opt, r.to)}</label>` : `<label>Staying in${PS(`route.${i}.from`, opt, r.from)}</label>`}${kd === 'trip' ? `<label>Day tour to ${help('Guests go out for the day and come back to the same hotel at night. Km is counted there and back.')}${PS(`route.${i}.trip`, [['', '— choose —'], ...opt.filter(o => o && o !== '_new' && !Array.isArray(o) && o !== r.from).map(o => [o, o])], r.trip || '')}</label>` : ''}${bali ? `<label>Transfer / tour ${help('Fixed price per vehicle from the Bali transport rates. It is picked from the route; change it if needed.')}${PS(`route.${i}.svc`, [['', 'No transport this day'], ...baliRates().filter(x => !q.veh?.type || lc(x.vehicle) === lc(q.veh.type)).sort((a, b) => ((lc(b.from) === lc(r.from) && lc(b.to) === lc(r.to)) - (lc(a.from) === lc(r.from) && lc(a.to) === lc(r.to))) || a.name.localeCompare(b.name)).map(x => [x.id, `${x.name} · ${fmt(x.cost, x.currency)}`])], r.svc || '')}</label><label>Vehicles${P(`route.${i}.cars`, r.cars || 1, 'number', 'min="1" class="sm"')}</label><label>Price IDR ${help('Leave empty to use the rate price. Type an amount to change the price for this day only.')}${P(`route.${i}.svcPrice`, r.svcPrice ?? '', 'number', `step="any" class="md" placeholder="${(() => { const x = r.svc && baliRates().find(y => y.id === r.svc); return x ? Math.round(x.cost).toLocaleString('en-US') : 'type price'; })()}"`)}</label>` : `<label>Km ${help('Filled from the Sri Lanka distance chart, stops on the way and day tours included. Change it if needed.')}${P(`route.${i}.km`, r.km, 'number', 'min="0" class="md"')}</label>`}</div>
    ${kd === 'move' ? `<div class="rt-via"><span class="note">Stops on the way:</span>${via.map((v, k) => `<span class="rt-vstop">${PS(`route.${i}.via.${k}`, opt.filter(o => o !== '_new'), v)}<button class="icon" data-act="rtViaDel" data-id="${i}" data-k="${k}" aria-label="Remove stop">✕</button></span>`).join('<span class="note">→</span>')}<button class="btn s" data-act="rtViaAdd" data-id="${i}">+ Stop on the way</button></div>` : ''}
    <div class="rt-acts">${(r.acts || []).map((a, k) => `<div class="rt-act">${plusWrap(`<input data-path="route.${i}.acts.${k}.name" list="actDL" value="${esc(a.name)}" placeholder="Excursion or activity">`, `route.${i}.acts.${k}`, 'Excursion', a.name, r.to || r.from || '')}<label class="inl">Entrance fee ${help('Yes adds the price to the package. No lists it separately on the itinerary as an optional cost.')}${PS(`route.${i}.acts.${k}.fee`, [['yes', 'Yes'], ['no', 'No']], a.fee || 'yes')}</label><input data-path="route.${i}.acts.${k}.price" type="number" step="any" class="md" value="${esc(a.price ?? '')}" placeholder="Per person">${PS(`route.${i}.acts.${k}.cur`, curList(a.cur), a.cur || 'LKR', 'class="sm"')}${num(a.price) && a.per !== 'group' ? `<span class="note" style="white-space:nowrap">${isSaarc(q.nationality) && num(a.priceSaarc) ? 'SAARC rate · ' : ''}${num(q.children) ? `child ${esc(fmt(a.priceChild !== undefined && a.priceChild !== '' ? num(a.priceChild) : num(a.price) * 0.5, a.cur || 'LKR'))}` : 'adult price'}</span>` : ''}<button class="icon" data-act="rtActDel" data-id="${i}" data-k="${k}" aria-label="Remove">✕</button></div>`).join('')}
    <button class="btn s" data-act="rtActAdd" data-id="${i}">+ Excursion / activity</button> <button class="btn s" data-act="rtTours" data-id="${i}">Day tours here</button>${false ? ` <button class="btn s" data-act="rtStay" data-id="${i}">Stay in ${esc(r.from)} today</button>` : ''}</div></div>`; }).join('');
  const v = q.veh = q.veh || {}; const km = q.route.reduce((s, r) => s + num(r.km), 0);
  return `<datalist id="actDL">${actOpts(q).map(x => `<option value="${esc(x)}">`).join('')}</datalist>
  ${nightsWarn(q)}  <div class="card"><h2>Route & activities <span class="sub">${q.route.length} day${q.route.length === 1 ? '' : 's'} · ${km} km</span></h2>${days}<div class="row" style="margin-top:10px"><button class="btn p" data-act="rtAdd">+ Next day</button><span class="sp"></span><span class="kmtot">Total distance <b>${km} km</b></span></div></div>
  <div class="card"><h2>Route map <span class="sub">numbers show the day you arrive</span></h2>${mapDiv([q.route[0]?.from, ...q.route.map(r => r.to)], (q.destinations || [])[0])}${(() => { const l = q.route.map((r, i) => ({ r, i })).filter(({ r }) => r.from && r.to && r.from !== r.to && num(r.km)); return l.length ? `<div class="legs">${l.map(({ r, i }) => `<div><span class="note">Day ${i + 1}</span> ${esc(r.from)} → ${esc(r.to)} <b>~${num(r.km)} km</b> <span class="note">${esc((driveTime(r.from, r.to, r.km).split(' · ')[1] || '').replace('approx. ', '~'))}</span></div>`).join('')}<div><b>Total ~${km} km</b></div></div>` : ''; })()}</div>
  ${bali ? `<div class="card"><h2>Transport <span class="sub">fixed prices per vehicle, from the Bali transport rates</span></h2><div class="grid">${field('Vehicle', PS('veh.type', ['', ...baliVeh()], v.type))}</div><p class="note">${(() => { const t = q.route.map(r => baliRates().find(x => x.id === r.svc)).filter(Boolean); return t.length ? `${t.length} transfer${t.length === 1 ? '' : 's'} / tour${t.length === 1 ? '' : 's'} · ${fmt(t.reduce((a, x) => a + x.cost, 0), t[0].currency)} per vehicle` : 'Choose the vehicle, then each day picks its transfer or tour.'; })()}${pax(q) > 6 ? ' · more than 6 guests: use a bigger vehicle or 2 vehicles.' : ''}</p></div>` : `<div class="card"><h2>Transport</h2><div class="grid">${field('Vehicle', PS('veh.type', ['', ...VEH().map(x => x.name)], v.type))}${field('Rate per km', P('veh.perKm', v.perKm, 'number', 'step="any"'))}${field('Currency', PS('veh.cur', curList(v.cur), v.cur || 'USD'))}
  <label>Chauffeur bata per day ${help('Driver allowance per day. Type the amount each time; it is multiplied by the number of days.')}${P('veh.bata', v.bata, 'number', 'step="any"')}</label>${field('Bata currency', PS('veh.bataCur', curList(v.bataCur), v.bataCur || 'LKR'))}${field('Chauffeur guide speaks', PS('veh.chLang', ['English', 'Arabic'], v.chLang || 'English'))}</div>
  <div class="grid" style="margin-top:6px"><label>National guide ${help('A national guide is for groups of 9 guests and above. Smaller groups travel with an English-speaking chauffeur guide.')}${PS('veh.guide', [['', 'No'], ['1', 'Yes']], v.guide ? '1' : '')}</label>${v.guide ? field('National guide speaks', PS('veh.guideLang', ['English', 'Arabic'], v.guideLang || v.chLang || 'English')) + field('Guide per day', P('veh.guideDay', v.guideDay, 'number', 'step="any"')) + field('Guide days', P('veh.guideDays', v.guideDays || q.route.length, 'number')) + field('Guide room per night', P('veh.guideRoom', v.guideRoom, 'number', 'step="any" placeholder="0 if the hotel gives it"')) + field('Guide nights', P('veh.guideNights', v.guideNights || Math.max(0, q.route.length - 1), 'number')) + field('Guide currency', PS('veh.guideCur', curList(v.guideCur), v.guideCur || 'USD')) : ''}</div>${v.guide ? `<p class="note" style="margin:4px 0 0">National guide: ${esc(fmt(num(v.guideDay) * (num(v.guideDays) || q.route.length) + num(v.guideRoom) * (num(v.guideNights) || Math.max(0, q.route.length - 1)), v.guideCur || 'USD'))} in total · added to Transport & guide and to the inclusions.</p>` : ''}
  <p class="note">${v.type ? `${esc(v.type)}: ${km} km × ${esc(fmt(v.perKm, v.cur || 'USD'))}` : 'Choose car, van or coach; the rate per km fills in from the rate sheet and can be changed.'}${pax(q) >= 9 && !v.guide ? ' · 9 guests or more: consider a national guide.' : ''}</p></div>`}`;
}

/* ---------- step 3: hotels ---------- */
const OCC = [['SGL', 'Single'], ['DBL', 'Double'], ['TPL', 'Triple'], ['QUAD', 'Quad'], ['EXB', 'Extra bed'], ['CWB', 'Child with bed'], ['CNB', 'Child no bed'], ['GUIDE', 'Guide / chauffeur room']];
function hotelsOf(area, dest) { const cl = clusterOf(area).map(x => x.toLowerCase()); return (S.suppliers || []).filter(s => s.type === 'Hotel' && (!dest || s.destination === dest || (dest === 'Bali' && s.destination === 'Indonesia')) && cl.some(c => String(s.city || '').toLowerCase().includes(c) || c.includes(String(s.city || '').toLowerCase()) && s.city)).sort((a, b) => { const ex = x => String(x.city || '').toLowerCase() === String(area || '').toLowerCase() ? 0 : 1; return ex(a) - ex(b) || a.name.localeCompare(b.name); }); }
/* a room name without its occupancy: "Superior (double)", "Superior (DBL)" and "Superior (SGL)" are all "Superior" */
const OCC_RX = /\s*\((SGL|SINGLE|DBL|DOUBLE|TWN|TWIN|TPL|TRIPLE)\)\s*$/i;
const roomBase = v => String(v || '').replace(/ \((Q4 campaign|Low|High|Peak|Season \d)[^)]*\)$/i, '').replace(OCC_RX, '').trim();
export const catsOf = sid => [...new Set((S.rates || []).filter(r => r.supplierId === sid && !r.supplement && !/extra|supplement|surcharge|child/i.test(r.service || '')).map(r => roomBase(r.service)))].sort();
function hotels(q) {
  if (Array.isArray(q.route) && hotelsFollow(q) && UI.edit) UI.edit.dirty = true;
  if (!(q.hotels || []).length) return `<div class="card empty"><b>No nights yet</b><br>Add the route first; the hotel nights follow the route.</div>`;
  const nw = nightsWarn(q);
  return nw + `<datalist id="viewDL">${VIEWS.map(v => `<option value="${v}">`).join('')}</datalist><datalist id="staffDL">${(S.users || []).map(u => u.name).filter(Boolean).map(n => `<option value="${esc(n)}">`).join('')}</datalist><datalist id="catDL">${['Standard', 'Superior', 'Deluxe', 'Super Deluxe', 'Premium', 'Executive', 'Junior Suite', 'Suite', 'Villa', 'Pool Villa'].map(v => `<option value="${v}">`).join('')}</datalist><div class="row" style="margin-bottom:8px"><p class="note" style="margin:0">One block per area, from the route. Nearby areas (Sigiriya, Dambulla, Habarana) share one block.</p><span class="sp"></span><button class="btn s" data-act="htRebuild">Rebuild from route</button></div>` + q.hotels.map((h, i) => {
    if (h.catSel && OCC_RX.test(h.catSel)) h.catSel = roomBase(h.catSel);
    if (!h.category && h.catSel && h.catSel !== '_other') h.category = h.catSel;
    const dst = h.dest || (q.destinations || [])[0] || 'Sri Lanka'; const near = hotelsOf(h.area, dst); const rg = regionOf(h.area, dst);
    const wide = rg && (h.scope === 'region' || isRegionPlace(h.area)); const more = wide ? (S.suppliers || []).filter(x => x.type === 'Hotel' && x.destination === dst && regionOf(x.city, dst) === rg && !near.includes(x)).sort((a, b) => String(a.city).localeCompare(String(b.city)) || a.name.localeCompare(b.name)) : [];
    const cur = h.supplierId && !near.some(x => x.id === h.supplierId) && !more.some(x => x.id === h.supplierId) ? (S.suppliers || []).filter(x => x.id === h.supplierId) : [];
    const list = [...near.map(x => wide ? { ...x, name: `${x.name} · ${x.city}` } : x), ...more.map(x => ({ ...x, name: `${x.name} · ${x.city}` })), ...cur];
    const scopeRow = rg && !isRegionPlace(h.area) ? `<div class="rt-kind" style="margin:8px 0 0"><span class="note" style="margin-right:4px">Show hotels from:</span><label class="rdot"><input type="radio" name="hsc${i}" data-path="hotels.${i}.scope" value="area" ${wide ? '' : 'checked'}><span>${esc(h.area || 'this area')} only</span></label><label class="rdot"><input type="radio" name="hsc${i}" data-path="hotels.${i}.scope" value="region" ${wide ? 'checked' : ''}><span>${esc(rg)} – all areas</span></label></div>` : ''; const cats = h.supplierId ? catsOf(h.supplierId) : [];
    const n = nightsBetween(h.checkIn, h.checkOut);
    return `<div class="card block"><div class="row"><b>${esc(h.area || 'Hotel')}</b><span class="note">${esc(nice(h.checkIn))} → ${esc(nice(h.checkOut))} · ${n} night${n === 1 ? '' : 's'}</span><span class="sp"></span><span>Net <b>${esc(fmt(hNet(h), h.currency))}</b></span></div>${scopeRow}
    <div class="grid" style="margin-top:8px"><label>Hotel${PS(`hotels.${i}.supplierId`, [['', list.length ? 'Choose a hotel…' : 'No contracted hotel here – type below'], ...list.map(s => [s.id, s.name]), ['_other', 'Other hotel (type the name)']], h.supplierId || (h.name && !h.supplierId ? '_other' : ''))}</label>
    ${h.supplierId === '_other' || (!h.supplierId && h.name) ? field('Hotel name', plusWrap(P(`hotels.${i}.name`, h.name, 'text', 'placeholder="Type the hotel name"'), `hotels.${i}`, 'Hotel', h.name, h.area)) : ''}
    ${h.supplierId && h.supplierId !== '_other' ? `<label>Room category ${help('From the hotel contract. Choose Other to type a category that is not in the contract.')}${PS(`hotels.${i}.catSel`, [['', 'Choose…'], ...cats.map(c => [c, c]), ['Superior', 'Superior'], ['Deluxe', 'Deluxe'], ['Super Deluxe', 'Super Deluxe'], ['Suite', 'Suite'], ['_other', 'Other (type)']].filter((x, k, a) => a.findIndex(y => y[0] === x[0]) === k), h.catSel || (h.category ? (cats.includes(h.category) ? h.category : '_other') : ''))}</label>
    ${h.catSel === '_other' && h.supplierId && h.supplierId !== '_other' ? field('Category', h.supplierId && h.supplierId !== '_other' ? `<span class="svcwrap">${P(`hotels.${i}.category`, h.category, 'text', 'placeholder="Type the room category"')}<button type="button" class="btn s svcplus" data-act="svcNew" data-id="hotels.${i}" data-t="Hotel" data-sid="${esc(h.supplierId)}" data-k="${esc(h.area || '')}" title="Save this room category and its rates to the hotel contract">+ Save</button></span>` : P(`hotels.${i}.category`, h.category)) : ''}` : `<label>Room category ${help('Type or pick the room category; it is printed on the itinerary and the voucher.')}<input data-path="hotels.${i}.category" list="catDL" value="${esc(h.category || (h.catSel && h.catSel !== '_other' ? h.catSel : ''))}" placeholder="e.g. Deluxe" ${h.name && !(h.category || (h.catSel && h.catSel !== '_other')) ? 'style="border-color:#D92D20"' : ''}></label>`}
    <label>View ${help('Choose or type the room view; it is printed with the room category.')}<input data-path="hotels.${i}.view" list="viewDL" value="${esc(h.view || '')}" placeholder="e.g. Ocean view"></label>
    ${field('Meal plan', PS(`hotels.${i}.meal`, [['RO', 'Room only – No meals'], ['BB', 'Bed & breakfast'], ['HB', 'Half board'], ['FB', 'Full board'], ['AI', 'All inclusive']], h.meal || 'BB'))}${field('Currency', PS(`hotels.${i}.currency`, curList(h.currency), h.currency || 'USD'))}</div>${h.mealNote ? `<div class="note warn" style="margin-top:4px">${esc(h.mealNote)}</div>` : ''}
    <div class="grid internal" style="margin-top:6px"><label>Availability by ${help('Only our team sees this. Who checked or gave the availability, e.g. Nadun at the hotel, or RateHawk.')}<input data-path="hotels.${i}.availBy" list="staffDL" value="${esc(h.availBy || '')}" placeholder="e.g. Nadun – hotel reservations"></label><label>Special rate by ${help('Only our team sees this. Who gave the special rate, and any reference, so booking is easy.')}<input data-path="hotels.${i}.rateBy" value="${esc(h.rateBy || '')}" placeholder="e.g. Sales manager, offer ref SP-221"></label></div>
    ${h.name ? `<details class="gm"><summary class="note">Show ${esc(h.name)} on Google Maps</summary>${gmapFrame(`${h.name}, ${h.area || ''}, ${h.dest || (q.destinations || [])[0] || 'Sri Lanka'}`)}</details>` : ''}
    <div class="scroll"><table class="rooms"><thead><tr><th>Occupancy</th><th class="num">Rooms</th><th class="num">Rate per room per night</th></tr></thead><tbody>${OCC.map(([k, l]) => `<tr><td>${l}</td><td class="num">${P(`hotels.${i}.rooms.${k}.n`, h.rooms?.[k]?.n ?? '', 'number', 'min="0" class="sm"')}</td><td class="num">${P(`hotels.${i}.rooms.${k}.rate`, h.rooms?.[k]?.rate ?? '', 'number', 'step="any" class="md"')}</td></tr>`).join('')}</tbody></table></div>
    <div class="supps"><div class="row" style="gap:6px;align-items:center"><b>Other room types in this hotel</b>${help('When the guests need different rooms in the same hotel, e.g. 1 Deluxe double and 1 Suite double. Each room type takes its own rate from the contract, and you can change it.')}<span class="sp"></span><button class="btn s p" data-act="moreAdd" data-id="${i}">+ Add another room type</button></div>
    ${(h.more || []).length ? `<table class="lines" style="margin-top:6px"><thead><tr><th>Room category</th><th>Occupancy</th><th class="num">Rooms</th><th class="num">Rate per room per night (${esc(h.currency || '')})</th><th class="num">Total</th><th></th></tr></thead><tbody>${h.more.map((m, k) => `<tr><td>${h.supplierId && h.supplierId !== '_other' ? PS(`hotels.${i}.more.${k}.cat`, [['', 'Choose…'], ...cats.map(c => [c, c]), ...(m.cat && !cats.includes(m.cat) ? [[m.cat, m.cat]] : [])], m.cat || '') : P(`hotels.${i}.more.${k}.cat`, m.cat, 'text', 'list="catDL" placeholder="e.g. Suite"')}</td><td>${PS(`hotels.${i}.more.${k}.occ`, [['SGL', 'Single'], ['DBL', 'Double'], ['TPL', 'Triple'], ['QUAD', 'Quad']], m.occ || 'DBL')}</td><td class="num">${P(`hotels.${i}.more.${k}.n`, m.n ?? 1, 'number', 'min="0" class="sm"')}</td><td class="num">${P(`hotels.${i}.more.${k}.rate`, m.rate ?? '', 'number', 'step="any" class="md"')}${m.note ? `<div class="note">${esc(m.note)}</div>` : ''}</td><td class="num"><b>${esc(fmt(num(m.n) * num(m.rate) * n, h.currency))}</b></td><td><button class="icon d" data-act="moreDel" data-id="${i}" data-k="${k}" aria-label="Remove">✕</button></td></tr>`).join('')}</tbody></table>` : ''}</div>
    <div class="supps"><div class="row" style="flex-wrap:wrap;gap:6px;align-items:center"><b style="margin-right:4px">Supplements</b>${suppQuick(h).map(([nm, per]) => `<button class="btn s ${/christmas|new year|perahera/i.test(nm) ? 'p' : ''}" data-act="supAdd" data-id="${i}" data-k="${esc(nm)}" data-per="${per}">+ ${esc(nm)}</button>`).join('')}</div>
    ${(h.supps || []).length ? `<table class="lines" style="margin-top:6px"><thead><tr><th>Supplement</th><th>Charged</th><th class="num">Price (${esc(h.currency || '')})</th><th class="num">× how many</th><th class="num">Total</th><th></th></tr></thead><tbody>${h.supps.map((x, k) => `<tr><td>${P(`hotels.${i}.supps.${k}.name`, x.name, 'text', 'style="min-width:190px"')}</td><td>${PS(`hotels.${i}.supps.${k}.per`, SUPP_PER, x.per || 'pp')}</td><td class="num">${P(`hotels.${i}.supps.${k}.price`, x.price ?? '', 'number', 'step="any" class="md"')}</td><td class="num">${P(`hotels.${i}.supps.${k}.qty`, x.qty ?? '', 'number', `min="0" class="sm" placeholder="${suppQty({ ...x, qty: 0 }, h)}"`)}</td><td class="num"><b>${esc(fmt(num(x.price) * suppQty(x, h), h.currency))}</b></td><td><button class="icon d" data-act="supDel" data-id="${i}" data-k="${k}" aria-label="Remove">✕</button></td></tr>`).join('')}</tbody></table><p class="note" style="margin:4px 0 0">"× how many" is worked out from the rooms, guests and nights; type a number to change it.</p>` : ''}</div></div>`; }).join('');
}
const VIEWS = ['Ocean view', 'Partial ocean view', 'Sea view', 'Beach front', 'City view', 'Mountain view', 'Hill view', 'Lake view', 'Lagoon view', 'River view', 'Pool view', 'Garden view', 'Jungle view', 'Rice field view', 'Tea estate view'];
const hNet = h => { const n = nightsBetween(h.checkIn, h.checkOut); return OCC.reduce((s, [k]) => s + num(h.rooms?.[k]?.n) * num(h.rooms?.[k]?.rate) * n, 0) + moreNet(h) + suppNet(h); };
/* supplements: the quick buttons offered for a hotel stay; Christmas / New Year only when the stay covers that night, Perahera only in Kandy */
const nightsOn = (h, md) => { if (!h.checkIn || !h.checkOut) return false; for (let d = h.checkIn; d < h.checkOut; d = addDays(d, 1)) if (d.slice(5) === md) return true; return false; };
function suppQuick(h) { const out = [];
  if (nightsOn(h, '12-24') || nightsOn(h, '12-25')) out.push(['Christmas gala dinner', 'pp']);
  if (nightsOn(h, '12-31')) out.push(["New Year's Eve gala dinner", 'pp']);
  if (/kandy/i.test(h.area || '') || /kandy/i.test((S.suppliers || []).find(x => x.id === h.supplierId)?.city || '')) out.push(['Perahera supplement', 'rn']);
  out.push(['Extra bed', 'rn'], ['Peak season surcharge', 'rn'], ['Compulsory dinner', 'pp'], ['Other supplement', 'pp']); return out; }
const suppRate = (h, name) => { const k = name.toLowerCase(); const rx = /christmas/.test(k) ? /christmas|x-?mas|24(th)? dec/i : /new year/.test(k) ? /new ?year|nye|31(st)? dec|gala/i : /perahera/.test(k) ? /perahera/i : /extra bed/.test(k) ? /extra bed/i : null; if (!rx || !h.supplierId) return null;
  return (S.rates || []).filter(r => r.supplierId === h.supplierId && rx.test(r.service || '') && (!r.validTo || !h.checkIn || r.validTo >= h.checkIn)).sort((a, b) => String(b.validFrom || '').localeCompare(String(a.validFrom || '')))[0] || null; };
/* fill the room rate from the contract for the stay dates */
/* rooms from the travellers: 1 adult a single, 3 adults in one room a triple, otherwise doubles (and a single for an odd adult) */
function roomSplit(q, h) { const A = Math.max(1, num(q.adults) || 1); const R = Math.max(1, num(q.roomsN) || (A === 3 ? 1 : Math.ceil(A / 2))); const base = Math.floor(A / R), extra = A % R; const sizes = Array.from({ length: R }, (_, k) => base + (k < extra ? 1 : 0));
  h.rooms = h.rooms || {}; ['SGL', 'DBL', 'TPL'].forEach(k => { h.rooms[k] = h.rooms[k] || {}; h.rooms[k].n = 0; }); sizes.forEach(n => { const k = n <= 1 ? 'SGL' : n === 2 ? 'DBL' : 'TPL'; h.rooms[k].n = num(h.rooms[k].n) + 1; }); ['SGL', 'DBL', 'TPL'].forEach(k => { if (!h.rooms[k].n) h.rooms[k].n = ''; }); h.autoRooms = true; }
/* the contract rate for another room type in the same hotel: same dates and meal plan as the hotel, by occupancy */
function moreRate(h, cat, occ) { if (!h.supplierId || h.supplierId === '_other' || !cat) return null; const on = r => (!r.validFrom || r.validFrom <= h.checkIn) && (!r.validTo || r.validTo >= h.checkIn);
  const cb = roomBase(cat); let rs = (S.rates || []).filter(r => r.supplierId === h.supplierId && on(r) && !r.supplement && roomBase(r.service) === cb); if (!rs.length) rs = (S.rates || []).filter(r => r.supplierId === h.supplierId && on(r) && !r.supplement && String(r.service || '').startsWith(cat)); if (!rs.length) return null;
  const ml = h.meal && rs.some(r => r.meal === h.meal) ? h.meal : rs.some(r => r.meal === 'BB') ? 'BB' : rs[0].meal; rs = rs.filter(r => !r.meal || r.meal === ml).sort((a, b) => num(a.cost) - num(b.cost));
  const tag = r => { const t = String(r.service || '').match(/\((SGL|SINGLE|DBL|DOUBLE|TWN|TWIN|TPL|TRIPLE)\)/i); return !t ? '' : /^S/i.test(t[1]) ? 'SGL' : /^(TPL|TRIPLE)/i.test(t[1]) ? 'TPL' : 'DBL'; };
  const r = rs.find(x => tag(x) === occ) || (occ !== 'TPL' ? rs.find(x => !tag(x)) || rs.find(x => tag(x) === 'DBL') : null); if (!r) return null;
  return { rate: num(r.cost), note: `${r.service}${r.meal ? ' · ' + r.meal : ''}${r.meal && h.meal && r.meal !== h.meal ? ' (the hotel is set to ' + h.meal + ')' : ''}` }; }
export function autoRate(q, i) {
  const h = q.hotels[i]; if (!h || !h.supplierId || h.supplierId === '_other') return;
  const s = S.suppliers.find(x => x.id === h.supplierId); if (s) h.name = s.name;
  const cat = h.catSel && h.catSel !== '_other' ? h.catSel : ''; if (cat) h.category = cat;
  const on = r => (!r.validFrom || r.validFrom <= h.checkIn) && (!r.validTo || r.validTo >= h.checkIn);
  const rs = (S.rates || []).filter(r => r.supplierId === h.supplierId && on(r));
  // the chosen room type, the chosen meal plan, and when a tactical offer and the contract both cover the date, the lower price
  const cb = roomBase(cat); let mine = rs.filter(r => cat && !r.supplement && roomBase(r.service) === cb);
  if (!mine.length && cat) mine = rs.filter(r => !r.supplement && String(r.service || '').startsWith(cat));
  const meals = [...new Set(mine.map(r => r.meal).filter(Boolean))]; const want = h.meal || ''; const ml = want && meals.includes(want) ? want : meals.includes('BB') ? 'BB' : meals[0];
  // the meal plan the user picked is kept even when the contract has only another basis: the difference comes from the contract's meal supplements, per person per night
  const mDelta = (from, to) => { if (!from || !to || from === to) return 0; const L = { RO: 0, BB: 1, HB: 2, FB: 3, AI: 4 }; if (L[from] == null || L[to] == null || to === 'AI' || from === 'AI') return null;
    const sup = rx => { const r = rs.find(x => rx.test(x.service || '') && num(x.cost)); return r ? num(r.cost) : null; };
    const step = (a, b) => { // one meal step up from a to b
      if (a === 'RO' && b === 'BB') return sup(/breakfast/i);
      if (a === 'BB' && b === 'HB') { const red = sup(/BB reduction|reduction.*\bBB\b/i); if (red != null) return -red; const hb = sup(/HB supplement|half board supplement/i); return hb != null ? hb : sup(/dinner/i); }
      if (a === 'HB' && b === 'FB') { const fb = sup(/FB supplement|full board supplement/i); return fb != null ? fb : sup(/lunch/i); } return null; };
    const ord = ['RO', 'BB', 'HB', 'FB']; let i = ord.indexOf(from), j = ord.indexOf(to), d = 0; const up = j > i;
    while (i !== j) { const a = up ? ord[i] : ord[i - 1], b = up ? ord[i + 1] : ord[i]; const v = step(a, b); if (v == null) return null; d += up ? v : -v; i += up ? 1 : -1; } return d; };
  if (ml) mine = mine.filter(r => !r.meal || r.meal === ml); mine = mine.slice().sort((a, b) => num(a.cost) - num(b.cost));
  const tag = r => { const m = String(r.service || '').match(/\((SGL|SINGLE|DBL|DOUBLE|TWN|TWIN|TPL|TRIPLE)\)/i); return !m ? '' : /^S/i.test(m[1]) ? 'SGL' : /^(TPL|TRIPLE)/i.test(m[1]) ? 'TPL' : 'DBL'; };
  const room = mine.find(r => tag(r) === 'DBL') || mine.find(r => !tag(r)) || mine[0] || null;
  const keepMeal = want && room?.meal && want !== room.meal; const dpp = keepMeal ? mDelta(room.meal, want) : 0; h.mealNote = keepMeal ? (dpp == null ? `The contract has no ${want} rate and no meal supplement to work it out: priced at the ${room.meal} rate. Check with the hotel.` : `The contract is ${room.meal}: ${want} worked out with the hotel's meal supplement (${dpp >= 0 ? '+' : ''}${dpp} per person per night).`) : '';
  if (room) { h.currency = room.currency || h.currency; if (room.meal && !keepMeal) h.meal = room.meal; h.rooms = h.rooms || {};
    // each occupancy takes its own contract rate: single from the (SGL) line, triple from (TPL); a contract with one rate per room uses it for single and double
    for (const k of ['SGL', 'DBL', 'TPL']) { const r = mine.find(x => tag(x) === k) || (k !== 'TPL' ? mine.find(x => !tag(x)) : null); h.rooms[k] = h.rooms[k] || {}; if (r) h.rooms[k].rate = k === 'TPL' && num(r.cost) < num(h.rooms.DBL?.rate) / 2 ? num(h.rooms.DBL.rate) + num(r.cost) : num(r.cost); else if (k === 'SGL' && !num(h.rooms.SGL.rate)) h.rooms.SGL.rate = num(room.cost); if (dpp && num(h.rooms[k].rate)) h.rooms[k].rate = Math.max(0, num(h.rooms[k].rate) + dpp * ({ SGL: 1, DBL: 2, TPL: 3 })[k]); }
    if (!OCC.some(([k]) => num(h.rooms[k]?.n))) roomSplit(q, h); }
  const eb = rs.find(r => /extra (bed|person|adult)/i.test(r.service || '')); if (eb) { h.rooms.EXB = h.rooms.EXB || {}; h.rooms.EXB.rate = num(eb.cost); }
  // Sri Lanka and Bali child policy: sharing with parents 25% of the adult rate, with extra bed 50% of the adult rate
  if (room && /sri lanka|indonesia|bali/i.test(room.destination || h.dest || '')) { const ad = num(room.cost) / 2;
    h.rooms.CNB = { ...(h.rooms.CNB || {}), rate: Math.round(ad * 0.25 * 100) / 100 }; h.rooms.CWB = { ...(h.rooms.CWB || {}), rate: Math.round(ad * 0.5 * 100) / 100 }; }
}

/* ---------- step 4: miscellaneous ---------- */
const MISC = ['Welcome garlands', 'Highway tickets', 'Parking', 'Airport entry tickets', 'Dinner', 'Lunch', 'Birthday / honeymoon cake', 'SIM card', 'Other'];
function misc(q) {
  const presets = cfg().miscPrices || {};
  return `<datalist id="miscDL">${[...new Set((S.rates || []).filter(r => r.type === 'Misc').map(r => String(r.service || '').replace(/^.+? – /, '')).filter(Boolean))].sort().map(x => `<option value="${esc(x)}">`).join('')}</datalist><div class="card"><h2>Miscellaneous <span class="sub">per person unless set to per group</span><span class="sp"></span><button class="btn s p" data-act="msAdd">+ Add line</button></h2>
  ${(q.misc || []).length ? `<div class="scroll"><table class="lines"><thead><tr><th>Date</th><th>Item</th><th>Place / details</th><th>Charged</th><th>Price</th><th>Currency</th><th class="num">Total</th><th></th></tr></thead><tbody>${q.misc.map((m, i) => `<tr><td>${P(`misc.${i}.date`, m.date, 'date', `min="${esc(q.arrival || '')}" max="${esc(q.departure || '')}"`)}</td><td>${PS(`misc.${i}.item`, MISC, m.item || 'Other')}</td><td style="min-width:200px">${plusWrap(P(`misc.${i}.desc`, m.desc, 'text', 'list="miscDL" placeholder="e.g. Ministry of Crab, Colombo"'), `misc.${i}`, 'Misc', m.desc)}</td><td>${PS(`misc.${i}.per`, [['person', 'Per person'], ['group', 'Per group']], m.per || 'person')}</td><td class="md">${P(`misc.${i}.price`, m.price ?? presets[m.item] ?? '', 'number', 'step="any"')}</td><td>${PS(`misc.${i}.currency`, curList(m.currency), m.currency || 'LKR')}</td><td class="num">${esc(fmt((m.per === 'group' ? 1 : pax(q)) * num(m.price), m.currency || 'LKR'))}</td><td><button class="icon" data-act="rmItem" data-k="misc" data-id="${i}" aria-label="Remove">✕</button></td></tr>`).join('')}</tbody></table></div>` : '<div class="empty"><b>Nothing yet</b><br>Garlands, highway and parking tickets, airport entry, dinners. Dated lines show on the itinerary.</div>'}</div>`;
}

/* ---------- step 5: quote & book ---------- */
export const SL_INC = `Accommodation in the hotels mentioned, on the meal plan shown
Private air-conditioned vehicle with English-speaking chauffeur guide
Airport arrival and departure transfers
Sightseeing and excursions as per the itinerary
Bottled water in the vehicle
All government taxes and service charges`;
export const SL_EXC = `International airfare
Sri Lanka visa (ETA)
Entrance fees unless shown as included
Meals other than those mentioned
Tips and porterage
Travel insurance and personal expenses
Early check-in and late check-out`;
export const BALI_INC = `Accommodation in the hotels mentioned, on the meal plan shown
Private air-conditioned vehicle with English-speaking chauffeur
Airport arrival and departure transfers
Tours and transfers as per the itinerary
Mineral water in the vehicle
All government taxes and service charges`;
export const BALI_EXC = `International airfare
Indonesia visa on arrival and Bali tourist levy
Entrance fees unless shown as included
Meals other than those mentioned
Tips and porterage
Travel insurance and personal expenses
Early check-in and late check-out`;
export const SL_TERMS = `Payment
Full payment is due upon booking confirmation.

Cancellation policy
30+ days before departure: free cancellation
29–15 days before departure: 50% of the total package cost
14–7 days before departure: 75% of the total package cost
Less than 7 days before departure: non-refundable
No-show: non-refundable

Force majeure
In the event of war, civil unrest, natural disasters, pandemics or government travel restrictions, cancellations and refunds follow the policies of the airlines, hotels and service providers involved. Refunds may be issued as cash or a credit note, subject to each provider's terms.

Availability
Rates are subject to availability and final confirmation.`;
/* price per person by room type, like the costing sheets: hotels per room ÷ guests in the room, everything else ÷ all guests */
function occMatrix(q, t) {
  const qc = q.currency || 'AED', p = Math.max(1, pax(q)), hs = q.hotelsIncluded === false ? [] : (q.hotels || []);
  if (!hs.length) return '';
  const nonHotel = (t.net - (t.bySec?.hotels || 0)) / p;
  const per = (k, occ) => { let sum = 0; for (const h of hs) { const n = nightsBetween(h.checkIn, h.checkOut); const r = num(h.rooms?.[k]?.rate) || (k === 'TPL' && num(h.rooms?.DBL?.rate) && num(h.rooms?.EXB?.rate) ? num(h.rooms.DBL.rate) + num(h.rooms.EXB.rate) : 0); if (!r) return NaN; sum += r * n * rateTo(h.currency || qc, q) / occ; } return sum; };
  const m = num(q.markup ?? 15), sell = v => q.markupMethod === 'pp' ? v + m : q.markupMethod === 'fixed' ? v + m / p : v * (1 + m / 100);
  const rows = [['SGL', 'Single room', 1], ['DBL', 'Double room (per person)', 2], ['TPL', 'Triple room (per person)', 3]].map(([k, l, o]) => { const h = per(k, o); return `<div class="kvrow"><span>${l}</span><b>${isNaN(h) ? '<span class="note">add the rate</span>' : esc(fmt(finalPP(q, t, sell(h + nonHotel) * (1 - num(q.discountPct) / 100)), qc))}</b></div>`; }).join('');
  const miss = hs.filter(h => ['SGL', 'DBL', 'TPL'].some(k => num(h.rooms?.[k]?.n) > 0 && !num(h.rooms?.[k]?.rate) && !(k === 'TPL' && num(h.rooms?.DBL?.rate) && num(h.rooms?.EXB?.rate)))).map(h => h.name || 'a hotel');
  const warn = miss.length ? `<div class="note" style="color:#B42318;margin-top:6px">⚠ No room rate for ${esc(miss.join(', '))}, so the single, double and triple prices are not shown on the quotation. Type the rates on that hotel or add them to the rate sheet.</div>` : '';
  return `<div style="margin-top:10px;border-top:1px solid #E1E6EE;padding-top:8px"><div class="note" style="margin-bottom:4px">Selling price per person by room type</div>${rows}${warn}</div>`;
}
function quote(q) {
  const t = totals(q); const qc = q.currency || 'AED'; const p = Math.max(1, pax(q));
  const inCur = c => { const r = rateTo(c, q); return isNaN(r) || !r ? '' : fmt(t.perPax / r, c); };
  const opt = (q.optFees || []).filter(o => o.name);
  const sec = (k, l) => `<div class="kvrow"><span>${l}</span><b>${esc(fmt(t.bySec?.[k] || 0, qc))}</b></div>`;
  if (Array.isArray(q.route)) daysFollow(q); const stale = q.progStale && q.progSig !== routeSig(q);
  return `${stale ? `<div class="warn" style="margin-bottom:10px">The route has changed since the days were edited by hand. <button class="btn s p" data-act="qtDays">Rewrite the days from the new route</button></div>` : ''}<div class="cols"><div>${programBuilder(q, { withDates: true })}<div class="row" style="margin:-6px 0 14px"><button class="btn s" data-act="qtDays">Rebuild days from the route</button>${help('Days are written from the route and activities. Edit any day freely; rebuilding replaces your edits.')}</div>
  ${opt.length ? `<div class="card"><h2>Entrance fees not included <span class="sub">listed on the itinerary as optional, per person</span></h2>${table(['Date', 'Excursion', 'Price'], opt.map(o => `<tr><td>${esc(nice(o.date))}</td><td>${esc(o.name)}</td><td class="num">${o.price ? esc(fmt(o.price, o.currency)) : 'On request'}</td></tr>`))}</div>` : ''}
  <div class="g2"><div class="card"><h2>Inclusions <span class="sub">one per line</span></h2>${PA('inclusions', q.inclusions, 'style="min-height:150px"')}</div><div class="card"><h2>Exclusions <span class="sub">one per line</span></h2>${PA('exclusions', q.exclusions, 'style="min-height:150px"')}</div></div>
  <div class="card"><h2>Payment, cancellation & terms</h2>${PA('terms', q.terms, 'style="min-height:200px"')}</div></div>
  <div><div class="card bk"><h2>Price</h2>${sec('hotels', 'Hotels')}${sec('transport', 'Transport & guide')}${sec('activities', 'Excursions & entrance fees')}${sec('misc', 'Miscellaneous')}<div class="kvrow"><span>Net total</span><b>${esc(fmt(t.net, qc))}</b></div>
  <div class="grid" style="margin-top:10px">${field('Profit', PS('markupMethod', [['percent', 'Percentage'], ['pp', 'Per person']], q.markupMethod === 'pp' ? 'pp' : 'percent'))}${field(q.markupMethod === 'pp' ? `Per person (${qc})` : 'Margin %', P('markup', q.markup ?? 15, 'number', 'step="any"'))}${field('Discount %', P('discountPct', q.discountPct ?? 0, 'number', 'step="any"'))}<label>Round per person ${help('Rounds the price per person up, down or to the nearest, e.g. 1,233.40 becomes 1,240 (up to 10) or 1,230 (down to 10). The total follows.')}${PS('roundUp', [['', 'No rounding'], ['1', 'Up · whole number'], ['5', 'Up to 5'], ['10', 'Up to 10'], ['50', 'Up to 50'], ['100', 'Up to 100'], ['d1', 'Down · whole number'], ['d5', 'Down to 5'], ['d10', 'Down to 10'], ['d50', 'Down to 50'], ['d100', 'Down to 100'], ['n5', 'Nearest 5'], ['n10', 'Nearest 10'], ['n50', 'Nearest 50'], ['n100', 'Nearest 100']], q.roundUp || '')}</label><div style="align-self:end"><button class="btn p" data-act="qtApply">Apply</button></div></div>
  <div class="kvrow"><span>Profit</span><b>${esc(fmt(t.profit, qc))}</b></div>
  ${num(q.manualTotal) > 0 || UI.unlockTotal ? `<div class="grid" style="margin-top:8px">${field(`Total typed by hand (${qc})`, P('manualTotal', q.manualTotal ?? Math.round(t.base), 'number', 'step="any" style="font-weight:700"'))}<div style="align-self:end;display:flex;gap:6px"><button class="btn p" data-act="qtApply">Apply</button><button class="btn" data-act="qtLock" title="Go back to the calculated total">Use calculated</button></div></div><p class="note" style="margin:4px 0 0">Calculated total ${esc(fmt(t.base, qc))}. The profit changes to match the total you type.</p>` : ''}
  <div class="bk-sell"><span>Total ${num(q.manualTotal) > 0 ? '<span class="note">(typed)</span>' : q.roundUp ? '<span class="note">(rounded)</span>' : ''}</span><b>${esc(fmt(t.sell, qc))}</b></div>${num(q.manualTotal) > 0 || UI.unlockTotal ? '' : `<div style="text-align:right;margin-top:4px"><button class="btn s" data-act="qtUnlock">🔓 Unlock and type the total</button></div>`}
  <div class="bk-pp"><div><span>Per person (${p})</span><b>${esc(fmt(t.perPax, qc))}</b></div><div class="alt"><span>Per person in ${isBali(q) ? 'IDR' : 'LKR'} / USD</span><b>${esc(inCur(isBali(q) ? 'IDR' : 'LKR'))}<br>${esc(inCur('USD'))}</b></div></div>${occMatrix(q, t)}${t.bad ? '<div class="warn">A line uses a currency with no exchange rate. Add it under Settings → Exchange rates.</div>' : ''}</div>
  <div class="card"><h2>Send</h2><div class="grid">${field('Price on the quotation', PS('priceShow', PRICE_SHOW, q.priceShow || ''))}${field('Valid until', P('validUntil', q.validUntil || addDays(today(), 7), 'date'))}${field('Status', PS('status', ['Draft', 'Sent', 'Lost'], ['Draft', 'Sent', 'Lost'].includes(q.status) ? q.status : 'Draft'))}</div>
  <div class="row" style="margin-top:10px;flex-wrap:wrap"><button class="btn" data-act="doc" data-id="itinPrice">PDF with price & logo</button><button class="btn" data-act="doc" data-id="itinPlain">PDF without price & logo</button><button class="btn p" data-act="qEmail">✉ Email quotation with PDF</button></div>
  <div class="row" style="margin-top:8px"><button class="btn p" data-act="qtToPortal">Show in agent portal</button>${help('The agent sees this quotation, with price and itinerary, under My quotations in the agent portal. It always shows Le Ceylan Destinations, never the Sri Lanka company.')}</div>
  <div class="row" style="margin-top:8px"><button class="btn a" data-act="qtBook">${(S.bookings || []).some(b => b.quote === q.id && q.id) ? 'Update the booking with these changes' : 'Agent confirmed → Book'}</button>${help('Choose the company that books it locally (Le Ceylan Sri Lanka or Curative). Hotel vouchers go out under that company. The confirmation and invoice to the agent come from Le Ceylan LLC (UAE).')}</div></div></div></div>`;
}

/* ---------- itinerary days from the route ---------- */
/* a few lines about each place, used to write a fuller day when the package builder has no text of its own */
const AREA_TXT = {
  'Colombo': 'Colombo is Sri Lanka\'s lively commercial capital, where colonial buildings, busy markets, Buddhist temples and the seafront promenade of Galle Face Green sit side by side.',
  'Negombo': 'Negombo is a relaxed beach town close to the airport, known for its fishing harbour, Dutch canal and long sandy beach.',
  'Kandy': 'Kandy, the last royal capital of Sri Lanka, sits among green hills around a peaceful lake and is home to the sacred Temple of the Tooth Relic.',
  'Nuwara Eliya': 'Nuwara Eliya, known as "Little England", lies in the cool hill country among rolling tea estates, waterfalls and colonial-style bungalows.',
  'Ella': 'Ella is a charming mountain village with spectacular views, the famous Nine Arch Bridge, tea plantations and easy hikes to Little Adam\'s Peak.',
  'Hatton': 'Hatton is in the heart of Sri Lanka\'s tea country, surrounded by misty hills and tea estates.',
  'Sigiriya': 'Sigiriya, in the Cultural Triangle, is famous for its 5th-century rock fortress rising 200 metres above the surrounding jungle.',
  'Dambulla': 'Dambulla, in the Cultural Triangle, is known for its golden cave temple, a UNESCO World Heritage Site with ancient paintings and Buddha statues.',
  'Habarana': 'Habarana is the green heart of the Cultural Triangle, close to Sigiriya, Polonnaruwa and the elephant parks of Minneriya and Kaudulla.',
  'Polonnaruwa': 'Polonnaruwa was the medieval royal capital of Sri Lanka, with well-preserved ruins, palaces and the giant rock-carved Buddhas of Gal Vihara.',
  'Anuradhapura': 'Anuradhapura is Sri Lanka\'s first ancient capital, with huge white stupas and the sacred Sri Maha Bodhi tree.',
  'Trincomalee': 'Trincomalee on the east coast is known for its natural harbour, Hindu temples, whale watching and the beaches of Nilaveli.',
  'Pasikudah': 'Pasikudah on the east coast has a calm, shallow bay with soft white sand, ideal for swimming and relaxing.',
  'Yala': 'Yala is Sri Lanka\'s best-known national park, home to leopards, elephants, sloth bears, crocodiles and many birds.',
  'Udawalawe': 'Udawalawe National Park is one of the best places in Sri Lanka to see wild elephants in large herds.',
  'Kithulgala': 'Kithulgala is set in the rainforest on the Kelani River, known for white-water rafting and jungle walks.',
  'Bentota': 'Bentota on the south-west coast is famous for its golden beaches, river safaris and water sports.',
  'Kalutara': 'Kalutara on the west coast has wide beaches, a white riverside stupa and relaxed beach resorts.',
  'Hikkaduwa': 'Hikkaduwa is a lively beach town with coral reefs, turtles and a laid-back café scene.',
  'Galle': 'Galle is a beautiful colonial town on the south coast, with its 17th-century Dutch fort, lighthouse, cobbled streets, cafés and boutiques.',
  'Mirissa': 'Mirissa on the south coast is known for its palm-lined beach, sunsets and whale-watching trips.',
  'Weligama': 'Weligama has a wide sandy bay on the south coast, popular for surfing and stilt fishermen nearby.',
  'Tangalle': 'Tangalle on the south coast has quiet, unspoilt beaches and lagoons, perfect for relaxing.',
  'Jaffna': 'Jaffna in the far north has a unique Tamil culture, colourful Hindu temples, a Dutch fort and island landscapes.',
  'Ubud': 'Ubud is Bali\'s cultural heart, surrounded by rice terraces, jungle valleys, art villages, temples and the Sacred Monkey Forest.',
  'Seminyak': 'Seminyak is Bali\'s stylish beach area, with boutiques, beach clubs and fine restaurants by the sunset coast.',
  'Kuta': 'Kuta is Bali\'s lively beach town, close to the airport, with surf, shopping and nightlife.',
  'Legian': 'Legian sits between Kuta and Seminyak, with a long beach and a relaxed atmosphere.',
  'Nusa Dua': 'Nusa Dua is an exclusive resort area with calm white-sand beaches, ideal for families and relaxing.',
  'Jimbaran': 'Jimbaran is a fishing village with a beautiful bay, famous for seafood dinners on the beach at sunset.',
  'Uluwatu': 'Uluwatu, on Bali\'s southern cliffs, is known for dramatic ocean views, the clifftop Uluwatu Temple and the Kecak fire dance at sunset.',
  'Sanur': 'Sanur is a calm seaside town on Bali\'s east coast with a beachfront path and gentle waters.',
  'Canggu': 'Canggu is a trendy coastal village with surf beaches, rice fields and lively cafés.',
  'Kintamani': 'Kintamani offers breathtaking views of Mount Batur volcano and its crater lake.',
  'Nusa Penida': 'Nusa Penida is a wild island off Bali with dramatic cliffs, Kelingking Beach and crystal-clear water.',
};
const areaTxt = a => { a = String(a || '').trim(); const k = Object.keys(AREA_TXT).find(x => x.toLowerCase() === a.toLowerCase() || a.toLowerCase().includes(x.toLowerCase())); return k ? AREA_TXT[k] : ''; };
/* an excursion's own short description from the day-tour list */
const actTxt = (name, q) => { const n = String(name || '').toLowerCase(); const lib = Object.values(DAY_TOURS || {}).flat(); const t = lib.find(x => x[0].toLowerCase() === n) || lib.find(x => n.includes(x[0].toLowerCase()) || x[0].toLowerCase().includes(n)); return t ? t[3] : ''; };
const hotelOn = (q, date) => (q.hotels || []).find(h => h.checkIn && h.checkOut && h.checkIn <= date && date < h.checkOut);
export function daysFromRoute(q) {
  const k = kit(); const txt = a => ((k.areas || []).find(x => (x.name || '').toLowerCase() === String(a || '').toLowerCase()) || {}).dayText || '';
  const n = (q.route || []).length;
  return (q.route || []).map((r0, i) => { const r = { ...r0, from: placeName(r0.from), to: placeName(r0.to), trip: placeName(r0.trip), via: (r0.via || []).map(placeName) }; const acts = (r.acts || []).filter(a => a.name).map(a => a.name);
    const kd = dayKind(r, i); const via = (r.via || []).filter(Boolean);
    const title = kd === 'local' ? `${r.from} – day tour` : r.trip && i > 0 && (r.from === r.to || !r.to) ? `${r.from} – day tour to ${r.trip}` : r.trip && i > 0 ? `${r.from} to ${r.to}, with a day trip to ${r.trip}` : i === 0 ? `Arrival – ${r.from === 'Airport' ? 'airport' : r.from || ''} to ${r.to || ''}`.replace(/ to $/, '') : i === n - 1 && /airport/i.test(r.to || '') ? `${r.from} to the airport – departure` : r.from === r.to || !r.to ? `${r.from} – full day` : `${r.from} to ${r.to}`;
    const ms = (q.misc || []).filter(m => m.date === addDays(q.arrival, i) && (m.desc || m.item)).map(m => (m.desc ? `${m.item && m.item !== 'Other' ? m.item + ': ' : ''}${m.desc}` : (m.item !== 'Other' ? m.item : '')).trim()).filter(Boolean);
    const desc = [i === 0 ? (isBali(q) ? 'Welcome to Bali! Meet our chauffeur at the airport.' : `Welcome to ${(q.destinations || [])[0] || 'Sri Lanka'}! Meet our chauffeur${/sri lanka/i.test((q.destinations || [])[0] || 'Sri Lanka') ? ' guide' : ''} at the airport.`) : '', kd === 'move' && via.length ? `On the way: ${via.join(', then ')}.` : '', kd === 'trip' && r.trip ? `After breakfast, drive to ${r.trip} for the day.` : '', acts.length ? 'Today: ' + acts.join(', ') + '.' : '', kd === 'trip' ? (txt(r.trip) + ` In the evening, return to ${r.from}.`).trim() : kd === 'local' ? '' : txt(r.to) || txt(r.from), i === n - 1 && /airport/i.test(r.to || '') ? 'Transfer to the airport for your flight home.' : ''].filter(Boolean).join(' ');
    const date = addDays(q.arrival, i), h = i < n - 1 ? hotelOn(q, date) : null, hPrev = i > 0 ? hotelOn(q, addDays(q.arrival, i - 1)) : null, place = r.to || r.from, prevPlace = i > 0 ? ((q.route[i - 1] || {}).to || (q.route[i - 1] || {}).from) : '';
    const dt = kd === 'move' && r.from && r.to && r.from !== r.to && num(r.km) ? (driveTime(r.from, r.to, r.km).split(' · ')[1] || '').replace('approx. ', 'about ') : '';
    const last = i === n - 1 && /airport/i.test(r.to || '');
    const acts2 = (r.acts || []).filter(a => a.name).map(a => { const d = actTxt(a.name, q); return d ? `Visit ${a.name}: ${d}` : (kd === 'move' && !last ? `On the way, visit ${a.name}.` : `Visit ${a.name}.`); });
    const rich = [last ? `After breakfast, check out${acts2.length ? '' : ' and transfer to the airport for your flight home'}.` : i === 0 ? '' : kd === 'move' && r.from !== r.to ? `After breakfast, check out and drive from ${r.from} to ${r.to}${dt ? ` (${dt})` : ''}.` : kd === 'local' ? `After breakfast, set off to explore ${place}.` : '',
      kd === 'move' && place !== prevPlace && !/airport/i.test(place || '') && !txt(place) ? areaTxt(place) : '',
      ...acts2, last && acts2.length ? 'Then transfer to the airport for your flight home.' : '',
      h ? (hPrev && hPrev.name === h.name ? `Return to ${h.name} for a relaxing evening.` : `Check in at ${h.name}${h.room || h.category ? ` (${h.room || h.category})` : ''} and enjoy the rest of the day at leisure.`) : '',
      i < n - 1 && place && !/airport/i.test(place) ? `Overnight in ${place}.` : ''].filter(Boolean).join(' ');
    const full = [desc.replace(/Today: [^.]*\.\s*/, '').replace('Transfer to the airport for your flight home.', ''), rich].filter(Boolean).join(' ').replace(/\s{2,}/g, ' ').trim();
    return { title, description: full, overnight: i < n - 1 ? (r.to || r.from || '') : '', meals: '', photos: [] }; });
}

/* ---------- the page ---------- */
export function costingBody(q, step) {
  syncCost(q);
  if (step === 1) return routing(q); if (step === 2) return hotels(q); if (step === 3) return misc(q); if (step === 4) return quote(q);
  return start(q);
}
export function costingTop(q) {
  return `<div class="qno"><span class="note">Quotation no.</span><b>${esc(q.no || 'Being numbered…')}</b>${help('Numbered automatically when you open a new costing. It cannot be changed.')}</div>`;
}

/* actions */
export const COST_A = {
  qHelp(t, el) { document.querySelectorAll('.qpop').forEach(x => x.remove()); const b = el.getBoundingClientRect(); const d = document.createElement('div'); d.className = 'qpop'; d.textContent = t; d.style.top = (b.bottom + scrollY + 6) + 'px'; d.style.left = Math.max(8, Math.min(b.left + scrollX - 120, innerWidth - 300)) + 'px'; document.body.appendChild(d); setTimeout(() => document.addEventListener('click', function f(e) { if (!d.contains(e.target)) { d.remove(); document.removeEventListener('click', f); } }), 0); },
  rtAdd() { const q = UI.edit.rec; q.route = q.route || []; const last = q.route[q.route.length - 1]; q.route.push({ from: last ? (last.to || last.from) : 'Airport', to: '', km: '', acts: [], kind: 'move' }); UI.redraw(); },
  supAdd(i, el) { const q = UI.edit.rec; const h = q.hotels[+i]; if (!h) return; const nm = el.dataset.k; const rt = suppRate(h, nm); (h.supps = h.supps || []).push({ name: /^Other/.test(nm) ? '' : nm, per: rt ? (/night/i.test(rt.unit || '') ? (/person/i.test(rt.unit || '') ? 'ppn' : 'rn') : /room/i.test(rt.unit || '') ? 'room' : /person/i.test(rt.unit || '') ? 'pp' : el.dataset.per) : el.dataset.per, price: rt ? rt.cost : '', qty: '' }); if (rt) toast('Price from the contract: ' + fmt(rt.cost, rt.currency)); UI.markDirty?.(); UI.redraw(); },
  moreAdd(i) { const q = UI.edit.rec; const h = q.hotels[+i]; if (!h) return; (h.more = h.more || []).push({ cat: '', occ: 'DBL', n: 1, rate: '' }); UI.markDirty?.(); UI.redraw(); },
  moreDel(i, el) { const q = UI.edit.rec; (q.hotels[+i]?.more || []).splice(+el.dataset.k, 1); UI.markDirty?.(); UI.redraw(); },
  supDel(i, el) { const q = UI.edit.rec; (q.hotels[+i]?.supps || []).splice(+el.dataset.k, 1); UI.markDirty?.(); UI.redraw(); },
  rtViaAdd(i) { const r = UI.edit.rec.route[+i]; (r.via = r.via || []).push(''); UI.redraw(); },
  rtViaDel(i, el) { const q = UI.edit.rec; const r = q.route[+i]; (r.via || []).splice(+el.dataset.k, 1); costHook(q, `route.${i}.via.0`); UI.redraw(); },
  rtDel(i) { UI.edit.rec.route.splice(+i, 1); UI.redraw(); },
  rtStay(i) { const q = UI.edit.rec; const r = q.route[+i]; r.to = r.from; costHook(q, `route.${i}.to`); UI.redraw(); },
  rtTours(i) { const q = UI.edit.rec; const r = q.route[+i]; const here = [r.to, r.from, r.trip].filter(Boolean).map(x => hubOf(x).toLowerCase());
    const all = (q.destinations && q.destinations.length ? q.destinations : ['Sri Lanka']).flatMap(d => toursFor(d).map(t => [...t, d]));
    const list = all.sort((a, b) => (here.some(h => b[1].toLowerCase().includes(h) || h.includes(b[1].toLowerCase())) - here.some(h => a[1].toLowerCase().includes(h) || h.includes(a[1].toLowerCase()))));
    const rate = n => (S.rates || []).find(x => ['Activity', 'Entrance', 'Tour', 'Excursion'].includes(x.type) && (x.service || '').toLowerCase() === n.toLowerCase());
    openModal('Day tours – ' + (q.destinations || ['Sri Lanka']).join(', '), `<p class="note">Nearest to ${esc(r.trip || r.to || r.from || 'this day')} first. Prices come from your saved rates when there is one.</p><div style="display:grid;gap:8px;max-height:60vh;overflow:auto">${list.map((t, k) => { const rt = rate(t[0]); const near = here.some(h => t[1].toLowerCase().includes(h) || h.includes(t[1].toLowerCase())); return `<div class="card" style="padding:10px 12px;margin:0;${near ? 'border-color:var(--accent,#3F7BAB)' : ''}"><div class="row" style="gap:8px;align-items:flex-start"><div style="flex:1"><b>${esc(t[0])}</b><div class="note">${esc(t[1])} · ${esc(t[2])}${rt ? ' · ' + esc(fmt(rt.cost, rt.currency)) + ' ' + esc((rt.unit || '').toLowerCase()) : ''}</div><div style="font-size:13px;margin-top:3px">${esc(t[3])}</div></div><button class="btn s p" data-act="rtTourAdd" data-id="${i}" data-k="${k}">Add</button></div></div>`; }).join('') || '<p>No day tours listed for this destination yet.</p>'}</div>`);
    UI.rtTourList = list; },
  rtTourAdd(i, el) { const q = UI.edit.rec; const r = q.route[+i]; const t = UI.rtTourList?.[+el.dataset.k]; if (!t) return; const rt = (S.rates || []).find(x => ['Activity', 'Entrance', 'Tour', 'Excursion'].includes(x.type) && (x.service || '').toLowerCase() === t[0].toLowerCase());
    (r.acts = r.acts || []).push({ name: t[0], fee: 'yes', price: rt ? (isSaarc(q.nationality) && num(rt.costSaarc) ? num(rt.costSaarc) : rt.cost) : '', priceStd: rt ? num(rt.cost) : undefined, priceSaarc: rt ? num(rt.costSaarc) || '' : '', priceChild: rt ? num(rt.costChild) || '' : '', cur: rt ? rt.currency : (isBali(q) ? 'IDR' : 'LKR') }); closeModal(); toast('Added: ' + t[0]); UI.redraw(); },
  rtActAdd(i) { const q = UI.edit.rec; const r = q.route[+i]; (r.acts = r.acts || []).push({ name: '', fee: 'yes', price: '', cur: isBali(q) ? 'IDR' : 'LKR' }); UI.redraw(); },
  rtActDel(i, el) { UI.edit.rec.route[+i].acts.splice(+el.dataset.k, 1); UI.redraw(); },
  htRebuild() { syncHotels(UI.edit.rec); UI.redraw(); },
  rtFitDates() { const q = UI.edit.rec; const rn = Math.max(0, (q.route || []).length - 1); if (!q.arrival || !rn) return; q.departure = addDays(q.arrival, rn); syncCost(q); syncHotels(q); UI.edit.dirty = true; UI.redraw(); toast('Departure set to ' + nice(q.departure) + ' · hotels follow the route'); },
  msAdd() { const q = UI.edit.rec; (q.misc = q.misc || []).push({ date: q.arrival || '', item: 'Welcome garlands', desc: '', per: 'person', price: (cfg().miscPrices || {})['Welcome garlands'] ?? '', currency: isBali(q) ? 'IDR' : 'LKR' }); UI.redraw(); },
  qtDays() { const q = UI.edit.rec; q.program = daysFromRoute(q); q.progSig = routeSig(q); q.progAuto = JSON.stringify(q.program); q.progStale = false; UI.edit.dirty = true; UI.redraw(); toast('Days written from the route'); },
  async qtToPortal() { const q = UI.edit.rec; if (!q.agent) { toast('Choose the agent first'); return; } if (!q.id) { await UI.saveQuote(); if (!q.id) return; } syncCost(q); const t = totals(q);
    const d = buildDoc('itinPrice', q); const route = (q.route || []).map(r => r.to).filter((x, i, a) => x && x !== a[i - 1] && !/airport/i.test(x));
    try { await setDoc(doc(db, 'requests', 'sq_' + q.id), { kind: 'staffQuote', title: 'Quotation ' + (q.no || ''), agentId: q.agent, fromStaff: true, quoteId: q.id, no: q.no || '', qname: `${(q.destinations || [])[0] || 'Tour'} ${nightsBetween(q.arrival, q.departure)} nights${q.lead ? ' · ' + q.lead : ''}`, routeText: route.join(' – '), pax: pax(q), total: Math.round(t.sell * 100) / 100, perPax: Math.round(t.perPax * 100) / 100, currency: q.currency || 'AED', arrival: q.arrival || '', departure: q.departure || '', html: d.html, rec: portalRec(q, t), status: 'Quoted', versions: [], updatedAt: new Date().toISOString() });
      q.status = 'Sent'; q.sharedAt = new Date().toISOString(); await UI.saveQuote(); toast('Shown in the agent portal'); } catch (e) { toast('Could not send: ' + (e.code || e.message)); } },
  qtBook() { const q = UI.edit.rec; if (!q.agent && !q.direct) { toast('Choose the agent or Direct client first'); return; }
    const cos = cfg().companies || []; const d = (q.destinations || []).join(' '); const sl = /sri lanka|maldives/i.test(d) || !d;
    const local = cos.filter(c => sl ? /sri lanka|\(pvt\)/i.test((c.country || '') + ' ' + c.name) : /bali|indonesia/i.test((c.country || '') + c.name));
    const uae = cos.find(c => /uae|llc/i.test((c.country || '') + ' ' + c.name)) || cos[0];
    openModal('Book this quotation', `<p class="note">Choose the company that books the services. Hotel vouchers go out under this company with its own logo and address. The agent always receives the invoice and the client voucher from ${esc(uae?.name || 'Le Ceylan LLC')}. A local company invoices ${esc(uae?.name || 'Le Ceylan LLC')} internally at net cost plus USD 10.</p><label>Book through<select id="bkCo">${(local.length ? local : cos.filter(c => c !== uae)).map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}<option value="none">${esc(uae?.name || 'Le Ceylan LLC')} directly (no local company)</option></select></label>${bookNames(q)}<div class="row" style="margin-top:12px"><button class="btn p" data-act="qtBookGo">Create booking</button></div>`); },
  bkGuestAdd() { const box = document.getElementById('bkGuests'); if (box) box.insertAdjacentHTML('beforeend', guestRow({})); },
  svcNew(path, el) { const q = UI.edit?.rec; if (!q) return; const t = el?.dataset.t || ''; if (t === 'Hotel') return COST_A.hotelNew(path, el); if (t === 'Place') return COST_A.placeNew(path, el); const a0 = path.split('.').reduce((o, k) => o?.[k], q) || {}; const a = { ...a0, name: a0.name || a0.desc || a0.vehicle || '', cur: a0.cur || a0.currency }; const dest = isBali(q) ? 'Bali' : ((q.destinations || [])[0] || 'Sri Lanka');
    const sups = (S.suppliers || []).map(x => x.name).filter(Boolean).sort();
    openModal('Save as a service', `<form id="svcF" style="display:grid;gap:12px"><div class="grid">
      <label>Type<select name="type">${['Excursion', 'Activity', 'Entrance', 'Tour', 'Transfer', 'Guide', 'Misc'].map(x => `<option ${x === (t && t !== 'Excursion' ? t : (num(a.price) && a.fee === 'yes' ? 'Entrance' : 'Excursion')) ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
      <label>Name<input name="service" value="${esc(a.name || '')}" required></label><label>Destination<input name="destination" value="${esc(dest)}"></label><label>City / area<input name="city" value="${esc(el?.dataset.k || '')}"></label>
      <label>Supplier (optional)<input name="supplier" list="svcSup" placeholder="Excursions & activities"><datalist id="svcSup">${sups.map(n => `<option value="${esc(n)}">`).join('')}</datalist></label>
      <label>Charged<select name="unit"><option>Per person</option><option>Per group</option><option>Per vehicle</option></select></label>
      <label>Net price adult<input name="cost" type="number" step="any" value="${esc(a.price ?? '')}"></label><label>Net price child<input name="costChild" type="number" step="any"></label><label>SAARC price (optional)<input name="costSaarc" type="number" step="any"></label>
      <label>Currency<select name="currency">${CURS.map(c => `<option ${c === (a.cur || 'LKR') ? 'selected' : ''}>${c}</option>`).join('')}</select></label><label>Valid from<input name="validFrom" type="date" value="${today()}"></label><label>Valid to<input name="validTo" type="date"></label>
      <label>Duration (optional)<input name="duration" placeholder="e.g. 3 hours"></label></div>
      <label>Details <span class="note" data-wc="svcDet">0 / 500 words</span><textarea id="svcDet" name="details" rows="6" data-words="500" placeholder="Describe it for agents and guests: what happens, timing, pick-up, what to bring…"></textarea></label>
      <div class="grid"><label>Pick-up / meeting point<input name="pickup"></label><label>Opening days / times<input name="hours" placeholder="e.g. Daily 7am–5pm"></label><label>Child age<input name="childAge" placeholder="e.g. 3–11 years"></label><label>Photo link (optional)<input name="photo" type="url"></label></div>
      <label>What is included<textarea name="inclusions" rows="2" placeholder="e.g. Jeep, tracker, park ticket"></textarea></label><label>Notes for the team<textarea name="notes" rows="2"></textarea></label>
      <div class="row"><span class="sp"></span><button type="button" class="btn" data-act="closeModal">Cancel</button><button type="button" class="btn p" data-act="svcSave">Save service</button></div></form>`); },
  async svcSave(_, btn) { const f = document.getElementById('svcF'); if (!f.reportValidity()) return; const d = Object.fromEntries(new FormData(f)); const now = new Date().toISOString();
    const r = { type: d.type, service: d.service.trim(), destination: d.destination.trim(), city: d.city.trim(), supplier: d.supplier.trim() || (d.type === 'Misc' ? 'Miscellaneous' : 'Excursions & activities'), unit: d.unit, cost: num(d.cost), costChild: num(d.costChild) || '', costSaarc: num(d.costSaarc) || '', currency: d.currency, validFrom: d.validFrom || '', validTo: d.validTo || '', duration: d.duration.trim(), details: words500(d.details), pickup: d.pickup.trim(), hours: d.hours.trim(), childAge: d.childAge.trim(), photo: d.photo.trim(), inclusions: d.inclusions.trim(), notes: d.notes.trim(), source: 'Added from quotation' + (UI.edit?.rec?.no ? ' ' + UI.edit.rec.no : ''), approved: ['admin', 'manager'].includes(S.me?.role), createdAt: now, updatedAt: now, createdBy: S.user?.uid || '' };
    btn.disabled = true; try { const ref = doc(collection(db, 'rates')); await setDoc(ref, r); (S.rates = S.rates || []).push({ ...r, id: ref.id }); closeModal(); toast(r.approved ? 'Saved to the rate sheet' : 'Saved – waiting for approval'); window.LC?.render?.(); } catch (e) { btn.disabled = false; toast('Could not save: ' + (e.code || e.message)); } },
  hotelNew(path, el) { const q = UI.edit?.rec; if (!q) return; const h = path.split('.').reduce((o, k) => o?.[k], q) || {}; const sid = el?.dataset.sid || ''; const sup = sid ? (S.suppliers || []).find(x => x.id === sid) : null;
    const dest = h.dest || (isBali(q) ? 'Indonesia' : ((q.destinations || [])[0] || 'Sri Lanka')); const rr = k => num(h.rooms?.[k]?.rate) || '';
    UI.hotelPath = path;
    openModal(sup ? `Add a room category to ${esc(sup.name)}` : 'Save the hotel', `<form id="htF" style="display:grid;gap:12px"><input type="hidden" name="sid" value="${esc(sid)}"><div class="grid">
      ${sup ? '' : `<label>Hotel name<input name="name" value="${esc(h.name || '')}" required></label><label>Destination<select name="destination">${DEST.map(d => `<option ${d === dest ? 'selected' : ''}>${esc(d)}</option>`).join('')}</select></label><label>City / area<input name="city" value="${esc(el?.dataset.k || h.area || '')}"></label>
      <label>Stars<select name="stars"><option value="">–</option>${[2, 3, 4, 5].map(n => `<option>${n}</option>`).join('')}</select></label><label>Reservations email<input name="email" type="email"></label><label>Phone<input name="phone"></label><label>Website<input name="website" placeholder="www.…"></label><label>Check-in time<input name="checkInTime" placeholder="14:00"></label><label>Check-out time<input name="checkOutTime" placeholder="12:00"></label><label>Contact person<input name="contact"></label><label>Payment terms<input name="payTerms" placeholder="e.g. 14 days before arrival"></label>`}
      <label>Room category<input name="cat" value="${esc(h.category || (h.catSel !== '_other' ? h.catSel || '' : ''))}" required placeholder="e.g. Deluxe"></label><label>Meal plan<select name="meal">${['RO', 'BB', 'HB', 'FB', 'AI'].map(m => `<option ${m === (h.meal || 'BB') ? 'selected' : ''}>${m}</option>`).join('')}</select></label>
      <label>Currency<select name="currency">${CURS.map(c => `<option ${c === (h.currency || 'USD') ? 'selected' : ''}>${c}</option>`).join('')}</select></label><label>Valid from<input name="validFrom" type="date" value="${esc(h.checkIn || today())}"></label><label>Valid to<input name="validTo" type="date"></label>
      <label>Single per night<input name="SGL" type="number" step="any" value="${rr('SGL')}"></label><label>Double per night<input name="DBL" type="number" step="any" value="${rr('DBL')}"></label><label>Triple per night<input name="TPL" type="number" step="any" value="${rr('TPL')}"></label><label>Extra bed per night<input name="EXB" type="number" step="any" value="${rr('EXB')}"></label></div>
      ${sup ? '' : `<label>Address<textarea name="address" rows="2"></textarea></label><label>Facilities<input name="facilities" placeholder="e.g. Pool, spa, gym, kids club, free Wi-Fi"></label><label>About the hotel <span class="note" data-wc="htDet">0 / 500 words</span><textarea id="htDet" name="about" rows="6" data-words="500" placeholder="Location, rooms, dining, what makes it special…"></textarea></label>`}<label>Child policy<input name="childPolicy" placeholder="e.g. 0–5 free sharing, 6–11 with extra bed 50%"></label>
      <label>Notes for the team<textarea name="notes" rows="2" placeholder="e.g. rates net, contact person"></textarea></label>
      <div class="row"><span class="sp"></span><button type="button" class="btn" data-act="closeModal">Cancel</button><button type="button" class="btn p" data-act="hotelSave">Save hotel</button></div></form>`); },
  async hotelSave(_, btn) { const f = document.getElementById('htF'); if (!f.reportValidity()) return; const d = Object.fromEntries(new FormData(f)); const now = new Date().toISOString(); const appr = ['admin', 'manager'].includes(S.me?.role);
    btn.disabled = true; try {
      let sid = d.sid, sup = sid ? S.suppliers.find(x => x.id === sid) : null;
      if (!sup) { const ex = S.suppliers.find(x => lcs(x.name) === lcs(d.name)); if (ex) sup = ex; else { const ref = doc(collection(db, 'suppliers')); sup = { name: d.name.trim(), type: 'Hotel', destination: d.destination, city: d.city.trim(), stars: d.stars || '', email: d.email.trim(), phone: d.phone.trim(), website: (d.website || '').trim(), checkInTime: (d.checkInTime || '').trim(), checkOutTime: (d.checkOutTime || '').trim(), contact: (d.contact || '').trim(), payTerms: (d.payTerms || '').trim(), address: (d.address || '').trim(), facilities: (d.facilities || '').trim(), about: words500(d.about), childPolicy: (d.childPolicy || '').trim(), currency: d.currency, ...(appr ? {} : { approved: false }), createdAt: now, updatedAt: now, createdBy: S.user?.uid || '' }; await setDoc(ref, sup); sup = { ...sup, id: ref.id }; S.suppliers.push(sup); } sid = sup.id; }
      const cat = d.cat.trim(); const base = { type: 'Hotel', supplierId: sid, supplier: sup.name, destination: sup.destination || d.destination || '', city: sup.city || d.city || '', currency: d.currency, meal: d.meal, unit: 'Per room per night', validFrom: d.validFrom || '', validTo: d.validTo || '', notes: d.notes.trim(), childPolicy: (d.childPolicy || '').trim(), source: 'Added from quotation' + (UI.edit?.rec?.no ? ' ' + UI.edit.rec.no : ''), approved: appr, createdAt: now, updatedAt: now, createdBy: S.user?.uid || '' };
      const lines = [['SGL', `${cat} (SGL)`], ['DBL', `${cat} (DBL)`], ['TPL', `${cat} (TPL)`], ['EXB', 'Extra bed']].filter(([k]) => num(d[k]) > 0);
      for (const [k, svc] of lines) { const r = { ...base, service: svc, cost: num(d[k]) }; const ref = doc(collection(db, 'rates')); await setDoc(ref, r); (S.rates = S.rates || []).push({ ...r, id: ref.id }); }
      const q = UI.edit?.rec; const h = (UI.hotelPath || '').split('.').reduce((o, k) => o?.[k], q); if (h) { h.supplierId = sid; h.name = sup.name; h.category = cat; if (h.catSel !== undefined || 'area' in h) h.catSel = cat; h.meal = d.meal; h.currency = d.currency; UI.edit.dirty = true; }
      closeModal(); toast(lines.length ? `Saved: ${sup.name} · ${cat}` : `Saved: ${sup.name}`); window.LC?.render?.();
    } catch (e) { btn.disabled = false; toast('Could not save: ' + (e.code || e.message)); } },
  placeNew(path, el) { const q = UI.edit?.rec; if (!q) return; const i = +String(path).split('.')[1]; const r = q.route?.[i] || {}; const other = el?.dataset.k || r.from || r.to || (q.route?.[i - 1]?.to) || '';
    UI.placePath = path;
    openModal('Add a new place', `<form id="plF" style="display:grid;gap:12px"><div class="grid"><label>Place name<input name="name" required placeholder="e.g. Arugam Bay"></label>${other ? `<label>Distance from ${esc(other)} (km)<input name="km" type="number" step="any"><input type="hidden" name="other" value="${esc(other)}"></label>` : ''}</div>
      <p class="note">The place is added to the list for everyone. Distances to other places can be set later in the package builder.</p>
      <div class="row"><span class="sp"></span><button type="button" class="btn" data-act="closeModal">Cancel</button><button type="button" class="btn p" data-act="placeSave">Add place</button></div></form>`); },
  async placeSave(_, btn) { const f = document.getElementById('plF'); if (!f.reportValidity()) return; const d = Object.fromEntries(new FormData(f)); const name = d.name.trim().replace(/\b\w/g, c => c.toUpperCase());
    const st = JSON.parse(JSON.stringify(S.settings || cfg())); st.extraPlaces = [...new Set([...(st.extraPlaces || []), name])]; if (d.other && num(d.km)) st.extraKm = { ...(st.extraKm || {}), [[name, d.other].sort().join('|')]: num(d.km) };
    btn.disabled = true; try { await window.LC.save('settings', { ...st, id: 'main' }, { silent: true }); const q = UI.edit?.rec; const [, i, side] = String(UI.placePath || '').split('.'); if (q?.route?.[+i] && side) { q.route[+i][side] = name; if (d.other && num(d.km)) q.route[+i].km = num(d.km); UI.edit.dirty = true; } closeModal(); toast('Place added'); window.LC?.render?.(); } catch (e) { btn.disabled = false; toast('Could not save: ' + (e.code || e.message)); } },
  qtUnlock() { UI.unlockTotal = true; window.LC?.render?.(); setTimeout(() => document.querySelector('[data-path="manualTotal"]')?.focus(), 50); },
  qtLock() { const q = UI.edit?.rec; if (!q) return; delete q.manualTotal; q.manualTotal = null; UI.unlockTotal = false; UI.edit.dirty = true; window.LC?.render?.(); toast('Back to the calculated total'); },
  qtApply() { const a = document.activeElement; if (a && a.blur) a.blur(); setTimeout(() => { window.LC?.render?.(); toast('Applied'); }, 30); },
  bkGuestPlus() { const r = UI.edit?.rec; if (!r) return; (r.guests = r.guests || []).push({ name: '' }); UI.edit.dirty = true; window.LC?.render?.(); },
  bkGuestRm(i) { const r = UI.edit?.rec; if (!r?.guests) return; r.guests.splice(+i, 1); UI.edit.dirty = true; window.LC?.render?.(); },
  bkGuestDel(_, el) { el.closest('.bkguest')?.remove(); },
  async qtBookGo() { const q = UI.edit.rec; const cos = cfg().companies || []; const uae = cos.find(c => /uae|llc/i.test((c.country || '') + ' ' + c.name)) || cos[0];
    q.opChoice = document.getElementById('bkCo').value;
    const g = el => ['Title', 'First', 'Middle', 'Last'].reduce((o, k) => (o[k] = (el.querySelector(`[data-g="${k}"]`)?.value || '').trim(), o), {});
    const rows = [...document.querySelectorAll('.bkguest')].map(g); const lead = rows.shift() || {};
    ['Title', 'First', 'Middle', 'Last'].forEach(k => { q['lead' + k] = lead[k] || ''; }); q.lead = ['Title', 'First', 'Middle', 'Last'].map(k => lead[k]).filter(Boolean).join(' ');
    q.guests = rows.filter(r => r.First || r.Last).map(r => ({ title: r.Title, first: r.First, middle: r.Middle, last: r.Last, name: ['Title', 'First', 'Middle', 'Last'].map(k => r[k]).filter(Boolean).join(' ') })); if (uae) q.company = uae.id; closeModal(); await UI.toBooking(); },
};

/* change hooks: return true when the page must be redrawn */
export function costHook(q, path) {
  let m = path.match(/^route\.(\d+)\.(from|to|trip|kind|via\.\d+)$/);
  if (m) { const i0 = +m[1], r0 = q.route[i0]; const oldNight = r0._night; const kd = dayKind(r0, i0); if (kd !== 'move') { r0.to = r0.from; r0.via = []; } if (kd !== 'trip') r0.trip = ''; r0.kind = kd;
    const ctry = (q.destinations || [])[0]; if (!isBali(q) && kd === 'move' && (r0.via || []).filter(Boolean).length) { const pts = [r0.from, ...r0.via.filter(Boolean), r0.to]; let t = 0, ok = true; for (let j = 1; j < pts.length; j++) { const d = kmOf(pts[j - 1], pts[j], ctry); if (d === '') ok = false; else t += num(d); } if (ok) { r0.km = t; } }
    else { const k0 = kmOf(r0.from, r0.to, ctry); r0.km = k0 === '' ? (r0.from === r0.to ? 0 : r0.km) : k0; if (r0.trip) { const t = kmOf(r0.from, r0.trip, ctry); if (t !== '') r0.km = num(r0.km) + 2 * num(t); } }
    let night = r0.to || r0.from, prevFrom = r0.from; r0._night = night;
    for (let j = i0 + 1; j < q.route.length; j++) { const nx = q.route[j], kj = dayKind(nx, j), old = nx.from; if (!(!nx.from || nx.from === oldNight || /airport/i.test(nx.from) || nx.from === prevFrom)) break; if (nx.from === night) break; nx.from = night; const kk = kj === 'move' ? kmOf(nx.from, nx.to, ctry) : 0; if (kj === 'trip' && nx.trip) { const t = kmOf(nx.from, nx.trip, ctry); nx.km = t === '' ? nx.km : 2 * num(t); } else if (kk !== '') nx.km = kk; else if (kj === 'local') nx.km = 0; if (kj !== 'move') { nx.to = night; nx._night = night; } else break; prevFrom = old; }
    if (isBali(q)) { r0.svc = ''; r0.svcManual = false; r0.svcNone = false; } return true; }
  if (false) { const r = q.route[+m[1]]; if (isBali(q)) { r.svc = ''; r.svcManual = false; r.svcNone = false; } const k = kmOf(r.from, r.to, (q.destinations || [])[0]); r.km = k === '' ? (r.from === r.to ? 0 : r.km) : k; if (r.trip) { const t = kmOf(r.to || r.from, r.trip, (q.destinations || [])[0]); if (t !== '') r.km = num(r.km) + 2 * num(t); } if (m[2] === 'to') { const nx = q.route[+m[1] + 1]; if (nx && !nx.from) nx.from = r.to; } return true; }
  if (/^hotels\.\d+\.scope$/.test(path)) return true;
  if (/^hotels\.\d+\.supps\./.test(path)) return true;
  if (path === 'veh.type' && isBali(q)) { (q.route || []).forEach(r => { if (!r.svcManual) r.svc = ''; }); return true; }
  m = path.match(/^route\.(\d+)\.svc$/); if (m) { const r = q.route[+m[1]]; r.svcEst = ''; r.svcManual = true; r.svcNone = !r.svc; return true; }
  m = path.match(/^route\.(\d+)\.(cars|svcPrice)$/); if (m) return true;
  if (path === 'veh.type') { const v = VEH().find(x => x.name === q.veh.type); if (v) { q.veh.perKm = v.perKm; q.veh.cur = 'USD'; } return true; }
  if (path === 'veh.guide') { q.veh.guide = !!q.veh.guide; if (q.veh.guide && !num(q.veh.guideDay)) { const g = guideRate(q); q.veh.guideDay = g.day; q.veh.guideCur = g.cur; if (!num(q.veh.guideRoom) && g.room) q.veh.guideRoom = g.room; } return true; }
  if (/^veh\.(guide(Day|Days|Room|Nights|Cur|Lang)|chLang)$/.test(path)) return true;
  m = path.match(/^hotels\.(\d+)\.(supplierId|catSel|meal|checkIn)$/); if (m) { autoRate(q, +m[1]); return true; }
  m = path.match(/^hotels\.(\d+)\.more\.(\d+)\.(cat|occ)$/); if (m) { const h = q.hotels[+m[1]], x = h?.more?.[+m[2]]; if (x) { const r = moreRate(h, x.cat, x.occ || 'DBL'); if (r) { x.rate = r.rate; x.note = r.note; } else x.note = x.cat ? 'No contract rate for this room type – type the rate.' : ''; } return true; }
  if (/^hotels\.\d+\.more\.\d+\.(n|rate)$/.test(path)) return true;
  // changing single / triple rooms by hand moves the remaining adults into doubles, so a single is not counted twice
  m = path.match(/^hotels\.(\d+)\.rooms\.(SGL|TPL)\.n$/); if (m) { const h = q.hotels[+m[1]]; if (h?.rooms) { const A = Math.max(1, num(q.adults) || 1); const left = A - num(h.rooms.SGL?.n) - 3 * num(h.rooms.TPL?.n); h.rooms.DBL = h.rooms.DBL || {}; h.rooms.DBL.n = left > 0 ? Math.ceil(left / 2) : ''; } return true; }
  m = path.match(/^hotels\.(\d+)\.rooms\.\w+\.n$/); if (m) return true;
  if (/^misc\.\d+\.(item|per|currency)$/.test(path)) { const i = +path.split('.')[1]; const it = q.misc[i]; const pr = (cfg().miscPrices || {})[it.item]; if (path.endsWith('item') && pr != null && !num(it.price)) it.price = pr; return true; }
  if (/^(arrival|departure|adults|children)$/.test(path)) return false;
  if (/\.(fee|cur)$/.test(path) || /^(markupMethod|currency|roundUp|markup|discountPct)$/.test(path)) return true;
  return false;
}
/* the agent picker (datalist) */
const TTL = ['Mr.', 'Mrs.', 'Ms.', 'Miss', 'Dr.', 'Master'];
function guestRow(p, lead) { return `<div class="bkguest namerow" style="margin-top:6px"><select data-g="Title" aria-label="Title"><option value="">Title</option>${TTL.map(t => `<option ${t === p.Title ? 'selected' : ''}>${t}</option>`).join('')}</select><input data-g="First" placeholder="First name" value="${esc(p.First || '')}"><input data-g="Middle" placeholder="Middle (optional)" value="${esc(p.Middle || '')}"><span style="display:flex;gap:6px"><input data-g="Last" placeholder="Last name" value="${esc(p.Last || '')}" style="flex:1">${lead ? '' : '<button type="button" class="icon d" data-act="bkGuestDel" aria-label="Remove">✕</button>'}</span></div>`; }
function bookNames(q) { const hasLead = !!(q.lead || ['Title', 'First', 'Middle', 'Last'].some(k => q['lead' + k])); const src = hasLead ? 'lead' : 'client'; const d = splitName(hasLead ? q.lead : q.clientName); const v = k => q[src + k] !== undefined && q[src + k] !== '' ? q[src + k] : d[k];
  return `<div style="margin-top:14px"><b style="font-size:12.5px">Lead guest</b> <span class="note">(optional, can be added later)</span>${guestRow({ Title: v('Title'), First: v('First'), Middle: v('Middle'), Last: v('Last') }, true)}<div id="bkGuests">${(q.guests || []).map(x => guestRow({ Title: x.title, First: x.first, Middle: x.middle, Last: x.last })).join('')}</div><button type="button" class="btn s" data-act="bkGuestAdd" style="margin-top:8px">+ Add guest name</button></div>`; }
export function pickAgentFromText(q, txt) {
  if (/^\s*direct( client)?\s*$/i.test(txt)) { q.direct = true; q.agent = ''; return true; }
  const a = S.agents.find(x => `${x.name}${x.code ? ' · ' + x.code : ''}` === txt) || S.agents.find(x => (x.name || '').toLowerCase() === String(txt).toLowerCase());
  if (!a) return false; q.direct = false; q.agent = a.id; if (a.currency) q.currency = a.currency; return true;
}
export function newCostingDefaults(q) {
  const cos = cfg().companies || []; const uae = cos.find(c => /uae|llc/i.test((c.country || '') + ' ' + c.name)); if (uae) q.company = uae.id;
  q.route = q.route || []; q.veh = q.veh || {}; q.destinations = q.destinations?.length ? q.destinations : [];
  q.inclusions = SL_INC; q.exclusions = SL_EXC; q.terms = SL_TERMS; q.markupMethod = 'percent';
}

/* ---------- remember new excursions, activities and extras ----------
   Anything typed by hand in a quotation (an excursion on a day, an activity line, a miscellaneous extra with its price)
   is saved to the rate sheet the first time, so next time it is in the list with its price. */
const words500 = v => String(v || '').trim().split(/\s+/).filter(Boolean).slice(0, 500).join(' ');
/* live word count on long text boxes */
document.addEventListener('input', e => { const t = e.target; if (!t?.dataset?.words) return; const max = +t.dataset.words; let w = t.value.trim().split(/\s+/).filter(Boolean); if (w.length > max) { t.value = w.slice(0, max).join(' '); w = w.slice(0, max); } const c = document.querySelector(`[data-wc="${t.id}"]`); if (c) c.textContent = `${w.length} / ${max} words`; });
const lcs = x => String(x || '').trim().toLowerCase();
/* is this typed name already saved (rate sheet, hotel list or places)? */
export function knownSvc(name, type) { const k = lcs(name); if (!k) return false;
  if (type === 'Hotel') return (S.suppliers || []).some(s => lcs(s.name) === k);
  return (S.rates || []).some(r => lcs(r.service) === k || lcs(String(r.service || '').replace(/^.+? – /, '')) === k); }
/* a typed field with a "+ Save" button next to it; the button hides while the field is empty */
export const plusWrap = (input, path, type, name, area = '', sid = '') => `<span class="svcwrap">${input}${knownSvc(name, type) ? '' : `<button type="button" class="btn s svcplus" data-act="svcNew" data-id="${path}" data-t="${type}" data-k="${esc(area)}" data-sid="${esc(sid)}" title="Save to the rate sheet with all its details">+ Save</button>`}</span>`;
const LEARN_TYPES = ['Activity', 'Entrance', 'Tour', 'Excursion', 'Misc', 'Transfer', 'Guide'];
const lkey = (name, dest) => String(name || '').trim().toLowerCase() + '|' + (dest || '');
export function knownAct(name, dest) { const k = String(name || '').trim().toLowerCase(); if (!k) return null; return (S.rates || []).filter(r => LEARN_TYPES.includes(r.type) && String(r.service || '').trim().toLowerCase() === k).sort((a, b) => ((b.destination === dest) - (a.destination === dest)) || String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))[0] || null; }
export async function learnRates(q) {
  if (!q) return 0; const dest = isBali(q) ? 'Bali' : ((q.destinations || [])[0] || 'Sri Lanka');
  const known = new Set((S.rates || []).filter(r => LEARN_TYPES.includes(r.type)).map(r => lkey(r.service, r.destination)));
  const now = new Date().toISOString(), src = 'Saved from quotation' + (q.no ? ' ' + q.no : ''), out = [];
  const push = (type, service, price, cur, unit, city) => { service = String(service || '').trim(); if (!service || !(num(price) > 0)) return; const k = lkey(service, dest); if (known.has(k)) return; known.add(k);
    out.push({ type, destination: dest, city: city || '', supplier: type === 'Misc' ? 'Miscellaneous' : 'Excursions & activities', service, cost: num(price), currency: cur || 'USD', unit, source: src, createdAt: now, updatedAt: now, createdBy: S.user?.uid || '' }); };
  (q.route || []).forEach(r => (r.acts || []).forEach(a => push('Activity', a.name, a.price, a.cur || 'LKR', 'Per person', r.to || r.from)));
  (q.activities || []).forEach(a => push('Activity', a.name, a.price, a.currency, a.per === 'group' ? 'Per group' : 'Per person', ''));
  (q.misc || []).forEach(m => push('Misc', m.desc && m.item && m.item !== 'Other' ? `${m.item} – ${m.desc}` : (m.desc || (m.item !== 'Other' ? m.item : '')), m.price, m.currency, m.per === 'group' ? 'Per group' : 'Per person', ''));
  let n = 0; for (const r of out) { try { const ref = doc(collection(db, 'rates')); await setDoc(ref, r); S.rates.push({ ...r, id: ref.id }); n++; } catch (e) { break; } }
  if (n) toast(`${n} new item${n > 1 ? 's' : ''} saved to the rate sheet for next time`);
  return n;
}
/* picking a saved excursion or activity fills its price and currency */
document.addEventListener('change', e => {
  { const el = e.target; if (el?.matches?.('select[data-path^="route."]') && el.value === '_new') { const path = el.dataset.path; const [, i, side] = path.split('.'); const q = UI.edit?.rec; const r = q?.route?.[+i];
    setTimeout(() => { if (r) r[side] = ''; el.value = ''; COST_A.placeNew(path, { dataset: { k: side === 'to' ? r?.from : r?.to } }); }, 0); return; } }
  const el = e.target; if (!el?.matches?.('input[list="actDL"], input[list="actDL2"], input[list="miscDL"], input[data-ta-list="actDL"], input[data-ta-list="actDL2"], input[data-ta-list="miscDL"]')) return;
  setTimeout(() => { const q = UI.edit?.rec; if (!q) return; const misc = el.matches('[list="miscDL"], [data-ta-list="miscDL"]'); const r = misc ? (S.rates || []).find(x => x.type === 'Misc' && String(x.service || '').replace(/^.+? – /, '').toLowerCase() === el.value.trim().toLowerCase()) : knownAct(el.value, isBali(q) ? 'Bali' : (q.destinations || [])[0]); if (!r) return;
    const path = (el.dataset.path || '').split('.'); let o = q; for (let i = 0; i < path.length - 1; i++) o = o?.[path[i]]; if (!o) return;
    const saarc = isSaarc(q.nationality);
    if (!misc) { o.priceStd = num(r.cost); o.priceSaarc = num(r.costSaarc) || ''; o.priceChild = num(r.costChild) || ''; } if (!(num(o.price) > 0)) { o.price = saarc && num(r.costSaarc) ? num(r.costSaarc) : r.cost; if ('cur' in o || path[0] === 'route') o.cur = r.currency; else o.currency = r.currency; if (r.unit && 'per' in o) o.per = /group/i.test(r.unit) ? 'group' : 'person'; UI.redraw?.(); } }, 0);
});
globalThis.__daysFromRoute = daysFromRoute;
