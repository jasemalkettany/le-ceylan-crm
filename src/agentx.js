// Agent portal v2: TourRadar-style pages, offer audiences, agent currency, Sri Lanka route builder,
// agent branding, quotations with versions, visa requests, help videos.
import { db, doc, collection, setDoc, updateDoc, getDoc } from './fb.js';
import { S, UI, $, esc, num, fmt, today, cfg, coById, toast, openModal, closeModal, save, table, compressPhoto, compressLogo, photoTag, tagFor , isCurative, CV_DEST } from './core.js';
import { P } from './portal.js';
import { visaForm, readVisaForm, VISA_TIPS, VISA_TIPS_AR, bl } from './visa.js';
import { redraw } from './more.js';
import { showDoc, arOf, arPrepList, buildDoc, pdfShow } from './docs.js';
import { mapDiv, routeSvg } from './geo.js';
import { parseDays, RTL } from './studio.js';
import { priceTable, tierPdf } from './pkgprice.js';
import { pkgPhotos, pkgCover, fixDays, fillHotel } from './pkgphotos.js';
import { withMedia } from './media.js';
import { pkgFilt, pkgFilterBar } from './pkgfilter.js';
import { KNOW } from './know.js';
import { regionOf, mergedRegion, REGION_PLACES, regionsOf } from './regions.js';
import { thread, sendMsg, msgsOf } from './qchat.js';
const pTbl = o => priceTable(o, (v, n) => UI.amkShow ? fmt(Math.ceil(withMk(conv(v, o.currency), { pax: n })), agentCur()) : money(v, o.currency), (UI.tiers || {})[o.id]);
// the chosen language of an itinerary: returns the translated copy, or the original
export function inLang(i, L = UI.itLang) { const t = L && (i.tr || {})[L]; if (!t || !t.title) return i; const tdays = parseDays(t.days); return { ...i, title: t.title, summary: t.summary || i.summary, program: tdays.length ? tdays.map((d, n) => ({ ...(i.program || [])[n], ...d })) : i.program, _rtl: RTL.includes(L) }; }

const go = h => `href="#/${h}"`;
/* services we are still preparing */
export const soonBox = (t, txt) => `<div class="soonbox"><b>${esc(t)} · coming soon</b><p>${esc(txt || 'We are preparing this section. In the meantime send us an offline request and our team will add it to your quotation.')}</p><a class="btn p" href="#/request/new" style="margin-top:14px">Send an offline request</a></div>`;
const portal = () => cfg().portal || {};
const me = () => S.myAgent || {};

/* ---------- money in the agent's own currency ---------- */
export const agentMain = () => me().currency || portal().currency || 'USD';
/* the agent can look at every price in another currency; their own profit stays in their main currency and is converted */
export const VIEW_CURS = ['USD', 'AED', 'EUR', 'GBP', 'SAR', 'KWD', 'QAR', 'OMR', 'BHD', 'JOD', 'EGP', 'INR', 'LKR', 'IDR', 'MVR', 'THB', 'MYR'];
export const agentCur = () => { let v = UI.vcur; if (v === undefined) { try { v = UI.vcur = localStorage.getItem('lc_vcur_' + (S.me?.agentId || '')) || ''; } catch (e) { v = ''; } } const fx = cfg().fx || {}; const m = agentMain(); return v && v !== m && num(fx[v]) && num(fx[m]) ? v : m; };
export function conv(v, from, to = agentCur()) {
  if (!from || from === to) return num(v);
  const fx = cfg().fx || {}; const a = num(fx[from]), b = num(fx[to]);
  return a && b ? num(v) * a / b : num(v);
}
export const money = (v, from) => { const to = (cfg().fx || {})[from] && (cfg().fx || {})[agentCur()] ? agentCur() : from; return fmt(Math.ceil(conv(v, from, to)), to); };

/* ---------- who sees an offer or itinerary ---------- */
export function visibleTo(o, a = me()) {
  if (o.published === false) return false;
  if (a && isCurative(a.company) && o.destination && !CV_DEST.includes(o.destination)) return false;
  const t = today();
  if (o.startDate && o.startDate > t) return false;
  if (o.validTo && o.validTo < t) return false;
  const aud = o.aud || 'all'; if (aud === 'all') return true;
  const list = s => String(s || '').split(',').map(x => x.trim().toLowerCase()).filter(Boolean);
  if (aud === 'country') return list(o.audCountries).includes(String(a.country || '').trim().toLowerCase());
  if (aud === 'group') return list(o.audGroups).includes(String(a.tier || 'A').toLowerCase());
  if (aud === 'agents') return (o.audAgents || []).includes(a.id);
  return true;
}
export const liveOffers = () => (S.offers || []).filter(o => visibleTo(o));
export const liveItins = () => (S.itineraries || []).filter(o => visibleTo(o));
const pct = o => num(o.oldPrice) > num(o.priceFrom) && num(o.priceFrom) ? Math.round((1 - num(o.priceFrom) / num(o.oldPrice)) * 100) : 0;
function countdown(to) { const ms = new Date(to + 'T23:59:59') - new Date(); if (ms <= 0) return 'ended'; const d = Math.floor(ms / 864e5), h = Math.floor(ms % 864e5 / 36e5), m = Math.floor(ms % 36e5 / 6e4); return `${d}d ${h}h ${m}m`; }
setInterval(() => document.querySelectorAll('[data-cd]').forEach(e => { e.textContent = countdown(e.dataset.cd); }), 30000);

const card = (o, kind) => { const off = pct(o); const ph = pkgCover(o);
  return `<a class="tcard" ${go(kind + '/' + esc(o.id))}><div class="tc-ph">${photoTag(ph)}${off ? `<em class="tc-off">${off}% off</em>` : ''}${o.badge ? `<em class="tc-badge">${esc(o.badge)}</em>` : ''}</div><div class="tc-bd"><b>${esc(o.title)}</b><div class="note">${esc(o.destination || '')}${num(o.nights) ? ' · ' + num(o.nights) + ' nights' : ''}${o.travel ? ' · ' + esc(o.travel) : ''}</div>
  ${num(o.priceFrom) ? `<div class="tc-pr">${off ? `<s>${esc(money(o.oldPrice, o.currency))}</s> ` : 'From '}<strong>${esc(money(o.priceFrom, o.currency))}</strong> <span class="note">${o.priceUnit || 'per person'}</span></div>` : ''}${o.countdown && o.validTo ? `<div class="tc-cd">Ends in <span data-cd="${esc(o.validTo)}">${countdown(o.validTo)}</span></div>` : ''}</div></a>`; };

/* ---------- home ---------- */
const MAIN_DEST = ['Sri Lanka', 'Indonesia', 'Maldives', 'Thailand', 'Malaysia', 'UAE'];
export const AREAS = { Indonesia: ['Bali', 'Ubud', 'Gili Islands', 'Lombok', 'Nusa Penida', 'Komodo / Labuan Bajo', 'Yogyakarta', 'Jakarta', 'Puncak', 'Bandung'], 'Sri Lanka': ['Colombo', 'Kandy', 'Sigiriya', 'Nuwara Eliya', 'Ella', 'Yala', 'Galle', 'Bentota'], Thailand: ['Bangkok', 'Phuket', 'Krabi', 'Pattaya'], Malaysia: ['Kuala Lumpur', 'Langkawi', 'Penang'], UAE: ['Dubai', 'Abu Dhabi'] };
P.home = { title: 'Home', render() {
  const p = portal(), a = me(); const offers = liveOffers(); const itins = liveItins();
  const tab = UI.dealTab || 'Top deals';
  const dests = [...new Set([...offers, ...itins].map(o => o.destination).filter(Boolean))];
  const deck = [...offers.map(o => [o, 'offer']), ...itins.filter(i => num(i.priceFrom)).map(o => [o, 'itinerary'])].filter(([o]) => tab === 'Top deals' || o.destination === tab).sort(([x], [y]) => pct(y) - pct(x) || (x.validTo || '9').localeCompare(y.validTo || '9'));
  const ending = offers.filter(o => o.countdown && o.validTo).sort((x, y) => x.validTo.localeCompare(y.validTo))[0];
  const ban = (p.banner || '').startsWith('https://') ? ` style="background-image:linear-gradient(180deg,rgba(29,43,56,.35),rgba(29,43,56,.55)),url('${esc(p.banner)}')"` : '';
  const nUn = agentUnread(); const nTop = nUn ? agentNotes().filter(n => n.t > ntSeen())[0] : null;
  return `${nTop ? `<a class="ntbar" href="#/notifs"><span>🔔</span><b>${esc(nTop.title)}</b>${nUn > 1 ? `<span class="note">+ ${nUn - 1} more</span>` : ''}<span class="sp"></span><span class="btn s p">See notifications</span></a>` : ''}${ending ? `<a class="cdbar" ${go('offer/' + esc(ending.id))}><b>${esc(ending.title)}</b>${pct(ending) ? ` · up to ${pct(ending)}% off` : ''}<span class="cdpill">ends in <span data-cd="${esc(ending.validTo)}">${countdown(ending.validTo)}</span></span></a>` : ''}
  <div class="phero"${ban}><h1>${esc(p.headline || 'Welcome')}${a.name ? ', ' + esc(a.name) : ''}</h1><p>${esc(p.welcome || 'Ready packages, hotels, tours and your bookings in one place.')}</p>
  <div class="psearch"><label><span>Where?</span><select id="ps_where">${MAIN_DEST.map(d => `<option>${d}</option>`).join('')}</select></label><label><span>When?</span><input id="ps_when" type="month"></label><label><span>Travellers</span><input id="ps_pax" type="number" min="1" value="2"></label><button class="btn p" data-act="pSearch" aria-label="Search">Search</button></div></div>
  <div class="row" style="margin:22px 0 10px"><h2 style="font-size:22px;margin:0">Deals for you</h2></div>
  <div class="chips">${['Top deals', ...dests].map(d => `<button class="chip ${tab === d ? 'on' : ''}" data-act="dealTab" data-id="${esc(d)}">${esc(d === 'Top deals' ? d : d + ' deals')}</button>`).join('')}</div>
  <div class="tgrid">${deck.map(([o, k]) => card(o, k)).join('') || '<div class="empty">No deals right now. Build a package or search hotels below.</div>'}</div>
  <h2 style="font-size:22px;margin:28px 0 10px">Destinations</h2>
  <div class="dgrid">${MAIN_DEST.map(d => `<div class="dcard"><b>${d}</b><div class="note">${d === 'Sri Lanka' || d === 'Indonesia' ? 'Hotels, tours and transfers · build your own package' : d === 'Maldives' ? 'Resorts with transfers and meal plans' : 'Hotels, tours and transfers'}</div><div class="row" style="margin-top:10px;flex-wrap:wrap;gap:6px">${d === 'Sri Lanka' ? `<a class="btn s p" ${go('slbuild')}>Build a package</a>` : d === 'Indonesia' ? `<a class="btn s p" ${go('idbuild')}>Build a package</a>` : ''}<a class="btn s ${d === 'Sri Lanka' || d === 'Indonesia' ? '' : 'p'}" ${go('hotels')} data-act="hsDest" data-id="${d}">Hotels</a><a class="btn s" ${go('dest/' + encodeURIComponent(d))}>Deals & itineraries</a></div></div>`).join('')}</div>`;
} };

/* ---------- destination list ---------- */
P.dest = { title: 'Destination', render(id) {
  const d = decodeURIComponent(id || ''); const f = UI.df = UI.df || { max: '', nights: '' };
  const same = x => x === d || (d === 'Bali' && x === 'Indonesia') || (d === 'Indonesia' && x === 'Bali');
  const ar = UI.dArea && (AREAS[d] || []).includes(UI.dArea) ? UI.dArea : ''; const inArea = o => !ar || [o.title, o.route, o.summary, ...(o.program || []).map(p => p.overnight)].join(' ').toLowerCase().includes(ar.split(' /')[0].replace(' Islands', '').toLowerCase());
  let r = [...liveOffers().map(o => [o, 'offer']), ...liveItins().map(o => [o, 'itinerary'])].filter(([o]) => same(o.destination) && inArea(o))
    .filter(([o]) => (!num(f.max) || conv(o.priceFrom, o.currency) <= num(f.max)) && (!f.nights || (f.nights === 's' ? num(o.nights) <= 5 : f.nights === 'm' ? num(o.nights) >= 6 && num(o.nights) <= 9 : num(o.nights) >= 10)));
  const r0 = r; r = pkgFilt(r, x => x[0]);
  r.sort(([a, ka], [b, kb]) => (ka === kb ? 0 : ka === 'offer' ? -1 : 1) || num(a.nights) - num(b.nights) || String(a.code || a.title).localeCompare(String(b.code || b.title)));
  const row = ([o, k]) => { const off = pct(o); const ph = pkgCover(o); const route = (o.program || []).map(x => x.overnight).filter(Boolean); const uniq = route.filter((x, i) => x !== route[i - 1]);
    return `<div class="lrow"><div class="lr-ph">${photoTag(ph)}${off ? `<em class="tc-off">${off}% off</em>` : ''}</div><div class="lr-bd">${o.badge ? `<span class="tag acc">${esc(o.badge)}</span> ` : ''}<h3>${esc(o.title)}</h3><table class="facts">${num(o.nights) ? `<tr><td>Duration</td><td>${num(o.nights)} nights</td></tr>` : ''}${uniq.length ? `<tr><td>Route</td><td>${esc(uniq.join(' → '))}</td></tr>` : ''}${o.travel ? `<tr><td>Travel</td><td>${esc(o.travel)}</td></tr>` : ''}${o.validTo ? `<tr><td>Book by</td><td>${esc(o.validTo)}</td></tr>` : ''}</table></div>
    <div class="lr-pr">${num(o.priceFrom) ? `<div class="note">From</div>${off ? `<s class="note">${esc(money(o.oldPrice, o.currency))}</s>` : ''}<div class="big">${esc(money(o.priceFrom, o.currency))}</div><div class="note">${esc(o.priceUnit || 'per person')}</div>` : ''}<a class="btn p" ${go(k + '/' + esc(o.id))}>View</a></div></div>`; };
  return `<div class="pagehead"><div><h1>${esc(ar || d)} deals & itineraries</h1></div></div>${(AREAS[d] || []).length ? `<div class="chips" style="margin-bottom:12px"><button class="chip ${!ar ? 'on' : ''}" data-act="dArea" data-id="">All ${esc(d)}</button>${AREAS[d].map(a => `<button class="chip ${a === ar ? 'on' : ''}" data-act="dArea" data-id="${esc(a)}">${esc(a)}</button>`).join('')}</div>` : ''}
  ${kits().some(x => (x.country || 'Sri Lanka') === d) ? `<button class="slcta" data-act="slGo" data-id="${esc(d)}" style="text-align:left;width:100%"><b>Build your own ${esc(d)} package</b><span>Pick the places and nights; we order the route, pick hotels, price it and write the itinerary.</span></button>` : ''}${d === 'Sri Lanka' && kits().some(x => (x.country || 'Sri Lanka') === d) ? '' : `<div class="row" style="margin-bottom:12px"><a class="btn" ${go('hotels')} data-act="hsDest" data-id="${esc(d)}">Search ${esc(d)} hotels</a><a class="btn" ${go('tours')}>Tours & transfers</a></div>`}
  ${(() => { const hs = (S.portal || []).filter(h => h.kind === 'hotel' && same(h.destination) && (!isCurative(me().company) || CV_DEST.includes(h.destination))).map(withMedia).map(fillHotel); if (!hs.length) return '';
    const from = h => { const rs = (h.rooms || []).filter(r => !r.extra && num(r.price) && (!r.validTo || r.validTo >= today())); const pk = rs.filter(r => /package/i.test(r.unit || '')); const b = (pk.length ? pk : rs).sort((x, y) => x.price - y.price)[0]; return b ? `<div class="note">From</div><div class="big">${esc(money(b.price, h.currency))}</div><div class="note">${esc(/package/i.test(b.unit || '') ? (String(b.service).match(/^\d+-night/) || ['package'])[0] + ' package, 2 adults' : (b.unit || ''))}</div>` : ''; };
    return `<h2 style="margin:8px 0 10px">${esc(d === 'Maldives' ? 'Resorts' : 'Hotels')} in ${esc(d)} <span class="sub">${hs.length}</span></h2><div class="tgrid dhotels">${hs.sort((x, y) => num(y.stars) - num(x.stars) || x.name.localeCompare(y.name)).map(h => `<a class="tcard" href="#/hotel/${esc(h.id)}"><div class="tc-ph">${photoTag((h.photos || [])[0])}</div><div class="tc-bd"><b>${esc(h.name)}</b>${num(h.stars) ? ` <span class="rh-stars">${'★'.repeat(num(h.stars))}</span>` : ''}<div class="note">${esc([h.area || h.city, h.destination].filter(Boolean).join(', '))}</div><div class="tc-pr">${from(h)}</div></div></a>`).join('')}</div><h2 style="margin:22px 0 10px">Deals & itineraries</h2>`; })()}
  ${r0.length ? `<h2 style="margin:18px 0 10px">Packages & offers</h2>${pkgFilterBar(r0, x => x[0], r.length)}` : ''}<div class="hlayout"><div class="card hfilter"><h2>Filter</h2><label>Max price (${esc(agentCur())})<input id="df_max" type="number" value="${esc(f.max)}"></label><button class="btn" data-act="dfApply">Apply</button></div>
  <div>${r.map(row).join('') || '<div class="empty">Nothing matches. Clear a filter or send us an offline request.</div>'}</div></div>${knowCard(d)}`;
} };

