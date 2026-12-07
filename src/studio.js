import { publicPay } from './company.js';
// Staff side of the agent portal: Sri Lanka builder settings, offer audiences, sign-ups, visa requests,
// agent quotations follow-up, contacts and email campaigns, public register/unsubscribe pages.
import { pwMail, regAck } from './setpw.js';
import { db, auth, doc, collection, setDoc, updateDoc, getDoc, deleteDoc, createLogin, sendPasswordResetEmail, getDocs, query, orderBy, limit, sysSend } from './fb.js';
import { inCo, S, UI, $, esc, num, fmt, today, cfg, toast, openModal, closeModal, save, table, field, inp, sel, area, tagFor, isAdmin, confirmBtn, userName, CURS } from './core.js';
import { V, EDIT } from './staff.js';
import { redraw, gmailSend, tiers, setKitParser } from './more.js';

const go = h => `href="#/${h}"`;
const lines = t => String(t || '').split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#'));
const cells = l => l.split('|').map(x => x.trim());

/* ---------- Sri Lanka builder settings (staff only, published per profit group) ---------- */
// Sample data so the builder works from day one. Distances and rates are approximate: replace with your own.
export const SL_SAMPLE = {
  currency: 'USD', startArea: 'Airport', endArea: 'Airport', minKm: 100, warnKm: 180, guideMin: 10, guideDay: 60, guideRoom: 30, driverRoom: 15, markupPP: 30, guideLangs: 'English, Arabic, German, French, Russian',
  areasText: `# Area | route order | can swap with (comma) | min km per extra night | included free items (;) | arrival-day text
Airport | 0 | | 0 | |
Negombo | 1 | Colombo | 100 | | Arrive at the airport and transfer to Negombo for a relaxed first evening by the lagoon.
Colombo | 2 | Negombo | 100 | Colombo city drive; Shopping visit | Drive to Colombo for a city tour: Galle Face Green, the Fort and Pettah markets.
Dambulla | 10 | Sigiriya, Habarana, Kandy | 100 | | Drive to the Cultural Triangle. Visit the Dambulla Cave Temple.
Sigiriya | 11 | Dambulla, Habarana | 100 | | Climb Sigiriya Rock Fortress and enjoy the village countryside.
Habarana | 12 | Dambulla, Sigiriya | 100 | | Stay in Habarana, the base for jeep safaris in Minneriya and Kaudulla.
Trincomalee | 13 | Pasikudah | 100 | | Drive to the east coast beaches of Trincomalee.
Pasikudah | 14 | Trincomalee | 100 | | Drive to the calm shallow bay of Pasikudah.
Kandy | 20 | Nuwara Eliya, Hatton, Ella | 100 | Temple of the Tooth (outside visit); Gem museum | Drive to Kandy, the hill capital. Evening at the Kandy lake.
Hatton | 30 | Nuwara Eliya, Ella | 100 | | Tea country around Hatton and Adam's Peak.
Nuwara Eliya | 31 | Ella, Hatton | 100 | Tea factory visit | Drive through the tea plantations to Nuwara Eliya, little England.
Ella | 32 | Nuwara Eliya | 100 | Nine Arch Bridge | Scenic drive or train to Ella. Visit the Nine Arch Bridge.
Yala | 40 | Ella | 100 | | Drive south to Yala for an afternoon jeep safari.
Mirissa | 50 | Galle, Bentota | 100 | | Drive to the south coast and relax at Mirissa beach.
Galle | 51 | Mirissa, Bentota | 100 | Galle Fort walk | Explore the Dutch Galle Fort.
Bentota | 52 | Galle, Mirissa | 100 | Turtle hatchery | Relax on the west coast beach of Bentota.
Anuradhapura | 9 | Dambulla, Habarana | 100 | | Drive to the sacred ancient city of Anuradhapura.
Polonnaruwa | 13 | Habarana, Sigiriya | 100 | | Explore the ruins of the medieval capital Polonnaruwa.
Ratnapura | 35 | | 100 | | Drive to Ratnapura, the city of gems.
Hikkaduwa | 53 | Galle, Bentota | 100 | | Relax at Hikkaduwa beach, famous for corals and turtles.
Ahungalla | 54 | Bentota, Hikkaduwa | 100 | | Relax on the quiet beaches of Ahungalla.
Kalutara | 55 | Bentota | 100 | | Relax by the beach at Kalutara.`,
  kmText: `# From | To | km | road (E expressway, L lowland, H hill: leave empty for automatic)
# from the Explore Vacations distance chart
Ahungalla | Airport | 115
Ahungalla | Anuradhapura | 286
Ahungalla | Bentota | 14
Ahungalla | Colombo | 78
Ahungalla | Dambulla | 229
Ahungalla | Galle | 37
Ahungalla | Hikkaduwa | 21
Ahungalla | Habarana | 250
Ahungalla | Kandy | 194
Ahungalla | Kalutara | 35
Ahungalla | Negombo | 118
Ahungalla | Nuwara Eliya | 254
Ahungalla | Polonnaruwa | 293
Ahungalla | Ratnapura | 112
Ahungalla | Sigiriya | 243
Ahungalla | Trincomalee | 334
Ahungalla | Yala | 213
Airport | Anuradhapura | 179
Airport | Bentota | 101
Airport | Colombo | 40
Airport | Dambulla | 136
Airport | Galle | 152
Airport | Hikkaduwa | 136
Airport | Habarana | 160
Airport | Kandy | 112
Airport | Kalutara | 80
Airport | Negombo | 10
Airport | Nuwara Eliya | 186
Airport | Polonnaruwa | 192
Airport | Ratnapura | 138
Airport | Sigiriya | 152
Airport | Trincomalee | 240
Airport | Yala | 328
Anuradhapura | Bentota | 272
Anuradhapura | Colombo | 208
Anuradhapura | Dambulla | 66
Anuradhapura | Galle | 320
Anuradhapura | Hikkaduwa | 307
Anuradhapura | Habarana | 58
Anuradhapura | Kandy | 138
Anuradhapura | Kalutara | 248
Anuradhapura | Negombo | 168
Anuradhapura | Nuwara Eliya | 214
Anuradhapura | Polonnaruwa | 101
Anuradhapura | Ratnapura | 238
Anuradhapura | Sigiriya | 80
Anuradhapura | Trincomalee | 106
Anuradhapura | Yala | 499
Bentota | Colombo | 64
Bentota | Dambulla | 214
Bentota | Galle | 51
Bentota | Hikkaduwa | 35
Bentota | Habarana | 235
Bentota | Kandy | 179
Bentota | Kalutara | 21
Bentota | Negombo | 104
Bentota | Nuwara Eliya | 240
Bentota | Polonnaruwa | 278
Bentota | Ratnapura | 98
Bentota | Sigiriya | 229
Bentota | Trincomalee | 320
Bentota | Yala | 227
Colombo | Dambulla | 150
Colombo | Galle | 115
Colombo | Hikkaduwa | 99
Colombo | Habarana | 171
Colombo | Kandy | 115
Colombo | Kalutara | 43
Colombo | Negombo | 40
Colombo | Nuwara Eliya | 189
Colombo | Polonnaruwa | 214
Colombo | Ratnapura | 101
Colombo | Sigiriya | 165
Colombo | Trincomalee | 256
Colombo | Yala | 291
Dambulla | Galle | 262
Dambulla | Hikkaduwa | 250
Dambulla | Habarana | 29
Dambulla | Kandy | 72
Dambulla | Kalutara | 190
Dambulla | Negombo | 136
Dambulla | Nuwara Eliya | 149
Dambulla | Polonnaruwa | 67
Dambulla | Ratnapura | 173
Dambulla | Sigiriya | 16
Dambulla | Trincomalee | 109
Dambulla | Yala | 363
Galle | Hikkaduwa | 16
Galle | Habarana | 283
Galle | Kandy | 230
Galle | Kalutara | 72
Galle | Negombo | 155
Galle | Nuwara Eliya | 288
Galle | Polonnaruwa | 330
Galle | Ratnapura | 149
Galle | Sigiriya | 280
Galle | Trincomalee | 371
Galle | Yala | 176
Hikkaduwa | Habarana | 270
Hikkaduwa | Kandy | 214
Hikkaduwa | Kalutara | 56
Hikkaduwa | Negombo | 136
Hikkaduwa | Nuwara Eliya | 304
Hikkaduwa | Polonnaruwa | 314
Hikkaduwa | Ratnapura | 165
Hikkaduwa | Sigiriya | 264
Hikkaduwa | Trincomalee | 355
Hikkaduwa | Yala | 192
Habarana | Kandy | 101
Habarana | Kalutara | 214
Habarana | Negombo | 152
Habarana | Nuwara Eliya | 178
Habarana | Polonnaruwa | 42
Habarana | Ratnapura | 181
Habarana | Sigiriya | 24
Habarana | Trincomalee | 90
Habarana | Yala | 421
Kandy | Kalutara | 158
Kandy | Negombo | 104
Kandy | Nuwara Eliya | 77
Kandy | Polonnaruwa | 139
Kandy | Ratnapura | 141
Kandy | Sigiriya | 90
Kandy | Trincomalee | 181
Kandy | Yala | 291
Kalutara | Negombo | 83
Kalutara | Nuwara Eliya | 190
Kalutara | Polonnaruwa | 258
Kalutara | Ratnapura | 77
Kalutara | Sigiriya | 208
Kalutara | Trincomalee | 299
Kalutara | Yala | 248
Negombo | Nuwara Eliya | 181
Negombo | Polonnaruwa | 210
Negombo | Ratnapura | 141
Negombo | Sigiriya | 152
Negombo | Trincomalee | 246
Negombo | Yala | 331
Nuwara Eliya | Polonnaruwa | 216
Nuwara Eliya | Ratnapura | 147
Nuwara Eliya | Sigiriya | 166
Nuwara Eliya | Trincomalee | 258
Nuwara Eliya | Yala | 192
Polonnaruwa | Ratnapura | 240
Polonnaruwa | Sigiriya | 67
Polonnaruwa | Trincomalee | 128
Polonnaruwa | Yala | 376
Ratnapura | Sigiriya | 181
Ratnapura | Trincomalee | 282
Ratnapura | Yala | 182
Sigiriya | Trincomalee | 109
Sigiriya | Yala | 445
Trincomalee | Yala | 477
# places not on the chart: approximate, please check
Mirissa | Galle | 35
Mirissa | Hikkaduwa | 50
Mirissa | Ahungalla | 70
Mirissa | Bentota | 90
Mirissa | Kalutara | 115
Mirissa | Colombo | 150
Mirissa | Airport | 175
Mirissa | Negombo | 180
Mirissa | Yala | 115
Mirissa | Ella | 170
Mirissa | Nuwara Eliya | 200
Mirissa | Ratnapura | 160
Mirissa | Kandy | 245
Ella | Kandy | 140
Ella | Nuwara Eliya | 55
Ella | Yala | 100
Ella | Hatton | 100
Ella | Ratnapura | 140
Ella | Colombo | 210
Ella | Airport | 230
Ella | Bentota | 210
Ella | Galle | 190
Ella | Dambulla | 210
Ella | Sigiriya | 225
Ella | Kithulgala | 160
Hatton | Kandy | 80
Hatton | Nuwara Eliya | 45
Hatton | Colombo | 140
Hatton | Airport | 145
Hatton | Ratnapura | 95
Hatton | Kithulgala | 40
Pasikudah | Habarana | 110
Pasikudah | Trincomalee | 115
Pasikudah | Polonnaruwa | 75
Pasikudah | Dambulla | 130
Pasikudah | Sigiriya | 120
Pasikudah | Kandy | 190
Pasikudah | Airport | 280
Pinnawala | Airport | 75
Pinnawala | Negombo | 70
Pinnawala | Colombo | 90
Pinnawala | Kandy | 40
Pinnawala | Dambulla | 110
Pinnawala | Sigiriya | 125
Pinnawala | Habarana | 135
Pinnawala | Bentota | 150
Matale | Kandy | 26
Matale | Dambulla | 46
Matale | Sigiriya | 60
Matale | Habarana | 70
Matale | Polonnaruwa | 115
Matale | Trincomalee | 155
Matale | Airport | 120
Kithulgala | Colombo | 85
Kithulgala | Airport | 95
Kithulgala | Negombo | 100
Kithulgala | Nuwara Eliya | 90
Kithulgala | Kandy | 85
Kithulgala | Ratnapura | 70
Kithulgala | Bentota | 130`,
  speedE: 70, speedL: 50, speedH: 30,
  stopsText: `# From | To | stop on the way | extra km | minutes | entrance per person | what guests do
Airport | Kandy | Pinnawala Elephant Orphanage | 10 | 90 | 0 | Watch the elephants bathe in the river at Pinnawala.
Colombo | Kandy | Pinnawala Elephant Orphanage | 10 | 90 | 0 | Watch the elephants bathe in the river at Pinnawala.
Negombo | Kandy | Pinnawala Elephant Orphanage | 10 | 90 | 0 | Watch the elephants bathe in the river at Pinnawala.
Airport | Dambulla | Pinnawala Elephant Orphanage | 25 | 90 | 0 | Visit the elephants at Pinnawala on the way north.
Airport | Sigiriya | Pinnawala Elephant Orphanage | 25 | 90 | 0 | Visit the elephants at Pinnawala on the way north.
Colombo | Dambulla | Pinnawala Elephant Orphanage | 25 | 90 | 0 | Visit the elephants at Pinnawala on the way north.
Colombo | Sigiriya | Pinnawala Elephant Orphanage | 25 | 90 | 0 | Visit the elephants at Pinnawala on the way north.
Negombo | Dambulla | Pinnawala Elephant Orphanage | 25 | 90 | 0 | Visit the elephants at Pinnawala on the way north.
Negombo | Sigiriya | Pinnawala Elephant Orphanage | 25 | 90 | 0 | Visit the elephants at Pinnawala on the way north.
Kandy | Dambulla | Matale | 0 | 45 | 0 | Stop at a Matale spice garden and the Aluvihare rock temple.
Kandy | Sigiriya | Matale | 0 | 45 | 0 | Stop at a Matale spice garden and the Aluvihare rock temple.
Kandy | Habarana | Matale | 0 | 45 | 0 | Stop at a Matale spice garden and the Aluvihare rock temple.
Colombo | Nuwara Eliya | Kithulgala | 0 | 60 | 0 | Break at Kithulgala by the Kelani river: white-water rafting country.
Airport | Nuwara Eliya | Kithulgala | 0 | 60 | 0 | Break at Kithulgala by the Kelani river: white-water rafting country.
Colombo | Hatton | Kithulgala | 0 | 60 | 0 | Break at Kithulgala by the Kelani river.
Airport | Hatton | Kithulgala | 0 | 60 | 0 | Break at Kithulgala by the Kelani river.
Bentota | Nuwara Eliya | Kithulgala | 0 | 60 | 0 | Break at Kithulgala by the Kelani river.
Yala | Galle | Mirissa | 0 | 60 | 0 | Lunch stop at Mirissa beach on the way west.
Yala | Bentota | Mirissa | 0 | 60 | 0 | Lunch stop at Mirissa beach on the way west.
Yala | Colombo | Mirissa | 0 | 60 | 0 | Lunch stop at Mirissa beach on the way west.
Yala | Hikkaduwa | Mirissa | 0 | 60 | 0 | Lunch stop at Mirissa beach on the way west.
Yala | Ahungalla | Mirissa | 0 | 60 | 0 | Lunch stop at Mirissa beach on the way west.`,
  chargesText: `# Charge | how charged: expressway leg, per leg, per day, per tour or per person | amount | note
Highway tolls | expressway leg | 0 | each drive on the Southern or Katunayake expressway
Parking fees | per day | 0 |
Chauffeur meals and sundries | per day | 0 |`,
  vehiclesText: `# Vehicle | up to guests | rate per km
Car | 2 | 0.40
KDH van | 9 | 0.50
Minibus | 19 | 0.70
33-seater coach | 33 | 1.00`,
  routesText: `# Title | style | stops (Area:nights, comma) | short summary
Colombo & Beach 3N | Short break | Colombo:1, Bentota:2 | A quick taste of the city and the west coast.
Hills & Beach 5N | Hills & Beach | Kandy:2, Nuwara Eliya:1, Bentota:2 | Hill capital, tea country and beach.
Culture & Beach 6N | Culture | Dambulla:2, Kandy:2, Bentota:2 | Rock fortress, temples and beach time.
Classic Sri Lanka 7N | Classic | Dambulla:2, Kandy:2, Nuwara Eliya:1, Bentota:2 | The best of the island in one week.
Adventure 7N | Adventure | Sigiriya:2, Kandy:1, Ella:2, Yala:1, Mirissa:1 | Climb, hike, safari and whales.
Grand Tour 10N | Classic | Sigiriya:2, Kandy:2, Nuwara Eliya:1, Ella:1, Yala:1, Galle:1, Bentota:2 | The whole island, coast to hills.`,
};
export function parseKit(t) {
  const k = { ...t };
  k.areas = lines(t.areasText).map(l => { const [name, order, swaps, minKm, freeItems, dayText, flex] = cells(l); return { name, order: order === '' ? '' : num(order), swaps: swaps || '', minKm: num(minKm) || '', freeItems: freeItems || '', dayText: dayText || '', flex: /^(yes|y|1|true)$/i.test(flex || '') }; }).filter(a => a.name);
  k.km = {}; k.road = {}; lines(t.kmText).forEach(l => { const [a, b, km, road] = cells(l); if (a && b && num(km)) { const key = [a, b].sort().join('|'); k.km[key] = num(km); if (/^[ELH]$/i.test(road || '')) k.road[key] = road.toUpperCase(); } });
  k.wayStops = lines(t.stopsText).map(l => { const [from, to, stop, extraKm, minutes, fee, text] = cells(l); return { key: [from, to].sort().join('|'), stop, extraKm: num(extraKm), minutes: num(minutes), fee: num(fee), text: text || '' }; }).filter(x => x.stop);
  k.charges = lines(t.chargesText).map(l => { const c = cells(l); const hasCur = /^[A-Z]{3}$/.test((c[3] || '').trim()); return { name: c[0], how: (c[1] || '').toLowerCase(), amount: num(c[2]), cur: hasCur ? c[3].trim() : '', note: (hasCur ? c[4] : c[3]) || '' }; }).filter(x => x.name);
  // tours and excursions per area: what's included, charged per person or per group, net and selling price
  k.tours = lines(t.toursText).map((l, i) => { const [area, title, incl, how, net, sell, cur, photo, saarc] = cells(l); return { id: 't' + (i + 1), area: area || '', title: title || '', incl: incl || '', perGroup: /group|vehicle|car|tour/i.test(how || ''), net: num(net), sell: num(sell), saarc: num(saarc), cur: /^[A-Z]{3}$/.test(cur || '') ? cur : '', photo: photo || '' }; }).filter(x => x.title && x.area);
  // our profit per person by the package price per person: "up to | add per person", the last line covers everything above
  k.tiers = lines(t.tiersText ?? '500 | 30\nabove | 50').map(l => { const [upTo, add] = cells(l); return { upTo: /above|over|more|^$/i.test(upTo || '') ? Infinity : num(upTo), add: num(add) }; }).filter(x => x.add || x.upTo).sort((a, b) => a.upTo - b.upTo);
  k.speedE = num(t.speedE) || 70; k.speedL = num(t.speedL) || 50; k.speedH = num(t.speedH) || 30;
  k.vehicles = lines(t.vehiclesText).map(l => { const [name, max, perKm] = cells(l); return { name, max: num(max), perKm: num(perKm) }; }).filter(v => v.name).sort((a, b) => a.max - b.max);
  k.routes = lines(t.routesText).map((l, i) => { const [title, style, stops, summary, photo] = cells(l); return { id: 'r' + (i + 1), title, style: style || '', summary: summary || '', photo: photo || '', stops: String(stops || '').split(',').map(x => x.trim()).filter(Boolean).map(x => { const [a, n] = x.split(':'); return { area: a.trim(), nights: Math.max(1, num(n) || 1) }; }) }; }).filter(r => r.title && r.stops.length);
  delete k.areasText; delete k.kmText; delete k.vehiclesText; delete k.routesText; delete k.stopsText; delete k.chargesText; delete k.toursText; delete k.tiersText;
  return k;
}
setKitParser(parseKit); window.LC_parseKit = parseKit; window.LC_SLSAMPLE = SL_SAMPLE;
export const KIT_COUNTRIES = ['Sri Lanka', 'Indonesia', 'Maldives', 'Thailand', 'Malaysia', 'UAE'];
export const kitDocId = c => !c || c === 'Sri Lanka' ? 'srilanka' : 'kit_' + c.toLowerCase().replace(/[^a-z]+/g, '');
const blankKit = c => ({ currency: 'USD', startArea: 'Airport', endArea: 'Airport', minKm: 100, warnKm: 180, guideMin: 10, markupPP: 30, guideLangs: 'English, Arabic', areasText: '# Area | route order | can swap with (comma) | min km per extra night | included free items (;) | arrival-day text\nAirport | 0 | | 0 | |\n', kmText: '# From | To | km\n', vehiclesText: '# Vehicle | up to guests | rate per km\nCar | 3 | 0\nVan | 9 | 0\nCoach | 40 | 0\n', stopsText: '', chargesText: '', toursText: '', routesText: '', tiersText: '500 | 30\nabove | 50', sample: true, country: c });
export async function loadKit(c) { c = c || UI.kitCountry || 'Sri Lanka'; try { const s = await getDoc(doc(db, 'settings', kitDocId(c))); UI.kit = s.exists() ? { ...s.data(), country: c } : (c === 'Sri Lanka' ? { ...SL_SAMPLE, sample: true, country: c } : blankKit(c)); } catch (e) { UI.kit = c === 'Sri Lanka' ? { ...SL_SAMPLE, sample: true, country: c } : blankKit(c); } UI.kitFor = c; return UI.kit; }
// Sri Lanka distances: the chart as a table, with road type, drive time and stops on the way
V.sldist = { title: 'Sri Lanka distances', render() {
  if (!UI.kit) { loadKit().then(() => redraw()); return '<div class="empty">Loading…</div>'; }
  const k = parseKit(UI.kit); const places = [...new Set(Object.keys(k.km).flatMap(x => x.split('|')))].sort();
  const from = UI.slFrom && places.includes(UI.slFrom) ? UI.slFrom : 'Airport';
  const km = (a, b) => a === b ? 0 : num(k.km[[a, b].sort().join('|')]);
  const road = (a, b) => (k.road || {})[[a, b].sort().join('|')] || (/nuwara eliya|ella|hatton|kithulgala/i.test(a + ' ' + b) ? 'H' : /^(airport|negombo|colombo|kalutara|bentota|ahungalla|hikkaduwa|galle|mirissa|yala)$/i.test(a) && /^(airport|negombo|colombo|kalutara|bentota|ahungalla|hikkaduwa|galle|mirissa|yala)$/i.test(b) ? 'E' : 'L');
  const sp = { E: num(k.speedE) || 70, L: num(k.speedL) || 50, H: num(k.speedH) || 30 }, RN = { E: 'Expressway', L: 'Lowland', H: 'Hill country' };
  const hrs = h => { const m = Math.round(h * 60 / 15) * 15; return Math.floor(m / 60) + ' h ' + (m % 60 ? m % 60 + ' min' : ''); };
  const rows = places.filter(p => p !== from && km(from, p)).sort((a, b) => km(from, a) - km(from, b)).map(p => { const d = km(from, p), r = road(from, p), ws = (k.wayStops || []).filter(w => w.key === [from, p].sort().join('|')).map(w => w.stop).join(', ');
    return `<tr><td><b>${esc(p)}</b></td><td class="num">${d} km</td><td>${RN[r]}</td><td class="num">${hrs(d / sp[r])}</td><td class="note">${esc(ws)}</td></tr>`; });
  const main = ['Airport', 'Colombo', 'Negombo', 'Kandy', 'Dambulla', 'Sigiriya', 'Habarana', 'Polonnaruwa', 'Anuradhapura', 'Trincomalee', 'Nuwara Eliya', 'Ella', 'Bentota', 'Galle', 'Mirissa', 'Yala'].filter(p => places.includes(p));
  return `<div class="pagehead"><div><h1>Sri Lanka distances</h1><p class="lead">${Object.keys(k.km).length} distances · drive times by road type (expressway ${sp.E}, lowland ${sp.L}, hill country ${sp.H} km/h). Edit them in Sri Lanka builder.</p></div><a class="btn s" href="#/slkit">Edit distances</a></div>
  <div class="card"><div class="row"><label class="inl">From <select data-act-change="slFrom">${places.map(p => `<option ${p === from ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select></label></div>
  ${table(['To', 'Distance', 'Road', 'Drive time', 'Stop on the way'], rows, 'No distances from here yet.')}</div>
  <div class="card"><h2>Chart</h2><div class="scroll"><table class="tbl dchart"><tr><th></th>${main.map(p => `<th>${esc(p)}</th>`).join('')}</tr>${main.map(a => `<tr><th>${esc(a)}</th>${main.map(b => `<td class="num">${a === b ? '–' : km(a, b) || ''}</td>`).join('')}</tr>`).join('')}</table></div></div>`; } };
V.slkit = { title: 'Package builder', render() {
  if (!isAdmin()) return `<div class="pagehead"><div><h1>No access</h1><p class="lead">The package builder sets the automatic profit. Only the management can open it.</p></div></div>`;
  const kc = UI.kitCountry || 'Sri Lanka'; if (!UI.kit || UI.kitFor !== kc) { loadKit(kc).then(() => redraw()); return '<div class="empty">Loading…</div>'; }
  const t = UI.kit, k = parseKit(t);
  const f = (id, l, v, ty = 'number') => `<label>${l}<input id="${id}" type="${ty}" step="any" value="${esc(v ?? '')}"></label>`;
  const ta = (id, l, v, h = 220) => `<label>${l}<textarea id="${id}" style="min-height:${h}px;font:12px/1.5 ui-monospace,Menlo,monospace">${esc(v || '')}</textarea></label>`;
  const unknown = k.routes.flatMap(r => r.stops.map(s => s.area)).filter(a => !k.areas.find(x => x.name === a));
  return `<div class="segm" style="margin-bottom:10px;flex-wrap:wrap">${KIT_COUNTRIES.map(c => `<button class="${c === kc ? 'on' : ''}" data-act="kitCountry" data-id="${esc(c)}">${esc(c)}</button>`).join('')}</div><div class="pagehead"><div><h1>${esc(kc)} package builder</h1><p class="lead">Teach the system how ${esc(kc)} trips are built: areas and their route order, distances, vehicles, fixed costs and the activities in each area. Agents pick places and nights; the system puts them in this order, picks hotels and writes the itinerary. Paste lines straight from Excel: one per line, columns split by |. After saving, publish the portal prices so agents get the update.</p></div><button class="btn p" data-act="saveKit">Save</button></div>
  ${t.sample ? '<div class="warn">These are sample settings with approximate distances and placeholder rates. Replace them with your real figures, then save.</div>' : ''}
  ${unknown.length ? `<div class="errbox">Routes use areas that are not in the area list: ${esc([...new Set(unknown)].join(', '))}</div>` : ''}
  <div class="card"><h2>Rates and rules <span class="sub">in ${esc(t.currency || 'USD')} · net cost · each agent's own profit is added</span></h2><div class="grid">${f('k_cur', 'Currency', t.currency || 'USD', 'text')}${f('k_pp', 'Service fee per person', t.markupPP)}${f('k_gday', 'National guide per day', t.guideDay)}${f('k_groom', 'Guide room per night', t.guideRoom)}${f('k_droom', 'Driver room per night (hotels that do not give one)', t.driverRoom)}${f('k_gmin', 'Guide required from guests', t.guideMin || 10)}${f('k_min', 'Minimum km on a leisure day', t.minKm || 100)}${f('k_warn', 'Warn when a drive is over km', t.warnKm || 180)}${f('k_start', 'Start and end area', t.startArea || 'Airport', 'text')}${f('k_langs', 'Guide languages (comma)', t.guideLangs, 'text')}</div></div>
  <div class="card"><h2>Areas and route order <span class="sub">${k.areas.length} areas · top to bottom is the travel order</span></h2>
  <p class="note" style="margin-top:0">Agents tap the places they want in any order and choose any number of nights; the system always puts the places in this order. Move a place up or down with the arrows. Tick "Start or end" for places like Colombo that can be at the beginning or the end of a trip; the agent then chooses.</p>
  <table class="tbl kitareas"><tr><th style="width:70px">Order</th><th>Area</th><th style="width:110px">Start or end</th><th>Free visits (;)</th><th>Arrival-day text for the itinerary</th><th style="width:110px"></th></tr>
  ${[...k.areas].sort((x, y) => num(x.order) - num(y.order)).map((a, i, arr) => `<tr data-area><td><b>${i + 1}</b></td><td><input data-a="name" value="${esc(a.name)}"></td><td style="text-align:center"><input data-a="flex" type="checkbox" ${a.flex ? 'checked' : ''} style="width:auto"></td><td><input data-a="freeItems" value="${esc(a.freeItems || '')}"></td><td><input data-a="dayText" value="${esc(a.dayText || '')}"><input type="hidden" data-a="swaps" value="${esc(a.swaps || '')}"><input type="hidden" data-a="minKm" value="${esc(a.minKm || '')}"></td>
  <td class="num"><button class="icon" data-act="kitArea" data-id="${i}" data-k="up" ${i ? '' : 'disabled'} aria-label="Move up">↑</button><button class="icon" data-act="kitArea" data-id="${i}" data-k="down" ${i < arr.length - 1 ? '' : 'disabled'} aria-label="Move down">↓</button><button class="icon d" data-act="kitArea" data-id="${i}" data-k="del" aria-label="Remove">✕</button></td></tr>`).join('')}</table>
  <button class="btn s" data-act="kitArea" data-id="" data-k="add" style="margin-top:8px">+ Add area</button></div>
  <div class="g2"><div class="card"><h2>Driving distances <span class="sub">${Object.keys(k.km).length} pairs</span></h2>${ta('k_km', 'From | To | km', t.kmText, 300)}</div><div class="card"><h2>Vehicles by group size</h2>${ta('k_veh', 'Vehicle | up to guests | rate per km', t.vehiclesText, 140)}<p class="note">Agents get the first vehicle that fits their group.</p></div></div>
  <div class="card"><h2>Driving speeds <span class="sub">used for drive times</span></h2><div class="grid">${f('k_spE', 'Southern Expressway routes (Colombo – Galle – Mirissa – Yala), km/h', t.speedE || 70)}${f('k_spL', 'Lowland and Cultural Triangle roads, km/h', t.speedL || 50)}${f('k_spH', 'Hill country roads (Kandy – Nuwara Eliya – Ella), km/h', t.speedH || 30)}</div><p class="note">Each drive is timed by its road: hill when either end is in the hills (Nuwara Eliya, Ella, Hatton, Kithulgala), expressway when both ends are on the south or west coast, lowland otherwise. Put E, L or H in the 4th column of a distance line to set it yourself.</p></div>
  <div class="g2"><div class="card"><h2>Stops on the way <span class="sub">${k.wayStops.length} stops</span></h2>${ta('k_stops', 'From | To | stop on the way | extra km | minutes | entrance per person | what guests do', t.stopsText, 260)}<p class="note">The stop is added to that day of the itinerary, its extra km to the transport and its entrance fee (if any) to the price.</p></div>
  <div class="card"><h2>Fixed costs <span class="sub">chauffeur bata, garlands, airport, tickets, tolls, parking</span></h2>${ta('k_charges', 'Cost | how charged | amount | currency (optional) | note', t.chargesText, 200)}<p class="note">How charged: <b>per day</b>, <b>per night</b>, <b>per person</b>, <b>per booking</b>, <b>per leg</b> (each drive) or <b>expressway leg</b>. Currency is optional (e.g. LKR); without it the amount is in ${esc(t.currency || 'USD')}.<br>Examples: <code>Chauffeur bata | per day | 2500 | LKR</code> · <code>Welcome garlands | per person | 500 | LKR</code> · <code>Airport parking & tickets | per booking | 5000 | LKR</code></p></div></div>
  <div class="card"><h2>Tours and excursions <span class="sub">${k.tours.length} tours · agents tick them in the builder</span></h2>${ta('k_tours', 'Area | tour | what is included | per person or per group | net | selling | currency | photo link | SAARC selling', t.toursText, 220)}<p class="note">Selling is the price to agents before their profit group; leave it empty to use net plus the Activity markup. The last column is the selling price for guests from SAARC countries (India, Pakistan, Bangladesh, Nepal, Bhutan, Maldives, Afghanistan), who pay lower entrance fees; leave it empty when it is the same. Example: <code>Kandy | Kandy city tour | Temple of the Tooth, Upper Lake drive, gem museum | per person | 25 | 35 | USD |</code></p></div>
  <div class="card"><h2>Our profit per person <span class="sub">added on top of the whole package</span></h2>${ta('k_tiers', 'Package price per person up to | add per person', t.tiersText || '500 | 30\nabove | 50', 90)}<p class="note">Example: up to ${esc(t.currency || 'USD')} 500 per person we add 30, above that 50. When empty, the service fee per person above is used.</p></div>
  <div class="card"><h2>Ready routes <span class="sub">${k.routes.length} routes</span></h2>${ta('k_routes', 'Title | style | stops (Area:nights, comma) | summary | photo link (optional)', t.routesText, 200)}</div>
  <div class="card"><h2>Hotels and activities</h2><p class="note" style="margin:0">Hotels come from your Sri Lanka hotel rates (the City column must match the area name, the star rating from the supplier). Activities come from Sri Lanka tour and activity rates with the same City. Mark hotels that give a free chauffeur room on the supplier page.</p></div>
  <div class="row"><button class="btn p" data-act="saveKit">Save</button><a class="btn" ${go('portalset')}>Go to publishing</a></div>`;
} };

/* ---------- offers & itineraries: who sees them, dates, discount ---------- */
function audCard(r) {
  const aud = r.aud || 'all';
  return `<div class="card"><h2>Who sees it <span class="sub">and when</span></h2><div class="grid">${field('Audience', sel('aud', [['all', 'All agents'], ['country', 'Agents in certain countries'], ['agents', 'Chosen agents only']], aud))}
  ${aud === 'country' ? field('Countries (comma)', inp('audCountries', r.audCountries, 'text', 'placeholder="Jordan, Saudi Arabia"')) : ''}${aud === 'group' ? field('Groups (comma)', inp('audGroups', r.audGroups, 'text', `placeholder="${tiers().map(t => t.id).join(', ')}"`)) : ''}
  ${field('Show from', inp('startDate', r.startDate, 'date'))}${field('Old price (shows the discount)', inp('oldPrice', r.oldPrice, 'number', 'step="any"'))}${field('Badge', inp('badge', r.badge, 'text', 'placeholder="Jordan National Day"'))}${field('Countdown to end date', sel('countdown', [['', 'No'], ['1', 'Yes']], r.countdown ? '1' : ''))}</div>
  ${aud === 'agents' ? `<div class="chips" style="margin-top:10px">${S.agents.filter(a => a.type !== 'Direct customer').map(a => `<button type="button" class="chip ${(r.audAgents || []).includes(a.id) ? 'on' : ''}" data-act="audAgent" data-id="${esc(a.id)}">${esc(a.name)}${a.country ? ' · ' + esc(a.country) : ''}</button>`).join('')}</div>` : ''}
  <p class="note">Prices are shown to each agent in their own currency. Agents see the offer only between the show-from date and the book-by date.</p></div>`;
}
for (const k of ['offer', 'itinerary']) { const base = EDIT[k]; if (!base) continue; EDIT[k] = r => { const h = base(r); const key = '<div class="row"><button class="btn p"'; const i = h.lastIndexOf(key); return i >= 0 ? h.slice(0, i) + audCard(r) + h.slice(i) : h + audCard(r); }; }

/* ---------- agent sign-ups ---------- */
V.registrations = { title: 'Agent sign-ups', render() {
  if (!isAdmin()) return `<div class="pagehead"><div><h1>No access</h1><p class="lead">Agent sign-ups are handled by the management.</p></div></div>`;
  const r = (S.registrations || []).filter(inCo).sort((a, b) => __cs(b.createdAt).localeCompare(__cs(a.createdAt)));
  return `<div class="pagehead"><div><h1>Agent sign-ups</h1><p class="lead">Agencies that registered from the portal. Approving creates the agent and their login, and emails them a set-password link.</p></div><button class="btn" data-act="copyReg">Copy registration link</button></div>
  <div class="card">${table(['Date', 'Agency', 'Contact', 'Country', 'Currency', 'Status', ''], r.map(x => `<tr class="click" data-act="regReview" data-id="${esc(x.id)}"><td class="note">${esc((x.createdAt || '').slice(0, 10))}</td><td><b>${esc(x.agency)}</b><div class="note">${esc(x.license || '')}</div></td><td>${esc(x.name)}<div class="note">${esc(x.email)} · ${esc(x.phone)}</div></td><td>${esc(x.country)}</td><td>${esc(x.currency)}</td><td>${tagFor(x.status || 'New request')}${x.lastMsg ? `<div class="note" title="${esc(x.lastMsg)}">asked ${esc(String(x.lastMsgAt || '').slice(0, 10))}</div>` : ''}</td><td>${x.status === 'Approved' ? '' : `<div class="row"><button class="btn s p" data-act="regReview" data-id="${esc(x.id)}">Review & approve</button><button class="btn s" data-act="regAsk" data-id="${esc(x.id)}" data-k="more">Ask for more</button><button class="btn s d" data-act="rejectReg" data-id="${esc(x.id)}">Reject</button></div>`}</td></tr>`), 'No sign-ups yet.')}</div>`;
} };

/* ---------- visa requests ---------- */
V.visareq = { title: 'Visa requests', render() {
  const r = (S.visaRequests || []).filter(inCo).sort((a, b) => __cs(b.createdAt).localeCompare(__cs(a.createdAt)));
  return `<div class="pagehead"><div><h1>Visa requests</h1><p class="lead">Sent by agents from the portal with their documents.</p></div></div>
  <div class="card">${table(['Date', 'Agent', 'Country', 'Traveller', 'Travel', 'Files', 'Status · application'], r.map(x => `<tr><td class="note">${esc((x.createdAt || '').slice(0, 10))}</td><td>${esc(x.agentName)}<div class="note">${esc(x.byName)}</div></td><td>${esc(x.country)}</td><td>${esc(x.name)}<div class="note">${esc(x.nationality || '')}</div></td><td>${esc(x.travelDate || '')}</td><td><button class="btn s p" data-act="vzDetails" data-id="${esc(x.id)}">Details</button> <button class="btn s" data-act="visaFiles" data-id="${esc(x.id)}">${num(x.fileCount)} files</button></td><td><select data-act-change="visaStatus" data-id="${esc(x.id)}">${[...new Set(['New request', 'In progress', 'Applied', 'Completed', 'Rejected', x.status || 'New request'])].map(s => `<option ${s === (x.status || 'New request') ? 'selected' : ''}>${s}</option>`).join('')}</select>
  <div class="vzapp"><input placeholder="Application no." value="${esc(x.appNo || '')}" data-act-change="visaSet" data-id="${esc(x.id)}" data-k="appNo"><input type="date" title="Expected date" value="${esc(x.expectedDate || '')}" data-act-change="visaSet" data-id="${esc(x.id)}" data-k="expectedDate"></div><div class="note">Application no. · expected date (the agent sees both)</div></td></tr>`), 'No visa requests yet.')}</div>`;
} };

/* ---------- agent quotations from the portal ---------- */
V.aquotes = { title: 'Agent quotations', render() {
  const r = (S.agentQuotes || []).slice().sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  const an = id => (S.agents.find(a => a.id === id) || {}).name || '';
  return `<div class="pagehead"><div><h1>Agent quotations</h1><p class="lead">Packages agents built themselves in the portal. Follow up on the ones that were not sent to you yet.</p></div></div>
  <div class="card">${table(['Updated', 'Agent', 'Quote', 'Route', 'Guests', 'Total', 'Versions', 'Status', ''], r.map(q => `<tr><td class="note">${esc((q.updatedAt || '').slice(0, 16).replace('T', ' '))}</td><td>${esc(an(q.agentId))}<div class="note">${esc(q.byName || '')}</div></td><td><b>${esc(q.qname || q.title)}</b><div class="note">${esc(q.no || '')} · arrival ${esc(q.start || '…')}</div></td><td class="note">${esc(q.routeText || '')}</td><td>${num(q.pax)}</td><td class="num">${esc(fmt(q.total, q.currency))}</td><td>${(q.versions || []).length}</td><td>${tagFor(q.status || 'Draft')}</td><td><button class="btn s" data-act="followUp" data-id="${esc(q.id)}">Follow up</button></td></tr>`), 'No portal quotations yet.')}</div>`;
} };

/* ---------- contacts & email campaigns ---------- */
const contactList = () => (S.contacts || []).slice().sort((a, b) => (a.agency || '').localeCompare(b.agency || ''));
const regEmails = () => new Set(S.users.filter(u => u.role === 'agent').map(u => (u.email || '').toLowerCase()));
V.contacts = { title: 'Agent contacts', render() {
  const f = UI.cf = UI.cf || { country: '', lang: '', status: '' }; const reg = regEmails();
  const all = contactList(); const countries = [...new Set(all.map(c => c.country).filter(Boolean))].sort(), langs = [...new Set(all.map(c => c.lang).filter(Boolean))].sort();
  const r = all.filter(c => (!f.country || c.country === f.country) && (!f.lang || c.lang === f.lang) && (!f.status || (f.status === 'reg' ? reg.has((c.email || '').toLowerCase()) : f.status === 'notreg' ? !reg.has((c.email || '').toLowerCase()) : c.status === f.status)));
  return `<div class="pagehead"><div><h1>Agent contacts</h1><p class="lead">Everyone you email: agents with and without a portal login. Import from Excel with the columns Agency, Name, Email, Phone, Country, Language.</p></div><div class="row"><label class="btn">Import Excel / CSV<input type="file" accept=".xlsx,.xls,.csv" id="contactsIn" hidden></label><button class="btn" data-act="syncContacts">Add all portal agents</button><a class="btn p" ${go('campaigns')}>New email campaign</a></div></div>
  <div class="card"><div class="grid"><label>Country<select data-act-change="cfSet" data-id="country"><option value="">All</option>${countries.map(c => `<option ${c === f.country ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label><label>Language<select data-act-change="cfSet" data-id="lang"><option value="">All</option>${langs.map(c => `<option ${c === f.lang ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label><label>Status<select data-act-change="cfSet" data-id="status"><option value="">All</option><option value="reg" ${f.status === 'reg' ? 'selected' : ''}>Registered in portal</option><option value="notreg" ${f.status === 'notreg' ? 'selected' : ''}>Not registered yet</option><option value="Bounced" ${f.status === 'Bounced' ? 'selected' : ''}>Bounced</option><option value="Unsubscribed" ${f.status === 'Unsubscribed' ? 'selected' : ''}>Unsubscribed</option></select></label></div>
  <p class="note">${r.length} of ${all.length} contacts</p>${table(['Agency', 'Name', 'Email', 'Country', 'Language', 'Portal', 'Status', ''], r.slice(0, 500).map(c => `<tr><td><b>${esc(c.agency)}</b></td><td>${esc(c.name)}</td><td>${esc(c.email)}</td><td>${esc(c.country)}</td><td>${esc(c.lang)}</td><td>${reg.has((c.email || '').toLowerCase()) ? tagFor('Active') : '<span class="note">Not yet</span>'}</td><td>${c.status ? tagFor(c.status === 'Bounced' ? 'Cancelled' : c.status) + ' <span class="note">' + esc(c.status) + '</span>' : ''}</td><td><select data-act-change="contactStatus" data-id="${esc(c.id)}"><option value="">OK</option><option ${c.status === 'Bounced' ? 'selected' : ''}>Bounced</option><option ${c.status === 'Unsubscribed' ? 'selected' : ''}>Unsubscribed</option></select></td></tr>`), 'No contacts yet. Import your agent list.')}</div>`;
} };
const DEFAULT_CAMPAIGN = { subject: 'Our new agent portal is live', body: `Dear {name},\n\nWe are happy to invite {agency} to the new Le Ceylan agent portal.\n\nCheck our latest offers, build Sri Lanka packages with instant prices, search hotels and tours in Bali, Maldives, Thailand and Malaysia, and follow your bookings and invoices, all in one place.\n\nRegister here: {register}\n\nWe look forward to working with you.\n\nBest regards,\nLe Ceylan Destinations` };
V.campaigns = { title: 'Email campaigns', render() {
  const c = UI.camp = UI.camp || { ...DEFAULT_CAMPAIGN, to: 'notreg', country: '', lang: '' };
  const aud = campAudience(c); const past = (S.campaigns || []).slice().sort((a, b) => __cs(b.createdAt).localeCompare(__cs(a.createdAt)));
  const countries = [...new Set(contactList().map(x => x.country).filter(Boolean))].sort(), langs = [...new Set(contactList().map(x => x.lang).filter(Boolean))].sort();
  return `<div class="pagehead"><div><h1>Email campaigns</h1><p class="lead">Emails go one by one from your own Gmail, addressed to each agent by name, with an unsubscribe link. Bounced and unsubscribed contacts are skipped.</p></div></div>
  <div class="pcols"><div class="card"><h2>Write</h2><label>Subject<input id="cp_subj" value="${esc(c.subject)}"></label><label style="margin-top:10px">Message <span class="note">· {name} {agency} {register} {portal} are filled in for each agent</span><textarea id="cp_body" style="min-height:300px">${esc(c.body)}</textarea></label>
  <div class="grid" style="margin-top:10px"><label>Send to<select id="cp_to"><option value="notreg" ${c.to === 'notreg' ? 'selected' : ''}>Not registered yet</option><option value="reg" ${c.to === 'reg' ? 'selected' : ''}>Registered agents</option><option value="all" ${c.to === 'all' ? 'selected' : ''}>Everyone</option></select></label><label>Country<select id="cp_country"><option value="">All</option>${countries.map(x => `<option ${x === c.country ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></label><label>Language<select id="cp_lang"><option value="">All</option>${langs.map(x => `<option ${x === c.lang ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></label></div>
  <div class="row" style="margin-top:12px"><button class="btn" data-act="campPreview">Update count & preview</button><button class="btn" data-act="campTest">Send a test to me</button><span class="sp"></span><button class="btn p" data-act="campSend">Send to ${aud.length} contacts</button></div>
  ${UI.campProg ? `<p class="note">${esc(UI.campProg)}</p>` : ''}</div>
  <div class="card"><h2>Preview <span class="sub">${aud[0] ? 'for ' + esc(aud[0].email) : ''}</span></h2><div style="white-space:pre-line;font-size:14px">${esc(fill(c.body, aud[0] || { name: 'Ahmad', agency: 'Sample Travel' }))}</div></div></div>
  <div class="card"><h2>Sent campaigns</h2>${table(['Date', 'Subject', 'Sent', 'Failed', 'By'], past.map(p => `<tr><td class="note">${esc((p.createdAt || '').slice(0, 16).replace('T', ' '))}</td><td>${esc(p.subject)}</td><td>${num(p.sent)}</td><td>${num(p.failed)}</td><td>${esc(userName(p.by))}</td></tr>`), 'No campaigns yet.')}</div>`;
} };
const base = () => location.origin + location.pathname;
function fill(t, c) { return String(t || '').replace(/\{name\}/g, c.name || 'partner').replace(/\{agency\}/g, c.agency || 'your agency').replace(/\{register\}/g, base() + '#/register').replace(/\{portal\}/g, base()); }
function campAudience(c) { const reg = regEmails(); return contactList().filter(x => /.+@.+\..+/.test(x.email || '') && !x.status && (!c.country || x.country === c.country) && (!c.lang || x.lang === c.lang) && (c.to === 'all' || (c.to === 'reg' ? reg.has(x.email.toLowerCase()) : !reg.has(x.email.toLowerCase())))); }
const unsubLine = e => `\n\n—\nTo stop receiving these emails: ${base()}#/unsub?e=${encodeURIComponent(e)}`;

/* ---------- public pages: register and unsubscribe (no login) ---------- */
export function publicView(hash) {
  const box = inner => `<div class="login"><div class="login-l" style="max-width:560px"><img src="logo.png" alt="Le Ceylan Destinations" class="lclogo">${inner}</div><div class="login-r"><h2>Every trip. <span>Every detail.</span></h2></div></div>`;
  if (hash.startsWith('#/unsub')) { const e = decodeURIComponent((hash.split('e=')[1] || '').split('&')[0]); return box(`<h1>Unsubscribe</h1><p class="lead">Stop campaign emails to <b>${esc(e)}</b>?</p><button class="btn p" data-act="doUnsub" data-id="${esc(e)}">Unsubscribe</button><p class="note" id="unsubMsg"></p>`); }
  return box(`<form id="regForm" onsubmit="return false"><h1>Register your agency <span class="ar" dir="rtl" lang="ar">سجّل وكالتك</span></h1><p class="lead">Fill in your details. We review and send your login by email. <span class="ar" dir="rtl" lang="ar">أدخل بياناتك، وسنراجعها ونرسل لك بيانات الدخول بالبريد الإلكتروني.</span></p>
  <label>Agency name<span class="ar" dir="rtl" lang="ar">اسم الوكالة</span><input name="agency" required maxlength="120"></label><label>Your name<span class="ar" dir="rtl" lang="ar">اسمك</span><input name="name" required maxlength="80"></label><label>Email<span class="ar" dir="rtl" lang="ar">البريد الإلكتروني</span><input name="email" type="email" required maxlength="120"></label><label>Phone / WhatsApp<span class="ar" dir="rtl" lang="ar">الهاتف / واتساب</span><input name="phone" required maxlength="40"></label>
  <label>Country<span class="ar" dir="rtl" lang="ar">الدولة</span><input name="country" required maxlength="60"></label><label>Billing currency<span class="ar" dir="rtl" lang="ar">عملة الفوترة</span><select name="currency">${['USD', 'AED', 'SAR', 'KWD', 'QAR', 'BHD', 'OMR', 'JOD', 'EUR'].map(c => `<option>${c}</option>`).join('')}</select></label><label>Trade license / IATA no. (optional)<span class="ar" dir="rtl" lang="ar">الرخصة التجارية / رقم IATA (اختياري)</span><input name="license" maxlength="60"></label>
  <div class="err" id="regErr"></div><button class="btn p big" type="button" data-act="doRegister">Send registration / إرسال التسجيل →</button><a class="link" href="#/">Already registered? Sign in / مسجّل مسبقاً؟ سجّل الدخول</a></form>`);
}

/* ---------- actions ---------- */
function readKitAreas() { return [...document.querySelectorAll('.kitareas tr[data-area]')].map(tr => { const g = k => (tr.querySelector(`[data-a="${k}"]`)?.value || '').replace(/\|/g, '/').trim(); return { name: g('name'), swaps: g('swaps'), minKm: g('minKm'), freeItems: g('freeItems'), dayText: g('dayText'), flex: tr.querySelector('[data-a="flex"]')?.checked ? 'yes' : '' }; }); }
const areasToText = list => '# Area | route order | can swap with | min km per extra night | included free items (;) | arrival-day text | start or end\n' + list.filter(a => a.name).map((a, i) => [a.name, i * 10, a.swaps, a.minKm, a.freeItems, a.dayText, a.flex].join(' | ')).join('\n');
export const STUDIO_A = {
  kitArea(i, el) { if (!UI.kit) return; const list = readKitAreas(); const n = +i, op = el.dataset.k;
    if (op === 'add') list.push({ name: '' }); else if (op === 'del') list.splice(n, 1); else { const j = op === 'up' ? n - 1 : n + 1; if (j >= 0 && j < list.length) [list[n], list[j]] = [list[j], list[n]]; }
    UI.kit = { ...UI.kit, areasText: areasToText(list) }; redraw(); },
  kitCountry(id) { UI.kitCountry = id; UI.kit = null; redraw(); },
  async saveKit(_, btn) {
    const v = id => $('#' + id)?.value ?? '';
    const t = { currency: v('k_cur').trim() || 'USD', markupPP: num(v('k_pp')), guideDay: num(v('k_gday')), guideRoom: num(v('k_groom')), driverRoom: num(v('k_droom')), guideMin: num(v('k_gmin')) || 10, minKm: num(v('k_min')) || 100, warnKm: num(v('k_warn')) || 180, startArea: v('k_start').trim() || 'Airport', endArea: v('k_start').trim() || 'Airport', guideLangs: v('k_langs'), areasText: document.querySelector('.kitareas') ? areasToText(readKitAreas()) : v('k_areas'), kmText: v('k_km'), stopsText: v('k_stops'), chargesText: v('k_charges'), toursText: v('k_tours'), tiersText: v('k_tiers'), speedE: num(v('k_spE')) || 70, speedL: num(v('k_spL')) || 50, speedH: num(v('k_spH')) || 30, vehiclesText: v('k_veh'), routesText: v('k_routes'), updatedAt: new Date().toISOString() };
    btn.disabled = true; const kc = UI.kitCountry || 'Sri Lanka'; t.country = kc; try { await setDoc(doc(db, 'settings', kitDocId(kc)), t); UI.kit = t; UI.kitFor = kc; toast('Saved. Publish portal prices to update agents.'); } catch (e) { toast('Could not save: ' + (e.code || '')); } btn.disabled = false; redraw(); },
  audAgent(id) { const r = UI.edit?.rec; if (!r) return; const a = new Set(r.audAgents || []); a.has(id) ? a.delete(id) : a.add(id); r.audAgents = [...a]; UI.edit.dirty = true; redraw(); },
  async doRegister(_, btn) {
    const f = $('#regForm'); const d = Object.fromEntries(new FormData(f)); const err = $('#regErr');
    for (const k of ['agency', 'name', 'email', 'phone', 'country']) if (!String(d[k] || '').trim()) { err.textContent = 'Please fill in all fields.'; return; }
    if (!/.+@.+\..+/.test(d.email)) { err.textContent = 'Check the email address.'; return; }
    btn.disabled = true; try { const rref = doc(collection(db, 'registrations')); await setDoc(rref, { agency: d.agency.trim(), name: d.name.trim(), email: d.email.trim().toLowerCase(), phone: d.phone.trim(), country: d.country.trim(), currency: d.currency, license: (d.license || '').trim(), status: 'New request', createdAt: new Date().toISOString() });
      regAck(rref.id); f.innerHTML = '<h1>Thank you!</h1><p class="lead">We received your registration. Our team will review it and get back to you within 48 hours. A confirmation email is on its way.</p><p class="lead" dir="rtl" style="text-align:right">شكراً لكم. استلمنا طلب التسجيل وسنعود إليكم خلال 48 ساعة.</p>'; } catch (e) { err.textContent = 'Could not send. Please try again.'; btn.disabled = false; } },
  async doUnsub(e, btn) { btn.disabled = true; try { await setDoc(doc(db, 'unsubs', e.toLowerCase().replace(/[^a-z0-9@._-]/g, '_')), { email: e.toLowerCase(), at: new Date().toISOString() }); $('#unsubMsg').textContent = 'Done. You will not receive campaign emails anymore.'; } catch (x) { $('#unsubMsg').textContent = 'Could not save. Please reply to our email instead.'; btn.disabled = false; } },
  regReview(id) { const r = (S.registrations || []).find(x => x.id === id); if (!r) return; const f = (k, l, t = 'text', ex = '') => `<label>${l}<input id="rv_${k}" type="${t}" value="${esc(r[k] ?? '')}" ${ex}></label>`;
    const cos = (S.settings?.companies || []).filter(c => !/sri lanka|bali/i.test(c.name || '') || /curative/i.test(c.name || ''));
    openModal('Review sign-up · ' + (r.agency || ''), `<p class="note" style="margin-top:0">Check and correct every detail. The agent account and login are created from these.</p><div class="grid">
      ${f('agency', 'Legal / company name')}${f('tradeName', 'Trading name (if different)')}${f('name', 'Contact person')}${f('email', 'Login email', 'email')}${f('accountsEmail', 'Accounts email', 'email')}${f('phone', 'Phone / WhatsApp', 'tel')}${f('phone2', 'Second phone', 'tel')}
      ${f('country', 'Country', 'text', 'data-country')}${f('city', 'City')}${f('address', 'Address')}
      <label>Billing currency<select id="rv_currency">${CURS.map(c => `<option ${c === (r.currency || 'USD') ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
      ${f('license', 'Trade licence / registration no.')}${f('trn', 'Tax no. (TRN / VAT)')}${f('website', 'Website')}${f('creditDays', 'Credit days', 'number', 'min="0"')}
      <label>Billed by<select id="rv_company">${cos.map(c => `<option value="${esc(c.id)}" ${c.id === r.company ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
</div>
      <div id="rvMk" style="margin-top:12px"><b>Profit for this agent</b> <span class="note">hotels: % or an amount per room per night · other services: %, per person or per service · empty = net price</span>${globalThis.__mkDestTable ? globalThis.__mkDestTable({}, 'aDst', 'aDM', r.currency || 'USD') : ''}</div>
      <label style="margin-top:10px">Notes<textarea id="rv_notes" rows="2">${esc(r.notes || '')}</textarea></label>`,
      `<button class="btn" data-act="closeModal">Close</button><button class="btn" data-act="regSave" data-id="${esc(id)}">Save details</button>${r.status === 'Approved' ? '' : `<button class="btn p" data-act="regSaveApprove" data-id="${esc(id)}">Save & create login</button>`}`); },
  regRead() { const o = {}; ['agency', 'tradeName', 'name', 'email', 'accountsEmail', 'phone', 'phone2', 'country', 'city', 'address', 'currency', 'license', 'trn', 'website', 'creditDays', 'company', 'tier', 'notes'].forEach(k => { const el = $('#rv_' + k); if (el) o[k] = String(el.value || '').trim(); }); o.email = (o.email || '').toLowerCase(); return o; },
  async regSave(id, btn, then) { const o = STUDIO_A.regRead(); if (!o.agency || !/.+@.+\..+/.test(o.email || '') || !o.country || !o.currency) { toast('Company name, a valid login email, country and currency are needed'); return false; }
    try { await updateDoc(doc(db, 'registrations', id), { ...o, reviewed: true, reviewedBy: S.user.uid, reviewedAt: new Date().toISOString() }); const r = (S.registrations || []).find(x => x.id === id); if (r) Object.assign(r, o, { reviewed: true }); if (!then) { closeModal(); toast('Details saved'); redraw(); } return true; } catch (e) { toast('Could not save: ' + (e.code || e.message)); return false; } },
  async regSaveApprove(id, btn) { UI.regMk = globalThis.__readMkDest ? globalThis.__readMkDest(document.querySelector('#rvMk'), 'aDst', 'aDM') : {}; if (!(await STUDIO_A.regSave(id, btn, true))) return; closeModal(); const b = document.createElement('button'); b.dataset.confirm = '1'; await STUDIO_A.approveReg(id, b); redraw(); },
  copyReg() { const u = base() + '#/register'; navigator.clipboard?.writeText(u).then(() => toast('Copied: ' + u), () => toast(u)); },
  async approveReg(id, btn) {
    const r0 = (S.registrations || []).find(x => x.id === id); if (!r0) return; const r = { ...r0, ...(UI.regEdit || {}) }; if (!r.reviewed) { STUDIO_A.regReview(id); return; } btn.disabled = true;
    try {
      const tier = 'A'; // profit is set per agent, not by group
      let ag = S.agents.find(a => (a.email || '').toLowerCase() === r.email);
      const aid = ag?.id || await save('agents', { name: r.agency, tradeName: r.tradeName || '', contact: r.name, email: r.email, accountsEmail: r.accountsEmail || '', phone: r.phone, phone2: r.phone2 || '', country: r.country, city: r.city || '', address: r.address || '', currency: r.currency || 'USD', type: 'Travel Agent', tier, license: r.license || '', trn: r.trn || '', website: r.website || '', creditDays: num(r.creditDays) || 0, notes: r.notes || '', company: r.company || S.settings?.companies?.[0]?.id || '' }, { silent: true });
      const pw = Array.from(crypto.getRandomValues(new Uint8Array(18)), b => 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789!#%'[b % 57]).join('');
      let uid = null; try { uid = await createLogin(r.email, pw); } catch (x) { if (x.code !== 'auth/email-already-in-use') throw x; }
      if (uid) await setDoc(doc(db, 'users', uid), { email: r.email, name: r.name, role: 'agent', agentId: aid, tier, active: true, firstLogin: true, createdAt: new Date().toISOString(), createdBy: S.user.uid });
      if (uid && globalThis.__sendWelcome) await globalThis.__sendWelcome({ email: r.email, name: r.name || '', pw, isAgent: true, agentId: aid }); else await pwMail(r.email, 'welcome', { name: r.name || '', agency: r.agency || '' });
      if (globalThis.__saveAgentProfit) await globalThis.__saveAgentProfit(aid, UI.regMk || {}); UI.regMk = null;
      await updateDoc(doc(db, 'registrations', id), { status: 'Approved', agentId: aid, approvedBy: S.user.uid, approvedAt: new Date().toISOString() });
      toast(uid ? 'Approved. Login created and the welcome email sent.' : 'Approved. This email already had a login; a reset email was sent.');
    } catch (e) { toast('Could not approve: ' + (e.code || e.message)); btn.disabled = false; }
  },
  rejectReg(id) { STUDIO_A.regAsk(id, 'reject'); },
  regAsk(id, el) { const kind = typeof el === 'string' ? el : (el?.dataset?.k || 'more'); const r = (S.registrations || []).find(x => x.id === id); if (!r) return; const rej = kind === 'reject';
    openModal((rej ? 'Reject sign-up · ' : 'Ask for more details · ') + (r.agency || ''), `<p class="note" style="margin-top:0">An email goes to ${esc(r.email || '')}${rej ? '' : ' and the sign-up waits for their answer'}.</p><label>${rej ? 'Reason (optional, sent to them)' : 'What do you need?'}<textarea id="rgMsg" rows="5">${rej ? '' : 'Dear ' + esc(r.name || '') + ',\n\nThank you for registering with Le Ceylan Destinations. To open your account, please send us:\n- Trade licence copy\n- \n\nYou can reply to this email.'}</textarea></label>`,
      `<button class="btn" data-act="closeModal">Cancel</button><button class="btn ${rej ? 'd' : 'p'}" data-act="regAskSend" data-id="${esc(id)}" data-k="${kind}">${rej ? 'Reject and email them' : 'Send request'}</button>`); },
  async regAskSend(id, el) { const r = (S.registrations || []).find(x => x.id === id); if (!r) return; const rej = el.dataset.k === 'reject'; const msg = ($('#rgMsg')?.value || '').trim(); if (!rej && !msg) { toast('Write what you need'); return; } el.disabled = true;
    const text = rej ? `Dear ${r.name || ''},\n\nThank you for your interest in Le Ceylan Destinations. We are not able to open an agent account for ${r.agency || 'your agency'} at this time.${msg ? '\n\n' + msg : ''}\n\nKind regards,\nLe Ceylan Destinations` : msg + '\n\nKind regards,\nLe Ceylan Destinations';
    try { await sysSend({ to: r.email, subject: rej ? 'Your Le Ceylan agent registration' : 'Le Ceylan agent registration – more details needed', text, html: text.replace(/\n/g, '<br>') }); await updateDoc(doc(db, 'registrations', id), { status: rej ? 'Rejected' : 'More details requested', lastMsg: msg, lastMsgAt: new Date().toISOString(), lastMsgBy: S.me?.name || '' }); closeModal(); toast(rej ? 'Rejected and emailed' : 'Request sent to ' + r.email); redraw(); } catch (e) { el.disabled = false; toast('Not sent: ' + (e.message || e.code)); } },
  async visaFiles(id) { const x = (S.visaRequests || []).find(v => v.id === id); if (!x) return; const out = []; for (let i = 0; i < num(x.fileCount); i++) { try { const s = await getDoc(doc(db, 'visaRequests', id, 'files', String(i))); if (s.exists()) { const f = s.data(); for (let j = 1; j < num(f.parts); j++) { const t = await getDoc(doc(db, 'visaRequests', id, 'files', i + '_' + j)); if (t.exists()) f.data += t.data().data; } out.push(f); } } catch (e) { } }
    UI.vfiles = out; openModal(`${x.name} · ${x.country} visa`, out.map((f, i) => `<div class="row" style="margin-bottom:8px"><b>${esc(f.doc)}</b><span class="note">${esc(f.name)}</span><span class="sp"></span><button class="btn s" data-act="visaDl" data-id="${i}">Download</button></div>${/^data:image/.test(f.data) ? `<img src="${esc(f.data)}" style="max-width:100%;border-radius:8px;margin-bottom:12px">` : ''}`).join('') || '<p class="note">No files.</p>'); },
  visaDl(i) { const f = UI.vfiles?.[+i]; if (!f) return; const a = document.createElement('a'); a.href = f.data; a.download = f.name || 'file'; a.click(); },
  async visaSet(id, el) { try { await updateDoc(doc(db, 'visaRequests', id), { [el.dataset.k]: el.value.trim(), updatedAt: new Date().toISOString(), noteKey: el.dataset.k }); toast('Saved · the agent can see it'); } catch (e) { toast('Could not save'); } },
  async visaStatus(id, el) { try { await updateDoc(doc(db, 'visaRequests', id), { status: el.value, statusAt: new Date().toISOString(), updatedAt: new Date().toISOString() }); toast('Updated · the agent gets a notification'); } catch (e) { toast('Could not update'); } },
  async followUp(id) { const q = (S.agentQuotes || []).find(x => x.id === id); if (!q) return; const an = (S.agents.find(a => a.id === q.agentId) || {}).name || 'agent'; const due = new Date(Date.now() + 2 * 864e5).toISOString().slice(0, 10);
    await save('tasks', { title: `Follow up ${an}: ${q.qname || q.title}`, notes: `Portal quotation ${q.no || ''} · ${q.routeText || ''} · ${q.pax} guests · ${fmt(q.total, q.currency)}. Contact ${q.byName || ''}.`, assignee: S.user.uid, due, ref: q.id, refType: 'agentQuote', refLabel: q.no || '', status: 'Open', by: S.user.uid }, { silent: true }); toast('Follow-up task added for ' + due); },
  async contactStatus(id, el) { try { await updateDoc(doc(db, 'contacts', id), { status: el.value }); } catch (e) { toast('Could not update'); } },
  cfSet(k, el) { UI.cf[k] = el.value; redraw(); },
  async syncContacts(_, btn) { btn.disabled = true; const have = new Set(contactList().map(c => (c.email || '').toLowerCase())); let n = 0;
    for (const a of S.agents.filter(a => a.type !== 'Direct customer' && /.+@.+\..+/.test(a.email || ''))) { if (have.has(a.email.toLowerCase())) continue; await save('contacts', { agency: a.name, name: a.contact || '', email: a.email.toLowerCase(), phone: a.phone || '', country: a.country || '', lang: a.lang || '', agentId: a.id }, { silent: true }); have.add(a.email.toLowerCase()); n++; }
    toast(n + ' agents added to contacts'); btn.disabled = false; },
  campPreview() { const c = UI.camp; Object.assign(c, { subject: $('#cp_subj').value, body: $('#cp_body').value, to: $('#cp_to').value, country: $('#cp_country').value, lang: $('#cp_lang').value }); redraw(); },
  async campTest(_, btn) { STUDIO_A.campPreview(); const c = UI.camp; btn.disabled = true; try { await gmailSend({ sys: false, to: S.me.email, subject: '[Test] ' + c.subject, text: fill(c.body, { name: S.me.name, agency: 'Test Agency' }) + unsubLine(S.me.email) }); toast('Test sent to ' + S.me.email); } catch (e) { toast(e.message); } btn.disabled = false; },
  async campSend(_, btn) {
    STUDIO_A.campPreview(); const c = UI.camp; const aud = campAudience(c); if (!aud.length) { toast('No contacts match'); return; }
    if (!confirmBtn(btn, `Click again to email ${aud.length} contacts`)) return; btn.disabled = true;
    let unsubs = new Set(); try { const { getDocs } = await import('./fb.js'); const s = await getDocs(collection(db, 'unsubs')); s.docs.forEach(d => unsubs.add((d.data().email || '').toLowerCase())); } catch (e) { }
    let sent = 0, failed = 0; const log = [];
    for (const x of aud) { if (unsubs.has(x.email.toLowerCase())) continue;
      try { await gmailSend({ sys: false, to: x.email, subject: fill(c.subject, x), text: fill(c.body, x) + unsubLine(x.email) }); sent++; log.push(x.email); } catch (e) { failed++; if (/quota|limit|rate/i.test(e.message)) { toast('Gmail daily limit reached. Sent ' + sent + '. Send the rest tomorrow.'); break; } }
      UI.campProg = `Sending… ${sent} sent, ${failed} failed of ${aud.length}`; const p = document.querySelector('.pcols .card p.note:last-child'); if (p) p.textContent = UI.campProg;
      await new Promise(r => setTimeout(r, 1200)); }
    await save('campaigns', { subject: c.subject, body: c.body, to: c.to, country: c.country, lang: c.lang, sent, failed, recipients: log.slice(0, 2000), by: S.user.uid }, { silent: true });
    UI.campProg = `Done: ${sent} sent, ${failed} failed.`; btn.disabled = false; redraw(); },
};

/* contacts import uses the same Excel reader as the rest of the app */
export async function importContacts(file) {
  const XLSX = await import('xlsx'); const wb = XLSX.read(await file.arrayBuffer(), { raw: /\.csv$/i.test(file.name) });
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' });
  const pick = (r, ...ks) => { for (const k of Object.keys(r)) if (ks.some(x => k.toLowerCase().replace(/[^a-z]/g, '').includes(x))) return String(r[k]).trim(); return ''; };
  const have = new Set(contactList().map(c => (c.email || '').toLowerCase())); let n = 0, skip = 0;
  for (const r of rows) { const email = pick(r, 'email', 'mail').toLowerCase(); if (!/.+@.+\..+/.test(email) || have.has(email)) { skip++; continue; }
    await save('contacts', { agency: pick(r, 'agency', 'company'), name: pick(r, 'name', 'contact'), email, phone: pick(r, 'phone', 'mobile', 'whatsapp'), country: pick(r, 'country'), lang: pick(r, 'language', 'lang'), status: /bounce/i.test(pick(r, 'status')) ? 'Bounced' : /unsub/i.test(pick(r, 'status')) ? 'Unsubscribed' : '' }, { silent: true }); have.add(email); n++; }
  toast(`${n} contacts imported${skip ? `, ${skip} skipped (no email or already there)` : ''}`);
}

/* ---------- itineraries in several languages ---------- */
export const LANGS = ['Arabic', 'French', 'German', 'Russian', 'Japanese', 'Chinese', 'Spanish', 'Italian'];
export const RTL = ['Arabic'];
// days are written as blocks separated by a blank line: first line is the title, the rest is the description
export const parseDays = t => String(t || '').split(/\n\s*\n/).map(b => b.trim()).filter(Boolean).map(b => { const [title, ...rest] = b.split('\n'); return { title: title.trim(), description: rest.join('\n').trim() }; });
const daysText = r => (r.program || []).map(d => `${d.title || ''}\n${d.description || ''}`.trim()).join('\n\n');
{ const base = EDIT.itinerary; if (base) EDIT.itinerary = r => { const h = base(r); const L = UI.trLang || 'Arabic'; const tr = (r.tr || {})[L] || {}; const rtl = RTL.includes(L) ? ' dir="rtl"' : '';
  const card = `<div class="card"><h2>Translations <span class="sub">agents pick the language on the itinerary page and in the PDF</span></h2><div class="chips">${LANGS.map(l => `<button type="button" class="chip ${l === L ? 'on' : ''}" data-act="trLang" data-id="${l}">${l}${(r.tr || {})[l]?.title ? ' ✓' : ''}</button>`).join('')}</div>
  <div class="grid"><label>Title in ${L}<input${rtl} data-act-change="trSet" data-id="title" value="${esc(tr.title || '')}"></label></div><label style="margin-top:8px">Summary in ${L}<textarea${rtl} data-act-change="trSet" data-id="summary">${esc(tr.summary || '')}</textarea></label>
  <label style="margin-top:8px">Day by day in ${L} <span class="note">· one block per day, title on the first line, a blank line between days</span><textarea${rtl} style="min-height:220px" data-act-change="trSet" data-id="days" placeholder="${esc(daysText(r).slice(0, 300))}">${esc(tr.days || '')}</textarea></label></div>`;
  const key = '<div class="row"><button class="btn p"'; const i = h.lastIndexOf(key); return i >= 0 ? h.slice(0, i) + card + h.slice(i) : h + card; }; }
Object.assign(STUDIO_A, {
  trLang(id) { UI.trLang = id; redraw(); },
  trSet(k, el) { const r = UI.edit?.rec; if (!r) return; const L = UI.trLang || 'Arabic'; r.tr = r.tr || {}; r.tr[L] = { ...(r.tr[L] || {}), [k]: el.value }; UI.edit.dirty = true; },
});

/* ---------- public website (leceylan.ae): hero with login, destinations, offers, about, contact ---------- */
const W_DEFAULT = { headline: 'Your destination partner in Asia', hero: 'img/hero.jpg', sub: 'B2B destination management for travel agents across the GCC and MENA: Sri Lanka, Bali, Maldives, Thailand and Malaysia.', about: 'Le Ceylan is a destination management company serving travel agents and corporate clients across the GCC and MENA. Our own teams in Sri Lanka, Bali and the UAE handle every detail on the ground, from hotels and private transfers to guided tours and groups.', why: 'Own teams on the ground\nFast quotations and instant online prices\nArabic-speaking support\nTrusted by agents across the GCC', dests: 'Sri Lanka | img/srilanka.jpg | Culture, tea country and beaches\nBali | img/bali.jpg | Villas, temples and island life\nMaldives | | Overwater villas and private islands\nThailand | | Bangkok, Phuket and Krabi\nMalaysia | | Kuala Lumpur, Langkawi and Penang\nUAE | | Dubai, Abu Dhabi and desert safaris', phone: '+971 58 593 9503', email: 'Reservation@leceylan.me', whatsapp: '+971585939503', address: 'Dubai, United Arab Emirates', showPrices: '' };
const wcfg = () => ({ ...W_DEFAULT, ...(cfg().website || {}) });
V.website = { title: 'Website', render() {
  const w = wcfg(); const f = (id, l, v, ph = '') => `<label>${l}<input id="${id}" value="${esc(v || '')}" placeholder="${esc(ph)}"></label>`; const ta = (id, l, v, h = 90) => `<label>${l}<textarea id="${id}" style="min-height:${h}px">${esc(v || '')}</textarea></label>`;
  const offers = (S.offers || []).filter(o => o.published !== false && (o.aud || 'all') === 'all' && (!o.validTo || o.validTo >= today()));
  return `<div class="pagehead"><div><h1>Website</h1><p class="lead">The public home page people see before they sign in (leceylan.ae): login boxes, destinations, offers, about us and contact.</p></div><div class="row"><button class="btn" data-act="saveSite">Save</button><button class="btn p" data-act="publishSite">Publish website</button></div></div>
  <div class="card"><h2>Top of the page</h2><div class="grid">${f('w_head', 'Headline', w.headline)}${f('w_sub', 'Line under it', w.sub)}${f('w_hero', 'Background photo link (https)', w.hero, 'https://…')}</div></div>
  <div class="g2"><div class="card"><h2>About us</h2>${ta('w_about', 'About text', w.about, 120)}${ta('w_why', 'Why us (one per line)', w.why)}</div>
  <div class="card"><h2>Contact</h2><div class="grid">${f('w_phone', 'Phone', w.phone)}${f('w_email', 'Email', w.email)}${f('w_wa', 'WhatsApp', w.whatsapp)}${f('w_addr', 'Address', w.address)}</div></div></div>
  <div class="card"><h2>Destinations <span class="sub">Name | photo link | short text</span></h2>${ta('w_dests', '', w.dests, 120)}</div>
  <div class="card"><h2>Offers on the website <span class="sub">${offers.length} offers open to all agents · the 6 newest are shown</span></h2><label>Show prices to the public<select id="w_prices"><option value="">No, "ask for price"</option><option value="1" ${w.showPrices ? 'selected' : ''}>Yes</option></select></label></div>
  <p class="note">${cfg().websitePublished ? 'Last published ' + esc(cfg().websitePublished.slice(0, 16).replace('T', ' ')) : 'Not published yet'}. To use www.leceylan.ae, the domain has to point to this site: I can set it up when you give me access to where the domain is registered.</p>`;
} };
const readSite = () => { const v = id => ($('#' + id)?.value ?? '').trim(); return { headline: v('w_head'), sub: v('w_sub'), hero: v('w_hero'), about: v('w_about'), why: v('w_why'), dests: v('w_dests'), phone: v('w_phone'), email: v('w_email'), whatsapp: v('w_wa'), address: v('w_addr'), showPrices: v('w_prices') }; };
async function thumb(p, max = 520) {
  let src = p; if (!src) return ''; if (/^https:\/\//.test(src)) return src;
  try { const s = await getDoc(doc(db, 'photos', p)); src = s.exists() ? s.data().data : ''; } catch (e) { return ''; } if (!src) return '';
  return await new Promise(res => { const im = new Image(); im.onload = () => { const k = Math.min(1, max / Math.max(im.width, im.height)); const c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', .7)); }; im.onerror = () => res(''); im.src = src; });
}
Object.assign(STUDIO_A, {
  async saveSite() { try { await setDoc(doc(db, 'settings', 'main'), { website: readSite() }, { merge: true }); toast('Saved. Press Publish website to put it live.'); } catch (e) { toast('Could not save: ' + (e.code || '')); } },
  async publishSite(_, btn) {
    const w = { ...wcfg(), ...readSite() }; btn.disabled = true; btn.textContent = 'Publishing…';
    try {
      const offers = (S.offers || []).filter(o => o.published !== false && (o.aud || 'all') === 'all' && (!o.validTo || o.validTo >= today())).sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || '')).slice(0, 6);
      const out = []; for (const o of offers) out.push({ title: o.title || '', destination: o.destination || '', nights: num(o.nights) || '', badge: o.badge || '', validTo: o.validTo || '', price: w.showPrices && num(o.priceFrom) ? fmt(o.priceFrom, o.currency) : '', photo: await thumb((o.photos || [])[0] || ((o.program || [])[0]?.photos || [])[0]) });
      const dests = lines(w.dests).map(l => { const [name, photo, text] = cells(l); return { name, photo: /^(https:\/\/|img\/)/.test(photo || '') ? photo : '', text: text || '' }; });
      const p = cfg().portal || {};
      await setDoc(doc(db, 'settings', 'public'), { ...w, why: lines(w.why), dests, offers: out, social: { instagram: p.instagram || '', facebook: p.facebook || '', linkedin: p.linkedin || '', tiktok: p.tiktok || '' }, pay: publicPay(cfg().companies), updatedAt: new Date().toISOString() });
      await setDoc(doc(db, 'settings', 'main'), { website: readSite(), websitePublished: new Date().toISOString() }, { merge: true });
      toast('Website published');
    } catch (e) { toast('Could not publish: ' + (e.code || e.message)); }
    btn.disabled = false; btn.textContent = 'Publish website';
  },
  siteGo(id) { document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' }); },
  async siteEnq(form) { const f = Object.fromEntries(new FormData(form)); const err = form.querySelector('#enqErr');
    if (!f.name || !f.email || !f.phone) { err.textContent = 'Please add your name, email and phone.'; return; }
    try { await setDoc(doc(collection(db, 'enquiries')), { ...Object.fromEntries(Object.entries(f).map(([k, v]) => [k, String(v).slice(0, 2000)])), status: 'New', source: 'website', createdAt: new Date().toISOString() });
      form.innerHTML = '<div class="card" style="text-align:center"><h3>Thank you!</h3><p>Our team will reply within one working day.</p></div>'; } catch (e) { err.textContent = 'Could not send. Please WhatsApp us instead.'; } },
  enqReload() { UI.enqLoaded = false; redraw(); },
  async enqStatus(id, el) { try { await updateDoc(doc(db, 'enquiries', id), { status: el.value }); toast('Saved'); } catch (e) { toast('Could not save: ' + (e.code || e.message)); } },
  slFrom(_, el) { UI.slFrom = el.value; redraw(); },
  siteTab(id) { document.querySelectorAll('.lgtab').forEach(b => b.classList.toggle('on', b.dataset.id === id)); const h = $('#lgWho'); if (h) h.textContent = id === 'team' ? 'Le Ceylan CRM' : 'Agents Log in'; },
});
// social icons (simple glyphs drawn in the brand colour)
const SOC_ICON = {
  instagram: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="17.5" cy="6.5" r="1.3" fill="currentColor"/></svg>',
  facebook: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M13.5 21v-7.5h2.6l.4-3h-3V8.6c0-.9.3-1.5 1.6-1.5h1.6V4.4c-.3 0-1.2-.1-2.3-.1-2.3 0-3.9 1.4-3.9 4v2.2H7.9v3h2.6V21z"/></svg>',
  linkedin: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M4.98 3.5a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM3.3 9h3.4v12H3.3zM9 9h3.3v1.7h.05c.46-.87 1.6-1.8 3.3-1.8 3.5 0 4.15 2.3 4.15 5.3V21h-3.4v-5.9c0-1.4 0-3.2-1.95-3.2s-2.25 1.5-2.25 3.1v6H9z"/></svg>',
  snapchat: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 3c2.9 0 5 2.2 5 5.2v2.3c.5.2 1.3-.3 1.6.3.3.7-1.4 1.2-1.6 1.6.6 1.9 2.2 3.2 3.6 3.6-.2.8-1.8.9-2.3 1.2-.2.4-.1 1-.6 1.1-.7.1-1.6-.4-2.7.2-1 .6-1.8 1.5-3 1.5s-2-.9-3-1.5c-1.1-.6-2-.1-2.7-.2-.5-.1-.4-.7-.6-1.1-.5-.3-2.1-.4-2.3-1.2 1.4-.4 3-1.7 3.6-3.6-.2-.4-1.9-.9-1.6-1.6.3-.6 1.1-.1 1.6-.3V8.2C7 5.2 9.1 3 12 3z"/></svg>',
  tiktok: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M16.5 3c.3 2 1.6 3.5 3.5 3.7v3.1c-1.3 0-2.5-.4-3.5-1v6.4A5.8 5.8 0 1 1 10.7 9.4v3.2a2.7 2.7 0 1 0 2.7 2.7V3z"/></svg>',
  whatsapp: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 3a9 9 0 0 0-7.8 13.5L3 21l4.6-1.2A9 9 0 1 0 12 3zm0 16.3c-1.4 0-2.8-.4-4-1.1l-.3-.2-2.7.7.7-2.6-.2-.3A7.3 7.3 0 1 1 12 19.3zm4-5.4c-.2-.1-1.3-.7-1.5-.7s-.4-.1-.5.1-.6.7-.7.9-.3.2-.5.1a6 6 0 0 1-3-2.6c-.2-.4.2-.4.6-1.2.1-.1 0-.3 0-.4l-.7-1.6c-.2-.4-.4-.4-.5-.4h-.4a.8.8 0 0 0-.6.3 2.4 2.4 0 0 0-.8 1.8 4.2 4.2 0 0 0 .9 2.2 9.5 9.5 0 0 0 3.7 3.2c1.4.6 1.9.6 2.6.5.4-.1 1.3-.5 1.5-1s.2-.9.1-1z"/></svg>',
};
const SOC_DEFAULT = { facebook: 'https://www.facebook.com/leceylandestinations/', instagram: 'https://www.instagram.com/leceylandestinations/', linkedin: 'https://www.linkedin.com/company/le-ceylan-destinations' };
// contacts as on www.leceylan.me
const SITE_EMAIL = 'Info@leceylan.me';
const OFFICES = [['United Arab Emirates', 'Shams, Sharjah Media City, Sharjah', '+971 58 593 9503'], ['Sri Lanka', '49/11 Fife Road, Colombo 5, 00500', '+94 77 975 77 20'], ['Indonesia', 'Benoa Square, Jl. Bypass Ngurah Rai No.21A, Jimbaran, Kuta Selatan, Badung, Bali 80361', '+62 82 34 202 44 88']];
const waNo = t => t.replace(/[^\d]/g, '');
// photos from www.leceylan.me
const LME = 'https://www.leceylan.me/assets/images/';
const SERVICES = [['FIT packages', 'Tailor-made holidays for couples, families and friends.', LME + 'photo-1612862862126-865765df2ded.jpg'], ['Group tours (GIT)', 'Coaches, national guides and group rates for 10 to 200 guests.', 'img/team.jpg', 'center 18%'], ['Luxury & honeymoon', 'Private pool villas, candle-lit dinners and special touches.', LME + 'home-luxury-and-romance.jpg'], ['MICE, events & weddings', 'Incentives, events and destination weddings with our own team on site.', LME + 'photo-1519741497674-611481863552.jpg'], ['Wellness & Ayurveda', 'Retreats, yoga and Ayurveda programmes in Sri Lanka.', LME + 'home-wellness-and-renewal.jpg'], ['Cultural & heritage', 'Ancient cities, temples and tea country with expert guides.', LME + 'home-cultural-immersion.jpg'], ['Beach & island escapes', 'Beach resorts and overwater villas in the Maldives, Bali and Sri Lanka.', LME + 'home-beach-and-island-escapes.jpg'], ['Wildlife & safari', 'Yala, Udawalawe and Minneriya jeep safaris.', LME + 'home-wildlife-and-safari.jpg'], ['Adventure & nature', 'Hikes, rafting, waterfalls and tea-country trails.', LME + 'home-adventure-and-nature.jpg'], ['Transportation', 'Private cars, vans and coaches with Arabic- and English-speaking chauffeurs.', 'https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?w=900&q=70'], ['Accommodation', 'Contracted hotels and villas at net rates for your agency.', 'https://images.unsplash.com/photo-1566073771259-6a8506099945?w=900&q=70'], ['Visa services', 'Sri Lanka ETA and Indonesia e-Visa handled for your guests.', 'https://images.unsplash.com/photo-1436491865332-7a61a109cc05?w=900&q=70']];
const DEST_PHOTO = { 'sri lanka': LME + 'photo-1665849050430-5e8c16bacf7e.jpg', maldives: LME + 'photo-1514282401047-d79a71a590e8.jpg', bali: LME + 'photo-1555400038-63f5ba517a47.jpg', indonesia: LME + 'photo-1555400038-63f5ba517a47.jpg', uae: LME + 'photo-1512453979798-5ea266f8880c.jpg', thailand: 'https://images.unsplash.com/photo-1552465011-b4e21bf6e79a?w=900&q=70', malaysia: 'https://images.unsplash.com/photo-1596422846543-75c6fc197f07?w=900&q=70', emirates: LME + 'photo-1512453979798-5ea266f8880c.jpg' };
const JOURNEYS = [['Heritage & Hills', 'Sri Lanka', '10 days', 'Sigiriya Rock Fortress · Kandy Temple · Ella train · Yala safari', LME + 'photo-1612862862126-865765df2ded.jpg'], ['Island Bliss', 'Maldives', '7 days', 'Overwater villa · Sunset dolphin cruise · Private sandbank · Spa', LME + 'photo-1573843981267-be1999ff37cd.jpg'], ['Bali & Beyond', 'Indonesia', '12 days', 'Ubud rice terraces · Uluwatu temple · Komodo · Gili islands', LME + 'photo-1555400038-63f5ba517a47.jpg'], ['Desert & Dazzle', 'UAE', '8 days', 'Burj Khalifa · Desert safari · Abu Dhabi mosque · Dubai Marina', LME + 'photo-1518684079-3c830dcef090.jpg']];
// website tour enquiries, for the sales team
V.enquiries = { title: 'Website enquiries', render() {
  if (!UI.enqLoaded) { UI.enqLoaded = true; getDocs(query(collection(db, 'enquiries'), orderBy('createdAt', 'desc'), limit(300))).then(s => { S.enquiries = s.docs.map(d => ({ id: d.id, ...d.data() })); redraw(); }).catch(e => { S.enquiries = []; toast('Could not load: ' + (e.code || e.message)); redraw(); }); }
  const L = S.enquiries || [];
  return `<div class="pagehead"><div><h1>Website enquiries</h1><p class="lead">Tour requests sent from the front page.</p></div><button class="btn s" data-act="enqReload">Reload</button></div><div class="card">${table(['Received', 'Name', 'Contact', 'Trip', 'Notes', 'Status'], L.map(e => `<tr><td class="note">${esc((e.createdAt || '').slice(0, 16).replace('T', ' '))}</td><td><b>${esc(e.name)}</b>${e.company ? `<div class="note">${esc(e.company)}</div>` : ''}</td><td>${esc(e.email)}<div class="note">${esc(e.phone)}</div></td><td>${esc(e.destination)} · ${esc(e.nights)} nights · ${esc(e.adults)}+${esc(e.children)} pax<div class="note">${esc(e.who)} · ${esc(e.arrival || 'dates open')} · ${esc(e.hotel)} · ${esc(e.meals)}</div></td><td class="note">${esc((e.notes || '').slice(0, 160))}</td><td><select data-act-change="enqStatus" data-id="${esc(e.id)}">${['New', 'Contacted', 'Quoted', 'Booked', 'Closed'].map(x => `<option ${x === e.status ? 'selected' : ''}>${x}</option>`).join('')}</select></td></tr>`), 'No enquiries yet.')}</div>`; } };
export async function publicHome() {
  let w = null; try { const s = await getDoc(doc(db, 'settings', 'public')); w = s.exists() ? s.data() : null; } catch (e) { }
  w = { ...W_DEFAULT, why: W_DEFAULT.why.split('\n'), dests: lines(W_DEFAULT.dests).map(l => { const [name, photo, text] = cells(l); return { name, photo, text }; }), offers: [], ...(w || {}) };
  if (!w.hero || w.hero === W_DEFAULT.hero) w.hero = LME + 'photo-1514282401047-d79a71a590e8.jpg';
  const wa = waNo(OFFICES[0][2]); w.email = SITE_EMAIL; w.phone = OFFICES[0][2]; w.address = OFFICES[0][1];
  const social = { ...SOC_DEFAULT, ...Object.fromEntries(Object.entries(w.social || {}).filter(([, v]) => /^https:\/\//.test(v || ''))) };
  const socs = Object.entries(social).filter(([k, v]) => SOC_ICON[k] && v).map(([k, v]) => `<a class="soc" href="${esc(v)}" target="_blank" rel="noopener" aria-label="${k}" title="${k[0].toUpperCase() + k.slice(1)}">${SOC_ICON[k]}</a>`).join('') + (wa ? `<a class="soc" href="https://wa.me/${wa}" target="_blank" rel="noopener" aria-label="WhatsApp" title="WhatsApp">${SOC_ICON.whatsapp}</a>` : '');
  const img = (p, alt) => p ? `<img src="${esc(p)}" alt="${esc(alt)}" loading="lazy">` : '';
  const slogans = ['Open the door to Asia', 'Your destination partner in Sri Lanka, Bali and the Maldives', 'Curated journeys, crafted for your clients', 'Our own team on the ground, every step of the way', 'Net rates, instant quotes, your brand'];
  const nav = [['s-about', 'About us'], ['s-services', 'Services'], ['s-dest', 'Destinations'], ['s-offers', 'Packages'], ['s-team', 'Our team'], ['s-enq', 'Tour enquiry'], ...((w.pay || []).length ? [['s-pay', 'Pay online']] : []), ['s-contact', 'Contact']];
  return `<div class="site td"><div class="s-top"><span>${esc(w.phone || '')} · ${esc(w.email || '')}</span><span class="socs">${socs}</span></div>
  <header class="s-hdr"><img src="logo.png" alt="Le Ceylan Destinations" class="lclogo"><nav>${nav.map(([i, l]) => `<button class="link" data-act="siteGo" data-id="${i}">${l}</button>`).join('')}</nav><div class="row" style="gap:8px"><button class="btn s" data-act="siteGo" data-id="s-enq">Tour enquiry</button>${wa ? `<a class="btn s ghost2" href="https://wa.me/${wa}?text=${encodeURIComponent('Hello Le Ceylan, I would like to book a meeting.')}" target="_blank" rel="noopener">Book a meeting</a>` : ''}<button class="btn p s" data-act="siteGo" data-id="s-login">Agent login</button></div></header>
  <section class="s-hero"${w.hero ? ` style="background-image:linear-gradient(90deg,rgba(20,40,60,.82),rgba(20,40,60,.25)),url('${esc(w.hero)}')"` : ''}><div class="s-hero-in"><div class="s-copy"><p class="s-kick light">Destination management company · GCC &amp; MENA</p><h1 class="rot">${slogans.map((t, i) => `<span style="animation-delay:${i * 4}s">${esc(t)}</span>`).join('')}</h1><p>${esc(w.sub)}</p><div class="row" style="gap:10px;flex-wrap:wrap"><a class="btn big" href="#/register">Agent sign up</a><button class="btn big ghost" data-act="siteGo" data-id="s-enq">Send a tour enquiry</button></div></div>
  ${!window.LC_AGENT_LOGIN_HERE ? `<div class="s-login" id="s-login"><h2>Agents log in</h2><p>Sign in to the Le Ceylan agent portal for net rates, packages, quotations and your bookings.</p><a class="btn p big" style="width:100%;text-align:center" href="${window.LC_AGENT_URL}">Go to the agent portal →</a><p style="margin-top:10px"><a class="link" href="#/register">New agency? Register</a></p></div>` : `<div class="s-login" id="s-login"><form id="loginForm" method="post" action="#" autocomplete="on"><h2 id="lgWho">Agents Log in</h2><label>Email<input name="email" type="email" autocomplete="username" required></label><label>Password<input name="password" type="password" autocomplete="current-password" required></label><div class="err" id="loginErr"></div><button class="btn p big" type="submit" style="width:100%">Sign in</button><div class="row" style="justify-content:space-between;margin-top:8px"><button class="link" type="button" data-act="forgot">Forgot password?</button><a class="link" href="#/register">New agency? Register</a></div></form></div>`}</div></section>
  <div class="s-strip">${(w.dests || []).map(d => `<span>${esc(d.name)}</span>`).join('<i>•</i>')}</div>
  <section class="s-sec" id="s-about"><div class="s-about2"><div><p class="s-kick">About our company</p><h2 style="text-align:left">Your partner on the ground in Asia</h2><p class="s-lead">${esc(w.about)}</p><ul class="s-why">${(w.why || []).map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>
  <div class="s-stats">${[['4', 'companies: UAE, Sri Lanka, Bali and Curative'], ['5+', 'destinations across Asia'], ['24/7', 'support while your guests travel'], ['عربي', 'Arabic-speaking team']].map(([b, t]) => `<div><b>${b}</b><span>${t}</span></div>`).join('')}</div></div></section>
  <section class="s-sec alt" id="s-services"><p class="s-kick">What we do</p><h2>Our services</h2><div class="s-svc">${SERVICES.map(([t, d, p, pos]) => `<div class="s-svc-c"${p ? ` style="background-image:linear-gradient(180deg,rgba(20,40,60,0) 35%,rgba(20,40,60,.85)),url('${p}');background-position:${pos || 'center 30%'}"` : ''}><b>${esc(t)}</b><p>${esc(d)}</p></div>`).join('')}</div></section>
  <section class="s-sec" id="s-dest"><p class="s-kick">Where we operate</p><h2>Destinations</h2><div class="s-grid">${(w.dests || []).map(d => ({ ...d, photo: DEST_PHOTO[(d.name || '').toLowerCase()] || d.photo })).map(d => `<div class="s-card">${d.photo ? img(d.photo, d.name) : `<div class="s-ph-empty">${esc(d.name)}</div>`}<div class="s-cb"><b>${esc(d.name)}</b><p>${esc(d.text || '')}</p></div></div>`).join('')}</div></section>
  <section class="s-sec alt" id="s-offers"><p class="s-kick">Ready to sell</p><h2>Discover our travel packages</h2>${(w.offers || []).length ? `<div class="s-grid">${w.offers.map(o => `<div class="s-card">${o.photo ? img(o.photo, o.title) : `<div class="s-ph-empty">${esc(o.destination)}</div>`}<div class="s-cb">${o.badge ? `<span class="tag bad">${esc(o.badge)}</span>` : ''}<b>${esc(o.title)}</b><p>${esc([o.destination, o.nights ? o.nights + ' nights / ' + (num(o.nights) + 1) + ' days' : ''].filter(Boolean).join(' · '))}</p><div class="s-inc">${['Hotel', 'Transfers', 'Sightseeing', 'Breakfast'].map(x => `<span>${x}</span>`).join('')}</div><div class="row" style="gap:8px;margin-top:10px"><button class="btn s p" data-act="siteGo" data-id="s-enq">Get a quote</button><a class="btn s" href="#/register">Agent prices</a></div></div></div>`).join('')}</div>` : `<div class="s-grid">${JOURNEYS.map(([t, d, days, inc, ph]) => `<div class="s-card">${img(ph, t)}<div class="s-cb"><span class="tag">${esc(d)}</span><b>${esc(t)}</b><p>${esc(days)}</p><div class="s-inc">${inc.split(' · ').map(x => `<span>${esc(x)}</span>`).join('')}</div><div class="row" style="gap:8px;margin-top:10px"><button class="btn s p" data-act="siteGo" data-id="s-enq">Get a quote</button><a class="btn s" href="#/register">Agent prices</a></div></div></div>`).join('')}</div>`}</section>
  <section class="s-sec"><p class="s-kick">Our aspiration</p><h2>Mission, vision and goals</h2><div class="s-mvg">${[['Our mission', 'To give travel agents a reliable local partner: fair net rates, fast answers and guests who come home happy.'], ['Our vision', 'To be the leading Arab-friendly destination management company for Asia, with our own teams in every destination we sell.'], ['Our goals', 'More destinations, faster online booking for agents, and the same personal care for every guest.']].map(([t, d]) => `<div><b>${t}</b><p>${d}</p></div>`).join('')}</div></section>
  <section class="s-sec alt" id="s-team"><div class="s-mg"><div class="s-mg-ph"><img src="img/team.jpg" alt="Le Ceylan team welcoming guests at the airport" loading="lazy"></div><div><p class="s-kick">Meet our team</p><h2 style="text-align:left">People who know every road</h2><p class="s-lead">Every guest is welcomed at the airport by Le Ceylan staff with fresh orchid garlands, and looked after by our own reservations, operations and guiding team in Dubai, Colombo and Bali, in Arabic and English.</p></div></div></section>
  <section class="s-sec" id="s-enq"><p class="s-kick">Plan a trip</p><h2>Tour enquiry</h2><form id="enqForm" class="s-enq"><div class="grid">
    <label>Travelling as<select name="who">${['Couple', 'Family', 'Group', 'Friends', 'Just me'].map(x => `<option>${x}</option>`).join('')}</select></label>
    <label>Destination<select name="destination">${(w.dests || []).map(d => `<option>${esc(d.name)}</option>`).join('')}<option>Other</option></select></label>
    <label>Arrival date<input name="arrival" type="date"></label><label>Nights<input name="nights" type="number" min="1" max="60" value="5"></label>
    <label>Adults<input name="adults" type="number" min="1" max="500" value="2"></label><label>Children<input name="children" type="number" min="0" max="500" value="0"></label>
    <label>Hotels<select name="hotel">${['4 star', '5 star / luxury', '3 star', 'Villa / apartment', 'No hotel'].map(x => `<option>${x}</option>`).join('')}</select></label><label>Meals<select name="meals">${['Breakfast', 'Half board', 'Full board', 'No meals'].map(x => `<option>${x}</option>`).join('')}</select></label>
    <label>Your name<input name="name" required></label><label>Company / agency (optional)<input name="company"></label><label>Email<input name="email" type="email" required></label><label>Phone / WhatsApp<input name="phone" required></label>
    <label>Nationality<input name="nationality" data-country></label><label>Country of residence<input name="country" data-country></label></div>
    <label style="display:block;margin-top:10px">What would you like?<textarea name="notes" rows="3" placeholder="Places, activities, budget, special occasions…"></textarea></label>
    <div class="err" id="enqErr"></div><button class="btn p big" type="submit">Request tour</button></form></section>
  <section class="s-sec alt" id="s-contact"><p class="s-kick">Our offices</p><h2>Contact us</h2><div class="s-offices">${OFFICES.map(([c, ad, ph]) => `<div class="s-off"><b>${esc(c)}</b><p>${esc(ad)}</p><a href="tel:+${waNo(ph)}">${esc(ph)}</a><a class="wa" href="https://wa.me/${waNo(ph)}" target="_blank" rel="noopener">${SOC_ICON.whatsapp} WhatsApp</a></div>`).join('')}</div><p style="text-align:center;margin-top:16px">Email: <a href="mailto:${SITE_EMAIL}">${SITE_EMAIL}</a></p><iframe class="s-map" loading="lazy" title="Office location" src="https://maps.google.com/maps?q=${encodeURIComponent('Sharjah Media City, Sharjah')}&output=embed"></iframe></section>
  ${(w.pay || []).length ? `<section class="s-sec" id="s-pay"><p class="s-kick">Secure payment</p><h2>Pay online</h2><p class="s-lead" style="text-align:center">Pay your Le Ceylan invoice by card, Apple Pay, Google Pay or PayPal. Please write your invoice or tour number in the payment note.</p><div class="s-offices">${w.pay.map(p => `<div class="s-off"><b>${esc(p.name)}</b>${p.paypal ? `<div style="margin:8px 0"><input id="payAmt" type="number" min="1" step="any" placeholder="Amount" style="width:120px"> <select id="payCur"><option>AED</option><option>USD</option></select></div><a class="btn p" href="https://paypal.me/${encodeURIComponent(p.paypal)}" target="_blank" rel="noopener" onclick="var a=document.getElementById('payAmt').value;if(a>0)this.href='https://paypal.me/${encodeURIComponent(p.paypal)}/'+a+document.getElementById('payCur').value">Pay with PayPal</a>` : ''}${p.ziina ? `<a class="btn" style="margin-top:8px" href="${esc(p.ziina)}" target="_blank" rel="noopener">Pay by card (Ziina)</a>` : ''}${p.wio ? `<a class="btn" style="margin-top:8px" href="${esc(p.wio)}" target="_blank" rel="noopener">Pay by card (Wio)</a>` : ''}${p.fee ? `<p class="note" style="margin-top:8px">${esc(p.fee)}</p>` : ''}</div>`).join('')}</div></section>` : ''}
  <section class="s-cta"><h2>Become a Le Ceylan partner agent</h2><p>Get our net rates, ready packages and offers, and book online.</p><a class="btn big" href="#/register">Register now</a></section>
  <footer class="s-foot2"><div><img src="logo.png" alt="Le Ceylan Destinations" class="lclogo"><p>Curated journeys across Sri Lanka, Maldives, Indonesia & the UAE.</p><div class="socs">${socs}</div></div>
  <div><b>Destinations</b>${(w.dests || []).map(d => `<span>${esc(d.name)}</span>`).join('')}</div>
  <div><b>For partners</b><a href="#/register">Agent sign up</a><button class="link" data-act="siteGo" data-id="s-login">Agent login</button><button class="link" data-act="siteGo" data-id="s-enq">Tour enquiry</button></div>
  <div><b>Contact</b>${OFFICES.map(([c, , ph]) => `<a href="https://wa.me/${waNo(ph)}" target="_blank" rel="noopener">${esc(c)}: ${esc(ph)}</a>`).join('')}<a href="mailto:${SITE_EMAIL}">${SITE_EMAIL}</a></div>
  <p class="s-copy2">© ${new Date().getFullYear()} Le Ceylan Destinations. All rights reserved.</p></footer></div>`;
}
