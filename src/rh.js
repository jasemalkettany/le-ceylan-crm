// Agent portal, RateHawk-style layout in Le Ceylan colours:
// home with a search band and an account dashboard, hotel results with filters and a map, and a hotel page with a rooms table.
import { S, UI, $, esc, num, fmt, today, cfg, toast, photoTag, isCurative, CV_DEST } from './core.js';
import { P } from './portal.js';
import { withMedia } from './media.js';
import { coordOf } from './geo.js';
import { redraw, reqModal } from './more.js';
import { money, agentCur, agentMain, conv, AREAS, liveOffers, liveItins, mkAdd, mkBox, mkLabel, soonBox } from './agentx.js';
import { pkgCover, fillHotel } from './pkgphotos.js';
import { pkgFilt, pkgFilterBar, PF_A } from './pkgfilter.js';
import { regionsOf, regionOf, isRegion, mergedRegion } from './regions.js';
/* area filter: a plain area, or a whole region written as R:South coast */
const cityOk = (h, c) => !c || String(c).toLowerCase() === String(h.destination || '').toLowerCase() || (String(c).startsWith('R:') ? regionOf(h.city, h.destination) === c.slice(2) : h.city === c);

const go = h => `href="#/${h}"`;
const portal = () => cfg().portal || {};
const me = () => S.myAgent || {};
const nightsOf = (a, b) => (a && b ? Math.max(0, Math.round((new Date(b) - new Date(a)) / 864e5)) : 0);
const addDays = (d, n) => { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
const nice = d => d ? new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
export const rateBadges = h => [num(h.bkScore) ? `<span class="rh-rate bk" title="Booking.com guest score"><b>${num(h.bkScore).toFixed(1)}</b> Booking.com${num(h.bkReviews) ? ` · ${num(h.bkReviews).toLocaleString()} reviews` : ''}</span>` : '', num(h.taScore) ? `<span class="rh-rate ta" title="Tripadvisor rating"><b>${num(h.taScore).toFixed(1)}</b>/5 Tripadvisor${num(h.taReviews) ? ` · ${num(h.taReviews).toLocaleString()} reviews` : ''}</span>` : ''].filter(Boolean).join('');
const starsH = n => num(n) ? `<span class="rh-stars" aria-label="${num(n)} stars">${'★'.repeat(num(n))}</span>` : '';
const hs = () => { const s = (UI.hs = UI.hs || { dest: '', city: '', cin: '', cout: '', rooms: 1, name: '', stars: '', max: '', sort: 'price', open: {} }); s.meals = s.meals || []; s.starSet = s.starSet || []; s.guests = s.guests || 2; if (!s.cin) { s.cin = addDays(today(), 14); s.cout = addDays(s.cin, 3); } return s; };
const hotels = () => (S.portal || []).filter(d => d.kind === 'hotel' && (!isCurative(me().company) || CV_DEST.includes(d.destination))).map(withMedia).map(fillHotel);
const roomOk = (r, cin) => !cin || ((!r.validFrom || r.validFrom <= cin) && (!r.validTo || r.validTo >= cin));
const perNight = u => /night/i.test(u || '');
const mapSrc = q => `https://maps.google.com/maps?q=${encodeURIComponent(q)}&z=14&output=embed`;
/* distance from the town centre and the airport, when the hotel's map location has coordinates (a Google Maps link or "lat, lng") */
export const hotelXY = h => { const m = String(h.mapQ || '').match(/@?(-?\d{1,2}\.\d{3,}),\s*(-?\d{1,3}\.\d{3,})/); return m ? [+m[1], +m[2]] : null; };
const kmAB = (a, b) => { const R = 6371, r = x => x * Math.PI / 180, dLa = r(b[0] - a[0]), dLo = r(b[1] - a[1]); const x = Math.sin(dLa / 2) ** 2 + Math.cos(r(a[0])) * Math.cos(r(b[0])) * Math.sin(dLo / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); };
function distLine(h) { const p = hotelXY(h); if (!p) return ''; const c = h.city && coordOf(h.city, h.destination), ap = coordOf('Airport', h.destination); const f = v => v < 1 ? Math.round(v * 1000) + ' m' : (v < 10 ? v.toFixed(1) : Math.round(v)) + ' km';
  const out = [c ? `${f(kmAB(p, c))} from ${esc(h.city)} centre` : '', ap ? `${f(kmAB(p, ap))} from the airport (straight line)` : ''].filter(Boolean); return out.length ? `<p class="note" style="margin:-4px 0 8px">${out.join(' · ')}</p>` : ''; }
const mapQ = h => h.mapQ || [h.name, h.address || h.area, h.city, h.destination].filter(Boolean).join(', ');

/* cancellation wording for one rate, given the check-in date */
export function cancelInfo(r, cin) {
  const t = String(r.cancel || '').trim(); const fd = num(r.freeDays);
  if (/non.?ref/i.test(t)) return { cls: 'bad', text: 'Non-refundable' };
  if (fd > 0) {
    if (!cin) return { cls: 'ok', text: `Free cancellation up to ${fd} days before arrival` };
    const dl = addDays(cin, -fd);
    return dl >= today() ? { cls: 'ok', text: `Free cancellation until ${nice(dl)}`, dl } : { cls: 'bad', text: 'Inside cancellation period: charges apply' };
  }
  return t ? { cls: '', text: t } : { cls: '', text: 'Cancellation policy on request' };
}

/* recently viewed hotels, kept in this browser only */
const RKEY = 'lc_recent_hotels';
const recent = () => { try { return JSON.parse(localStorage.getItem(RKEY) || '[]'); } catch (e) { return []; } };
function remember(h, s) { try { const list = [{ id: h.id, name: h.name, city: h.city || h.destination, cin: s.cin, cout: s.cout, rooms: s.rooms }, ...recent().filter(x => x.id !== h.id)].slice(0, 6); localStorage.setItem(RKEY, JSON.stringify(list)); } catch (e) { } }

/* ---------- account dashboard numbers from the agent's bookings ---------- */
function accountStats() {
  const cur = agentMain(), t = today(), soon = addDays(t, 7);
  const st = { notDue: 0, due: 0, overdue: 0, arrivals: 0, dueSoon: 0, cur };
  for (const b of S.bookings || []) {
    if (/cancel/i.test(b.status || '')) continue;
    const paid = (b.payments || []).reduce((s, p) => s + num(p.amount), 0);
    const open = conv(Math.max(0, num(b.sellTotal) - paid), b.currency || cur, cur);
    if (open > 0.5) {
      if (b.dueDate && b.dueDate < t) st.overdue += open;
      else if (b.dueDate && b.dueDate <= soon) { st.due += open; st.dueSoon++; }
      else st.notDue += open;
    }
    if (b.arrival && b.arrival >= t && b.arrival <= soon) st.arrivals++;
  }
  return st;
}
function dashboard() {
  const a = me(), st = accountStats(), c = st.cur, m = v => fmt(Math.round(v), c);
  const unpaid = st.notDue + st.due + st.overdue; const credit = num(a.creditLimit); const wallet = num(a.wallet);
  const rec = recent();
  return `<h2 class="rh-h2">Your account</h2><div class="rh-dash">
  <div class="card rh-stat"><h3>Payments</h3><div class="rh-line"><span>Not yet due</span><b>${m(st.notDue)}</b></div><div class="rh-line"><span>Due in 7 days</span><b>${m(st.due)}</b></div><div class="rh-line ${st.overdue > 0 ? 'hot' : ''}"><span>Overdue</span><b>${m(st.overdue)}</b></div><div class="rh-total"><span>Total unpaid</span><b>${m(unpaid)}</b></div><a class="link" ${go('accounts')}>Statement & invoices →</a></div>
  <div class="card rh-stat"><h3>Coming up</h3><div class="rh-big"><b>${st.arrivals}</b><span>guests arriving in the next 7 days</span></div><div class="rh-big ${st.dueSoon ? 'warn' : ''}"><b>${st.dueSoon}</b><span>payments due in the next 7 days</span></div><a class="link" ${go('bookings')}>My bookings →</a></div>
  <div class="card rh-stat"><h3>Balance & credit</h3><div class="rh-line"><span>Wallet / deposit</span><b>${m(wallet)}</b></div><div class="rh-line"><span>Credit limit</span><b>${credit ? m(credit) : 'Not set'}</b></div>${credit ? `<div class="rh-line ${credit - unpaid < 0 ? 'hot' : ''}"><span>Available credit</span><b>${m(credit - unpaid)}</b></div>` : ''}<p class="note" style="margin:8px 0 0">Need a top-up or a credit limit? Contact your account manager.</p></div>
  </div>${rec.length ? `<h2 class="rh-h2">You recently viewed</h2><div class="rh-recent">${rec.map(r => `<a class="card" href="#/hotel/${esc(r.id)}" data-act="rhOpenRecent" data-id="${esc(r.id)}" data-cin="${esc(r.cin || '')}" data-cout="${esc(r.cout || '')}"><b>${esc(r.name)}</b><span class="note">${esc(r.city || '')}${r.cin ? ' · ' + nice(r.cin) + ' – ' + nice(r.cout) : ''}</span></a>`).join('')}</div>` : ''}`;
}

/* agent's own markup (RezLive style): shown prices include it, so agents can show their client the selling price */
/* hotel totals with the agent's own profit (same setting as packages), only when they chose to see prices with it */
const mk = (v, cur) => { const s = hs(); if (!UI.amkShow) return v; return mkAdd(v, cur || (cfg().portal || {}).currency || 'USD', { total: 1, pax: (num(s.adults) || num(s.guests) || 2) + num(s.children) }); };
const mkNote = () => UI.amkShow ? ` · incl. your profit (${mkLabel()})` : '';
const NATS = ['Emirati', 'Saudi', 'Kuwaiti', 'Qatari', 'Bahraini', 'Omani', 'Jordanian', 'Lebanese', 'Egyptian', 'Iraqi', 'Indian', 'Pakistani', 'Other GCC resident', 'Other'];
const PREFS = [['sea', 'Sea / ocean view', /sea|ocean|beach/i], ['villa', 'Villa', /villa/i], ['pool', 'Private pool', /pool/i], ['suite', 'Suite', /suite/i], ['water', 'Overwater / water villa', /water|lagoon/i], ['family', 'Family room', /family|connecting|two.?bed/i]];
/* ---------- RateHawk-style search bar: destination or hotel name, dates, rooms and guests ---------- */
function qbar(compact) {
  const s = hs(); const hl = hotels();
  const opts = [...new Set([...hl.map(h => h.destination), ...regionsOf('Sri Lanka').map(([r]) => r), ...hl.map(h => h.city).filter(Boolean).map(c => c), ...hl.map(h => h.name)])].filter(Boolean);
  const val = s.q || String(s.city || '').replace(/^R:/, '') || s.dest || '';
  return `<div class="rh-qbar ${compact ? 'c' : ''}"><label class="q"><span>Destination or hotel name</span><input id="qb_q" list="qb_list" value="${esc(val)}" placeholder="Colombo, Bali, Maldives or a hotel" autocomplete="off"><datalist id="qb_list">${opts.map(o => `<option value="${esc(o)}">`).join('')}</datalist></label>
  <label><span>Check-in</span><input id="qb_cin" type="date" value="${esc(s.cin)}" min="${today()}"></label><label><span>Check-out</span><input id="qb_cout" type="date" value="${esc(s.cout)}" min="${today()}"></label>
  <label class="sm"><span>Rooms</span><input id="qb_rooms" type="number" min="1" value="${esc(s.rooms || 1)}"></label><label class="sm"><span>Adults</span><input id="qb_ad" type="number" min="1" value="${esc(s.adults || s.guests || 2)}"></label><label class="sm"><span>Children</span><input id="qb_ch" type="number" min="0" value="${esc(s.children || 0)}"></label>
  <button class="btn p" data-act="qbGo">Search</button>
  <details class="qb-more-d"><summary>More options (nationality)</summary><div class="qb-more"><label><span>Nationality / residency</span><select id="qb_nat">${NATS.map(n => `<option ${n === (s.nat || 'Emirati') ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div></details></div>`;
}
/* ---------- search band with tabs ---------- */
const MAIN_DEST = ['Sri Lanka', 'Bali', 'Maldives', 'Thailand', 'Malaysia'];
const COUNTRIES = ['Sri Lanka', 'Indonesia', 'Maldives', 'Thailand', 'Malaysia', 'UAE'];
const ctyOf = d => d === 'Bali' ? 'Indonesia' : d;
export const BUILD_DEST = [['Sri Lanka', 'slbuild', 'Pick the places and nights. We order the route, choose hotels, car and guide, and write the itinerary.'], ['Indonesia', 'idbuild', 'Bali and beyond: choose your areas and nights, hotels, transfers and tours.']];
export const BUILD_SOON = ['Thailand', 'Malaysia', 'UAE'];
function whereList(cs) { const hl = hotels(); return [...new Set([...cs, ...cs.flatMap(c => regionsOf(c).map(([r]) => r)), ...cs.flatMap(c => AREAS[c] || []), ...hl.map(h => h.city).filter(c => c && c !== 'Bali')])]; }
function whereOf(v, cs) { const q = String(v || '').trim().toLowerCase(); if (!q) return { c: cs[0], ar: '' };
  const c = cs.find(x => x.toLowerCase() === q) || (q === 'bali' ? 'Indonesia' : ''); if (c) return { c, ar: q === 'bali' ? 'Bali' : '' };
  for (const x of cs) { const rg = regionsOf(x).find(([r]) => r.toLowerCase() === q); if (rg) return { c: x, ar: 'R:' + rg[0] }; }
  { const mr = mergedRegion(q); if (mr) return { c: 'Sri Lanka', ar: 'R:' + mr }; }
  for (const x of cs) { const ar = (AREAS[x] || []).find(a => a.toLowerCase() === q); if (ar) return { c: x, ar }; }
  const h = hotels().find(y => (y.city || '').toLowerCase() === q); if (h) return { c: ctyOf(h.destination), ar: h.city };
  const p = cs.find(x => x.toLowerCase().startsWith(q)); return { c: p || cs[0], ar: '' }; }
function searchBand() {
  const s = hs(), tab = UI.rhTab || 'hotels';
  const cs = COUNTRIES.filter(d => !isCurative(me().company) || CV_DEST.includes(d)); const c = cs.includes(ctyOf(s.country || s.dest)) ? ctyOf(s.country || s.dest) : cs[0];
  const types = [['hotels', 'Accommodation'], ['package', 'Ready packages'], ['build', 'Build your package'], ['transport', 'Transfers (soon)'], ['tours', 'Tours & activities (soon)'], ['offline', 'Offline request']];
  const dates = `<label><span>Check-in</span><input id="rb_cin" type="date" value="${esc(s.cin)}" min="${today()}"></label><label><span>Check-out</span><input id="rb_cout" type="date" value="${esc(s.cout)}" min="${today()}"></label>`;
  const who = `<label class="sm"><span>Adults</span><input id="rb_ad" type="number" min="1" value="${esc(s.adults || s.guests || 2)}"></label><label class="sm"><span>Children</span><input id="rb_ch" type="number" min="0" value="${esc(s.children || 0)}"></label>`;
  const where = `<label class="q"><span>Where to?</span><input id="rb_where" list="rb_wl" value="${esc(s.area || c)}" placeholder="Type a country or area" autocomplete="off"><datalist id="rb_wl">${whereList(cs).map(o => `<option value="${esc(o)}">`).join('')}</datalist></label>`;
  const bd = BUILD_DEST.filter(([d]) => cs.includes(d));
  const body = tab === 'hotels' ? qbar() : tab === 'transport' || tab === 'tours' ? `<div class="rh-form one"><p><b>${tab === 'transport' ? 'Transfers' : 'Tours, excursions & activities'} · coming soon.</b> Until then, send us an offline request and we add them to your quotation.</p><a class="btn p" href="#/request/new">Offline request</a></div>` : tab === 'offline' ? `<div class="rh-form one"><p>Groups, special requests or anything not listed: send it to our team.</p><a class="btn p" href="#/request/new">New offline request</a></div>`
    : tab === 'build' ? `<div class="rh-form one rh-build">${bd.map(([d, r]) => `<a class="btn p" href="#/${r}" data-act="buildGo" data-id="${esc(d)}">Build ${/^[AEIOU]/.test(d) ? 'an' : 'a'} ${esc(d)} package</a>`).join('')}${BUILD_SOON.filter(d => cs.includes(d)).map(d => `<span class="btn dis" aria-disabled="true">${esc(d)} · coming soon</span>`).join('')}</div>`
    : `<div class="rh-form rh-form2">${where}${tab === 'transport' || tab === 'tours' ? `<label><span>Date</span><input id="rb_cin" type="date" value="${esc(s.cin)}" min="${today()}"></label>` : dates}${who}<button class="btn p" data-act="rhSearch">Search</button></div>`;
  return `<div class="rh-band"><h1>${esc(portal().headline || 'Welcome')}${me().name ? ', ' + esc(me().name) : ''}</h1><p>${esc(portal().welcome || 'Search packages, hotels, transport and tours in one place.')}</p><div class="rh-types" role="radiogroup" aria-label="What are you looking for?">${types.map(([k, l]) => `<label class="rdot"><input type="radio" name="rhType" data-act-change="rhTabR" data-id="${k}" ${k === tab ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>${body}</div>`;
}

/* full package results: packages for the chosen country and area, valid on the dates, same number of nights first */
P.pkgsearch = { title: 'Packages', render() {
  const s = hs(); const c = ctyOf(s.country || 'Sri Lanka'); const ar = s.area || ''; const n = s.cin && s.cout ? Math.round((new Date(s.cout) - new Date(s.cin)) / 864e5) : 0;
  const inC = o => ctyOf(o.destination) === c || (c === 'Indonesia' && o.destination === 'Bali');
  const inA = o => !ar || [o.title, o.route, o.summary, ...(o.program || []).map(p => p.overnight)].join(' ').toLowerCase().includes(ar.split(' /')[0].replace(' Islands', '').toLowerCase());
  const okDate = o => (!s.cin || !o.validTo || o.validTo >= s.cin) && (!s.cin || !o.startDate || o.startDate <= s.cin);
  let all = [...liveOffers().map(o => [o, 'offer']), ...liveItins().map(o => [o, 'itinerary'])].filter(([o]) => inC(o) && inA(o) && okDate(o));
  const all0 = all; all = pkgFilt(all, x => x[0]); const exact = n ? all.filter(([o]) => !num(o.nights) || num(o.nights) === n) : all; const near = n ? all.filter(([o]) => num(o.nights) && num(o.nights) !== n && Math.abs(num(o.nights) - n) <= 2).sort(([a], [b]) => Math.abs(num(a.nights) - n) - Math.abs(num(b.nights) - n)) : [];
  const card = ([o, k]) => { const ph = pkgCover(o); return `<a class="tcard" href="#/${k}/${esc(o.id)}"><div class="tc-ph">${photoTag(ph)}</div><div class="tc-bd"><b>${esc(o.title)}</b><div class="note">${esc(o.destination || '')}${num(o.nights) ? ' · ' + num(o.nights) + ' nights' : ''}</div>${num(o.priceFrom) ? `<div class="tc-pr">From <strong>${esc(money(o.priceFrom, o.currency))}</strong> <span class="note">${esc(o.priceUnit || 'per person')}</span></div>` : '<div class="note">Price on request</div>'}</div></a>`; };
  return `<div class="pagehead"><div><h1>${esc(ar || c)} packages</h1><p class="lead">${n ? `${n} nights` : 'Any length'}${s.cin ? ` · from ${esc(s.cin)}` : ''} · ${num(s.adults) || 2} adults${num(s.children) ? `, ${num(s.children)} children` : ''}</p></div></div>
  ${all0.length ? pkgFilterBar(all0, x => x[0], all.length) : ''}<div class="tgrid">${exact.map(card).join('') || `<div class="empty">No ${n ? n + '-night ' : ''}package for these dates yet. Send an offline request and we build it for you.<div style="margin-top:10px"><a class="btn p" href="#/request/new">Offline request</a></div></div>`}</div>
  ${near.length ? `<h2 style="margin:24px 0 10px">Similar length</h2><div class="tgrid">${near.map(card).join('')}</div>` : ''}`;
} };

/* home: search band and account dashboard on top, then the existing deals and destinations */
const homeBase = P.home.render;
P.home = { ...P.home, render(...a) {
  const h = homeBase.apply(this, a); const i = h.indexOf('<div class="phero"'), j = h.indexOf('<div class="row" style="margin:22px 0 10px">');
  const top = searchBand() + dashboard();
  return i >= 0 && j > i ? h.slice(0, i) + top + h.slice(j) : top + h;
} };

/* ---------- hotel results ---------- */
function results() {
  const s = hs(); const n = nightsOf(s.cin, s.cout), rooms = Math.max(1, num(s.rooms));
  let res = hotels().filter(h => h.destination === s.dest && cityOk(h, s.city) && (!s.name || (h.name || '').toLowerCase().includes(s.name.toLowerCase())) && (!s.starSet.length || s.starSet.includes(String(num(h.stars)))))
    .map(h => { const rs = (h.rooms || []).filter(r => roomOk(r, s.cin) && (!s.meals.length || s.meals.includes(r.meal || 'Room only')) && (!s.free || cancelInfo(r, s.cin).cls === 'ok')); return { h, rs }; })
    .filter(x => x.rs.length).map(x => { const main = x.rs.filter(r => !r.extra && !/extra (bed|mattress|person|adult|child)|supplement|upgrade|surcharge/i.test(r.service || '')); const best = (main.length ? main : x.rs).reduce((a, b) => (b.price < a.price ? b : a));
      const pr = (s.prefs || []).map(k => PREFS.find(p => p[0] === k)).filter(Boolean); const rq = String(s.rtq || '').toLowerCase();
      const opts = (offersFor(x.h, s) || []).filter(o => !s.meals.length || s.meals.includes(o.meal || 'Room only')).filter(o => (!rq || o.cat.toLowerCase().includes(rq)) && pr.every(p => p[2].test(o.cat))).filter(o => !s.free || cancelInfo((x.h.rooms || []).find(r => String(r.service).includes(o.cat)) || {}, s.cin).cls === 'ok'); const top = opts[0];
      return { ...x, best, opts, top, min: top ? top.total : best.price }; }).filter(x => !nightsOf(s.cin, s.cout) || x.top)
    .filter(x => !(s.rtq || (s.prefs || []).length) || x.top).filter(x => (!num(s.max) || mk(x.min, x.h.currency) <= num(s.max)) && (!num(s.min) || mk(x.min, x.h.currency) >= num(s.min)));
  res.sort(s.sort === 'stars' ? (a, b) => num(b.h.stars) - num(a.h.stars) || a.min - b.min : s.sort === 'name' ? (a, b) => (a.h.name || '').localeCompare(b.h.name || '') : (a, b) => a.min - b.min);
  return { res, n, rooms };
}
const totalFor = (r, n, rooms) => (perNight(r.unit) && !/^Extra night/i.test(r.service || '') && n ? r.price * n * rooms : 0);
/* hotels start with the destination: pick a country, then see all its hotels */
const M_ = 'https://agents.leceylan.ae/media/h/';
const DPH = { Maldives: M_ + 'dhigafaru-island-resort/1.jpg', 'Sri Lanka': M_ + 'ceylon-tea-trails/1.jpg', Indonesia: M_ + 'hanging-gardens-of-bali/1.jpg', Bali: M_ + 'hanging-gardens-of-bali/1.jpg' };
const DNAME = { Indonesia: 'Bali & Indonesia' };
const DORD = ['Maldives', 'Sri Lanka', 'Indonesia', 'Thailand', 'Malaysia', 'UAE'];
const hDests = () => { const c = {}; for (const h of hotels()) if (h.destination) c[h.destination] = (c[h.destination] || 0) + 1; return Object.entries(c).sort(([a], [b]) => ((DORD.indexOf(a) + 1) || 99) - ((DORD.indexOf(b) + 1) || 99)); };
const dChips = cur => `<div class="dchips"><button class="chip" data-act="hDestAll">← All destinations</button>${hDests().map(([d, n]) => `<button class="chip ${d === cur ? 'on' : ''}" data-act="hDestPick" data-id="${esc(d)}">${esc(DNAME[d] || d)} <span class="note">${n}</span></button>`).join('')}</div>`;
function destPicker() { const ds = hDests();
  return `<div class="pagehead"><div><h1>Hotels & resorts</h1><p class="lead">Choose a destination to see all our hotels there.</p></div></div>
  <div class="dpick">${ds.map(([d, n]) => `<a href="#/hotels" data-act="hDestPick" data-id="${esc(d)}">${DPH[d] ? `<img src="${esc(DPH[d])}" alt="" loading="lazy">` : ''}<span><b>${esc(DNAME[d] || d)}</b><em>${n} ${d === 'Maldives' ? 'resorts' : 'hotels'}</em></span></a>`).join('') || '<div class="empty">Our hotel list is being updated. Send us an offline request and we will quote you.</div>'}</div>`; }
const reqCard = h => `<div class="card rh-hotel"><a class="rh-ph" href="#/hotel/${esc(h.id)}">${photoTag((h.photos || [])[0], 'width:100%;height:100%;object-fit:cover;display:block')}</a>
  <div class="rh-info"><div>${starsH(h.stars)}</div><a class="rh-name" href="#/hotel/${esc(h.id)}">${esc(h.name)}</a><div class="note">${esc([h.area, h.city, h.destination].filter(Boolean).join(', '))}</div>${h.description ? `<p class="note" style="margin:6px 0 0">${esc(String(h.description).slice(0, 180))}${String(h.description).length > 180 ? '…' : ''}</p>` : ''}</div>
  <div class="rh-offer"><div class="rh-room"><b>Rates on request</b><div class="note">New contract · our team sends you the best rate within hours</div></div><div class="rh-price"><button class="btn p" data-act="hReq" data-id="${esc(h.id)}">Ask for rates</button><a class="btn s" href="#/hotel/${esc(h.id)}">Details</a></div></div></div>`;
document.addEventListener('click', e => { const a = e.target.closest?.('a[href="#/hotels"]'); if (a && !a.dataset.act) UI.hDestOk = false; }, true);
P.hotels = { title: 'Hotels', render() {
  if (!UI.hDestOk) return destPicker();
  const s = hs(); const all = hotels();
  const dests = [...new Set(all.map(h => h.destination).filter(Boolean))].sort(); if (!s.dest && dests.length) s.dest = dests[0];
  if (s.city && s.city.toLowerCase() === String(s.dest || '').toLowerCase()) s.city = '';
  const cities = [...new Set(all.filter(h => h.destination === s.dest).map(h => h.city).filter(c => c && c.toLowerCase() !== String(s.dest || '').toLowerCase()))].sort();
  const meals = [...new Set(all.filter(h => h.destination === s.dest).flatMap(h => (h.rooms || []).map(r => r.meal || 'Room only')))].sort();
  const { res, n, rooms } = results(); const mapView = s.view === 'map';
  const sel = mapView ? (res.find(x => x.h.id === s.mapH) || res[0]) : null;
  const pn = s.pn === 'night';
  const card = ({ h, rs, best, top, opts }) => { const ci = cancelInfo(best, s.cin); const tot0 = top ? top.total : totalFor(best, n, rooms); const tot = mk(pn && n ? tot0 / n : tot0, h.currency); const guests = (num(s.adults) || num(s.guests) || 2) + num(s.children);
    return `<div class="card rh-hotel ${sel && sel.h.id === h.id ? 'sel' : ''}"><a class="rh-ph" href="#/hotel/${esc(h.id)}">${photoTag((h.photos || [])[0], 'width:100%;height:100%;object-fit:cover;display:block')}</a>
    <div class="rh-info"><div>${starsH(h.stars)}</div>${rateBadges(h) ? `<div class="rh-rates">${rateBadges(h)}</div>` : ''}<a class="rh-name" href="#/hotel/${esc(h.id)}">${esc(h.name)}</a><div class="note">${esc([h.area, h.city, h.destination].filter(Boolean).join(', '))} · <button class="link" data-act="rhMapH" data-id="${esc(h.id)}">Show on map</button></div>${(h.amenities || []).length ? `<div class="rh-amen">${h.amenities.slice(0, 5).map(x => `<span>${esc(x)}</span>`).join('')}</div>` : ''}</div>
    <div class="rh-offer"><div class="rh-room"><b>${esc(top ? top.cat : best.service)}</b><div class="rh-meta"><span>${esc(MEALN[top ? top.meal : best.meal] || (top ? top.meal : best.meal) || 'Room only')}</span><span class="rh-c ${ci.cls}">${esc(ci.text)}</span></div>${opts && opts.length > 1 ? `<div class="note">${opts.length} room and meal options</div>` : ''}</div>
    <div class="rh-price">${tot ? `<b>${esc(money(tot, h.currency))}</b><span class="note">${pn ? 'a night' : `total for ${n} night${n > 1 ? 's' : ''}`} · ${rooms} room${rooms > 1 ? 's' : ''} · ${guests} guest${guests > 1 ? 's' : ''}</span>` : `<span class="note">from</span><b>${esc(money(mk(best.price, h.currency), h.currency))}</b><span class="note">${esc(best.unit || '')} · add dates for the total</span>`}<a class="btn p" href="#/hotel/${esc(h.id)}">Show all rooms</a></div></div></div>`; };
  const compact = s.view === 'compact';
  const quick = (h, opts) => { const ph = (opts || []).slice(0, s.open && s.open[h.id] === 'all' ? 99 : 6);
    return `<table class="tbl rp-tbl rz-rooms"><thead><tr><th>Room</th><th>Meals</th><th>Cancellation</th><th class="num">Total</th><th></th></tr></thead><tbody>${ph.map(o => { const c = cancelInfo((h.rooms || []).find(r => String(r.service).includes(o.cat)) || {}, s.cin); return `<tr><td data-l="Room"><b>${esc(o.cat)}</b></td><td data-l="Meals">${esc(MEALN[o.meal] || o.meal || 'Room only')}</td><td data-l="Cancellation"><span class="rh-c ${c.cls}">${esc(c.text)}</span></td><td data-l="Total" class="num"><b>${esc(money(mk(o.total, h.currency), h.currency))}</b></td><td><button class="btn p s" data-act="hsBook" data-id="${esc(h.id)}" data-k="${esc(o.cat + '|' + o.meal)}">Check availability</button></td></tr>`; }).join('')}</tbody></table>${(opts || []).length > 6 ? `<button class="rp-more" data-act="rzAll" data-id="${esc(h.id)}">${s.open[h.id] === 'all' ? 'Show fewer' : `Show all ${opts.length} rates`}</button>` : ''}`; };
  const row = ({ h, top, opts, best }) => { const open = s.open && s.open[h.id]; const tot = mk(top ? top.total : best.price, h.currency);
    return `<div class="rz-row ${open ? 'open' : ''}"><button class="rz-line" data-act="rzOpen" data-id="${esc(h.id)}"><span class="rz-n">${esc(h.name)}</span><span>${starsH(h.stars)}</span><span class="note">${esc(h.city || h.area || '')}</span><b>${esc(money(tot, h.currency))}</b><span class="note">on request</span></button>
    ${open ? `<div class="rz-body"><div class="rz-top">${photoTag((h.photos || [])[0], 'width:150px;height:96px;object-fit:cover;border-radius:8px')}<div class="note">${esc((h.description || '').slice(0, 260))}${(h.description || '').length > 260 ? '…' : ''}</div><a class="btn s" href="#/hotel/${esc(h.id)}">More details</a></div>${top ? quick(h, opts) : '<p class="note">Add dates to see room prices.</p>'}</div>` : ''}</div>`; };
  const chk = (key, val, label) => `<label class="rh-chk"><input type="checkbox" data-act-change="rhChk" data-id="${key}" value="${esc(val)}" ${(key === 'free' ? s.free : (s[key] || []).includes(val)) ? 'checked' : ''}> ${label}</label>`;
  const reqs = all.filter(h => h.onRequest && h.destination === s.dest && cityOk(h, s.city) && (!s.name || (h.name || '').toLowerCase().includes(s.name.toLowerCase())) && (!s.starSet.length || s.starSet.includes(String(num(h.stars)))));
  return `${dChips(s.dest)}${qbar(true)}<div class="rh-res">
  <aside class="rh-side">
    <div class="card rh-sum"><b>${esc(s.dest || 'Choose a destination')}</b>${s.city ? `<div class="note">${esc(String(s.city).replace(/^R:/, "") + (String(s.city).startsWith("R:") ? " – all areas" : ""))}</div>` : ''}<div class="note">${s.cin ? `${nice(s.cin)} – ${nice(s.cout)}` : 'Any dates'}</div><div class="note">${num(s.rooms) || 1} room${num(s.rooms) > 1 ? 's' : ''} · ${num(s.guests) || 2} guests</div></div>
    <div class="card rh-pn"><h3>Price for</h3><div class="rh-view"><button class="${pn ? '' : 'on'}" data-act="rhPn" data-id="stay">Whole stay</button><button class="${pn ? 'on' : ''}" data-act="rhPn" data-id="night">A night</button></div></div>
    <div class="rh-view"><button class="${compact ? 'on' : ''}" data-act="rhView" data-id="compact">Compact</button><button class="${mapView || compact ? '' : 'on'}" data-act="rhView" data-id="list">List view</button><button class="${mapView ? 'on' : ''}" data-act="rhView" data-id="map">Map view</button></div>
    <button class="btn rh-fbtn" data-act="rhFilt">${s.showF ? 'Hide filters' : 'Filters'}</button><div class="card rh-filt ${s.showF ? 'show' : ''}"><h3>Hotel name</h3><input id="rf_name" value="${esc(s.name)}" placeholder="For example, Cinnamon" data-act-change="rhName">
    ${cities.length ? (() => { const regs = regionsOf(s.dest); if (!regs.length) return `<h3>Area</h3><select data-act-change="rhCity"><option value="">All areas</option>${cities.map(c => `<option ${c === s.city ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>`;
      const cnt = c => all.filter(h => h.destination === s.dest && h.city === c).length; const byR = regs.map(([r]) => [r, cities.filter(c => regionOf(c, s.dest) === r)]).filter(([, cs]) => cs.length); const other = cities.filter(c => !regionOf(c, s.dest)); const curR = String(s.city || '').startsWith('R:') ? s.city.slice(2) : regionOf(s.city, s.dest);
      return `<h3>Area</h3><select data-act-change="rhCity"><option value="">All of ${esc(s.dest)}</option>${byR.map(([r, cs]) => `<optgroup label="${esc(r)}"><option value="R:${esc(r)}" ${s.city === 'R:' + r ? 'selected' : ''}>${esc(r)} – all areas</option>${cs.map(c => `<option value="${esc(c)}" ${c === s.city ? 'selected' : ''}>${esc(r)} · ${esc(c)}</option>`).join('')}</optgroup>`).join('')}${other.map(c => `<option value="${esc(c)}" ${c === s.city ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
      <div class="rgn">${byR.map(([r, cs]) => `<div class="rgn-r ${curR === r ? 'on' : ''}"><button class="link" data-act="rhArea" data-id="R:${esc(r)}"><b>${esc(r)}</b> <span class="note">${cs.reduce((a, c) => a + cnt(c), 0)}</span></button>${curR === r ? `<div class="rgn-a">${cs.map(c => `<button class="link ${c === s.city ? 'on' : ''}" data-act="rhArea" data-id="${esc(c)}">${esc(c)} <span class="note">${cnt(c)}</span></button>`).join('')}</div>` : ''}</div>`).join('')}</div>`; })() : ''}
    <h3>Room type</h3><input value="${esc(s.rtq || '')}" placeholder="Deluxe, suite, villa…" data-act-change="rzRtq">
    <h3>Preferences</h3>${PREFS.map(([k, l]) => `<label class="rh-chk"><input type="checkbox" data-act-change="rzPref" data-id="${k}" ${(s.prefs || []).includes(k) ? 'checked' : ''}> ${l}</label>`).join('')}
    <h3>Sort by</h3><select data-act-change="rhSort">${[['price', 'Lowest price'], ['stars', 'Stars'], ['name', 'Name']].map(([v, l]) => `<option value="${v}" ${v === s.sort ? 'selected' : ''}>${l}</option>`).join('')}</select>
    ${meals.length ? `<h3>Meals</h3>${meals.map(m => chk('meals', m, esc(m))).join('')}` : ''}
    <h3>Star rating</h3>${[5, 4, 3, 2].map(x => chk('starSet', String(x), starsH(x))).join('')}
    <h3>Cancellation</h3>${chk('free', '1', 'Free cancellation')}
    <h3>Price (${esc(agentCur())})</h3><div class="rz-pr"><input type="number" value="${esc(s.min || '')}" placeholder="From" data-act-change="rzMin"><input type="number" value="${esc(s.max)}" placeholder="To" data-act-change="rhMax"></div>
    ${s.name || s.city || s.meals.length || s.starSet.length || s.free || num(s.max) || num(s.min) || s.rtq || (s.prefs || []).length ? `<button class="btn s" style="margin-top:12px;width:100%" data-act="rhClear">Clear filters</button>` : ''}</div>
  </aside>
  <section class="rh-list ${mapView ? 'withmap' : ''}"><div class="card rh-head"><h1>${esc(String(s.city || '').replace(/^R:/, '') + (String(s.city || '').startsWith('R:') ? ' – all areas' : '') || s.dest || 'Hotels')}: ${res.length} ${res.length === 1 ? 'hotel' : 'hotels'}</h1><p class="note">${n ? `${nice(s.cin)} – ${nice(s.cout)} · ${n} night${n > 1 ? 's' : ''} · ` : ''}Your agency prices${mkNote()}. Extra guests, children, season surcharges and transfers are included.</p>${(() => { const bl = hotels().filter(h => h.destination === s.dest && stayIssue(h, s.cin, s.cout)); const n0 = nightsOf(s.cin, s.cout); const shown = new Set(res.map(x => x.h.id)); const minOf = h => { const ns = (h.rooms || []).map(r => (String(r.service).match(/^(\d+)-night package/) || [])[1]).filter(Boolean).map(Number); return ns.length ? Math.min(...ns) : 0; };
      const more = n0 ? hotels().filter(h => h.destination === s.dest && (!s.city || h.city === s.city) && !shown.has(h.id) && !stayIssue(h, s.cin, s.cout) && minOf(h) > n0) : []; const need = more.length ? Math.min(...more.map(minOf)) : 0;
      return (bl.length ? `<div class="warn" style="margin-top:8px">${bl.length} hotel${bl.length > 1 ? 's are' : ' is'} not shown for these dates: ${esc(stayIssue(bl[0], s.cin, s.cout))}</div>` : '') + (more.length ? `<div class="warn" style="margin-top:8px">${more.length} more hotel${more.length > 1 ? 's' : ''} (${esc(more.map(h => h.name).join(', '))}) sell packages from ${need} nights. <button class="btn s p" data-act="rhNights" data-id="${need}">Search ${need} nights</button></div>` : ''); })()}</div>
    <div class="${mapView ? 'rh-split' : ''}"><div>${compact && !mapView ? `<div class="card rz-list"><div class="rz-head"><span>Hotel</span><span>Stars</span><span>Area</span><span>From</span><span>Availability</span></div>${res.map(row).join('')}</div>` : ''}${(compact && !mapView ? [] : res).map(card).join('')}${reqs.length ? `<h2 style="margin:18px 0 10px">${reqs.length} more ${s.dest === 'Maldives' ? 'resort' : 'hotel'}${reqs.length > 1 ? 's' : ''} · rates on request</h2>${reqs.map(reqCard).join('')}` : ''}${res.length || reqs.length ? '' : (all.length ? '<div class="empty">No hotels match. Try another area or clear a filter.</div>' : `<div class="empty">${S.me?._preview ? 'No hotels are published yet. Add hotel rates in Rates & supply, then press Publish in Admin → Agent portal.' : 'Our hotel list is being updated. Send us an offline request and we will quote you.'}</div>`)}</div>
    ${mapView ? `<div class="rh-map card">${sel ? `<iframe title="Map of ${esc(sel.h.name)}" src="${esc(mapSrc(mapQ(sel.h)))}" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe><div class="rh-mapcap"><b>${esc(sel.h.name)}</b> <a class="link" href="#/hotel/${esc(sel.h.id)}">Open</a></div>` : '<div class="empty">No hotel to show.</div>'}</div>` : ''}</div>
  </section></div>`;
} };

/* ---------- hotel page ---------- */
/* ---------- stay price calculator: nights by season, extra adults, children, surcharges, meal plans, transfers ---------- */
const dAdd = (d, n) => { const t = new Date(d + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const covers = (r, d) => (!r.validFrom || r.validFrom <= d) && (!r.validTo || r.validTo >= d);
const catOf = sv => String(sv || '').replace(/\s*\((q4 campaign|campaign[^)]*|low[^)]*|high[^)]*|peak[^)]*|season[^)]*|shoulder[^)]*|regular[^)]*|green[^)]*|w2\d|s2\d|winter[^)]*|summer[^)]*)\)/ig, '').trim();
const MEALN = { RO: 'Room only – No meals', BB: 'Bed & breakfast', HB: 'Half board', FB: 'Full board', AI: 'All inclusive' };
function suppKind(r) { if (r.kind) return r.kind; const t = r.service || ''; const ch = /child/i.test(t) ? 'mealChild:' : 'meal:';
  if (/surcharge/i.test(t)) return 'surcharge'; if (/seaplane|speedboat|transfer/i.test(t)) return /child/i.test(t) ? 'transferChild' : 'transfer';
  if (/half board|\bHB\b/i.test(t)) return ch + 'HB'; if (/full board|\bFB\b/i.test(t)) return ch + 'FB'; if (/all inclusive|\bAI\b/i.test(t)) return ch + 'AI';
  if (/child/i.test(t) && !/adult|12\+/i.test(t)) return 'child'; if (/extra (bed|mattress|person|adult)|adult/i.test(t)) return 'adult'; return 'other'; }