/* know before you go: facts, dos and don'ts and useful words, for agents to brief their clients */
function knowCard(d) { const k = KNOW[d]; if (!k) return '';
  return `<div class="card" style="margin-top:18px"><h2>Know before you go · ${esc(d)} <span class="sub">share these tips with your clients · they are also in every itinerary PDF</span></h2>
  <div class="kfacts">${k.facts.map(f => `<div><span>${esc(f[0])}</span>${esc(f[1])}</div>`).join('')}</div>
  <p style="margin:0 0 12px">${esc(k.about[0])}</p>
  <div class="kbg"><div><b style="color:var(--ok)">Do</b><ul>${k.dos.map(x => `<li>${esc(x[0])}</li>`).join('')}</ul></div><div><b style="color:var(--bad)">Don't</b><ul>${k.donts.map(x => `<li>${esc(x[0])}</li>`).join('')}</ul></div></div>
  <details style="margin-top:12px"><summary><b>Useful ${esc(k.lang[0])} words and phrases</b> <span class="note">${k.words.filter(w => !String(w[0]).startsWith('#')).length} phrases</span></summary><table class="kwords">${k.words.map(w => String(w[0]).startsWith('#') ? `<tr class="kh"><td colspan="4">${esc(w[0].slice(1))}</td></tr>` : `<tr><td>${esc(w[0])}</td><td dir="rtl">${esc(w[1])}</td><td><b>${esc(w[2])}</b></td><td class="say">${esc(w[3])}</td></tr>`).join('')}</table></details></div>`; }
/* ---------- offer & itinerary pages: gallery + sticky booking box ---------- */
function gallery(ph) { if (!ph.length) return ''; return `<div class="pgal">${ph.slice(0, 5).map((p, i) => `<div class="${i === 0 ? 'g0' : ''}">${photoTag(p)}</div>`).join('')}</div>`; }
function bookBox(o, kind) { const off = pct(o);
  return `<aside class="bbox"><div class="note">From</div>${off ? `<s class="note">${esc(money(o.oldPrice, o.currency))}</s> <span class="tag bad">${off}% off</span>` : ''}<div class="big">${num(o.priceFrom) ? esc(money(o.priceFrom, o.currency)) : 'On request'}</div><div class="note">${esc(o.priceUnit || 'per person')}${o.priceBasis ? ' · ' + esc(o.priceBasis) : ''}</div>
  ${o.countdown && o.validTo ? `<div class="tc-cd" style="margin-top:8px">Offer ends in <span data-cd="${esc(o.validTo)}">${countdown(o.validTo)}</span></div>` : o.validTo ? `<div class="note" style="margin-top:6px">Book by ${esc(o.validTo)}</div>` : ''}
  ${mkBox(num(o.priceFrom) ? `<div class="note" style="margin-top:6px">Client price from <b>${esc(money(Math.ceil(withMk(conv(o.priceFrom, o.currency), { pax: 2 })), agentCur()))}</b> per person</div>` : '')}
  <button class="btn p big" style="width:100%;margin-top:12px" data-act="pReq" data-k="${kind}" data-id="${esc(o.id)}">Check availability</button>
  <div class="bb-links">${kind === 'itinerary' ? `<button class="link" data-act="itinDl" data-k="pub" data-id="${esc(o.id)}">⬇ Download itinerary</button>` : `<button class="link" data-act="pPdf" data-k="${kind}" data-id="${esc(o.id)}">⬇ Download for your client (your logo & markup)</button>`}${kind === 'itinerary' && o.destination === 'Sri Lanka' ? `<a class="link" ${go('slbuild')}>✎ Customize this trip</a>` : ''}</div>
  <p class="note" style="margin-top:10px">Hotels and services are subject to availability.</p></aside>`; }
const days = list => list.length ? `<div class="card"><div class="row"><h2 style="margin:0">Itinerary</h2><span class="sp"></span><button class="link" data-act="daysAll">Expand all</button></div>${list.map((d, n) => `<details class="dacc" ${UI.daysOpen ? 'open' : ''}><summary><span class="dno">Day ${n + 1}</span>${esc(d.title || d.overnight || '')}</summary><div class="pday">${(d.photos || [])[0] ? photoTag(d.photos[0]) : ''}<div><div style="white-space:pre-line">${esc(d.description || '')}</div>${d.overnight ? `<div class="note" style="margin-top:6px">Overnight: ${esc(d.overnight)}</div>` : ''}</div></div></details>`).join('')}</div>` : '';
/* offer text: intro, then each "Heading:" with its bullet points as a neat list, and the closing lines as a note */
function offerBody(txt) {
  const lines = String(txt || '').split('\n').map(l => l.trim()); const intro = [], secs = [], tail = []; let cur = null;
  for (const l of lines) { if (!l) continue; const b = l.match(/^[•\-*·✓✗]\s*(.+)$/);
    if (/^[^•\-*].{0,40}:$/.test(l)) { cur = { h: l.slice(0, -1), items: [] }; secs.push(cur); continue; }
    if (b) { if (!cur) { cur = { h: '', items: [] }; secs.push(cur); } cur.items.push(b[1]); continue; }
    (secs.length ? tail : intro).push(l); }
  const kind = h => /not included|exclu/i.test(h) ? 'x' : /includ|benefit|perk/i.test(h) ? 'ok' : 'i';
  const items = l => l.split(' · ').length > 1 && l.length > 60 ? l.split(' · ') : [l];
  return `${intro.length ? `<p class="of-intro">${intro.map(esc).join('<br>')}</p>` : ''}${secs.length ? `<div class="of-secs">${secs.map(x => `<div class="of-sec ${kind(x.h)}">${x.h ? `<h3>${esc(x.h)}</h3>` : ''}<ul>${x.items.flatMap(items).map(i => `<li>${esc(i)}</li>`).join('')}</ul></div>`).join('')}</div>` : ''}${tail.length ? `<p class="note of-tail">${tail.map(esc).join('<br>')}</p>` : ''}`;
}
P.offer = { title: 'Offer', render(id) {
  const o = (S.offers || []).find(x => x.id === id); if (!o || !visibleTo(o)) return '<div class="empty">This offer is no longer available.</div>';
  return `<h1 style="margin:4px 0 12px">${esc(o.title)}</h1>${gallery(pkgPhotos(o))}
  <div class="pcols"><div><div class="card"><div class="ptags">${o.badge ? `<span class="tag acc">${esc(o.badge)}</span>` : ''}${o.destination ? `<span class="tag">${esc(o.destination)}</span>` : ''}${o.travel ? `<span class="tag">Travel ${esc(o.travel)}</span>` : ''}</div><div style="margin-top:10px">${offerBody(o.body)}</div></div>${pTbl(o)}${offerTable(o, UI.amkShow)}${days(fixDays(o))}</div>${bookBox(o, 'offer')}</div>`;
} };
P.itinerary = { title: 'Itinerary', render(id) {
  const i0 = (S.itineraries || []).find(x => x.id === id); if (!i0 || !visibleTo(i0)) return '<div class="empty">This itinerary is no longer available.</div>';
  const langs = Object.keys(i0.tr || {}).filter(l => i0.tr[l]?.title); const i = inLang(i0);
  const ph = pkgPhotos(i);
  const blk = (t, v) => v ? `<div class="card"><h2>${t}</h2><div style="white-space:pre-line">${esc(v)}</div></div>` : '';
  const route = (i.program || []).map(x => x.overnight).filter(Boolean).filter((x, n, a) => x !== a[n - 1]);
  return `${langs.length ? `<div class="chips" style="float:right"><button class="chip ${!UI.itLang ? 'on' : ''}" data-act="itLang" data-id="">English</button>${langs.map(l => `<button class="chip ${UI.itLang === l ? 'on' : ''}" data-act="itLang" data-id="${esc(l)}">${esc(l)}</button>`).join('')}</div>` : ''}<h1 style="margin:4px 0 4px"${i._rtl ? ' dir="rtl"' : ''}>${esc(i.title)}</h1><p class="note" style="margin:0 0 12px">${num(i.nights) ? num(i.nights) + ' nights' : ''}${route.length ? ' · ' + esc(route.join(' → ')) : ''}</p>${gallery(ph)}
  <div class="pcols"><div${i._rtl ? ' dir="rtl"' : ''}>${i.summary ? `<div class="card"><p style="margin:0">${esc(i.summary)}</p></div>` : ''}${pTbl(i)}${(i.program || []).some(p => p.overnight) ? `<div class="card"><h2>Route map</h2>${mapDiv(['Airport', ...(i.program || []).map(p => p.overnight).filter(Boolean)], i.destination)}</div>` : ''}${(i.program || []).length ? days(fixDays(i)) : blk('Day by day', i.days)}<div class="g2">${blk('Hotel options', i.hotels)}${blk('Inclusions', i.inclusions)}${blk('Exclusions', i.exclusions)}</div>${blk('Terms & conditions', i.terms)}</div>${bookBox(i, 'itinerary')}</div>`;
} };

/* ---------- agent branding: logo, details, own markup ---------- */
export async function loadProfile(force) { if (UI.prof && !force) return UI.prof; const aid = S.me?.agentId; if (!aid) return {}; try { const s = await getDoc(doc(db, 'agentProfiles', aid)); UI.prof = s.exists() ? s.data() : {}; } catch (e) { UI.prof = {}; } if (UI.prof.logo) { try { const { whiteLogo, cleanLogo } = await import('./ux.js'); UI.prof._logoWhite = (await whiteLogo(UI.prof.logo)) || 'NAME'; UI.prof._logoClean = await cleanLogo(UI.prof.logo); } catch (e) { } } return UI.prof; }
export const prof = () => UI.prof || {};
const accountBase = P.account.render;
P.account = { title: 'My account', render() {
  if (!UI.prof) { loadProfile().then(() => redraw()); }
  const p = prof(), a = me();
  return accountBase() + `<div class="card"><h2>Your branding <span class="sub">used on the quotations and itineraries you send your clients · our details are not shown</span></h2>
  <div class="grid"><div><span class="note">Your logo</span><div class="logobox">${p.logo ? `<img src="${esc(p.logo)}" alt="Logo">` : '<span class="note">No logo yet</span>'}</div><input type="file" accept="image/*" id="brLogo"></div>
  <label>Name on documents<input id="br_name" value="${esc(p.name || a.name || '')}"></label><label>Phone<input id="br_phone" value="${esc(p.phone || a.phone || '')}"></label><label>Email<input id="br_email" value="${esc(p.email || a.email || '')}"></label><label>Website<input id="br_web" value="${esc(p.web || '')}"></label><label>Address<input id="br_addr" value="${esc(p.address || '')}"></label>
  <label>Your usual profit<span class="mkpair"><input id="br_mk" type="number" step="any" min="0" value="${esc(p.markupV ?? p.markupPct ?? 10)}"><select id="br_mkt"><option value="amt" ${p.markupT === 'amt' ? 'selected' : ''}>${esc(agentMain())}</option><option value="pct" ${p.markupT !== 'amt' ? 'selected' : ''}>%</option></select><select id="br_mkb"><option value="pp" ${p.markupB !== 'grp' ? 'selected' : ''}>per person</option><option value="grp" ${p.markupB === 'grp' ? 'selected' : ''}>per group / family</option></select></span></label></div>
  <div class="row" style="margin-top:12px"><button class="btn p" data-act="saveBrand">Save branding</button><span class="note">Prices in your portal are shown in ${esc(agentCur())}.</span></div></div>`;
} };