const perPkg = r => /package/i.test(r.unit || '');
/* contract stay rules: minimum nights per arrival period, and dates the hotel does not allow check-out (Maldives: 30 Dec – 1 Jan, always) */
const niceS = d => new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
export function stayIssue(h, cin, cout) { if (!cin || !cout) return '';
  const md = cout.slice(5); if (/maldiv/i.test(h.destination || '') && ['12-30', '12-31', '01-01'].includes(md)) return 'Check-out is not possible on 30 Dec, 31 Dec or 1 Jan in the Maldives. Please change the dates.';
  const no = (h.noOut || []).find(r => cout >= r.from && cout <= r.to); if (no) return `Check-out is not possible between ${niceS(no.from)} and ${niceS(no.to)} at this hotel. Please change the dates.`;
  const n = nightsOf(cin, cout); const m = (h.minStay || []).filter(r => cin >= r.from && cin <= r.to).sort((a, b) => b.nights - a.nights)[0];
  if (m && n < m.nights) return `Minimum stay ${m.nights} nights for arrivals ${niceS(m.from)} – ${niceS(m.to)}. Please add ${m.nights - n} night${m.nights - n > 1 ? 's' : ''}.`;
  return ''; }
export function stayQuote(h, q) {
  { const iss = stayIssue(h, q.cin, q.cout); if (iss) { const out0 = stayQuote0(h, q) || []; return out0.map(x => ({ ...x, ok: false, how: iss, lines: [], total: 0 })); } }
  return stayQuote0(h, q); }