/* client document under the agent's logo, with the agent's own profit added */
const CD_AR = { 'Route': 'المسار', 'Hotels': 'الفنادق', 'Rooms': 'الغرف', 'Transport': 'المواصلات', 'Tours & entrance': 'الجولات ورسوم الدخول', 'Total package price': 'السعر الإجمالي للباقة', 'Per person': 'للشخص', 'Day': 'اليوم', 'Overnight': 'المبيت', 'Your route': 'مسار الرحلة' };
export function clientDoc({ title, sub, lines = [], dayList = [], priceLines = [], notes = '', extraHtml = '', lang = 'en' }) {
  const p = prof(), a = me(), AR = lang === 'ar', tr = k => AR && CD_AR[k] ? CD_AR[k] : k;
  const X = v => AR ? String(v ?? '').split('\n').map(l => l.split(' · ').map(x => arOf(x.trim())).join(' · ')).join('\n') : v;
  if (AR) { title = X(title); sub = X(sub); lines = lines.map(([k, v]) => [k, k === 'Hotels' ? v : X(v)]); dayList = dayList.map(d => ({ ...d, title: d.titleAr || X(d.title), description: d.descriptionAr || X(d.description), overnight: X(d.overnight), titleAr: '', descriptionAr: '' })); notes = X(notes); }
  const head = `<div style="display:flex;justify-content:space-between;align-items:center;border-bottom:3px solid #3C79A9;padding-bottom:12px;margin-bottom:16px">${p.logo ? `<img src="${esc(p.logo)}" style="max-height:70px;max-width:220px">` : `<b style="font-size:22px">${esc(p.name || a.name || '')}</b>`}<div dir="ltr" style="text-align:${AR ? 'left' : 'right'};font-size:12px;color:#43546A">${esc(p.name || a.name || '')}<br>${esc(p.phone || a.phone || '')}<br>${esc(p.email || a.email || '')}${p.web ? '<br>' + esc(p.web) : ''}</div></div>`;
  return `<div dir="${AR ? 'rtl' : 'ltr'}" style="font:${AR ? '15px/1.75 Tajawal,Arial' : '14px/1.55 Arial'},sans-serif;color:#1D2B38;max-width:820px;margin:auto">${head}<h1 style="font-size:24px;margin:0 0 4px">${esc(title)}</h1><div style="color:#6C7C8E;margin-bottom:14px">${esc(sub || '')}</div>
  ${lines.length ? `<table style="width:100%;border-collapse:collapse;margin-bottom:14px">${lines.map(([k, v]) => `<tr><td style="padding:5px 8px;border-bottom:1px solid #E1E9F1;color:#6C7C8E;width:32%">${esc(tr(k))}</td><td style="padding:5px 8px;border-bottom:1px solid #E1E9F1;white-space:pre-line">${esc(v)}</td></tr>`).join('')}</table>` : ''}
  ${dayList.map((d, n) => `<div style="margin:0 0 12px"><b style="color:#3C79A9">${tr('Day')} ${n + 1}</b> · <b>${esc(AR && d.titleAr ? d.titleAr : d.title || '')}</b><div style="white-space:pre-line">${esc(AR && d.descriptionAr ? d.descriptionAr : d.description || '')}</div>${d.overnight ? `<div style="color:#6C7C8E;font-size:12px">${tr('Overnight')}: ${esc(d.overnight)}</div>` : ''}</div>`).join('')}
  ${extraHtml}
  ${priceLines.length ? `<div style="background:#F5F9FC;border:1px solid #E1E9F1;border-radius:8px;padding:12px 14px;margin-top:10px">${priceLines.map(([k, v]) => `<div style="display:flex;justify-content:space-between"><span>${esc(tr(k))}</span><b dir="ltr">${esc(v)}</b></div>`).join('')}</div>` : ''}
  ${notes ? `<p style="color:#6C7C8E;font-size:12px;margin-top:14px;white-space:pre-line">${esc(notes)}</p>` : ''}</div>`;
}
export function printHtml(html, title, win) { if (win) try { win.close(); } catch (e) { } return pdfShow(html, title); }
function printHtmlOld(html, title, win) { const w = win || window.open('', '_blank'); if (!w) { toast('Allow pop-ups to download the PDF'); return; } w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>@page{margin:14mm}body{margin:0}</style></head><body>${html}<script>setTimeout(()=>print(),400)<\/script></body></html>`); w.document.close(); }
/* the agent's own profit: an amount (in their currency) or a percentage, per person or per group / family.
   It applies to everything they sell: packages, hotels, the package builders. */
export const amk = () => { const p = prof(); return { v: num(p.markupV ?? p.markupPct ?? 10), t: p.markupT || 'pct', b: p.markupB || 'pp', ...(UI.amk || {}) }; };
/* v in currency cur. o.total: v is a booking total for o.pax people; otherwise v is a price per person (o.pax people travelling together) */
export function mkAdd(v, cur, o = {}) { const m = amk(); v = num(v); if (!num(m.v)) return v; if (m.t !== 'amt') return v * (1 + num(m.v) / 100);
  const a = conv(num(m.v), agentMain(), cur); const pax = Math.max(1, num(o.pax) || 1); const grp = m.b === 'grp';
  return o.total ? v + (grp ? a : a * pax) : v + (grp ? a / pax : a); }
export const withMk = (v, o) => mkAdd(v, agentCur(), o);
export const mkLabel = () => { const m = amk(); if (!num(m.v)) return 'no profit added'; return `${m.t === 'amt' ? fmt(num(m.v), agentMain()) : num(m.v) + '%'} ${m.b === 'grp' ? 'per group / family' : 'per person'}`; };
/* the same small profit box everywhere */
export function mkBox(extra = '') { const m = amk();
  return `<div class="mkbox"><b>Your profit</b><div class="mkrow"><input id="amkV" type="number" step="any" min="0" value="${esc(m.v)}" aria-label="Your profit"><select id="amkT" aria-label="Amount or percentage"><option value="amt" ${m.t === 'amt' ? 'selected' : ''}>${esc(agentMain())}</option><option value="pct" ${m.t !== 'amt' ? 'selected' : ''}>%</option></select><select id="amkB" aria-label="Per person or per group"><option value="pp" ${m.b !== 'grp' ? 'selected' : ''}>per person</option><option value="grp" ${m.b === 'grp' ? 'selected' : ''}>per group / family</option></select><button class="btn s p" data-act="amkSet">Apply</button></div>${extra}<label class="inl" style="margin-top:6px"><input type="checkbox" id="amkShow" ${UI.amkShow ? 'checked' : ''} data-act-change="amkShow"> Show prices with my profit</label></div>`; }
/* offer price table in the agent's currency, with or without the agent's markup */
function offerTable(o, mk, html) {
  const t = o.table; if (!t || !(t.rows || []).length) return '';
  const cell = v => v == null || v === '' ? '–' : money(Math.ceil(mk ? withMk(conv(v, 'USD')) : conv(v, 'USD')), agentCur());
  const split = n => { const m = String(n).match(/^(\d+)\s*nights?\s*·\s*(.+)$/i); return m ? [m[2], m[1] + ' nights'] : [n, '']; };
  const pkg = t.rows.some(r => split(r.name)[1]);
  // supplements of the same resort (extra adult, child, meal plans, transfers), from the published hotel rates
  const hn = String(o.title || '').split(/\s[–-]\s/)[0].toLowerCase().replace(/^sun\s+/, '');
  const ho = (S.portal || []).find(d => d.kind === 'hotel' && hn && d.name.toLowerCase().replace(/^sun\s+/, '').includes(hn));
  const sups = (ho?.rooms || []).filter(r => r.extra || r.kind || /extra|child|supplement|seaplane|speedboat|transfer|board|inclusive/i.test(r.service)).filter(r => !/extra night/i.test(r.service));
  const seen = new Set(); const supRows = sups.filter(r => { const k = r.service.replace(/·.*$/, '').trim() + '|' + r.price + '|' + r.unit; if (seen.has(k)) return false; seen.add(k); return true; });
  const supPrice = r => num(r.price) ? money(mk ? withMk(num(r.price)) : num(r.price), ho.currency) : 'Free';
  const unitTxt = String(t.unit || '').replace(/^USD\s*/i, '');
  const meal = o.meal || (/full board/i.test(o.title + t.title) ? 'Full board' : /half board/i.test(o.title + t.title) ? 'Half board' : /all inclusive/i.test(o.title + t.title) ? 'All inclusive' : 'Bed & breakfast');
  if (html) {
    const C = '#3C79A9', td = 'padding:6px 10px;border-bottom:1px solid #E1E9F1;white-space:nowrap';
    return `<div style="margin-top:14px"><div style="font-weight:700;color:${C};font-size:15px">${esc(t.title)}</div><div style="color:#6C7C8E;font-size:12px;margin-bottom:8px">Prices ${esc(unitTxt)} · ${esc(meal)} · in ${esc(agentCur())}</div>
    ${t.cols.map((c, ci) => `<div style="page-break-inside:avoid;margin-bottom:12px"><div style="background:${C};color:#fff;padding:6px 10px;font-weight:600;font-size:13px">${esc(c)}</div><table style="width:100%;border-collapse:collapse;font-size:12.5px">${t.rows.map(r => { const [room, nts] = split(r.name); return `<tr><td style="${td};white-space:normal">${esc(room)}</td>${pkg ? `<td style="${td};color:#6C7C8E">${esc(nts)}</td>` : ''}<td style="${td};text-align:right;font-weight:700">${esc(cell(r.prices[ci]))}</td></tr>`; }).join('')}</table></div>`).join('')}
    ${supRows.length ? `<div style="page-break-inside:avoid"><div style="background:#EDF3F8;color:${C};padding:6px 10px;font-weight:600;font-size:13px">Supplements</div><table style="width:100%;border-collapse:collapse;font-size:12.5px">${supRows.map(r => `<tr><td style="${td};white-space:normal">${esc(r.service)}</td><td style="${td};color:#6C7C8E">${esc(r.unit || '')}</td><td style="${td};text-align:right;font-weight:700">${esc(supPrice(r))}</td></tr>`).join('')}</table></div>` : ''}
    ${t.extra ? `<div style="color:#6C7C8E;font-size:12px;margin-top:6px">${esc(t.extra)}</div>` : ''}</div>`;
  }
  const sel = UI.ofPer?.[o.id]; const pis = sel === undefined || sel === '' || sel === 'all' ? t.cols.map((_, i) => i) : [Math.min(num(sel), t.cols.length - 1)];
  const grpOf = r => { const [room, nts] = split(r.name); const m = String(r.name).match(/^(Extra night|Upgrade from [^·]+)\s*·\s*(.+)$/i); return m ? [/^extra/i.test(m[1]) ? 'Extra night' : m[1].replace(/^Upgrade from/i, 'Upgrade from'), m[2]] : [nts, room]; };
  const blk = ci => { let last = null; return `<div class="ofblk nostay"><div class="ofblk-h"><span>${esc(t.cols[ci])}</span><span class="note">Price</span></div>${t.rows.map(r => { const [g, room] = grpOf(r); const h = g && g !== last ? `<div class="ofgrp">${esc(g)}</div>` : ''; last = g; return `${h}<div class="ofrow"><span class="r">${esc(room)}</span><span class="p">${esc(cell(r.prices[ci]))}</span></div>`; }).join('')}</div>`; };
  return `<div class="card"><h2>${esc(t.title)}</h2><p class="note" style="margin:-4px 0 10px">${mk ? 'Your selling price, with your markup' : 'Your net price'} · ${esc(unitTxt)} · ${esc(meal)} · in ${esc(agentCur())}</p>
  ${t.cols.length > 1 ? `<div class="ofper"><button class="chip ${pis.length > 1 ? 'on' : ''}" data-act="ofPer" data-id="${esc(o.id)}" data-k="all">All periods</button>${t.cols.map((c, i) => `<button class="chip ${pis.length === 1 && pis[0] === i ? 'on' : ''}" data-act="ofPer" data-id="${esc(o.id)}" data-k="${i}">${esc(c)}</button>`).join('')}</div>` : ''}
  ${pis.map(blk).join('')}
  ${supRows.length ? `<div class="ofblk sup"><div class="ofblk-h"><span>Supplements <span class="note">added on top of the room price</span></span><span class="note">Charged</span><span class="note">Price</span></div>${supRows.map(r => `<div class="ofrow"><span class="r" title="${esc(r.service)}">${esc(r.service)}</span><span class="s">${esc(r.unit || '')}</span><span class="p">${esc(supPrice(r))}</span></div>`).join('')}</div>` : ''}
  ${t.extra ? `<p class="note">${esc(t.extra)}</p>` : ''}</div>`;
}

/* ---------- Sri Lanka route builder ---------- */
let KC = 'Sri Lanka'; // the country being built
const kits = () => (S.portal || []).filter(d => d.kind === 'slkit');
/* whole regions as places: "South coast" = every South coast hotel; drive times come from the region's main town */
const RG_SHORT = n => n.replace(/ \(.*$/, '');
const RG_NAMES = new Map(); const RG_KIT = new WeakMap();
function withRegions(k) { if (!k || (k.country || 'Sri Lanka') !== 'Sri Lanka') return k; if (RG_KIT.has(k)) return RG_KIT.get(k);
  const areas = [...(k.areas || [])], km = { ...(k.km || {}) }, road = { ...(k.road || {}) };
  for (const [full, hub] of REGION_PLACES['Sri Lanka']) { const H = areas.find(a => a.name === hub); if (!H) continue; const nm = RG_SHORT(full); RG_NAMES.set(nm, full); if (areas.some(a => a.name === nm)) continue;
    areas.push({ ...H, name: nm, region: true });
    for (const [key, v] of Object.entries(k.km || {})) { const [x, y] = key.split('|'); if (x === hub || y === hub) { const o = x === hub ? y : x; if (o !== nm) km[[nm, o].sort().join('|')] = v; } }
    for (const [key, v] of Object.entries(k.road || {})) { const [x, y] = key.split('|'); if (x === hub || y === hub) { const o = x === hub ? y : x; road[[nm, o].sort().join('|')] = v; } } }
  const out = { ...k, areas, km, road }; RG_KIT.set(k, out); return out; }
/* places grouped by region, so agents who don't know Sri Lanka can pick "South coast – all areas" or tick the towns inside it */
const GROUP_NAME = { 'Sigiriya (incl. Dambulla, Habarana, Kandalama)': 'Cultural Triangle · Sigiriya, Dambulla, Habarana', 'North (Anuradhapura, Jaffna, Wilpattu)': 'North · Anuradhapura, Jaffna' };
function slAreaGroups(areaList, chosen) { if (KC !== 'Sri Lanka') return `<div class="slareas">${areaList.map(a => `<button class="chip ${chosen.has(a.name) ? 'on' : ''}" data-act="slArea" data-id="${esc(a.name)}">${chosen.has(a.name) ? '✓ ' : '+ '}${esc(a.name)}</button>`).join('')}</div>`;
  const towns = areaList.filter(a => !a.region), regs = areaList.filter(a => a.region); const groups = [];
  for (const [full] of regionsOf('Sri Lanka')) { const nm = RG_SHORT(full); const t = towns.filter(a => regionOf(a.name) === full); const r = regs.find(a => a.name === nm); if (t.length || r) groups.push({ title: GROUP_NAME[full] || nm, r, t }); }
  const rest = towns.filter(a => !regionOf(a.name)); if (rest.length) groups.push({ title: 'Other places', t: rest });
  const box = (a, label, kind) => `<button type="button" class="slpick ${kind} ${chosen.has(a.name) ? 'on' : ''}" data-act="slArea" data-id="${esc(a.name)}" aria-pressed="${chosen.has(a.name)}"><i></i>${esc(label)}</button>`;
  return `<div class="slgroups">${groups.map(g => { const head = g.r || (g.t.length === 1 ? g.t[0] : g.t.find(a => /sigiriya/i.test(a.name))); const subs = g.t.filter(a => a !== head || g.r);
    return `<div class="slgrp ${[g.r, ...g.t].some(a => a && chosen.has(a.name)) ? 'open' : ''}">${head ? box(head, g.title + (g.r ? ' – all areas' : ''), 'dot slhead') : `<b class="slhead0">${esc(g.title)}</b>`}${subs.length ? `<div class="slgrp-row slsmall">${subs.map(a => box(a, a.name, 'tick')).join('')}</div>` : ''}</div>`; }).join('')}</div>`; }
const kit = c => withRegions(kits().find(d => (d.country || 'Sri Lanka') === (c || KC)) || null);
const inKC = d => { const x = String(d.destination || ''); return x === KC || (KC === 'Indonesia' && /bali|indonesia|lombok/i.test(x)); };
const SAARC_RX = /india|pakistan|bangladesh|nepal|bhutan|maldiv|afghan|sri ?lanka/i;
/* agents pick places and nights; the system puts them in the route order the admin set */
export function orderStops(k, stops, atEnd = {}) { const key = (x, i) => { const A = areaOf(k, x.area); const o = A.order === undefined || A.order === '' ? 1e6 + i : num(A.order); return A.flex ? (atEnd[x.area] ? 2e6 + o : -1e6 + o) : o; };
  return stops.map((x, i) => ({ x, v: key(x, i) })).sort((a, b) => a.v - b.v).map(({ x }) => ({ area: x.area, nights: x.nights })); }
const nightsOfStops = st => st.flatMap(x => Array(Math.max(1, num(x.nights))).fill(x.area));
const areaOf = (k, n) => (k.areas || []).find(a => a.name === n) || { name: n };
const kmKey = (a, b) => [a, b].sort().join('|');
export const kmBetween = (k, a, b) => a === b ? 0 : num((k.km || {})[kmKey(a, b)]);
// road type for a drive: H hill, E expressway (south and west coast), L lowland / Cultural Triangle
const HILL = /nuwara eliya|ella|hatton|kithulgala|haputale|bandarawela|horton/i, COAST = /^(airport|negombo|colombo|kalutara|bentota|ahungalla|hikkaduwa|galle|unawatuna|weligama|mirissa|tangalle|yala|hambantota)$/i;
export const roadOf = (k, a, b) => (k.road || {})[kmKey(a, b)] || (HILL.test(a) || HILL.test(b) ? 'H' : COAST.test(a) && COAST.test(b) ? 'E' : 'L');
export const ROAD_NAME = { E: 'expressway', L: 'lowland roads', H: 'hill-country roads' };
export const hoursBetween = (k, a, b) => { const km = kmBetween(k, a, b); if (!km) return 0; const sp = { E: num(k.speedE) || 70, L: num(k.speedL) || 50, H: num(k.speedH) || 30 }[roadOf(k, a, b)]; return km / sp; };
export const fmtHrs = h => { const m = Math.round(h * 60 / 15) * 15; const hh = Math.floor(m / 60), mm = m % 60; return hh ? `${hh} h${mm ? ' ' + mm + ' min' : ''}` : `${mm} min`; };
export const wayStopsOf = (k, a, b) => (k.wayStops || []).filter(x => x.key === kmKey(a, b));
/* stops on the way the agent chose for one drive: several allowed; untouched drives keep our first suggested stop */
export const wayChosen = (k, s, a, b) => { const key = kmKey(a, b), all = wayStopsOf(k, a, b); const pick = (s.ways || {})[key]; const ch = pick ? all.filter(w => pick.includes(w.stop)) : all.slice(0, 1); return [...ch, ...((s.wayOther || {})[key] || []).map(stop => ({ key, stop, extraKm: 0, fee: 0, text: '', other: true }))]; };
/* day trips from a base: out in the morning, back to the same hotel in the evening; each uses one full day of the stay */
export const tripsOf = (s, area, nights) => ((s.trips || {})[area] || []).slice(0, Math.max(0, nights - 1));
const slHotels = (area) => { const mr = KC === 'Sri Lanka' ? (RG_NAMES.get(area) || mergedRegion(area)) : ''; return (S.portal || []).filter(d => d.kind === 'hotel' && inKC(d) && ((d.city || '').toLowerCase() === area.toLowerCase() || (mr && regionOf(d.city) === mr))); };
const slActs = (area) => (S.portal || []).filter(d => d.kind === 'tour' && inKC(d)).flatMap(d => (d.items || []).map((x, i) => ({ ...x, key: d.id + ':' + i, currency: d.currency }))).filter(x => (x.city || '').toLowerCase() === area.toLowerCase() && x.type !== 'Transfer');
export function stopsOf(nights) { const s = []; nights.forEach((a, i) => { if (s.length && s[s.length - 1].area === a) s[s.length - 1].nights++; else s.push({ area: a, nights: 1, first: i }); }); return s; }
const addDays = (d, n) => { if (!d) return ''; const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
export function routeChecks(k, nights) {
  const st = stopsOf(nights), out = [];
  const seen = new Set(); st.forEach((s, i) => { if (seen.has(s.area)) out.push({ t: 'bad', m: `${s.area} appears twice. The route goes back and forth.` }); seen.add(s.area); });
  const ord = st.map(s => areaOf(k, s.area).order).filter(o => o !== undefined && o !== '' && !isNaN(o)).map(Number);
  const up = ord.every((o, i) => !i || o >= ord[i - 1]), down = ord.every((o, i) => !i || o <= ord[i - 1]);
  if (ord.length > 2 && !up && !down) { const rec = [...st].sort((x, y) => num(areaOf(k, x.area).order) - num(areaOf(k, y.area).order)).map(s => s.area); out.push({ t: 'bad', m: `This order is not how the route runs. Recommended: ${[...new Set(rec)].join(' → ')}.`, fix: true }); }
  for (let i = 1; i < st.length; i++) { const km = kmBetween(k, st[i - 1].area, st[i].area); if (!km) out.push({ t: 'acc', m: `Driving distance ${st[i - 1].area} → ${st[i].area} is not set yet. We will confirm it.` }); else { const h = hoursBetween(k, st[i - 1].area, st[i].area); if (km >= num(k.warnKm || 180) || h >= 5) out.push({ t: 'acc', m: `${st[i].area} is about ${fmtHrs(h)} (${km} km on ${ROAD_NAME[roadOf(k, st[i - 1].area, st[i].area)]}) from ${st[i - 1].area}. Consider a stop in between.` }); } }
  return out;
}
/* rooms: the agent sets how many rooms; adults are spread over them, so 3 adults in 1 room use the triple rate */
export function roomPlan(s) { const A = Math.max(1, num(s.adults)); const R = Math.max(1, Math.min(A, num(s.rooms) || (A === 3 ? 1 : Math.ceil(A / 2)))); const base = Math.floor(A / R), extra = A % R; return Array.from({ length: R }, (_, i) => base + (i < extra ? 1 : 0)); }
const OCCRX = /\s*\((SGL|SINGLE|DBL|DOUBLE|TWN|TWIN|TPL|TRIPLE)\)/i;
const occTag = sv => { const m = String(sv || '').match(OCCRX); if (!m) return ''; const t = m[1].toUpperCase(); return /^S/.test(t) ? 'S' : /^(TPL|TRIPLE)/.test(t) ? 'T' : 'D'; };
const catName = sv => String(sv || '').replace(OCCRX, '').replace(/\s*\((q4 campaign|campaign[^)]*|w2\d|s2\d|winter[^)]*|summer[^)]*)\)/ig, '').trim();
const isSupp = r => r.extra || /extra (bed|mattress|person|adult|child)|supplement|surcharge|upgrade/i.test(r.service || '');
const okOn = (r, d) => !d || ((!r.validFrom || r.validFrom <= d) && (!r.validTo || r.validTo >= d));
/* room categories of a hotel, each with its meal plan, and the price of one room for n adults on a date */
export function hotelCats(h) { const m = new Map(); for (const r of (h.rooms || []).filter(r => !isSupp(r))) { const k = catName(r.service) + '|' + (r.meal || ''); if (!m.has(k)) m.set(k, { key: k, cat: catName(r.service), meal: r.meal || '' }); } return [...m.values()]; }
function roomNight(h, key, n, date) {
  const [cat, meal] = key.split('|'); const rs = (h.rooms || []).filter(r => !isSupp(r) && catName(r.service) === cat && (r.meal || '') === meal && okOn(r, date));
  if (!rs.length) return null; const want = n <= 1 ? 'S' : n === 2 ? 'D' : 'T';
  const by = t => rs.find(r => occTag(r.service) === t); const plain = rs.find(r => !occTag(r.service));
  if (plain) { const perP = /person/i.test(plain.unit || ''); let v = perP ? plain.price * n : plain.price; if (!perP && n > 2) { const eb = (h.rooms || []).find(r => isSupp(r) && /extra (bed|adult|person)|third/i.test(r.service) && okOn(r, date)); v += (eb ? eb.price : plain.price * 0.35) * (n - 2); } return { v, tag: n >= 3 ? 'Triple' : n === 2 ? 'Double' : 'Single' }; }
  const r = by(want) || (want === 'T' ? null : by('D')) || by('D');
  if (want === 'T' && !by('T') && by('D')) { const eb = (h.rooms || []).find(x => isSupp(x) && /extra (bed|adult|person)|third|triple/i.test(x.service) && okOn(x, date)); return { v: by('D').price + (eb ? eb.price : by('D').price * 0.35), tag: 'Double + extra bed' }; }
  return r ? { v: r.price, tag: { S: 'Single', D: 'Double', T: 'Triple' }[occTag(r.service)] || '' } : null;
}
const cheapestKey = (h, plan, date) => { const b = hotelCats(h).map(c => ({ c, v: plan.reduce((a, n) => a + ((roomNight(h, c.key, n, date) || {}).v ?? 1e9), 0) })).sort((a, b) => a.v - b.v)[0]; return b && b.v < 1e9 ? b.c.key : undefined; };
const slTours = (k, area) => (k.tours || []).filter(t => (t.area || '').toLowerCase() === String(area).toLowerCase());
export function slPrice(k, s) {
  const nights = s.nights || [], st = stopsOf(nights), adults = Math.max(1, num(s.adults)), kids = num(s.children), pax = adults + kids, plan = roomPlan(s), rooms = plan.length;
  const cur = k.currency || 'USD'; const lines = []; let total = 0; const add = (label, v, grp) => { v = Math.ceil(num(v) * 100) / 100; if (!v) return; total += v; lines.push({ label, v, grp }); };
  const ab = [];
  st.forEach((x, i) => {
    const date = addDays(s.start, x.first); const hs = slHotels(x.area).filter(h => !s.cats?.[i] || String(h.stars || '') === String(s.cats[i]));
    const priced = h => cheapestKey(h, plan, date); let h = hs.find(y => y.id === s.hotels?.[i]) || hs.filter(priced).map(y => ({ y, v: plan.reduce((a, n) => a + ((roomNight(y, priced(y), n, date) || {}).v || 0), 0) })).sort((a, b) => a.v - b.v)[0]?.y;
    let key = h && (s.room?.[i] && hotelCats(h).some(c => c.key === s.room[i]) ? s.room[i] : priced(h));
    if (h && key) { let v = 0, ok = true, tags = new Set();
      for (let n = 0; n < x.nights; n++) { const d = addDays(s.start, x.first + n); for (const occ of plan) { const rn = roomNight(h, key, occ, d) || roomNight(h, key, occ, date); if (!rn) { ok = false; break; } v += rn.v; tags.add(rn.tag); } if (!ok) break; }
      if (ok) { const [cat, meal] = key.split('|'); add(`${x.area}: ${h.name}, ${cat}${meal ? ' (' + meal + ')' : ''}, ${rooms} room${rooms > 1 ? 's' : ''} ${[...tags].join('/').toLowerCase()} × ${x.nights} night${x.nights > 1 ? 's' : ''}`, conv(v, h.currency, cur), 'Hotels'); if (!h.driverRoom) add(`Chauffeur room at ${h.name} × ${x.nights}`, num(k.driverRoom) * x.nights, 'Transport'); }
      else ab.push(x.area); }
    else ab.push(x.area);
    x.hotel = h; x.room = key ? { key, service: key.split('|')[0], meal: key.split('|')[1] } : null;
  });
  const legs = []; const ends = [k.startArea || 'Airport', ...st.map(x => x.area), k.endArea || k.startArea || 'Airport']; let exLegs = 0, nLegs = 0; const onWay = [];
  for (let i = 1; i < ends.length; i++) { const d = kmBetween(k, ends[i - 1], ends[i]); if (!d) continue; nLegs++; if (roadOf(k, ends[i - 1], ends[i]) === 'E') exLegs++; const wl = wayChosen(k, s, ends[i - 1], ends[i]); legs.push(d + wl.reduce((a, w) => a + num(w.extraKm), 0)); onWay.push(...wl); }
  const leisure = st.reduce((a, x) => { const tr = tripsOf(s, x.area, x.nights), mk = num(areaOf(k, x.area).minKm || k.minKm || 100); return a + (x.nights - 1 - tr.length) * mk + tr.reduce((b, d) => b + (kmBetween(k, x.area, d) ? 2 * kmBetween(k, x.area, d) : mk), 0); }, 0);
  const km = legs.reduce((a, b) => a + b, 0) + leisure;
  const veh = (k.vehicles || []).find(v => pax <= num(v.max)) || (k.vehicles || []).slice(-1)[0] || { name: 'Vehicle', perKm: 0 };
  add(`${veh.name} with chauffeur guide, about ${km} km`, km * num(veh.perKm), 'Transport');
  const feesOut = []; const fee = (label, total, pp, grp) => { if (s.feesSep) feesOut.push({ label, pp: Math.ceil(num(pp) * 100) / 100 }); else add(label, total, grp); };
  onWay.filter(w => w.fee).forEach(w => fee(`Entrance on the way: ${w.stop}${s.feesSep ? '' : ' × ' + pax}`, w.fee * pax, w.fee, 'Tours & entrance'));
  const days = nights.length + 1;
  (k.charges || []).forEach(c => { if (!c.amount) return; const h = c.how || ''; const n = /express/.test(h) ? exLegs : /leg/.test(h) ? nLegs : /day/.test(h) ? days : /night/.test(h) ? nights.length : /person|pax/.test(h) ? pax : 1;
    if (n) add(`${c.name}${n > 1 ? ' × ' + n : ''}`, c.amount * n, /garland|airport|ticket|sim|water|misc/i.test(c.name) ? 'Miscellaneous' : 'Transport'); });
  const needGuide = pax >= num(k.guideMin || 10) || s.guide;
  if (needGuide) { add(`National guide${s.guideLang ? ' (' + s.guideLang + ')' : ''} × ${days} days`, num(k.guideDay) * days, 'Guide'); if (s.guideAcc) add(`Guide accommodation × ${nights.length} nights`, num(k.guideRoom) * nights.length, 'Guide'); }
  const tp = t => s.saarc && num(t.priceSaarc) ? num(t.priceSaarc) : num(t.price);
  Object.entries(s.tours || {}).forEach(([id, on]) => { if (!on) return; const t = (k.tours || []).find(y => y.id === id); if (t) { const ad = Math.max(1, num(s.adults) || pax), ch = Math.max(0, pax - ad), units = ad + ch * 0.5; fee(`${t.title}${s.saarc && num(t.priceSaarc) ? ' (SAARC rate)' : ''}${t.perGroup || s.feesSep ? '' : ch ? ` × ${ad} adults + ${ch} children at 50%` : ' × ' + pax}`, tp(t) * (t.perGroup ? 1 : units), t.perGroup ? tp(t) / pax : tp(t), 'Tours & entrance'); } });
  Object.entries(s.acts || {}).forEach(([key, on]) => { if (!on) return; const a = st.flatMap(x => [x.area, ...tripsOf(s, x.area, x.nights)]).flatMap(ar => slActs(ar)).find(y => y.key === key); if (a) { const per = /person/i.test(a.unit || ''); const v = conv(tp(a), a.currency, cur); fee(a.service + (s.saarc && num(a.priceSaarc) ? ' (SAARC rate)' : ''), v * (per ? pax : 1), per ? v : v / pax, 'Tours & entrance'); } });
  if (k.noChart) { const pm = k.pkgMk; if (pm && num(pm.v)) { const v = conv(num(pm.v), k.currency || cur, cur); add(pm.m === 'pp' ? `Service & handling × ${adults}` : 'Service & handling', pm.m === 'pp' ? v * adults : v, 'Service'); } } // only the profit set for this agent
  else { const pp0 = total / pax; const tier = (k.tiers || []).find(t => pp0 <= num(t.upTo)) || (k.tiers || []).slice(-1)[0];
  add(`Service & handling × ${pax}`, (tier ? num(tier.add) : num(k.markupPP)) * pax, 'Service'); }
  const groups = {}; lines.forEach(l => { groups[l.grp] = (groups[l.grp] || 0) + l.v; });
  return { total, perPerson: total / pax, pax, rooms, plan, lines, groups, cur, stops: st, km, vehicle: veh, needGuide, missing: ab, feesOut };
}
function slDays(k, s, res) {
  const st = res.stops, out = []; let day = 0;
  const feeOf = nm => { const f = (res.feesOut || []).find(y => y.label.startsWith(nm) || y.label.endsWith(nm)); return f ? ` (entrance not included: ${money(f.pp, res.cur)} per person)` : ''; };
  const actsAt = (place, inc) => [...slActs(place).filter(a => s.acts?.[a.key]).map(a => a.service + feeOf(a.service)), ...slTours(k, place).filter(t => s.tours?.[t.id]).map(t => t.title + feeOf(t.title))];
  st.forEach((x, i) => { const A = areaOf(k, x.area); const prev = i ? st[i - 1].area : null; const trips = tripsOf(s, x.area, x.nights);
    for (let n = 0; n < x.nights; n++) { day++;
      if (n === 0) { const from = prev || k.startArea || 'Airport'; const wl = wayChosen(k, s, from, x.area); const h = hoursBetween(k, from, x.area); const acts = actsAt(x.area);
        out.push({ title: prev ? `${prev} to ${x.area}` : `Arrival · transfer to ${x.area}`, description: [h ? `Drive about ${fmtHrs(h)} (${kmBetween(k, from, x.area)} km).` : '', ...wl.map((w, j) => `${j ? 'Then' : 'On the way'}: ${w.stop}.${w.text ? ' ' + w.text : ''}${w.fee && s.feesSep ? feeOf(w.stop) : ''}`), A.dayText || '', A.freeItems ? 'Included: ' + A.freeItems : '', acts.length ? 'Your activities: ' + acts.join(', ') : ''].filter(Boolean).join('\n'), overnight: x.hotel ? `${x.hotel.name}, ${x.area}` : x.area }); continue; }
      const d = trips[n - 1];
      if (d) { const D = areaOf(k, d); const h = hoursBetween(k, x.area, d); const acts = actsAt(d);
        out.push({ title: `Day trip: ${x.area} – ${d} – ${x.area}`, description: [`After breakfast, drive to ${d}${h ? ` (about ${fmtHrs(h)}, ${kmBetween(k, x.area, d)} km)` : ''}.`, D.tripText || D.dayText || '', acts.length ? 'Your activities: ' + acts.join(', ') : '', `In the evening, return to ${x.area}.`].filter(Boolean).join('\n'), overnight: x.hotel ? `${x.hotel.name}, ${x.area}` : x.area }); }
      else out.push({ title: x.area, description: A.leisureText || `Day at leisure in ${x.area}, or join an optional excursion.`, overnight: x.hotel ? `${x.hotel.name}, ${x.area}` : x.area }); } });
  const last = st.length ? st[st.length - 1].area : null; const endA = k.endArea || k.startArea || 'Airport'; const wl = last ? wayChosen(k, s, last, endA) : [];
  out.push({ title: 'Departure', description: [`Transfer to the airport for your flight home.`, ...wl.map((w, j) => `${j ? 'Then' : 'On the way'}: ${w.stop}.${w.text ? ' ' + w.text : ''}`)].join('\n'), overnight: '' });
  return out;
}
const slState = () => UI.sl;
const SL_STEPS = [['plan', 'Places & dates'], ['acts', 'Activities (soon)'], ['options', 'Hotel options'], ['price', 'Itinerary & price']];
const OPT_NAME = { 2: 'Budget', 3: 'Standard', 4: 'Superior', 5: 'Deluxe' };
P.slbuild = { title: 'Package builder', render() {
  KC = UI.sl?.country || UI.slCountry || (kits()[0]?.country || 'Sri Lanka'); const k = kit();
  if (!UI.sl) return slPick(k);
  if (!k) return '<div class="empty">This package builder is being prepared. Please check back soon or send us a request.</div>';
  const s = UI.sl; s.tours = s.tours || {}; s.room = s.room || {}; s.hotels = s.hotels || {}; s.cats = s.cats || {};
  const res = slPrice(k, s), checks = routeChecks(k, s.nights), st = res.stops, step = SL_STEPS.some(x => x[0] === UI.slStep) ? UI.slStep : 'plan', si = SL_STEPS.findIndex(x => x[0] === step);
  const m = v => money(v, res.cur);
  const head = `<div class="slhead"><div><p class="note"><a ${go('home')}>Home</a> / <a ${go('packages')}>Full packages</a> / ${esc(KC)}</p><input class="sltitle" value="${esc(s.title)}" data-act-change="slField" data-k="title" aria-label="Package name"><p class="lead">${s.nights.length} nights · ${esc(st.map(x => x.area).join(' → ') || 'add your first stop')}</p></div><button class="btn" data-act="slReset">Start again</button></div>
  <div class="slsteps">${SL_STEPS.map(([key, l], i) => `<button class="${key === step ? 'on' : i < si ? 'done' : ''}" data-act="slStep" data-id="${key}"><em>${i < si ? '✓' : i + 1}</em>${l}</button>`).join('')}</div>`;
  const plan = res.plan; const planTxt = plan.map(n => n === 1 ? 'single' : n === 2 ? 'double' : n === 3 ? 'triple' : n + ' adults').join(' + ');
  const areas = (k.areas || []).map(a => a.name).filter(n => n !== (k.startArea || 'Airport'));
  let body = '';
  if (step === 'plan') { const want = s.start && s.end ? Math.max(0, Math.round((new Date(s.end) - new Date(s.start)) / 864e5)) : 0; const have = s.nights.length; const chosen = new Set(st.map(x => x.area));
    const areaList = (k.areas || []).filter(a => a.name !== (k.startArea || 'Airport')).sort((x, y) => num(x.order) - num(y.order));
    body = `<div class="card"><h2>Dates & travellers</h2><div class="slgrid"><label>Arrival<input type="date" min="${today()}" data-act-change="slField" data-k="start" value="${esc(s.start || '')}"></label><label>Departure<input type="date" min="${esc(s.start || today())}" data-act-change="slField" data-k="end" value="${esc(s.end || '')}"></label>
    <label>Adults${stepper('adults', num(s.adults) || 2, 1)}</label><label>Children (2–11)${stepper('children', num(s.children), 0)}</label><label>Rooms${stepper('rooms', res.rooms, 1)}<span class="note">${esc(planTxt)}</span></label>
    <label>Guests' nationality<input list="slNat" data-act-change="slField" data-k="nationality" value="${esc(s.nationality || '')}" placeholder="e.g. Saudi Arabia"><datalist id="slNat">${['Saudi Arabia', 'United Arab Emirates', 'Kuwait', 'Qatar', 'Bahrain', 'Oman', 'Jordan', 'Lebanon', 'Iraq', 'Egypt', 'India', 'Pakistan', 'Bangladesh', 'Nepal', 'Maldives', 'United Kingdom', 'Germany', 'Russia'].map(n => `<option value="${n}">`).join('')}</datalist>${s.saarc ? '<span class="note">SAARC rates apply</span>' : ''}</label>
    <label>National guide<select data-act-change="slField" data-k="guide"><option value="">${res.pax >= num(k.guideMin || 10) ? 'Included (10+ guests)' : 'No, chauffeur guide only'}</option>${res.pax < num(k.guideMin || 10) ? `<option value="1" ${s.guide ? 'selected' : ''}>Yes, add a national guide</option>` : ''}</select></label>${res.needGuide ? `<label>Guide language<select data-act-change="slField" data-k="guideLang">${String(k.guideLangs || 'English').split(',').map(l => l.trim()).map(l => `<option ${s.guideLang === l ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label><label>Guide accommodation<select data-act-change="slField" data-k="guideAcc"><option value="">Not included</option><option value="1" ${s.guideAcc ? 'selected' : ''}>Add guide accommodation</option></select></label>` : ''}</div></div>
    <div class="card"><h2>Where do you want to go? <span class="sub">tap the places, then set the nights. We put them in the best travel order for you.</span></h2>
    ${slAreaGroups(areaList, chosen)}
    ${st.length ? `<div class="slroute" style="margin-top:12px">${st.map((x, i) => `<div class="slstop"><span class="sln">${i + 1}</span><b>${esc(x.area)}</b><span class="note">${s.start ? esc(niceD(addDays(s.start, x.first))) + ' – ' + esc(niceD(addDays(s.start, x.first + x.nights))) : ''}</span><span class="sp"></span>
      <div class="stepper"><button data-act="slNights" data-id="${i}" data-k="-1" aria-label="One night less">−</button><input type="number" min="1" max="60" inputmode="numeric" class="slnin" value="${x.nights}" data-act-change="slNightsSet" data-id="${i}" aria-label="Nights in ${esc(x.area)}"><span>night${x.nights > 1 ? 's' : ''}</span><button data-act="slNights" data-id="${i}" data-k="1" aria-label="One night more">+</button></div>${areaOf(k, x.area).flex && st.length > 1 ? `<button class="btn s" data-act="slEnd" data-id="${esc(x.area)}">${s.atEnd?.[x.area] ? 'Move to start' : 'Move to end'}</button>` : ''}<button class="icon d" data-act="slStopDel" data-id="${i}" aria-label="Remove">✕</button></div>`).join('')}</div>` : ''}
    ${want ? `<p class="${have === want ? 'note' : 'warn'}" style="margin-top:10px">${have === want ? `✓ ${have} nights planned, matching your dates.` : `${have} of ${want} nights planned. ${have < want ? 'Add ' + (want - have) + ' more.' : 'Remove ' + (have - want) + '.'}`}</p>` : ''}
    ${checks.filter(c => !c.fix).map(c => `<div class="${c.t === 'bad' ? 'errbox' : 'warn'}" style="margin-top:8px">${esc(c.m)}</div>`).join('')}</div>
    ${st.length ? `<div class="card"><h2>Day trips <span class="sub">stay in one place and visit another for the day, back to the same hotel at night</span></h2>${st.map(x => { const tr = tripsOf(s, x.area, x.nights), can = x.nights - 1 - tr.length; const near = areaList.map(a => a.name).filter(n => n !== x.area && kmBetween(k, x.area, n) && kmBetween(k, x.area, n) <= 220).sort((a, b) => kmBetween(k, x.area, a) - kmBetween(k, x.area, b));
      return `<div class="sltrip"><b>From ${esc(x.area)}</b> <span class="note">${x.nights} night${x.nights > 1 ? 's' : ''}</span><div class="chips" style="margin:6px 0">${tr.map((d, j) => `<span class="chip on">Day ${j + 2}: ${esc(d)} <button class="link" data-act="slTripDel" data-id="${esc(x.area)}" data-k="${j}" aria-label="Remove">✕</button></span>`).join('')}${can > 0 && near.length ? `<select data-act-change="slTripAdd" data-id="${esc(x.area)}" aria-label="Add a day trip from ${esc(x.area)}"><option value="">+ Add a day trip…</option>${near.map(n => `<option value="${esc(n)}">${esc(n)} · ${kmBetween(k, x.area, n)} km, about ${fmtHrs(hoursBetween(k, x.area, n))} each way</option>`).join('')}</select>` : ''}</div>${can <= 0 && !tr.length ? '<span class="note">Add a night here to fit a day trip.</span>' : ''}</div>`; }).join('')}</div>` : ''}
    ${st.length ? (() => { const ends = [k.startArea || 'Airport', ...st.map(x => x.area), k.endArea || k.startArea || 'Airport']; const legs = ends.slice(1).map((b, i) => [ends[i], b]).filter(([a, b]) => a !== b);
      return `<div class="card"><h2>Stops on the way <span class="sub">tick one or more for each drive</span></h2>${legs.map(([a, b]) => { const key = kmKey(a, b), all = wayStopsOf(k, a, b), ch = wayChosen(k, s, a, b).map(w => w.stop), oth = (s.wayOther || {})[key] || [];
        return `<div class="sltrip"><b>${esc(a)} → ${esc(b)}</b>${kmBetween(k, a, b) ? ` <span class="note">${kmBetween(k, a, b)} km · about ${fmtHrs(hoursBetween(k, a, b))}</span>` : ''}<div class="chips" style="margin:6px 0">${all.map(w => `<button class="chip ${ch.includes(w.stop) ? 'on' : ''}" data-act="slWay" data-id="${esc(key)}" data-k="${esc(w.stop)}">${ch.includes(w.stop) ? '✓ ' : '+ '}${esc(w.stop)}${num(w.extraKm) ? ` · +${num(w.extraKm)} km` : ''}</button>`).join('')}${oth.map((o, j) => `<span class="chip on">✓ ${esc(o)} <button class="link" data-act="slWayDel" data-id="${esc(key)}" data-k="${j}" aria-label="Remove">✕</button></span>`).join('')}<input list="slWayL" placeholder="+ another stop" data-act-change="slWayAdd" data-id="${esc(key)}" style="width:170px"></div></div>`; }).join('')}<datalist id="slWayL">${[...new Set([...(k.wayStops || []).map(w => w.stop), ...areaList.map(a => a.name)])].map(n => `<option value="${esc(n)}">`).join('')}</datalist><p class="note">Stops you type yourself are added to the itinerary; we confirm any extra cost.</p></div>`; })() : ''}
    <div class="card"><h2>Entrance fees</h2><div class="segm"><button class="${s.feesSep ? '' : 'on'}" data-act="slFees" data-id="">Included in the package price</button><button class="${s.feesSep ? 'on' : ''}" data-act="slFees" data-id="1">Separate, guests pay on the spot</button></div><p class="note" style="margin-top:6px">${s.feesSep ? 'The itinerary shows each entrance fee per person as not included.' : 'Entrance fees for the activities you choose are added to the price.'}</p></div>`; }
  if (step === 'options') body = slOptions(k, s, res) + `<h2 style="margin:18px 0 8px">Change a hotel <span class="sub">optional</span></h2>` + st.map((x, i) => { const date = addDays(s.start, x.first); const hs = slHotels(x.area); const cats = [...new Set(hs.map(h => String(h.stars || '')).filter(Boolean))].sort().reverse(); const list = hs.filter(h => !s.cats?.[i] || String(h.stars || '') === String(s.cats[i]));
    return `<div class="card"><div class="row"><h2 style="margin:0">${i + 1}. ${esc(x.area)} <span class="sub">${x.nights} night${x.nights > 1 ? 's' : ''}${s.start ? ' · ' + esc(niceD(date)) : ''} · ${esc(planTxt)}</span></h2><span class="sp"></span>${cats.length > 1 ? `<select data-act-change="slCat" data-id="${i}"><option value="">All categories</option>${cats.map(c => `<option value="${c}" ${String(s.cats?.[i] || '') === c ? 'selected' : ''}>${c}★</option>`).join('')}</select>` : ''}</div>
    ${list.length ? `<div class="slhotels">${list.map(h => ({ h, v: (() => { const kk = cheapestKey(h, plan, date); return kk ? plan.reduce((a, n) => a + ((roomNight(h, kk, n, date) || {}).v || 0), 0) * (conv(1, h.currency, res.cur) || 1) : Infinity; })() })).sort((p, q) => p.v - q.v).map(({ h }) => { const on = x.hotel?.id === h.id; const cs = hotelCats(h).map(c => ({ c, v: plan.reduce((a, n) => a + ((roomNight(h, c.key, n, date) || {}).v ?? NaN), 0) })).filter(o => !isNaN(o.v)).sort((p, q) => p.v - q.v); const key = on ? x.room?.key : cs[0]?.c.key;
      return `<div class="slhotel ${on ? 'on' : ''}"><div class="slh-ph">${photoTag((h.photos || [])[0], 'width:100%;height:100%;object-fit:cover')}</div><div class="slh-bd"><b>${esc(h.name)}</b> <span class="rh-stars">${num(h.stars) ? '★'.repeat(num(h.stars)) : ''}</span>
      ${cs.length ? `<select data-act-change="slRoom" data-id="${i}" data-k="${esc(h.id)}" aria-label="Room category">${cs.map(o => `<option value="${esc(o.c.key)}" ${o.c.key === key ? 'selected' : ''}>${esc(o.c.cat)}${o.c.meal ? ' · ' + esc(o.c.meal) : ''} — ${esc(m(conv(o.v, h.currency, res.cur)))} / night</option>`).join('')}</select>` : '<span class="note">No rate on these dates</span>'}</div>
      <button class="btn ${on ? 'p' : ''}" data-act="slPickH" data-id="${i}" data-k="${esc(h.id)}" ${cs.length ? '' : 'disabled'}>${on ? '✓ Selected' : 'Select'}</button></div>`; }).join('')}</div>` : `<p class="note">No contracted hotels in ${esc(x.area)} yet.</p>`}
    <button class="link" data-act="slOther" data-id="${esc(x.area)}">Need a hotel that is not listed? Ask us</button></div>`; }).join('') || '<div class="empty">Add your route first.</div>';
  if (step === 'acts') body = [...st, ...st.flatMap(x => tripsOf(s, x.area, x.nights).map(d => ({ area: d, trip: x.area })))].filter((x, i, a) => a.findIndex(y => y.area === x.area) === i).map(x => { const ts = slTours(k, x.area), acts = slActs(x.area), A = areaOf(k, x.area), free = String(A.freeItems || '').split(';').map(t => t.trim()).filter(Boolean);
  if (step === 'acts') body = soonBox('Tours & activities', 'Tours, excursions and activities will be bookable here very soon. Your package already includes the sightseeing in the itinerary. For extra tours, ask us and we add them to your quotation.');
    if (!ts.length && !acts.length && !free.length) return '';
    return `<div class="card"><h2>${esc(x.area)}${x.trip ? ` <span class="sub">day trip from ${esc(x.trip)}</span>` : ''}</h2>${free.length ? `<p class="note">Included: ${free.map(esc).join(' · ')}</p>` : ''}<div class="sltours">${ts.map(t => { const on = !!s.tours[t.id]; return `<div class="sltour ${on ? 'on' : ''}">${t.photo ? `<div class="slt-ph">${photoTag(t.photo, 'width:100%;height:100%;object-fit:cover')}</div>` : ''}<div class="slt-bd"><b>${esc(t.title)}</b>${t.incl ? `<ul>${t.incl.split(/[,;]\s*/).filter(Boolean).map(i => `<li>${esc(i)}</li>`).join('')}</ul>` : ''}</div><div class="slt-ft"><span><b>${esc(m(s.saarc && num(t.priceSaarc) ? t.priceSaarc : t.price))}</b> <span class="note">${t.perGroup ? 'per group' : 'per person'}${s.saarc && num(t.priceSaarc) ? ' · SAARC rate' : ''}</span></span><button class="btn s ${on ? 'p' : ''}" data-act="slTour" data-id="${esc(t.id)}">${on ? '✓ Added' : '+ Add'}</button></div></div>`; }).join('')}
    ${acts.map(a => { const on = !!s.acts?.[a.key]; return `<div class="sltour ${on ? 'on' : ''}"><div class="slt-bd"><b>${esc(a.service)}</b>${a.notes ? `<p class="note">${esc(a.notes)}</p>` : ''}</div><div class="slt-ft"><span><b>${esc(money(s.saarc && num(a.priceSaarc) ? a.priceSaarc : a.price, a.currency))}</b> <span class="note">${esc(a.unit || '')}${s.saarc && num(a.priceSaarc) ? ' · SAARC rate' : ''}</span></span><button class="btn s ${on ? 'p' : ''}" data-act="slActT" data-id="${esc(a.key)}">${on ? '✓ Added' : '+ Add'}</button></div></div>`; }).join('')}</div></div>`; }).join('') || '<div class="empty">No tours listed for these places yet. Ask us and we add them to your quote.</div>';
  if (step === 'price') { const per = g => (res.groups[g] || 0) / res.pax; const order = ['Hotels', 'Transport', 'Guide', 'Tours & entrance', 'Miscellaneous', 'Service'];
    body = `<div class="card"><h2>Price per person <span class="sub">${res.pax} guest${res.pax > 1 ? 's' : ''} · ${esc(planTxt)}</span></h2><div class="slpp"><div class="tot"><span>Total per person</span><b>${esc(m(res.perPerson))}</b></div><div class="tot2"><span>Total for ${res.pax} guests</span><b>${esc(m(res.total))}</b></div></div></div>
    <div class="card"><h2>What is in the price</h2><ul class="slincl">${order.filter(g => res.groups[g] && g !== 'Service').map(g => res.lines.filter(l => l.grp === g).map(l => `<li>${esc(l.label.replace(/ × \d+$/, ''))}</li>`).join('')).join('')}</ul>${s.feesSep ? '<p class="note">Entrance fees are not included. Guests pay them on the spot.</p>' : ''}</div>
    <div class="card"><h2>Day by day</h2>${slDays(k, s, res).map((d, n) => `<div class="slday"><span class="dno">Day ${n + 1}</span><div><b>${esc(d.title)}</b><div class="note" style="white-space:pre-line">${esc(d.description)}</div>${d.overnight ? `<div class="note">Overnight: ${esc(d.overnight)}</div>` : ''}</div></div>`).join('')}</div>`; }
  const nav = `<div class="slnav">${si > 0 ? `<button class="btn" data-act="slStep" data-id="${SL_STEPS[si - 1][0]}">← ${SL_STEPS[si - 1][1]}</button>` : '<span></span>'}${si < SL_STEPS.length - 1 ? `<button class="btn p" data-act="slStep" data-id="${SL_STEPS[si + 1][0]}">Next: ${SL_STEPS[si + 1][1]} →</button>` : ''}</div>`;
  const box = `<aside class="bbox slbox"><div class="note">Per person</div><div class="big">${esc(m(res.perPerson))}</div><div class="note">${esc(m(res.total))} total · ${res.pax} guest${res.pax > 1 ? 's' : ''} · ${s.nights.length} nights</div>
  <div class="sl-opt"><b>Entrance fees</b><div class="segm"><button class="${s.feesSep ? '' : 'on'}" data-act="slFees" data-id="">Included</button><button class="${s.feesSep ? 'on' : ''}" data-act="slFees" data-id="1">Not included</button></div></div>
  ${mkBox(`<div class="note" style="margin-top:6px">Client price: <b>${esc(money(Math.ceil(withMk(conv(res.total, res.cur, agentCur()), { total: 1, pax: res.pax }) / res.pax), agentCur()))}</b> per person · <b>${esc(money(Math.ceil(withMk(conv(res.total, res.cur, agentCur()), { total: 1, pax: res.pax })), agentCur()))}</b> total</div>`)}
  ${res.missing.length ? `<p class="warn">No rate yet for: ${esc(res.missing.join(', '))}. We add it in our reply.</p>` : ''}
  <label style="margin-top:10px">Quote name<input data-act-change="slField" data-k="qname" value="${esc(s.qname || '')}" placeholder="e.g. Mr Ahmad family"></label>
  <button class="btn p big" style="width:100%;margin-top:10px" data-act="slSave">Save quotation${s.qid ? ' (new version)' : ''}</button>
  <button class="btn" style="width:100%;margin-top:8px" data-act="slSend">Check availability with us</button>
  <label style="margin-top:10px">PDF language<select data-act-change="slField" data-k="lang"><option value="en">English</option><option value="ar" ${s.lang === 'ar' ? 'selected' : ''}>العربية (Arabic)</option></select></label><div class="bb-links"><button class="link" data-act="itinDl" data-k="sl">⬇ Download itinerary (4 styles)</button><button class="link" data-act="slPdf" data-k="client">⬇ Simple client PDF</button><button class="link" data-act="slPdf" data-k="net">⬇ Net quote (your price)</button></div></aside>`;
  return `${head}<div class="pcols"><div>${body}${nav}</div>${box}</div>`;
} };
function slOptions(k, s, res) {
  const st = res.stops; if (!st.length) return '<div class="empty">Choose your places first.</div>';
  const stars = [...new Set(st.flatMap(x => slHotels(x.area).map(h => num(h.stars)).filter(Boolean)))].sort();
  const cats = stars.length ? stars.slice(-3) : [0];
  const opts = cats.map(c => { const s2 = { ...s, cats: {}, hotels: {}, room: {} };
    st.forEach((x, i) => { const have = [...new Set(slHotels(x.area).map(h => num(h.stars)).filter(Boolean))]; if (c && have.length) { const best = have.includes(c) ? c : have.reduce((p, q) => Math.abs(q - c) < Math.abs(p - c) ? q : p); s2.cats[i] = String(best); } });
    const r = slPrice(k, s2); return { c, s2, r }; });
  const cur = s.option ?? '';
  return `<p class="note">We picked the best-priced contracted hotel in each place for every hotel category. Choose an option, then change any hotel below if you like.</p><div class="sloptions">${opts.map(({ c, s2, r }, n) => { const on = String(cur) === String(c);
    return `<div class="sloption ${on ? 'on' : ''}"><div class="slo-hd"><b>Option ${n + 1}${c ? ' · ' + (OPT_NAME[c] || c + '★') : ''}</b>${c ? `<span class="rh-stars">${'★'.repeat(c)}</span>` : ''}</div>
    <div class="slo-bd">${r.stops.map(x => `<div><span class="note">${esc(x.area)} · ${x.nights}N</span><br><b>${esc(x.hotel?.name || 'On request')}</b>${x.room ? `<div class="note">${esc(x.room.service)}${x.room.meal ? ' · ' + esc(x.room.meal) : ''}</div>` : ''}</div>`).join('')}</div>
    <div class="slo-ft"><div><div class="big">${esc(money(r.perPerson, r.cur))}</div><span class="note">per person · ${esc(money(r.total, r.cur))} total</span>${r.missing.length ? `<div class="note warn">On request: ${esc(r.missing.join(', '))}</div>` : ''}</div><button class="btn ${on ? 'p' : ''}" data-act="slOpt" data-id="${n}">${on ? '✓ Chosen' : 'Choose'}</button></div></div>`; }).join('')}</div>`;
}
const slOptPick = (k, s, n) => { const st = stopsOf(s.nights); const stars = [...new Set(st.flatMap(x => slHotels(x.area).map(h => num(h.stars)).filter(Boolean)))].sort(); const cats = stars.length ? stars.slice(-3) : [0]; const c = cats[+n]; if (c === undefined) return;
  const s2 = { ...s, cats: {}, hotels: {}, room: {} }; st.forEach((x, i) => { const have = [...new Set(slHotels(x.area).map(h => num(h.stars)).filter(Boolean))]; if (c && have.length) { const best = have.includes(c) ? c : have.reduce((p, q) => Math.abs(q - c) < Math.abs(p - c) ? q : p); s2.cats[i] = String(best); } });
  const r = slPrice(k, s2); s.cats = s2.cats; s.hotels = {}; s.room = {}; r.stops.forEach((x, i) => { if (x.hotel) { s.hotels[i] = x.hotel.id; if (x.room) s.room[i] = x.room.key; } }); s.option = c; };
const niceD = d => d ? new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '';
const stepper = (key, v, min) => `<div class="stepper"><button type="button" data-act="slInc" data-id="${key}" data-k="-1" ${v <= min ? 'disabled' : ''} aria-label="Less">−</button><b>${v}</b><button type="button" data-act="slInc" data-id="${key}" data-k="1" aria-label="More">+</button></div>`;
function slPick(k) {
  const ks = kits(); if (!ks.length || !k) return '<div class="empty">The package builder is being prepared. Please check back soon or send us a request.</div>';
  const routes = (k.routes || []).filter(r => (r.stops || []).length);
  const styles = [...new Set(routes.map(r => r.style).filter(Boolean))]; const f = UI.slStyle || '';
  return `<div class="pagehead"><div><p class="note"><a ${go('home')}>Home</a> / ${esc(KC)}</p><h1>Build a ${esc(KC)} package</h1><p class="lead">Pick the places and nights, choose activities, and we build the hotel options, the price and the itinerary for you. Or start from a ready route.</p></div></div>
  ${ks.length > 1 ? `<div class="segm" style="margin-bottom:12px">${ks.map(x => x.country || 'Sri Lanka').map(c => `<button class="${c === KC ? 'on' : ''}" data-act="slCountry" data-id="${esc(c)}">${esc(c)}</button>`).join('')}</div>` : ''}
  <div class="chips"><button class="chip ${!f ? 'on' : ''}" data-act="slStyle" data-id="">All routes</button>${styles.map(x => `<button class="chip ${f === x ? 'on' : ''}" data-act="slStyle" data-id="${esc(x)}">${esc(x)}</button>`).join('')}</div>
  <div class="tgrid"><button class="tcard slscratch" data-act="slScratch" style="text-align:left"><div class="tc-ph"><span>＋</span></div><div class="tc-bd"><b>Plan by places</b><div class="note">Tap the places and nights. We order the route, pick hotels and write the itinerary.</div></div></button>${routes.filter(r => !f || r.style === f).map(r => { const n = r.stops.reduce((a, x) => a + num(x.nights), 0); return `<button class="tcard" data-act="slStart" data-id="${esc(r.id)}" style="text-align:left"><div class="tc-ph">${photoTag(r.photo)}${r.style ? `<em class="tc-badge">${esc(r.style)}</em>` : ''}</div><div class="tc-bd"><b>${esc(r.title)}</b><div class="note">${n} nights · ${esc(r.stops.map(x => `${x.nights}N ${x.area}`).join(' · '))}</div>${r.summary ? `<div class="note" style="margin-top:4px">${esc(r.summary)}</div>` : ''}</div></button>`; }).join('') || '<div class="empty">No routes published yet.</div>'}</div>`;
}