function stayQuote0(h, q) {
  const n = nightsOf(q.cin, q.cout); if (!n) return null; const R = Math.max(1, num(q.rooms)), A = Math.max(1, num(q.adults) || 2), C = num(q.children);
  const dates = Array.from({ length: n }, (_, i) => dAdd(q.cin, i)); const all = h.rooms || [];
  const base0 = all.filter(r => !r.extra && !/extra (bed|mattress|person|adult|child)|supplement|surcharge/i.test(r.service || '')), sup = all.filter(r => !base0.includes(r));
  // contracts with separate SGL / DBL / TPL rates: use the one that fits the guests per room
  const OCC = /\s*\((SGL|SINGLE|DBL|DOUBLE|TWN|TWIN|TPL|TRIPLE)\)/i; const tagOf = sv => { const m = String(sv || '').match(OCC); if (!m) return ''; const t = m[1].toUpperCase(); return /^S/.test(t) ? 'S' : /^(TPL|TRIPLE)/.test(t) ? 'T' : 'D'; };
  const per = Math.ceil(A / R), want = per <= 1 ? 'S' : per === 2 ? 'D' : 'T'; const tagsBy = {};
  base0.forEach(r => { const t = tagOf(r.service); if (t) { const k = String(r.service).replace(OCC, '') + '|' + (r.meal || ''); (tagsBy[k] = tagsBy[k] || new Set()).add(t); } });
  const chosen = {}; for (const [k, ts] of Object.entries(tagsBy)) chosen[k] = ts.has(want) ? want : ts.has('D') ? 'D' : [...ts][0];
  const tplCat = new Set();
  const base = base0.filter(r => { const t = tagOf(r.service); if (!t) return true; const k = String(r.service).replace(OCC, '') + '|' + (r.meal || ''); if (chosen[k] === 'T') tplCat.add(catOf(String(r.service).replace(OCC, ''))); return chosen[k] === t; }).map(r => tagOf(r.service) ? { ...r, service: String(r.service).replace(OCC, '') } : r);
  const pick = (kind, cat, d) => { const c = sup.filter(r => suppKind(r) === kind && covers(r, d || q.cin)); if (!c.length) return null; const lc = String(cat || '').toLowerCase();
    return c.find(r => lc && String(r.service).toLowerCase().includes(lc)) || (kind === 'surcharge' ? (c.find(r => (/pool villa|private pool/i.test(cat) ? /villa/i : /bunk|dorm/i.test(cat) ? /bunk/i : /rooms/i).test(r.service)) || c[0]) : c.find(r => !/·/.test(r.service)) || c[0]); };
  const groups = {};
  for (const r of base) { const m = String(r.service).match(/^(\d+)-night package · (.+)$/); const xn = String(r.service).match(/^Extra night · (.+)$/); const up = /^Upgrade from/i.test(r.service);
    if (up) continue; const cat = m ? m[2] : xn ? xn[1] : catOf(r.service); const key = cat + '|' + (r.meal || ''); const g = groups[key] = groups[key] || { cat, meal: r.meal || '', nightly: [], pkgs: [], xn: [] };
    if (m) g.pkgs.push({ N: +m[1], r }); else if (xn) g.xn.push(r); else g.nightly.push(r); }
  const out = [];
  for (const g of Object.values(groups)) {
    let room = 0, ok = true, how = '', minN = 0;
    if (g.pkgs.length) { const cands = g.pkgs.filter(p => p.N <= n && covers(p.r, q.cin)).sort((a, b) => b.N - a.N); minN = Math.min(...g.pkgs.map(p => p.N));
      if (!cands.length) { ok = false; how = `Minimum ${minN} nights`; } else { const p = cands[0]; room = p.r.price; how = `${p.N}-night package`;
        for (let i = p.N; i < n; i++) { const x = g.xn.find(r => covers(r, dates[i])); if (!x) { ok = false; how = 'Extra night on request'; break; } room += x.price; } if (ok && n > p.N) how += ` + ${n - p.N} extra night${n - p.N > 1 ? 's' : ''}`; } }
    else { for (const d of dates) { const r = g.nightly.find(x => covers(x, d)); if (!r) { ok = false; how = 'Not available on some nights'; break; } room += r.price; } if (ok) how = `${n} night${n > 1 ? 's' : ''}`; }
    if (!ok) { out.push({ ...g, ok, how, total: 0, lines: [] }); continue; }
    const lines = [[`${g.cat} · ${how} × ${R} room${R > 1 ? 's' : ''}`, room * R]];
    // peak / high season surcharges, per room per night
    let sc = 0; for (const d of dates) { const r = pick('surcharge', g.cat, d); if (r) sc += r.price; } if (sc) lines.push(['Season surcharges', sc * R]);
    // extra adults beyond 2 per room
    const E = Math.max(0, A - (tplCat.has(g.cat) ? 3 : 2) * R); if (E) { if (g.pkgs.length) { const pk = g.pkgs.filter(p => p.N <= n).sort((a, b) => b.N - a.N)[0]; const ra = pick('adult', `${pk.N}-night package · ${g.cat}`); const rx = pick('adult', `Extra night · ${g.cat}`); const v = (ra ? ra.price : NaN) + (n - pk.N) * (rx ? rx.price : 0); lines.push([`Extra adult × ${E}`, isNaN(v) ? NaN : v * E]); }
      else { let v = 0, miss = false; for (const d of dates) { const r = pick('adult', g.cat, d); if (!r) { miss = true; break; } v += r.price; } lines.push([`Extra adult / extra bed × ${E}`, miss ? NaN : v * E]); } }
    // children
    if (C) { const r0 = g.pkgs.length ? pick('child', `${(g.pkgs.filter(p => p.N <= n).sort((a, b) => b.N - a.N)[0] || {}).N}-night package · ${g.cat}`) : pick('child', g.cat);
      if (!r0 && /sri lanka|indonesia|bali/i.test(h.destination || '')) { lines.push(q.cbed === 'bed' ? [`Child × ${C} with extra bed (50% of adult rate)`, room / 2 * 0.5 * C] : [`Child × ${C} sharing with parents (25% of adult rate)`, room / 2 * 0.25 * C]); }
      else if (!r0) lines.push([`Child × ${C} (rate on request)`, NaN]); else { const v = perPkg(r0) ? r0.price + (n - (g.pkgs.filter(p => p.N <= n).sort((a, b) => b.N - a.N)[0]?.N || n)) * ((pick('child', `Extra night · ${g.cat}`) || {}).price || 0) : /stay/i.test(r0.unit || '') ? r0.price : dates.reduce((s2, d) => s2 + ((pick('child', g.cat, d) || r0).price), 0); if (/green tax/i.test(r0.service || '') && /maldiv/i.test(h.destination || '')) { // kids stay, transfer and eat free (up to 2 sharing with parents): only the green tax per night; the package child rate applies from the 3rd child
          const gt = (pick('child', `Extra night · ${g.cat}`) || {}).price || 12; const free = Math.min(C, 2), more = C - free;
          lines.push([`Child × ${free} sharing with parents · green tax only`, gt * n * free]); if (more) lines.push([`Extra child × ${more}`, v * more]); }
        else lines.push([`Child × ${C}${r0.price ? '' : ' (free)'}`, v * C]); } }
    // meal plan upgrade
    if (q.meal && q.meal !== g.meal) { const r = pick('meal:' + q.meal, g.cat); if (r) { const rc = C ? pick('mealChild:' + q.meal, g.cat) : null; lines.push([`${MEALN[q.meal] || q.meal} supplement × ${A} adult${A > 1 ? 's' : ''}`, r.price * n * A]); if (C) lines.push([`${MEALN[q.meal] || q.meal} supplement × ${C} child${C > 1 ? 'ren' : ''}`, (rc ? rc.price : r.price) * n * C]); } else continue; }
    // resort transfers (Maldives)
    const ta = pick('transfer'), tc = pick('transferChild'); if (ta) lines.push([`${/seaplane/i.test(ta.service) ? 'Return seaplane' : 'Return speedboat'} × ${A} adult${A > 1 ? 's' : ''}`, ta.price * A]); if (tc && C) lines.push([`Transfer × ${C} child${C > 1 ? 'ren' : ''}`, tc.price * C]);
    if (h.pkgMk && num(h.pkgMk.v)) { const pm = h.pkgMk; const add = pm.m === 'pct' ? lines.reduce((s2, l) => s2 + (isNaN(l[1]) ? 0 : l[1]), 0) * num(pm.v) / 100 : pm.m === 'pp' ? num(pm.v) * A : num(pm.v) * R; lines[0][1] += add; } // the package profit, once per stay
    const bad = lines.some(l => isNaN(l[1])); out.push({ ...g, meal: q.meal && pick('meal:' + q.meal, g.cat) ? q.meal : g.meal, ok: true, how, lines, total: lines.reduce((s2, l) => s2 + (isNaN(l[1]) ? 0 : l[1]), 0), bad });
  }
  return out.sort((a, b) => (b.ok - a.ok) || a.total - b.total);
}
/* every bookable option for the search: each room category with each meal plan, total for the whole stay, supplements included */
export function offersFor(h, s) {
  const base = { cin: s.cin, cout: s.cout, rooms: num(s.rooms) || 1, adults: num(s.adults) || num(s.guests) || 2, children: num(s.children), cbed: s.cbed || 'share' };
  if (!nightsOf(base.cin, base.cout)) return null; const seen = new Set(), out = [];
  for (const m of ['', ...mealOptions(h)]) for (const x of stayQuote(h, { ...base, meal: m }) || []) { if (!x.ok) continue; const k = x.cat + '|' + x.meal; if (seen.has(k)) continue; seen.add(k); out.push(x); }
  return out.sort((a, b) => a.total - b.total);
}
function mealOptions(h) { const m = new Set((h.rooms || []).filter(r => !r.extra && r.meal).map(r => r.meal)); (h.rooms || []).forEach(r => { const k = suppKind(r); if (k.startsWith('meal:')) m.add(k.slice(5)); }); return ['RO', 'BB', 'HB', 'FB', 'AI'].filter(x => m.has(x)); }
function calcCard(h, s) {
  const q = { cin: s.cin, cout: s.cout, rooms: s.rooms || 1, adults: s.adults || s.guests || 2, children: s.children || 0, meal: s.meal || '', cbed: s.cbed || 'share' }; const meals = mealOptions(h);
  const res = stayQuote(h, q); const cur = h.currency;
  const form = `<div class="rc-form"><label>Check-in<input id="rc_cin" type="date" value="${esc(q.cin || '')}" min="${today()}"></label><label>Check-out<input id="rc_cout" type="date" value="${esc(q.cout || '')}" min="${today()}"></label><label>Rooms<input id="rc_rooms" type="number" min="1" value="${esc(q.rooms)}"></label><label>Adults<input id="rc_ad" type="number" min="1" value="${esc(q.adults)}"></label><label>Children<input id="rc_ch" type="number" min="0" value="${esc(q.children)}"></label>${/sri lanka|indonesia|bali/i.test(h.destination || '') ? `<label>Child bed<select id="rc_cbed"><option value="share" ${q.cbed !== 'bed' ? 'selected' : ''}>Sharing with parents</option><option value="bed" ${q.cbed === 'bed' ? 'selected' : ''}>Extra bed</option></select></label>` : ''}${meals.length > 1 ? `<label>Meal plan<select id="rc_meal"><option value="">As contracted</option>${meals.map(m => `<option value="${m}" ${m === q.meal ? 'selected' : ''}>${esc(MEALN[m] || m)}</option>`).join('')}</select></label>` : ''}<button class="btn p" data-act="rcCalc">Calculate</button></div>`;
  const body = !res ? '<p class="note">Choose the dates to see the total for your stay.</p>' : res.map(x => `<div class="rc-row ${x.ok ? '' : 'na'}"><div><b>${esc(x.cat)}</b><div class="note">${esc(MEALN[x.meal] || x.meal || '')} · ${esc(x.how)}</div>${x.ok ? `<div class="rc-lines">${x.lines.map(([k, v]) => `<div class="kvrow"><span>${esc(k)}</span><b>${isNaN(v) ? 'on request' : esc(money(v, cur))}</b></div>`).join('')}</div>` : ''}</div><div class="rc-tot">${x.ok ? `<b>${esc(money(x.total, cur))}</b><span class="note">${x.bad ? 'some items on request' : 'total for your stay'}</span><button class="btn s p" data-act="hsReq" data-id="${esc(h.id)}" data-k="${(h.rooms || []).findIndex(r => catOf(r.service) === x.cat || String(r.service).endsWith(x.cat))}">Request</button>` : '<span class="note">Not available</span>'}</div></div>`).join('');
  const supL = (h.rooms || []).filter(r => (r.extra || r.kind || /extra|child|supplement|seaplane|speedboat|transfer|board|inclusive|green tax/i.test(r.service || '')) && !/extra night/i.test(r.service || '') && roomOk(r, q.cin || today())); const sk = new Set();
  const supBox = supL.length ? `<h2 style="margin-top:16px">Supplements <span class="sub">already included in the totals above when they apply</span></h2><table class="tbl oftbl"><thead><tr><th>Supplement</th><th>Charged</th><th class="num">Price</th></tr></thead><tbody>${supL.filter(r => { const k = r.service + '|' + r.price; if (sk.has(k)) return false; sk.add(k); return true; }).map(r => `<tr><td>${esc(r.service)}${r.validFrom ? `<div class="note">${esc(nice(r.validFrom))} – ${esc(nice(r.validTo))}</div>` : ''}</td><td>${esc(r.unit || '')}</td><td class="num">${num(r.price) ? esc(money(r.price, cur)) : 'Free'}</td></tr>`).join('')}</tbody></table>` : '';
  return `<div class="card" id="rcCard"><h2>Price for your stay <span class="sub">extra adults, children, season surcharges${meals.length > 1 ? ', meal plans' : ''} and transfers added automatically</span></h2>${form}<div class="rc-list">${body}</div>${supBox}</div>`;
}