/* ---------- my quotations with versions ---------- */
P.myquotes = { title: 'My quotations', render() {
  const r = [...(S.agentQuotes || []), ...(S.requests || []).filter(x => x.kind === 'staffQuote' && !(S.agentQuotes || []).some(y => y.quoteId === x.quoteId))].sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  return `<div class="pagehead"><div><h1>My quotations</h1><p class="lead">Every package you build is saved here with its versions.</p></div><a class="btn p" ${go('build')}>Build a new package</a></div>
  <div class="card">${table(['Quote', 'Route', 'Guests', 'Total', 'Versions', 'Updated', ''], r.map(q => `<tr><td><b>${esc(q.qname || q.title)}</b><div class="note">${esc(q.no || '')}${q.fromStaff ? ' · from Le Ceylan' : ''}</div></td><td class="note">${esc(q.routeText || '')}</td><td>${num(q.pax)}</td><td class="num">${esc(money(q.total, q.currency))}</td><td>${(q.versions || []).length}</td><td class="note">${esc((q.updatedAt || '').slice(0, 10))}</td><td><button class="btn s ${q.fromStaff ? 'p' : ''}" data-act="${q.fromStaff ? 'aqView' : q.kind === 'id' ? 'idOpen' : 'slOpen'}" data-id="${esc(q.id)}">Open</button></td></tr>`), 'No saved quotations yet.')}</div>`;
} };