P.hotel = { title: 'Hotel', render(id) {
  const h = hotels().find(x => x.id === id); if (!h) return '<div class="empty">This hotel is not available. <a href="#/hotels">Back to hotels</a></div>';
  if (h.onRequest) { const ph = h.photos || []; return `${dChips(h.destination)}<h1 style="margin:4px 0 2px">${esc(h.name)} ${starsH(h.stars)}</h1><p class="note" style="margin:0 0 12px">${esc([h.area, h.city, h.destination].filter(Boolean).join(', '))}</p>${ph.length ? `<div class="rh-gal n${Math.min(ph.length, 5)}">${ph.slice(0, 5).map((p, i) => `<div class="g${i}">${photoTag(p, 'width:100%;height:100%;object-fit:cover;display:block')}</div>`).join('')}</div>` : ''}
    <div class="pcols"><div>${h.description ? `<div class="card"><h2>About the resort</h2><p style="white-space:pre-line;margin:0">${esc(h.description)}</p></div>` : ''}${(h.amenities || []).length ? `<div class="card"><h2>Facilities</h2><div class="rh-amen">${h.amenities.map(x => `<span>${esc(x)}</span>`).join('')}</div></div>` : ''}${(h.roomInfo || []).length ? `<div class="card"><h2>Rooms & villas</h2>${h.roomInfo.map(r => `<div class="kvrow"><span><b>${esc(r.name)}</b>${r.desc ? `<div class="note">${esc(String(r.desc).slice(0, 160))}</div>` : ''}</span><span class="note">${esc([r.size, r.beds].filter(Boolean).join(' · '))}</span></div>`).join('')}</div>` : ''}</div>
    <aside class="bbox"><div class="big">Rates on request</div><p class="note">New contract. Tell us your dates and rooms and our team sends you the best rate within hours.</p><button class="btn p big" style="width:100%;margin-top:10px" data-act="hReq" data-id="${esc(h.id)}">Ask for rates</button></aside></div>`; }
  const s = hs(); remember(h, s); const n = nightsOf(s.cin, s.cout), rooms = Math.max(1, num(s.rooms));
  const isSup = r => r.extra || /extra (bed|mattress|person|adult|child)|supplement|surcharge/i.test(r.service || '');
  const all = (h.rooms || []).map((r, k) => ({ r, k })).filter(({ r }) => roomOk(r, s.cin)).sort((a, b) => a.r.price - b.r.price); const rs = all.filter(x => !isSup(x.r)), sups = all.filter(x => isSup(x.r));
  const ph = h.photos || [];
  const gal = ph.length ? `<div class="rh-gal n${Math.min(ph.length, 5)}">${ph.slice(0, 5).map((p, i) => `<div class="g${i}">${photoTag(p, 'width:100%;height:100%;object-fit:cover;display:block')}</div>`).join('')}</div>` : '';
  const row = ({ r, k }) => { const ci = cancelInfo(r, s.cin); const tot = totalFor(r, n, rooms);
    return `<tr><td data-l="Room"><b>${esc(r.service)}</b>${r.notes ? `<div class="note">${esc(r.notes)}</div>` : ''}</td><td data-l="Meals">${esc(r.meal || 'Room only')}</td><td data-l="Cancellation"><span class="rh-c ${ci.cls}">${esc(ci.text)}</span></td>
    <td data-l="Your price" class="num"><b>${esc(money(tot || r.price, h.currency))}</b><div class="note">${tot ? `${n} night${n > 1 ? 's' : ''} · ${rooms} room${rooms > 1 ? 's' : ''}` : esc(r.unit || '')}</div></td><td><button class="btn p s" data-act="hsReq" data-id="${esc(h.id)}" data-k="${k}">Check availability</button></td></tr>`; };
  return `<div class="rh-crumb"><a href="#/hotels">← Back to results</a> · ${esc(h.destination || '')}${h.city ? ' · ' + esc(h.city) : ''}</div>
  <div class="card rh-top"><div><div>${starsH(h.stars)}</div><h1>${esc(h.name)}</h1>${rateBadges(h) ? `<div class="rh-rates">${rateBadges(h)}</div>` : ''}<div class="note">${esc([h.address || h.area, h.city, h.destination].filter(Boolean).join(', '))}${h.website ? ` · <a href="${esc(h.website)}" target="_blank" rel="noopener">Hotel website</a>` : ''}</div></div>${pickBox(h, s)}</div>
  ${gal}
  <div class="rh-cols"><div class="card"><h2>About the hotel</h2><p style="margin:0;white-space:pre-line">${esc(h.description || 'Details coming soon.')}</p>${(h.amenities || []).length ? `<h2 style="margin-top:16px">Amenities</h2><div class="rh-amen big">${h.amenities.map(x => `<span>${esc(x)}</span>`).join('')}</div>` : ''}</div>
  <div class="card rh-mapbox"><h2>Location</h2>${distLine(h)}<iframe title="Map of ${esc(h.name)}" src="${esc(mapSrc(mapQ(h)))}" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe></div></div>
  ${roomPicker(h, s, sups)}
  <p class="note" style="margin:10px 0 0">Prices are for your agency. Availability is confirmed by our team after your request.</p></div>`;
} };