/* ---------- visa ---------- */
P.visa = { title: 'Visa', render() {
  const list = (portal().visa || []).length ? portal().visa : [{ country: 'Sri Lanka', requirements: 'Passport valid for at least 6 months after arrival. We apply for the ETA and send it to you by email.\nيجب أن يكون جواز السفر صالحاً لمدة 6 أشهر على الأقل بعد الوصول. نقدّم طلب التأشيرة الإلكترونية ونرسلها إليك بالبريد الإلكتروني.', docs: 'Passport bio page, Photo (white background), Return ticket, Hotel booking' }, { country: 'Indonesia', requirements: 'Passport valid for at least 6 months after arrival with 2 blank pages. We apply on the official e-Visa site and send you the visa.\nيجب أن يكون جواز السفر صالحاً لمدة 6 أشهر على الأقل بعد الوصول وفيه صفحتان فارغتان. نقدّم الطلب عبر الموقع الرسمي ونرسل لك التأشيرة.', docs: 'Passport bio page, Photo (white background), Return ticket, Hotel booking, Bank statement (last 3 months, for C1)' }, { country: 'UAE', requirements: 'Tourist visas for 30 or 60 days (single or multiple entry), 5-year multiple-entry and transit visas. Passport valid for at least 6 months. We apply and send you the visa by email.\nتأشيرات سياحية لمدة 30 أو 60 يوماً (دخول واحد أو متعدد)، وتأشيرة متعددة الدخول لمدة 5 سنوات، وتأشيرات عبور. يجب أن يكون جواز السفر صالحاً لمدة 6 أشهر على الأقل. نقدّم الطلب ونرسل لك التأشيرة بالبريد الإلكتروني.', docs: 'Passport bio page, Photo (white background), Return ticket, Hotel booking, Bank statement (some nationalities)' }]; const v = UI.visaC || list[0]?.country || '';
  const c = list.find(x => x.country === v);
  const mine = (S.visaRequests || []).slice().sort((a, b) => __cs(b.createdAt).localeCompare(__cs(a.createdAt)));
  return `<div class="pagehead"><div><h1>Visa requests <span class="ar" dir="rtl" lang="ar">طلبات التأشيرة</span></h1><p class="lead">Send us the details and documents and we apply for your clients. <span class="ar" dir="rtl" lang="ar">أرسل لنا البيانات والمستندات ونقدّم الطلب نيابة عن عملائك.</span></p></div></div>
  ${list.length ? `<div class="chips">${list.map(x => `<button class="chip ${x.country === v ? 'on' : ''}" data-act="visaC" data-id="${esc(x.country)}">${esc(x.country)}</button>`).join('')}</div>` : '<div class="empty">Visa services will be listed here soon.</div>'}
  ${c ? `<div class="card"><h2>${esc(c.country)} visa</h2><div>${String(c.requirements || '').split('\n').filter(Boolean).map(l => `<p dir="auto" style="margin:0 0 4px">${esc(l)}</p>`).join('')}</div>
  <div style="margin-top:8px">${visaForm(c.country)}</div><h3 class="vzh">Documents</h3>${VISA_TIPS[c.country] ? `<p class="note">${esc(VISA_TIPS[c.country])}</p><p class="note ar" dir="rtl" lang="ar">${esc(VISA_TIPS_AR[c.country] || '')}</p>` : ''}
  <div class="grid" style="margin-top:8px">${String(c.docs || 'Passport copy, Photo').split(/,(?![^(]*\))/).map(x => x.trim()).filter(Boolean).map((d, i) => `<label>${bl(d)}<input type="file" accept="image/*,application/pdf" class="vzFile" data-doc="${esc(d)}" multiple></label>`).join('')}<label>${bl('Other documents')}<input type="file" accept="image/*,application/pdf" class="vzFile" data-doc="Other documents" multiple></label></div>
  <div class="row" style="margin-top:12px"><button class="btn p" data-act="visaSend" data-id="${esc(c.country)}">Send visa request / إرسال طلب التأشيرة</button><span class="note">You can attach several files in each box. Photos are compressed; PDFs up to 8 MB each.</span></div></div>` : ''}
  <div class="card"><h2>Sent requests</h2>${table(['Date', 'Country', 'Traveller', 'Status', 'Application no.', 'Expected date'], mine.map(x => `<tr><td class="note">${esc((x.createdAt || '').slice(0, 10))}</td><td>${esc(x.country)}</td><td>${esc(x.name)}</td><td>${tagFor(x.status || 'New request')}</td><td>${x.appNo ? `<b>${esc(x.appNo)}</b>` : '<span class="note">—</span>'}</td><td>${x.expectedDate ? `<b>${esc(x.expectedDate)}</b>` : '<span class="note">—</span>'}</td></tr>`), 'No visa requests yet.')}</div>`;
} };

/* ---------- help videos ---------- */
const embed = u => { const m = String(u || '').match(/(?:youtu\.be\/|v=|embed\/)([\w-]{6,})/); return m ? `https://www.youtube.com/embed/${m[1]}` : (/^https:\/\//.test(u) ? u : ''); };
P.help = { title: 'Help', render() {
  const vids = portal().videos || []; const langs = [...new Set(vids.map(v => v.lang).filter(Boolean))]; const l = UI.helpLang || langs[0] || '';
  return `<div class="pagehead"><div><h1>Help & tutorials</h1><p class="lead">Short videos on how to use the portal.</p></div></div>
  ${langs.length ? `<div class="chips">${langs.map(x => `<button class="chip ${x === l ? 'on' : ''}" data-act="helpLang" data-id="${esc(x)}">${esc(x)}</button>`).join('')}</div>` : ''}
  <div class="vgrid">${vids.filter(v => v.lang === l).map(v => `<div class="card"><h3 style="margin-top:0">${esc(v.title)}</h3>${embed(v.url) ? `<div class="vwrap"><iframe src="${esc(embed(v.url))}" allowfullscreen loading="lazy" title="${esc(v.title)}"></iframe></div>` : ''}</div>`).join('') || '<div class="empty">Tutorial videos are coming soon.</div>'}</div>`;
} };

/* ---------- actions ---------- */
const nightsFromRoute = r => r.stops.flatMap(x => Array(Math.max(1, num(x.nights))).fill(x.area));
export const req = (title, text, extra = {}) => { UI.hsReq = { title, text, ...extra }; const co = coById(me().company); const wa = String(co.whatsapp || portal().whatsapp || co.phone || '').replace(/[^\d]/g, ''); const em = portal().email || co.email || '';
  openModal('Check availability', `<p class="note">Choose how to send it. We reply with availability and confirmation.</p><textarea id="hsText" style="min-height:200px">${esc(text)}</textarea><div class="row" style="margin-top:12px"><button class="btn p" data-act="hsSend" data-k="wa" ${wa ? '' : 'disabled'}>Send on WhatsApp</button><button class="btn" data-act="hsSend" data-k="mail" ${em ? '' : 'disabled'}>Send by email</button></div>`); };
function slText(k, s, res) { return `Sri Lanka package: ${s.title}${s.qname ? ' (' + s.qname + ')' : ''}\nArrival: ${s.start || '…'} · ${s.nights.length} nights · ${res.pax} guests (${num(s.adults)} adults${num(s.children) ? ', ' + num(s.children) + ' children' : ''})\nRoute: ${res.stops.map(x => `${x.nights}N ${x.area}${x.hotel ? ' (' + x.hotel.name + ')' : ''}`).join(' → ')}\nVehicle: ${res.vehicle.name}${res.needGuide ? ` · national guide ${s.guideLang || ''}` : ''}\nTotal: ${money(res.total, res.cur)} (${money(res.perPerson, res.cur)} per person)${s.no ? '\nQuote ref: ' + s.no : ''}\n\nAgent: ${me().name || ''} · ${S.me?.name || ''}`; }
export const AGENT_A = {
  ofPer(id, el) { UI.ofPer = { ...(UI.ofPer || {}), [id]: el.dataset.k === 'all' ? 'all' : num(el.dataset.k) }; redraw(); },
  amkSet() { UI.amk = { v: num($('#amkV').value), t: $('#amkT').value, b: $('#amkB')?.value || 'pp' }; UI.amkShow = true; redraw(); toast('Your profit is added: ' + mkLabel() + '. It applies to packages, hotels and your PDFs.'); },
  amkShow(_, el) { UI.amkShow = el.checked; redraw(); },
  tierTog(_, el) { const o = el.dataset.k; const keys = [...document.querySelectorAll(`input[data-act-change="tierTog"][data-k="${CSS.escape(o)}"]`)].filter(x => x.checked).map(x => x.dataset.id); if (!keys.length) { el.checked = true; toast('Keep at least one package level'); return; } (UI.tiers = UI.tiers || {})[o] = keys; redraw(); },
  dArea(a) { UI.dArea = a; redraw(); },
  pSearch() { const d = $('#ps_where').value; UI.df = { max: '', nights: '' }; if (kits().some(x => (x.country || 'Sri Lanka') === d)) { UI.slCountry = d; UI.sl = null; location.hash = '#/slbuild'; } else location.hash = '#/dest/' + encodeURIComponent(d); },
  slGo(d) { UI.slCountry = d; UI.sl = null; location.hash = '#/slbuild'; },
  dealTab(id) { UI.dealTab = id; redraw(); },
  dfApply() { UI.df = { max: $('#df_max').value, nights: '' }; redraw(); },
  hsDest(id) { UI.hs = { ...(UI.hs || { open: {}, rooms: 1, sort: 'price', name: '', stars: '', max: '', cin: '', cout: '' }), dest: id, city: '' }; UI.hDestOk = true; location.hash = '#/hotels'; },
  daysAll() { UI.daysOpen = !UI.daysOpen; redraw(); },
  pReq(id, el) { const k = el.dataset.k; const o = (k === 'offer' ? S.offers : S.itineraries).find(x => x.id === id); if (!o) return; req(o.title, `Hello, please check availability for:\n\n${o.title} (${o.destination || ''})\nPrice from: ${num(o.priceFrom) ? money(o.priceFrom, o.currency) + ' per person' : 'on request'}\nTravel date: \nGuests: \nNationality: \n\nAgent: ${me().name || ''} · ${S.me?.name || ''}`, { destination: o.destination }); },
  itLang(id) { UI.itLang = id; redraw(); },
  async pPdf(id, el) { await loadProfile(); const k = el.dataset.k; let o = (k === 'offer' ? S.offers : S.itineraries).find(x => x.id === id); if (!o) return; if (k === 'itinerary') o = inLang(o);
    const price = num(o.priceFrom) ? withMk(conv(o.priceFrom, o.currency)) : 0;
    printHtml((o._rtl ? '<div dir="rtl">' : '<div>') + clientDoc({ title: o.title, sub: [o.destination, num(o.nights) ? num(o.nights) + ' nights' : '', o.travel].filter(Boolean).join(' · '), lines: [], dayList: o.program || [], priceLines: price ? [['Price from, ' + (o.priceUnit || 'per person'), fmt(Math.ceil(price), agentCur())]] : [], extraHtml: k === 'offer' ? offerTable(o, true, true) : '', notes: [o.body, o.inclusions ? 'Includes:\n' + o.inclusions : '', o.exclusions ? 'Excludes:\n' + o.exclusions : '', 'Subject to availability at the time of booking.'].filter(Boolean).join('\n\n') }) + '</div>', o.title); },
  async saveBrand() {
    const aid = S.me?.agentId; if (!aid) return; const f = $('#brLogo')?.files?.[0]; let logo = prof().logo || '';
    try { if (f) { logo = await compressLogo(f); }
      const d = { logo, name: $('#br_name').value.trim(), phone: $('#br_phone').value.trim(), email: $('#br_email').value.trim(), web: $('#br_web').value.trim(), address: $('#br_addr').value.trim(), markupV: num($('#br_mk').value), markupT: $('#br_mkt').value, markupB: $('#br_mkb').value, markupPct: $('#br_mkt').value === 'pct' ? num($('#br_mk').value) : 0, agentId: aid, updatedAt: new Date().toISOString() };
      await setDoc(doc(db, 'agentProfiles', aid), d); UI.prof = d; toast('Branding saved'); redraw(); } catch (e) { toast('Could not save: ' + (e.code || e.message)); } },
  slStyle(id) { UI.slStyle = id; redraw(); },
  slStart(id) { const k = kit(); const r = (k?.routes || []).find(x => x.id === id); if (!r) return; UI.sl = { country: KC, routeId: r.id, title: r.title, nights: nightsFromRoute(r), adults: 2, children: 0, cats: {}, hotels: {}, room: {}, acts: {}, tours: {}, start: '' }; UI.slStep = 'plan'; redraw(); },
  slCountry(id) { UI.slCountry = id; UI.sl = null; redraw(); },
  slReset() { UI.sl = null; UI.slStep = 'plan'; redraw(); },
  slScratch() { UI.sl = { country: KC, title: 'My ' + KC + ' trip', nights: [], adults: 2, children: 0, cats: {}, hotels: {}, room: {}, acts: {}, tours: {}, start: '', end: '' }; UI.slStep = 'plan'; redraw(); },
  slGrp(t) { const o = UI.slGrp || (UI.slGrp = {}); o[t] = !o[t]; redraw(); },
  slArea(area) { const s = slState(), k = kit(); let st = stopsOf(s.nights).map(x => ({ area: x.area, nights: x.nights })); const i = st.findIndex(x => x.area === area);
    s.atEnd = s.atEnd || {}; if (i >= 0) { st.splice(i, 1); delete s.atEnd[area]; } else { if (areaOf(k, area).flex) s.atEnd[area] = st.length > 0; st.push({ area, nights: 1 }); }
    st = orderStops(k, st, s.atEnd); s.nights = nightsOfStops(st); s.hotels = {}; s.room = {}; s.cats = {}; s.option = ''; redraw(); },
  slEnd(area) { const s = slState(), k = kit(); s.atEnd = s.atEnd || {}; s.atEnd[area] = !s.atEnd[area]; s.nights = nightsOfStops(orderStops(k, stopsOf(s.nights).map(x => ({ area: x.area, nights: x.nights })), s.atEnd)); s.hotels = {}; s.room = {}; s.cats = {}; s.option = ''; redraw(); },
  slNightsSet(i, el) { const s = slState(); const st = stopsOf(s.nights); const x = st[+i]; if (!x) return; x.nights = Math.max(1, Math.min(60, Math.round(num(el.value)) || 1)); s.nights = st.flatMap(y => Array(y.nights).fill(y.area)); s.option = ''; redraw(); },
  slFees(id) { const s = slState(); s.feesSep = !!id; redraw(); },
  slTripAdd(area, el) { if (!el.value) return; const s = slState(); s.trips = s.trips || {}; (s.trips[area] = s.trips[area] || []).push(el.value); redraw(); },
  slTripDel(area, el) { const s = slState(); (s.trips?.[area] || []).splice(num(el.dataset.k), 1); redraw(); },
  slWay(key, el) { const s = slState(), k = kit(); const [a, b] = key.split('|'); s.ways = s.ways || {}; const cur = (s.ways[key] || wayChosen(k, { ...s, wayOther: {} }, a, b).map(w => w.stop)).slice(); const st = el.dataset.k; const i = cur.indexOf(st); if (i >= 0) cur.splice(i, 1); else cur.push(st); s.ways[key] = cur; redraw(); },
  slWayAdd(key, el) { const v = el.value.trim(); if (!v) return; const s = slState(), k = kit(); const [a, b] = key.split('|'); if (wayStopsOf(k, a, b).some(w => w.stop.toLowerCase() === v.toLowerCase())) { s.ways = s.ways || {}; const cur = (s.ways[key] || wayChosen(k, { ...s, wayOther: {} }, a, b).map(w => w.stop)).slice(); const nm = wayStopsOf(k, a, b).find(w => w.stop.toLowerCase() === v.toLowerCase()).stop; if (!cur.includes(nm)) cur.push(nm); s.ways[key] = cur; } else { s.wayOther = s.wayOther || {}; (s.wayOther[key] = s.wayOther[key] || []).push(v); } redraw(); },
  slWayDel(key, el) { const s = slState(); (s.wayOther?.[key] || []).splice(num(el.dataset.k), 1); redraw(); },
  slOpt(n) { const s = slState(), k = kit(); slOptPick(k, s, n); redraw(); },
  slStep(id) { UI.slStep = id; redraw(); scrollTo(0, 0); },
  slInc(key, el) { const s = slState(); const min = key === 'children' ? 0 : 1; let v = num(key === 'rooms' ? roomPlan(s).length : s[key]) + num(el.dataset.k); v = Math.max(min, v); if (key === 'rooms') v = Math.min(v, Math.max(1, num(s.adults))); s[key] = v; if (key === 'adults' && num(s.rooms) > v) s.rooms = v; redraw(); },
  slNights(i, el) { const s = slState(); const st = stopsOf(s.nights); const x = st[+i]; if (!x) return; x.nights = Math.max(1, x.nights + num(el.dataset.k)); s.nights = st.flatMap(y => Array(y.nights).fill(y.area)); s.option = ''; redraw(); },
  slMove(i, el) { const s = slState(); const st = stopsOf(s.nights); const j = +i + num(el.dataset.k); if (j < 0 || j >= st.length) return; [st[+i], st[j]] = [st[j], st[+i]]; s.nights = st.flatMap(y => Array(y.nights).fill(y.area)); const sw = o => { const a = o[+i]; o[+i] = o[j]; o[j] = a; }; [s.hotels, s.room, s.cats].forEach(o => o && sw(o)); redraw(); },
  slStopDel(i) { const s = slState(); const st = stopsOf(s.nights); st.splice(+i, 1); s.nights = st.flatMap(y => Array(y.nights).fill(y.area)); s.hotels = {}; s.room = {}; s.cats = {}; redraw(); },
  slStopAdd(area) { const s = slState(); s.nights.push(area, area); redraw(); },
  slPickH(i, el) { const s = slState(); s.hotels[i] = el.dataset.k; const sel = document.querySelector(`select[data-act-change="slRoom"][data-id="${i}"][data-k="${el.dataset.k}"]`); if (sel) s.room[i] = sel.value; redraw(); },
  slRoom(i, el) { const s = slState(); s.hotels[i] = el.dataset.k; s.room[i] = el.value; redraw(); },
  slTour(id) { const s = slState(); s.tours = s.tours || {}; s.tours[id] = !s.tours[id]; redraw(); },
  slActT(key) { const s = slState(); s.acts = s.acts || {}; s.acts[key] = !s.acts[key]; redraw(); },
  slSwap(i, el) { const s = slState(); if (!el.value) return; s.nights[+i] = el.value; redraw(); },
  slDel(i) { const s = slState(); s.nights.splice(+i, 1); redraw(); },
  slAdd(i) { const s = slState(); s.nights.splice(+i + 1, 0, s.nights[+i]); redraw(); },
  slFix() { const s = slState(), k = kit(); const st = stopsOf(s.nights); const merged = []; st.forEach(x => { const m = merged.find(y => y.area === x.area); if (m) m.nights += x.nights; else merged.push({ ...x }); }); merged.sort((a, b) => num(areaOf(k, a.area).order) - num(areaOf(k, b.area).order)); s.nights = merged.flatMap(x => Array(x.nights).fill(x.area)); s.hotels = {}; s.cats = {}; redraw(); },
  slField(_, el) { const s = slState(); const k = el.dataset.k; s[k] = el.type === 'number' ? num(el.value) : el.value; if (k === 'guide') s.guide = !!el.value; if (k === 'saarc') s.saarc = !!el.value; if (k === 'nationality') s.saarc = SAARC_RX.test(el.value) && KC === 'Sri Lanka'; if (k === 'start' && s.end && s.end <= s.start) s.end = ''; redraw(); },
  slCat(i, el) { const s = slState(); s.cats[i] = el.value; delete s.hotels[i]; delete s.room[i]; redraw(); },
  slHotel(i, el) { slState().hotels[i] = el.value; redraw(); },
  slAct(key, el) { slState().acts[key] = el.checked; redraw(); },
  slOther(area) { const s = slState(); req(`Hotel in ${area}`, `Hello, please quote a hotel in ${area} that is not in the portal:\n\nHotel name: \nRoom type: \nMeal plan: \nDates: ${s.start || '…'}\nGuests: ${num(s.adults)} adults${num(s.children) ? ', ' + num(s.children) + ' children' : ''}\nPackage: ${s.title}\n\nAgent: ${me().name || ''} · ${S.me?.name || ''}`, { destination: KC }); },
  async slSave(_, btn) {
    const s = slState(), k = kit(); if (!s) return; const res = slPrice(k, s); btn.disabled = true;
    const ver = { at: new Date().toISOString(), total: res.total, nights: s.nights.slice(), state: JSON.parse(JSON.stringify(s)) };
    const base = { agentId: S.me.agentId, userId: S.user.uid, byName: S.me.name || '', kind: 'sl', title: s.title, qname: s.qname || '', routeText: res.stops.map(x => `${x.nights}N ${x.area}`).join(' · '), pax: res.pax, total: Math.round(res.total * 100) / 100, perPerson: Math.round(res.perPerson * 100) / 100, currency: res.cur, start: s.start || '', state: JSON.parse(JSON.stringify(s)), updatedAt: ver.at };
    try {
      if (s.qid) { const q = (S.agentQuotes || []).find(x => x.id === s.qid) || {}; await updateDoc(doc(db, 'agentQuotes', s.qid), { ...base, versions: [...(q.versions || []), ver] }); toast('Saved as version ' + ((q.versions || []).length + 1)); }
      else { const ref = doc(collection(db, 'agentQuotes')); const no = 'AQ-' + Date.now().toString(36).toUpperCase().slice(-6); await setDoc(ref, { ...base, no, versions: [ver], status: 'Draft', createdAt: ver.at }); s.qid = ref.id; s.no = no; toast('Quotation saved · ' + no); }
    } catch (e) { toast('Could not save: ' + (e.code || e.message)); }
    btn.disabled = false; redraw(); },
  slOpen(id) { const q = (S.agentQuotes || []).find(x => x.id === id); if (!q) return; UI.sl = { ...JSON.parse(JSON.stringify(q.state || {})), qid: q.id, no: q.no }; location.hash = '#/slbuild'; },
  slSend() { const s = slState(), k = kit(); const res = slPrice(k, s); req(s.title, slText(k, s, res), { arrival: s.start || '', destination: KC }); if (s.qid) updateDoc(doc(db, 'agentQuotes', s.qid), { status: 'Sent to us', sentAt: new Date().toISOString() }).catch(() => { }); },
  itinDl(id, el) { UI.itinDl = { src: el.dataset.k, id };
    openModal('Download itinerary', `<p class="note" style="margin-top:0">Same itinerary as ours: cover photo, contents, day by day, route map, hotels and the destination guide.</p><div style="display:grid;gap:8px">${[['lc', 'Le Ceylan logo & price', 'our logo, your selling price'], ['mine', 'Your logo & price', 'your logo and details, your selling price'], ['mineNP', 'Your logo, no price', 'your logo, no prices shown'], ['plain', 'No logo, no price', 'plain, nobody named']].map(([v, l, d]) => `<button class="btn" style="text-align:left" data-act="itinDlGo" data-id="${v}"><b>${l}</b><div class="note">${d}</div></button>`).join('')}</div>`); },
  async itinDlGo(mode) { await loadProfile(); const x = UI.itinDl; if (!x) return; closeModal(); const p = prof(), a = me(); const to = agentCur();
    const llc = (cfg().companies || []).find(c => /llc/i.test(c.name || '')) || {}; const company = a.company || llc.id || '';
    let r;
    if (x.src === 'pub') { const o = S.itineraries.find(i => i.id === x.id); if (!o) return; const pp = num(o.priceFrom) ? Math.ceil(withMk(conv(o.priceFrom, o.currency))) : 0;
      r = { sellTotal: 0, company, title: o.title, destinations: [o.destination], destination: o.destination, program: fixDays(o), inclusions: o.inclusions || '', exclusions: o.exclusions || '', hotels: [], _hotelsText: typeof o.hotels === 'string' ? o.hotels : '', currency: to, _priceFrom: pp, photos: pkgPhotos(o), _tiers: tierPdf(o, (v, n) => fmt(Math.ceil(withMk(conv(v, o.currency), { pax: n })), to), (UI.tiers || {})[o.id]) }; }
    else { const s = slState(), k = kit(); const res = slPrice(k, s); const tot = withMk(conv(res.total, res.cur, to), { total: 1, pax: res.pax });
      const st = [k.startArea || 'Airport', ...res.stops.map(y => y.area), k.endArea || k.startArea || 'Airport'];
      r = { sellTotal: 0, company, title: s.qname ? `${s.title} · ${s.qname}` : s.title, destinations: [KC], destination: KC, arrival: s.start || '', program: slDays(k, s, res).map(d => ({ title: d.title, description: d.description, overnight: d.overnight || '' })), route: st.slice(1).map((t, i) => ({ from: st[i], to: t })), hotelNames: res.stops.filter(y => y.hotel).map(y => ({ name: y.hotel.name, category: y.room?.service || '', meal: y.room?.meal || '' })), currency: to, _priceFrom: Math.ceil(tot / Math.max(1, res.pax)), no: s.no || '' }; }
    if (mode === 'mine' || mode === 'mineNP') r._agentBrand = { name: p.name || a.name || '', logo: p._logoClean || p.logo || '', logoCover: p._logoWhite || '', phone: p.phone || a.phone || '', email: p.email || a.email || '' };
    if (mode === 'mineNP') r._noPrice = true;
    if (mode === 'plain') r._noLogo = true;
    showDoc(buildDoc(mode === 'plain' ? 'itinPlain' : 'itinPrice', r)); },
  async slPdf(_, el) { await loadProfile(); const s = slState(), k = kit(); const res = slPrice(k, s); const client = el.dataset.k === 'client'; const to = agentCur();
    const tot = client ? withMk(conv(res.total, res.cur, to), { total: 1, pax: res.pax }) : conv(res.total, res.cur, to);
    const ar = s.lang === 'ar'; const win = null;
    const cdA = { title: s.qname ? `${s.title} · ${s.qname}` : s.title, sub: `${KC} · ${s.nights.length} nights · ${res.pax} guests${s.start ? ' · arrival ' + s.start : ''}`, lines: [['Route', res.stops.map(x => `${x.nights}N ${x.area}`).join(' → ')], ['Hotels', res.stops.map(x => x.hotel ? `${x.area}: ${x.hotel.name}${x.room ? ' · ' + x.room.service + (x.room.meal ? ' ' + x.room.meal : '') : ''}` : `${x.area}: to be confirmed`).join('\n')], ['Rooms', res.plan.map(n => n === 1 ? 'Single' : n === 2 ? 'Double' : n === 3 ? 'Triple' : n + ' adults').join(' + ')], ['Transport', `${res.vehicle.name} with English-speaking chauffeur guide${res.needGuide ? `, national guide${s.guideLang ? ' (' + s.guideLang + ')' : ''}` : ''}`], ...(res.lines.some(l => l.grp === 'Tours & entrance') ? [['Tours & entrance', res.lines.filter(l => l.grp === 'Tours & entrance').map(l => l.label.replace(/ × \d+$/, '')).join('\n')]] : []), ...((res.feesOut || []).length ? [['Not included', res.feesOut.map(f => `Entrance: ${f.label} – ${money(client ? withMk(conv(f.pp, res.cur, to), { pax: res.pax }) : conv(f.pp, res.cur, to), to)} per person`).join('\n')]] : [])], dayList: slDays(k, s, res), extraHtml: (() => { const mp = routeSvg([k.startArea || 'Airport', ...res.stops.map(x => x.area), k.endArea || k.startArea || 'Airport'], KC, '#3C79A9'); return mp ? `<h2 style="font-size:16px;color:#3C79A9;margin:18px 0 8px">${s.lang === 'ar' ? 'مسار الرحلة' : 'Your route'}</h2><div dir="ltr">${mp}</div>` : ''; })(), priceLines: [['Total package price', fmt(Math.ceil(tot), to)], ['Per person', fmt(Math.ceil(tot / res.pax), to)]], notes: s.lang === 'ar' ? 'الفنادق حسب التوفر عند الحجز. قد تتغير الأسعار حسب التواريخ والتوفر.' : 'Hotels are subject to availability at the time of booking. Prices may change with dates and availability.', lang: s.lang || 'en' };
    if (ar) { const L = [cdA.title, cdA.sub, cdA.notes, ...cdA.lines.filter(x => x[0] !== 'Hotels').map(x => x[1]), ...(cdA.dayList || []).flatMap(d => [d.title, d.description, d.overnight])].flatMap(v => String(v || '').split('\n')).flatMap(v => v.split(' · ')).map(v => v.trim()); await arPrepList(L); }
    printHtml(clientDoc(cdA), s.title, win); },
  visaC(id) { UI.visaC = id; redraw(); },
  async visaSend(country, btn) {
    const { out, miss } = readVisaForm(); if (miss.length) { toast('Please fill the passport details, date and place of birth, nationality and arrival date / يُرجى تعبئة بيانات الجواز وتاريخ ومكان الميلاد والجنسية وتاريخ الوصول'); return; } if (out._warn) { toast(out._warn); return; } const name = (out.given + ' ' + out.surname).trim();
    btn.disabled = true; btn.textContent = 'Uploading…';
    try {
      const ref = doc(collection(db, 'visaRequests')); const files = [];
      for (const inp of document.querySelectorAll('.vzFile')) for (const f of [...(inp.files || [])]) { let data;
        if (/^image\//.test(f.type)) data = await compressPhoto(f, 1800); else { if (f.size > 8e6) { toast(f.name + ' is too large (max 8 MB)'); btn.disabled = false; btn.textContent = 'Send visa request'; return; } data = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(f); }); }
        files.push({ doc: inp.dataset.doc, name: f.name, data }); }
      await setDoc(ref, { agentId: S.me.agentId, byName: S.me.name || '', agentName: me().name || '', country, name, nationality: out.nationality, travelDate: out.arrival, form: out, status: 'New request', fileCount: files.length, createdAt: new Date().toISOString() });
      const PART = 900000; for (let i = 0; i < files.length; i++) { const d = files[i].data, n = Math.ceil(d.length / PART); await setDoc(doc(db, 'visaRequests', ref.id, 'files', String(i)), { doc: files[i].doc, name: files[i].name, data: d.slice(0, PART), parts: n, agentId: S.me.agentId });
        for (let j = 1; j < n; j++) await setDoc(doc(db, 'visaRequests', ref.id, 'files', i + '_' + j), { data: d.slice(j * PART, (j + 1) * PART), agentId: S.me.agentId }); }
      toast(`Visa request sent with ${files.length} file${files.length === 1 ? '' : 's'}`); redraw();
    } catch (e) { toast('Could not send: ' + (e.code || e.message)); btn.disabled = false; btn.textContent = 'Send visa request'; }
  },
  helpLang(id) { UI.helpLang = id; redraw(); },
};

/* ---------- notifications: new quotations from Le Ceylan, answers to requests, booking status ---------- */
const ntKey = () => 'lc_nt_' + (S.me?.agentId || S.myAgent?.id || S.me?.uid || '');
const ntSeen = () => { try { return localStorage.getItem(ntKey()) || ''; } catch (e) { return ''; } };
const tsOf = x => { const v = x.updatedAt || x.createdAt || ''; return typeof v === 'string' ? v : v?.toDate ? v.toDate().toISOString() : v?.seconds ? new Date(v.seconds * 1000).toISOString() : ''; };
export function agentNotes() {
  const out = [];
  for (const r of S.requests || []) { const t = tsOf(r);
    if (r.kind === 'qMsg') { if (r.from === 'staff') out.push({ t, icon: '💬', title: `Le Ceylan replied on ${r.no || 'your quotation'}`, text: (r.text || '').slice(0, 140), act: `data-act="aqView" data-id="${esc(r.sqId || '')}"`, btn: 'Open' }); continue; }
    if (r.kind === 'staffQuote') out.push({ t, icon: '📄', title: `New quotation ${r.no || ''} from Le Ceylan`, text: [r.qname, r.routeText, r.total ? money(r.total, r.currency) : ''].filter(Boolean).join(' · '), act: `data-act="aqView" data-id="${esc(r.id)}"`, btn: 'Open' });
    else if (r.kind === 'cancel') { if (r.status && r.status !== 'Cancellation requested') out.push({ t, icon: '✖', title: `Cancellation: ${r.status}`, text: r.title || r.ref || '', act: 'href="#/cxreqs"', btn: 'View' }); }
    else if (r.status && r.status !== 'New request') out.push({ t, icon: '💬', title: `Your request: ${r.status}`, text: r.title || '', act: 'href="#/requests"', btn: 'View' }); }
  for (const b of S.bookings || []) { const bal = num(b.sellTotal) - (b.payments || []).reduce((x, p) => x + num(p.amount), 0); if (!b.dueDate || bal < .5 || /cancel|completed/i.test(b.status || '')) continue; const dd = Math.round((new Date(b.dueDate + 'T00:00:00Z') - new Date(today() + 'T00:00:00Z')) / 864e5); if (dd > 3) continue;
    out.push({ t: (dd < 0 ? b.dueDate : new Date(new Date(b.dueDate + 'T00:00:00Z').getTime() - 3 * 864e5).toISOString().slice(0, 10)) + 'T06:00:00.000Z', icon: '💳', title: dd < 0 ? `Payment overdue: ${b.no || ''}` : dd === 0 ? `Payment due today: ${b.no || ''}` : `Payment due in ${dd} day${dd > 1 ? 's' : ''}: ${b.no || ''}`, text: [money(bal, b.currency), b.lead, 'due ' + b.dueDate, dd < 0 ? 'unpaid bookings are cancelled automatically' : ''].filter(Boolean).join(' · '), act: (b.payLinks || [])[0]?.url ? `href="${esc(b.payLinks[0].url)}" target="_blank" rel="noopener"` : 'href="#/invoices"', btn: 'Pay now' }); }
  for (const b of S.bookings || []) if (b.status) out.push({ t: tsOf(b), icon: '🧳', title: `Booking ${b.ref || b.no || ''}: ${b.status}`, text: [b.lead, b.arrival].filter(Boolean).join(' · '), act: 'href="#/bookings"', btn: 'View' });
  for (const v of S.visaRequests || []) if ((v.status && v.status !== 'New request') || v.appNo || v.expectedDate) out.push({ t: v.updatedAt || v.statusAt || '', icon: v.status === 'Completed' ? '✅' : '🛂', title: `Visa ${v.country || ''} · ${v.name || ''}: ${v.status || 'In progress'}`, text: [v.appNo ? 'Application no. ' + v.appNo : '', v.expectedDate ? 'expected ' + v.expectedDate : ''].filter(Boolean).join(' · '), act: 'href="#/visa"', btn: 'View' });
  for (const a of S.agentQuotes || []) if (a.fromStaff) out.push({ t: tsOf(a), icon: '📄', title: `New quotation ${a.no || ''} from Le Ceylan`, text: [a.qname, a.routeText].filter(Boolean).join(' · '), act: `data-act="aqView" data-id="${esc(a.id)}"`, btn: 'Open' });
  return out.filter(n => n.t).sort((a, b) => b.t.localeCompare(a.t)).slice(0, 80);
}
export const agentUnread = () => { const s = ntSeen(); return agentNotes().filter(n => n.t > s).length; };
P.notifs = { title: 'Notifications', render() { const seen = ntSeen(); const list = agentNotes(); setTimeout(() => { try { localStorage.setItem(ntKey(), new Date().toISOString()); } catch (e) { } const b = document.getElementById('ntBadge'); if (b) b.hidden = true; }, 1500);
  return `<div class="pagehead"><div><h1>Notifications</h1><p class="lead">New quotations from Le Ceylan, answers to your requests and booking updates.</p></div></div>
  <div class="card">${list.length ? list.map(n => `<div class="ntrow ${n.t > seen ? 'new' : ''}"><span class="nti">${n.icon}</span><div class="ntb"><b>${esc(n.title)}</b>${n.text ? `<div class="note">${esc(n.text)}</div>` : ''}<div class="note">${esc(n.t.slice(0, 16).replace('T', ' '))}</div></div>${n.t > seen ? '<span class="tag acc">New</span>' : ''}${n.act.startsWith('href') ? `<a class="btn s" ${n.act}>${n.btn}</a>` : `<button class="btn s p" ${n.act}>${n.btn}</button>`}</div>`).join('') : '<p class="note">No notifications yet.</p>'}</div>`; } };

/* ---------- a quotation sent by Le Ceylan: see it on screen, add your profit, download it with our logo, your logo or no logo ---------- */
const AQV = [['lcNet', 'Le Ceylan logo · our price', 'what we charge you'], ['lcMy', 'Le Ceylan logo · your price', 'with your profit'], ['myMy', 'Your logo · your price', 'your logo and details'], ['myNP', 'Your logo · no price', 'itinerary only'], ['noMy', 'No logo · your price', 'nobody named'], ['noNP', 'No logo · no price', 'plain itinerary']];
const aqFind = id => [...(S.requests || []), ...(S.agentQuotes || [])].find(x => x.id === id);
function aqMk() { return amk(); }
function aqRec(q, mode) { const a = me(), p = prof(), rec = q.rec; const m = aqMk(), pax = Math.max(1, num(rec.adults) + num(rec.children));
  const to = agentCur(), cv = v => conv(num(v), rec.currency, to), add = conv(num(m.v), agentMain(), to);
  const mine = !/Net$/.test(mode); const f = v => !mine ? cv(v) : mkAdd(cv(v), to, { pax });
  const r = { ...rec, currency: to, sellTotal: 0, hotelNames: undefined, _occ: (rec.occ || []).map(o => ({ k: o.k, v: Math.ceil(f(o.v)) })), _priceFrom: Math.ceil(f(num((rec.occ || []).find(o => o.k === 'DBL')?.v) || num(rec.perPax))) };
  if (/^my/.test(mode)) r._agentBrand = { name: p.name || a.name || '', logo: p._logoClean || p.logo || '', logoCover: p._logoWhite || '', phone: p.phone || a.phone || '', email: p.email || a.email || '' };
  if (/^no/.test(mode)) r._noLogo = true; if (/NP$/.test(mode)) r._noPrice = true; r._clientTotal = mine ? mkAdd(cv(rec.total), to, { total: 1, pax }) : cv(rec.total); r._netTotal = cv(rec.total);
  return r; }
const aqDoc = (q, mode) => buildDoc(mode === 'noNP' ? 'itinPlain' : 'itinPrice', aqRec(q, mode));
P.aq = { title: 'Quotation', render(id) { const q = aqFind(id); if (!q) return '<div class="empty">This quotation is not available.</div>';
  if (!q.rec) return `<div class="pagehead"><div><h1>${esc(q.qname || 'Quotation')}</h1><p class="lead">${esc(q.no || '')}</p></div><a class="btn" href="#/myquotes">My quotations</a></div><div class="card"><div style="max-width:820px;margin:auto">${q.html || ''}</div></div>`;
  const rec = q.rec, m = aqMk(), pax = Math.max(1, num(rec.adults) + num(rec.children)), cur = agentCur(), cv = v => conv(num(v), rec.currency, cur); const cl = aqRec(q, 'myMy'); const mode = UI.aqMode || 'lcNet';
  const nights = rec.arrival && rec.departure ? Math.round((new Date(rec.departure) - new Date(rec.arrival)) / 864e5) : (rec.program || []).length - 1;
  return `<div class="pagehead"><div><h1>${esc(q.qname || rec.title || 'Quotation')}</h1><p class="lead">${esc(rec.no || '')} · from Le Ceylan · ${esc(q.routeText || '')}</p></div><a class="btn" href="#/myquotes">My quotations</a></div>
  <div class="aqgrid"><div class="card"><h2>Trip</h2><div class="kvrow"><span>Dates</span><b>${esc(rec.arrival || '')} → ${esc(rec.departure || '')}${nights > 0 ? ` · ${nights} nights` : ''}</b></div><div class="kvrow"><span>Guests</span><b>${num(rec.adults)} adults${num(rec.children) ? ' · ' + num(rec.children) + ' children' : ''}</b></div>
    ${(rec.hotels || []).map(h => `<div class="kvrow"><span>${esc(h.area || '')}</span><b>${esc(h.name || 'Hotel to be confirmed')}${h.category ? ' · ' + esc(h.category) : ''}${h.meal ? ' · ' + esc(h.meal) : ''}</b></div>`).join('')}
    <div class="kvrow"><span>Our price</span><b>${esc(fmt(Math.ceil(cv(rec.total)), cur))} total · ${esc(fmt(Math.ceil(cv(rec.perPax)), cur))} per person</b></div>${(rec.occ || []).length > 1 ? (rec.occ || []).map(o => `<div class="kvrow"><span class="note">${{ SGL: 'Single room', DBL: 'Double room', TPL: 'Triple room', CHD: 'Child' }[o.k] || o.k} per person</span><b class="note">${esc(fmt(Math.ceil(cv(o.v)), cur))}</b></div>`).join('') : ''}</div>
  <div class="card"><h2>Your profit</h2>${mkBox()}
    <div class="kvrow" style="margin-top:10px"><span>Price for your client</span><b>${esc(fmt(Math.ceil(cl._clientTotal), cur))} total · ${esc(fmt(Math.ceil(cl._clientTotal / pax), cur))} per person</b></div><div class="kvrow"><span>Your profit</span><b>${esc(fmt(Math.ceil(cl._clientTotal - cl._netTotal), cur))}</b></div>
    <h3 style="margin:14px 0 6px">Download</h3><div class="aqdl">${AQV.map(([k, l, d]) => `<button class="btn ${mode === k ? 'p' : ''}" data-act="aqShow" data-id="${esc(q.id)}" data-k="${k}"><b>${l}</b><span class="note">${d}</span></button>`).join('')}</div>
    <button class="btn p" style="margin-top:10px;width:100%" data-act="aqPdf" data-id="${esc(q.id)}">⬇ Download PDF: ${esc(AQV.find(v => v[0] === mode)[1])}</button></div></div>
  <div class="card"><h2>Changes & messages <span class="sub">ask us to change something, confirm, or just write to us</span></h2>${thread(rec.quoteId || q.quoteId, 'agent')}<div class="qreply"><textarea id="aqMsg" rows="3" placeholder="e.g. change the Kandy hotel to a 5-star, add one night in Bentota…"></textarea><div class="row" style="gap:6px;flex-wrap:wrap"><button class="btn p" data-act="aqSend" data-id="${esc(q.id)}" data-k="amend">✎ Request changes</button><button class="btn" data-act="aqSend" data-id="${esc(q.id)}" data-k="msg">Send message</button><button class="btn" style="border-color:#1E8E5A;color:#1E8E5A" data-act="aqSend" data-id="${esc(q.id)}" data-k="confirm">✓ Confirm this quotation</button></div></div></div>
  <div class="card"><h2>Preview <span class="sub">${esc(AQV.find(v => v[0] === mode)[1])}</span></h2><div class="aqprev">${aqDoc(q, mode).html}</div></div>`; } };
Object.assign(AGENT_A, {
  vCur(_, el) { UI.vcur = el.value === agentMain() ? '' : el.value; try { localStorage.setItem('lc_vcur_' + (S.me?.agentId || ''), UI.vcur); } catch (e) { } redraw(); toast('Prices shown in ' + agentCur() + (agentCur() !== agentMain() ? ` · your profit and invoices stay in ${agentMain()}` : '')); },
  aqView(id) { location.hash = '#/aq/' + id; },
  async aqSend(id, el) { const q = aqFind(id); if (!q) return; const k = el.dataset.k; const box = document.getElementById('aqMsg'); const text = (box?.value || '').trim() || (k === 'confirm' ? 'We confirm this quotation, please go ahead with the booking.' : '');
    if (!text) { toast(k === 'amend' ? 'Write what you would like us to change' : 'Write your message'); return; } if (S.me?._preview) { toast('Preview: sending is switched off'); return; }
    el.disabled = true; try { await sendMsg({ quoteId: q.quoteId, sqId: q.id, no: q.no, agentId: S.me.agentId, from: 'agent', text, action: k }); if (box) box.value = ''; toast(k === 'amend' ? 'Sent. Our team will update the quotation.' : k === 'confirm' ? 'Thank you, our team will book it.' : 'Message sent'); redraw(); } catch (e) { toast('Not sent: ' + (e.code || e.message)); el.disabled = false; } },
  aqMkV(_, el) { aqMk().v = el.value; redraw(); },
  aqMkT(_, el) { aqMk().t = el.value; redraw(); },
  async aqShow(id, el) { await loadProfile(); UI.aqMode = el.dataset.k; redraw(); },
  async aqPdf(id) { await loadProfile(); const q = aqFind(id); if (!q) return; showDoc(aqDoc(q, UI.aqMode || 'lcNet')); },
});