/* the box at the top: the room the agent picked, its total and the agent's own profit */
const roomInfoOf = (h, cat) => { const c = String(cat || '').toLowerCase(); return (h.roomInfo || []).find(r => String(r.name || '').toLowerCase() === c) || (h.roomInfo || []).find(r => c.includes(String(r.name || '').toLowerCase()) || String(r.name || '').toLowerCase().includes(c)) || null; };
function pickBox(h, s) {
  const n = nightsOf(s.cin, s.cout); const o = s.pick && s.pick.h === h.id ? (offersFor(h, s) || []).find(x => x.cat + '|' + x.meal === s.pick.k) : null; const ri = o ? roomInfoOf(h, o.cat) : null;
  const prof = mkBox();
  return `<div class="rh-from rh-pick">${o ? `<span class="note">${esc(o.cat)} · ${n} night${n > 1 ? 's' : ''} · ${esc(MEALN[o.meal] || o.meal || 'Room only')}</span><b>${esc(money(mk(o.total, h.currency), h.currency))}</b><span class="note">${num(s.rooms) || 1} room${num(s.rooms) > 1 ? 's' : ''} · ${(num(s.adults) || 2) + num(s.children)} guests${UI.amkShow ? ' · incl. your profit' : ''}${ri && ri.desc ? '<br>' + esc(String(ri.desc).split('\n')[0].slice(0, 90)) : ''}</span><button class="btn p" data-act="hsBook" data-id="${esc(h.id)}" data-k="${esc(o.cat + '|' + o.meal)}">Check availability</button>` : `<span class="note">${n ? 'Choose a room below to see the total' : 'Choose your dates and a room to see the total'}</span><button class="btn p" data-act="rhJump">Choose a room</button>`}${prof}</div>`;
}

/* RateHawk style: stay box with Change, filters for meals and cancellation, each room type as a card with its rates in a table */
function roomPicker(h, s, sups) {
  const q = { cin: s.cin, cout: s.cout, rooms: num(s.rooms) || 1, adults: num(s.adults) || num(s.guests) || 2, children: num(s.children), cbed: s.cbed || 'share' };
  const n = nightsOf(q.cin, q.cout), cur = h.currency, room = h.rooms || [];
  const ci = cat => cancelInfo(room.find(r => catOf(r.service) === cat || String(r.service).endsWith(cat)) || room[0] || {}, q.cin);
  const all = offersFor(h, s) || [];
  const fm = s.rpMeal || '', fc = s.rpCan || '';
  const opts = all.filter(o => (!fm || (o.meal || 'RO') === fm) && (!fc || (fc === 'free' ? ci(o.cat).cls === 'ok' : ci(o.cat).cls !== 'ok')));
  const meals = [...new Set(all.map(o => o.meal || 'RO'))];
  const pay = num(me().creditLimit) ? 'On credit or bank transfer' : 'Bank transfer or card';
  const edit = s.rpEdit || !n;
  const stay = edit ? `<div class="rc-form"><label>Check-in<input id="rc_cin" type="date" value="${esc(q.cin || '')}" min="${today()}"></label><label>Check-out<input id="rc_cout" type="date" value="${esc(q.cout || '')}" min="${today()}"></label><label>Rooms<input id="rc_rooms" type="number" min="1" value="${esc(q.rooms)}"></label><label>Adults<input id="rc_ad" type="number" min="1" value="${esc(q.adults)}"></label><label>Children<input id="rc_ch" type="number" min="0" value="${esc(q.children)}"></label>${/sri lanka|indonesia|bali/i.test(h.destination || '') ? `<label>Child bed<select id="rc_cbed"><option value="share" ${q.cbed !== 'bed' ? 'selected' : ''}>Sharing with parents</option><option value="bed" ${q.cbed === 'bed' ? 'selected' : ''}>Extra bed</option></select></label>` : ''}<button class="btn p" data-act="rcCalc">Show prices</button></div>`
    : `<div class="rp-stay"><div><span class="note">Check-in</span><b>${esc(nice(q.cin))}</b></div><div><span class="note">Check-out</span><b>${esc(nice(q.cout))}</b></div><div><span class="note">Stay</span><b>${n} night${n > 1 ? 's' : ''} · ${q.rooms} room${q.rooms > 1 ? 's' : ''} · ${q.adults} adult${q.adults > 1 ? 's' : ''}${q.children ? ` · ${q.children} child${q.children > 1 ? 'ren' : ''}` : ''}</b></div><button class="btn s" data-act="rpEdit">Change</button></div>`;
  const filt = n && all.length ? `<div class="rp-filt"><label>Meals<select data-act-change="rpMeal"><option value="">All options</option>${meals.map(m => `<option value="${m}" ${m === fm ? 'selected' : ''}>${esc(MEALN[m] || m)}</option>`).join('')}</select></label><label>Cancellation<select data-act-change="rpCan"><option value="">All options</option><option value="free" ${fc === 'free' ? 'selected' : ''}>Free cancellation</option><option value="paid" ${fc === 'paid' ? 'selected' : ''}>Charges apply</option></select></label></div>` : '';
  const groups = {}; opts.forEach(o => (groups[o.cat] = groups[o.cat] || []).push(o));
  const ph = h.photos || []; let gi = 0;
  const rowH = (o, cat) => { const c = ci(cat); const on = s.pick && s.pick.h === h.id && s.pick.k === o.cat + '|' + o.meal; return `<tr class="${on ? 'rp-on' : ''}"><td data-l="Room"><b>${esc(cat)}</b><div class="note">${q.rooms} room${q.rooms > 1 ? 's' : ''} · ${q.adults + q.children} guest${q.adults + q.children > 1 ? 's' : ''}</div></td><td data-l="Meals" class="${o.meal && o.meal !== 'RO' ? 'ok' : ''}">${esc(MEALN[o.meal] || o.meal || 'Room only')}</td><td data-l="Cancellation"><span class="rh-c ${c.cls}">${esc(c.text)}</span></td><td data-l="Your price" class="num"><b>${esc(money(mk(o.total, h.currency), cur))}</b><details class="rp-det"><summary>${o.bad ? 'Some items on request' : 'Price details'}</summary>${o.lines.map(([k, v]) => `<div class="kvrow"><span>${esc(k)}</span><b>${isNaN(v) ? 'on request' : esc(money(v, cur))}</b></div>`).join('')}</details></td><td data-l="Payment" class="ok">${pay}</td><td><button class="btn ${on ? 'p' : ''} s" data-act="rpPick" data-id="${esc(h.id)}" data-k="${esc(o.cat + '|' + o.meal)}">${on ? '✓ Selected' : 'Select'}</button></td></tr>`; };
  const list = !n ? '' : !all.length ? '<div class="empty">No rates for these dates. Send us a request and we will check for you.<div style="margin-top:10px"><button class="btn p" data-act="hsReq" data-id="' + esc(h.id) + '">Send request</button></div></div>'
    : !opts.length ? '<div class="empty">No rooms match these filters.</div>'
    : Object.entries(groups).map(([cat, os]) => { const open = (s.rpMore || {})[cat]; const show = open ? os : os.slice(0, 4); const p = ph.length ? ph[(gi++ % Math.max(1, ph.length - 1)) + (ph.length > 1 ? 1 : 0)] : '';
      const ri = roomInfoOf(h, cat); const rp = (ri && (ri.photos || [])[0]) || p;
      return `<div class="rp-grp"><div class="rp-head">${rp ? `<div class="rp-ph">${photoTag(rp, 'width:100%;height:100%;object-fit:cover;display:block')}</div>` : ''}<div><div class="rp-cat">${esc(cat)}</div><div class="note">${[ri?.size, ri?.beds].filter(Boolean).map(esc).join(' · ')}${ri?.size || ri?.beds ? ' · ' : ''}${os.length} rate${os.length > 1 ? 's' : ''}</div>${ri && (ri.desc || (ri.photos || []).length > 1) ? `<details class="rp-ri"><summary>Room details</summary>${ri.desc ? `<p style="white-space:pre-line;margin:6px 0">${esc(ri.desc)}</p>` : ''}${(ri.photos || []).length > 1 ? `<div class="rp-ri-ph">${ri.photos.map(x => photoTag(x, 'width:100%;height:100%;object-fit:cover;display:block')).join('')}</div>` : ''}</details>` : ''}</div></div>
      <table class="tbl rp-tbl"><thead><tr><th>Room</th><th>Meals</th><th>Cancellation</th><th class="num">Your price</th><th>Payment</th><th></th></tr></thead><tbody>${show.map(o => rowH(o, cat)).join('')}</tbody></table>
      ${os.length > 4 ? `<button class="rp-more" data-act="rpMore" data-id="${esc(cat)}">${open ? 'Show fewer rates' : `Show ${os.length - 4} more rate${os.length - 4 > 1 ? 's' : ''}`}</button>` : ''}</div>`; }).join('');
  const sk = new Set(); const kids = num(s.children) > 0; const supRows = (sups || []).map(x => x.r || x).filter(r => !(r.suppKind === 'child' || r.suppKind === 'transferChild' || /child|infant|kid/i.test(r.service || ''))).filter(r => { const k = r.service + '|' + r.price; if (sk.has(k)) return false; sk.add(k); return true; });
  return `<div class="card" id="rhRooms"><h2>Rooms and rates <span class="sub">${n ? `prices are the total for ${n} night${n > 1 ? 's' : ''}, with extra adults, children, season surcharges${/maldiv/i.test(h.destination || '') ? ', transfers' : ''} and meal plans included` : 'choose your dates to see the prices'}</span></h2>${stay}${(iss => iss ? `<div class="errbox" style="margin:8px 0">${esc(iss)}</div>` : '')(stayIssue(h, hs().cin, hs().cout))}${filt}<div class="rp-list">${list}</div>
  ${supRows.length ? `<details class="rp-sup"><summary>Supplements and policies</summary><table class="tbl oftbl"><thead><tr><th>Supplement</th><th>Charged</th><th class="num">Price</th></tr></thead><tbody>${supRows.map(r => `<tr><td>${esc(r.service)}${r.validFrom ? `<div class="note">${esc(nice(r.validFrom))} – ${esc(nice(r.validTo))}</div>` : ''}</td><td>${esc(r.unit || '')}</td><td class="num">${num(r.price) ? esc(money(r.price, cur)) : 'Free'}</td></tr>`).join('')}</tbody></table></details>` : ''}
  <p class="note" style="margin:10px 0 0">Prices are for your agency. Press Check availability and our team confirms the room within working hours.</p></div>`;
}

/* ---------- offers and full packages ---------- */
const PKG_C = ['Sri Lanka', 'Indonesia', 'Thailand', 'Malaysia', 'Maldives'];
const pkgCard = ([o, k]) => { const ph = pkgCover(o); return `<a class="tcard" href="#/${k}/${esc(o.id)}"><div class="tc-ph">${photoTag(ph)}</div><div class="tc-bd"><b>${esc(o.title)}</b><div class="note">${esc(o.destination || '')}${num(o.nights) ? ' · ' + num(o.nights) + ' nights' : ''}</div>${num(o.priceFrom) ? `<div class="tc-pr">From <strong>${esc(money(o.priceFrom, o.currency))}</strong> <span class="note">${esc(o.priceUnit || 'per person')}</span></div>` : '<div class="note">Price on request</div>'}</div></a>`; };
const inCty = (o, c) => !c || ctyOf(o.destination) === c || (c === 'Indonesia' && o.destination === 'Bali');
P.offerlist = { title: 'Offers', render() { const c = UI.ofC || ''; const all = liveOffers().filter(o => inCty(o, c)).map(o => [o, 'offer']); const list = pkgFilt(all, x => x[0]);
  return `<div class="pagehead"><div><h1>Offers</h1><p class="lead">Hotel and resort offers with your prices.</p></div></div><div class="chips" style="margin-bottom:14px">${['', ...PKG_C].map(x => `<button class="chip ${x === c ? 'on' : ''}" data-act="ofC" data-id="${esc(x)}">${esc(x || 'All')}</button>`).join('')}</div>${all.length ? pkgFilterBar(all, x => x[0], list.length) : ''}<div class="tgrid">${list.map(pkgCard).join('') || '<div class="empty">No offers here yet.</div>'}</div>`; } };
P.packages = { title: 'Full packages', render() { const c = UI.pkC || 'Sri Lanka'; const all = liveItins().filter(o => inCty(o, c)).map(o => [o, 'itinerary']); const list = pkgFilt(all, x => x[0]);
  return `<div class="pagehead"><div><h1>Full packages</h1><p class="lead">Ready packages with hotels, transport and tours. Ask us to change anything.</p></div>${c === 'Sri Lanka' ? `<a class="btn p" href="#/slbuild">Build your own Sri Lanka package</a>` : ''}</div><div class="chips" style="margin-bottom:14px">${PKG_C.map(x => `<button class="chip ${x === c ? 'on' : ''}" data-act="pkC" data-id="${esc(x)}">${esc(x)}</button>`).join('')}</div>${all.length ? pkgFilterBar(all, x => x[0], list.length) : ''}<div class="tgrid">${list.map(pkgCard).join('') || all.length ? list.map(pkgCard).join('') || '<div class="empty">No package matches these filters. Clear a filter, or send us an offline request and we build it for you.</div>' : `<div class="empty">No ${esc(c)} packages published yet. Send an offline request and we build one for you.<div style="margin-top:10px"><a class="btn p" href="#/request/new">Offline request</a></div></div>`}</div>`; } };

/* transfers, tours and activities: coming soon for agents (this file loads after more.js, so this one wins) */
P.tours = { title: 'Transfers & tours', render() { return `<div class="pagehead"><div><h1>Transfers, tours & activities</h1></div></div>${soonBox('Transfers, tours & activities', 'Airport transfers, private cars, tours, excursions and activities will be bookable here very soon. Until then, ask us and we add them to your quotation.')}`; } };

/* ---------- actions ---------- */
export const RH_A = {
  ...PF_A(() => redraw()),
  hDestPick(d) { const s = hs(); s.dest = d; s.city = ''; s.name = ''; s.q = ''; UI.hDestOk = true; if (location.hash !== '#/hotels') location.hash = '#/hotels'; else redraw(); scrollTo(0, 0); },
  hDestAll() { UI.hDestOk = false; redraw(); scrollTo(0, 0); },
  hReq(id) { const h = hotels().find(x => x.id === id); if (!h) return; const s = hs(); reqModal(`Rates request · ${h.name}`, `Hello, please send your best rates for:\n\nHotel: ${h.name} (${h.destination})\nCheck-in: ${s.cin || '…'}\nCheck-out: ${s.cout || '…'}\nRooms: ${num(s.rooms) || 1} · Adults: ${num(s.adults) || 2}${num(s.children) ? ' · Children: ' + num(s.children) : ''}\nMeal plan: …\n`, { arrival: s.cin, departure: s.cout, destination: h.destination }); },
  ofC(id) { UI.ofC = id; redraw(); },
  pkC(id) { UI.pkC = id; redraw(); },
  hsBook(id, el) { const h = hotels().find(x => x.id === id); if (!h) return; const s = hs(); const o = (offersFor(h, s) || []).find(x => x.cat + '|' + x.meal === el.dataset.k); if (!o) return; const n = nightsOf(s.cin, s.cout);
    const text = `Hello, please check availability for:\n\nHotel: ${h.name}${h.city ? ', ' + h.city : ''} (${h.destination})\nRoom: ${o.cat}\nMeal plan: ${MEALN[o.meal] || o.meal}\nCheck-in: ${s.cin}\nCheck-out: ${s.cout} (${n} nights)\nRooms: ${num(s.rooms) || 1} · Adults: ${num(s.adults) || 2}${num(s.children) ? ' · Children: ' + num(s.children) : ''}\n\nPrice:\n${o.lines.map(([k, v]) => `${k}: ${isNaN(v) ? 'on request' : money(v, h.currency)}`).join('\n')}\nTotal: ${money(o.total, h.currency)}${num(s.mkv) && s.mkt ? ` (client price with agent markup: ${money(mk(o.total, h.currency), h.currency)})` : ''}\n\nGuest names:\nNationality / residency: ${s.nat || ''}\n\nAgent: ${S.myAgent?.name || ''} · ${S.me?.name || ''}`;
    reqModal(`Check availability · ${h.name} · ${o.cat}`, text, { arrival: s.cin, departure: s.cout, destination: h.destination }); },
  rcCalc() { const s = hs(); const v = k => $('#' + k)?.value ?? ''; Object.assign(s, { cin: v('rc_cin'), cout: v('rc_cout'), rooms: v('rc_rooms') || 1, adults: v('rc_ad') || 2, children: v('rc_ch') || 0, meal: v('rc_meal'), cbed: v('rc_cbed') || 'share' }); s.guests = num(s.adults) + num(s.children); if (s.cin && s.cout && s.cout <= s.cin) { toast('Check-out must be after check-in'); return; } s.rpEdit = false; redraw(); setTimeout(() => ($('#rhRooms') || $('#rcCard'))?.scrollIntoView({ block: 'start' }), 50); },
  rhTab(id) { UI.rhTab = id; redraw(); },
  rhTabR(id) { UI.rhTab = id; redraw(); },
  rhArea(id) { const s = hs(); s.city = id; redraw(); },
  rhNights(n) { const s = hs(); const d = new Date(s.cin + 'T12:00:00'); d.setDate(d.getDate() + num(n)); s.cout = d.toISOString().slice(0, 10); redraw(); },
  buildGo(d) { if (d === 'Sri Lanka') { UI.slCountry = d; location.hash = '#/slbuild'; } else location.hash = '#/idbuild'; },
  rhPn(id) { hs().pn = id; redraw(); },
  rpEdit() { hs().rpEdit = true; redraw(); setTimeout(() => $('#rhRooms')?.scrollIntoView({ block: 'start' }), 50); },
  rpMeal(_, el) { hs().rpMeal = el.value; redraw(); },
  rpPick(id, el) { hs().pick = { h: id, k: el.dataset.k }; redraw(); setTimeout(() => document.querySelector('.rh-pick')?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 50); },
  rhMk() { const s = hs(); s.mkv = $('#rh_mkv')?.value || ''; s.mkt = $('#rh_mkt')?.value || 'pct'; redraw(); },
  rpCan(_, el) { hs().rpCan = el.value; redraw(); },
  rpMore(id) { const s = hs(); s.rpMore = s.rpMore || {}; s.rpMore[id] = !s.rpMore[id]; redraw(); },
  qbGo() { UI.hDestOk = true; const s = hs(); const v = k => $('#' + k)?.value ?? ''; const qv = v('qb_q').trim(); const lq = qv.toLowerCase();
    Object.assign(s, { cin: v('qb_cin'), cout: v('qb_cout'), rooms: v('qb_rooms') || 1, adults: v('qb_ad') || 2, children: v('qb_ch') || 0, nat: v('qb_nat') || s.nat }); s.guests = num(s.adults) + num(s.children);
    if (!s.cin || !s.cout || s.cout <= s.cin) { toast('Choose check-in and a later check-out'); return; }
    const hl = hotels(); const hit = hl.find(h => (h.name || '').toLowerCase() === lq);
    if (hit) { s.dest = hit.destination; s.city = ''; s.q = ''; s.rpEdit = false; location.hash = '#/hotel/' + hit.id; redraw(); return; }
    const rg = ['Sri Lanka'].flatMap(d => regionsOf(d).map(([r]) => [d, r])).find(([, r]) => r.toLowerCase() === lq); if (rg) { s.dest = rg[0]; s.city = 'R:' + rg[1]; s.name = ''; s.q = qv; location.hash = '#/hotels'; redraw(); return; }
    { const mr = mergedRegion(lq); if (mr && hl.some(h => h.destination === 'Sri Lanka' && regionOf(h.city) === mr)) { s.dest = 'Sri Lanka'; s.city = 'R:' + mr; s.name = ''; s.q = qv; location.hash = '#/hotels'; redraw(); return; } }
    const city = hl.find(h => (h.city || '').toLowerCase() === lq); const dest = hl.find(h => (h.destination || '').toLowerCase() === lq || (lq === 'indonesia' && h.destination === 'Bali'));
    if (city) { s.dest = city.destination; s.city = city.city; s.name = ''; }
    else if (dest) { s.dest = dest.destination; s.city = ''; s.name = ''; }
    else if (qv) { const part = hl.filter(h => (h.name || '').toLowerCase().includes(lq)); if (part.length) { s.dest = part[0].destination; s.city = ''; s.name = qv; } else { toast('No hotel or destination found for "' + qv + '"'); return; } }
    s.q = qv; location.hash = '#/hotels'; redraw(); },
  rbCountry(_, el) { const s = hs(); s.country = el.value; s.area = ''; redraw(); },
  rhSearch() { UI.hDestOk = true; const s = hs(); const v = k => $('#' + k)?.value ?? ''; const tab = UI.rhTab || 'hotels'; const cs = COUNTRIES.filter(d => !isCurative(me().company) || CV_DEST.includes(d)); const W = whereOf(v('rb_where'), cs); const c = W.c, ar = W.ar;
    Object.assign(s, { country: c, area: ar, cin: v('rb_cin'), cout: v('rb_cout') || s.cout, rooms: v('rb_rooms') || s.rooms || 1, adults: v('rb_ad') || 2, children: v('rb_ch') || 0, guests: num(v('rb_ad') || 2) + num(v('rb_ch') || 0) });
    if (tab !== 'transport' && tab !== 'tours' && s.cin && s.cout && s.cout <= s.cin) { toast('Check-out must be after check-in'); return; }
    if (tab === 'package') { location.hash = '#/pkgsearch'; redraw(); return; }
    if (tab === 'transport' || tab === 'tours') { UI.tf = { dest: c, kind: tab === 'transport' ? 'Transfer' : '', from: '', to: '', car: '', pax: s.guests, bags: '', name: ar, sort: 'price' }; location.hash = '#/tours'; redraw(); return; }
    const hd = hotels().some(h => h.destination === c) ? c : c === 'Indonesia' && hotels().some(h => h.destination === 'Bali') ? 'Bali' : c; if (hd !== s.dest) s.city = ''; s.dest = hd;
    if (ar && (String(ar).startsWith('R:') || hotels().some(h => h.destination === hd && h.city === ar))) s.city = ar;
    if (c === 'Sri Lanka' && !hotels().some(h => h.destination === 'Sri Lanka')) { location.hash = '#/slbuild'; return; }
    location.hash = '#/hotels'; redraw(); },
  rhEdit() { UI.rhTab = 'hotels'; location.hash = '#/home'; setTimeout(() => $('#rb_dest')?.focus(), 50); },
  rhView(id) { hs().view = id; redraw(); },
  rhMapH(id) { const s = hs(); s.view = 'map'; s.mapH = id; redraw(); },
  rhChk(key, el) { const s = hs(); if (key === 'free') s.free = el.checked; else { const a = s[key]; const i = a.indexOf(el.value); if (el.checked && i < 0) a.push(el.value); if (!el.checked && i >= 0) a.splice(i, 1); } redraw(); },
  rhName(_, el) { hs().name = el.value; redraw(); },
  rhCity(_, el) { hs().city = el.value; redraw(); },
  rhSort(_, el) { hs().sort = el.value; redraw(); },
  rhMax(_, el) { hs().max = el.value; redraw(); },
  rhClear() { Object.assign(hs(), { name: '', city: '', meals: [], starSet: [], free: false, max: '', min: '', rtq: '', prefs: [] }); redraw(); },
  rzOpen(id) { const s = hs(); s.open = s.open || {}; s.open[id] = s.open[id] ? '' : '1'; redraw(); },
  rzAll(id) { const s = hs(); s.open[id] = s.open[id] === 'all' ? '1' : 'all'; redraw(); },
  rzRtq(_, el) { hs().rtq = el.value.trim(); redraw(); },
  rzMin(_, el) { hs().min = el.value; redraw(); },
  rzPref(k, el) { const s = hs(); s.prefs = (s.prefs || []).filter(x => x !== k); if (el.checked) s.prefs.push(k); redraw(); },
  rhFilt() { const s = hs(); s.showF = !s.showF; redraw(); },
  rhJump() { $('#rhRooms')?.scrollIntoView({ behavior: 'smooth' }); },
  rhOpenRecent(id, el) { const s = hs(); if (el.dataset.cin) { s.cin = el.dataset.cin; s.cout = el.dataset.cout; } location.hash = '#/hotel/' + id; },
};
