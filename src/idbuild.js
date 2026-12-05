/* Build your package: the destination picker, and the Indonesia (Bali) builder.
   Indonesia is simple: the agent picks areas and nights, a hotel in each, the transfers are added by themselves
   (airport → first hotel, hotel → hotel, last hotel → airport), then tours. One total with the agent's own profit, no breakdown.
   Everything saves by itself while the agent works: in this browser at once, and as a draft quotation a few seconds later. */
import { db, doc, collection, setDoc, updateDoc } from './fb.js';
import { S, UI, $, esc, num, fmt, today, toast, photoTag } from './core.js';
import { P } from './portal.js';
import { redraw } from './more.js';
import { AGENT_A, money, agentCur, conv, req, clientDoc, printHtml, amk, withMk, loadProfile } from './agentx.js';
import { offersFor, BUILD_DEST, BUILD_SOON } from './rh.js';

const go = h => `href="#/${h}"`;
const me = () => S.myAgent || {};
const nightsOf = (a, b) => (a && b ? Math.max(0, Math.round((new Date(b) - new Date(a)) / 864e5)) : 0);
const addDays = (d, n) => { if (!d) return ''; const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
const niceD = d => d ? new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '';
const MEALN = { RO: 'Room only – No meals', BB: 'Breakfast', HB: 'Half board', FB: 'Full board', AI: 'All inclusive' };

/* ---------- Build your package: choose the destination ---------- */
P.build = { title: 'Build your package', render() {
  return `<div class="pagehead"><div><h1>Build your package</h1><p class="lead">Choose the destination. You pick the places, hotels and tours; we work out the price and the day-by-day itinerary.</p></div></div>
  <div class="tgrid">${BUILD_DEST.map(([d, r, t]) => `<a class="tcard" ${go(r)} data-act="buildGo" data-id="${esc(d)}"><div class="tc-ph bd-ph"><span>${esc(d)}</span></div><div class="tc-bd"><b>Build ${/^[AEIOU]/.test(d) ? 'an' : 'a'} ${esc(d)} package</b><div class="note">${esc(t)}</div></div></a>`).join('')}
  ${BUILD_SOON.map(d => `<div class="tcard soon" aria-disabled="true"><div class="tc-ph bd-ph"><span>${esc(d)}</span></div><div class="tc-bd"><b>${esc(d)}</b><div class="note">Coming soon. Send us an offline request meanwhile.</div></div></div>`).join('')}</div>`;
} };

/* ---------- Indonesia data from the published rates ---------- */
const inID = d => /indonesia|bali|lombok|gili|nusa/i.test(String(d.destination || ''));
const areaName = c => String(c || '').replace(/^Payangan,\s*/i, '').trim();
const idHotels = () => (S.portal || []).filter(d => d.kind === 'hotel' && inID(d));
const idAreas = () => { const n = {}; idHotels().forEach(h => { const a = areaName(h.city); if (a && !/^bali$|\//i.test(a)) n[a] = (n[a] || 0) + 1; }); return Object.keys(n).sort((a, b) => n[b] - n[a] || a.localeCompare(b)); };
const hotelsIn = a => idHotels().filter(h => areaName(h.city).toLowerCase() === String(a).toLowerCase());
const idItems = () => (S.portal || []).filter(d => d.kind === 'tour' && inID(d)).flatMap(d => (d.items || []).map((x, i) => ({ ...x, key: d.id + ':' + i, currency: d.currency || 'USD' })));
// transfer places in the rate sheet for each hotel area
const TR_PLACE = { sanur: 'Kuta', jimbaran: 'Kuta', 'nusa dua': 'Nusa Dua', uluwatu: 'Uluwatu / Ungasan', munduk: 'Bedugul', sidemen: 'Karangasem', karangasem: 'Karangasem', kintamani: 'Kintamani', amed: 'Amed', 'tanah lot': 'Tanah Lot', ubud: 'Ubud', seminyak: 'Seminyak', canggu: 'Canggu', kuta: 'Kuta', lovina: 'Lovina', bedugul: 'Bedugul' };
const BOAT = /gili|nusa penida|nusa lembongan|lombok/i;
function transfer(from, to, pax) {
  if (BOAT.test(from) || BOAT.test(to)) return { from, to, onReq: true, label: `${from} → ${to} (fast boat, on request)` };
  const p = x => x === 'Airport' ? 'Airport' : TR_PLACE[String(x).toLowerCase()] || x; const a = p(from), b = p(to); if (a === b) return null;
  const all = idItems().filter(t => t.type === 'Transfer' && ((t.from === a && t.to === b) || (t.from === b && t.to === a)) && (!t.validTo || t.validTo >= today()));
  if (!all.length) return { from, to, onReq: true, label: `${from} → ${to} (on request)` };
  const fit = all.filter(t => num(t.pax) >= pax).sort((x, y) => num(x.price) - num(y.price))[0];
  if (fit) return { from, to, v: conv(num(fit.price), fit.currency), label: `${from} → ${to} · ${fit.vehicle}` };
  const big = all.sort((x, y) => num(y.pax) - num(x.pax))[0]; const n = Math.ceil(pax / Math.max(1, num(big.pax)));
  return { from, to, v: conv(num(big.price) * n, big.currency), label: `${from} → ${to} · ${n} × ${big.vehicle}` };
}
const UNIT_QTY = (u, pax) => /person|pax|bed|cup|atv|utv/i.test(u || '') ? pax : /couple/i.test(u || '') ? Math.ceil(pax / 2) : 1;
const TOUR_GROUP = { ubud: ['ubud', 'payangan', 'tegallalang', 'gianyar'] };
const toursFor = a => { const g = TOUR_GROUP[String(a).toLowerCase()] || [String(a).toLowerCase()]; return idItems().filter(t => t.type !== 'Transfer' && g.includes(String(t.city || '').toLowerCase())); };
const toursBali = () => idItems().filter(t => t.type !== 'Transfer' && /^(bali|all areas|indonesia)$/i.test(t.city || ''));

/* ---------- the trip ---------- */
const st = () => UI.idb;
const fresh = () => ({ title: 'My Bali trip', start: addDays(today(), 30), stops: [], adults: 2, children: 0, rooms: 1, hotels: {}, opt: {}, tours: {}, qty: {}, day: {}, transfers: true });
const pax = s => Math.max(1, num(s.adults)) + num(s.children);
const nightsAll = s => s.stops.reduce((a, x) => a + Math.max(1, num(x.nights)), 0);
export function idPrice(s) {
  const cur = agentCur(), P2 = pax(s), lines = []; let total = 0; const miss = [];
  let d = s.start; const stays = s.stops.map((x, i) => { const cin = d, cout = addDays(d, Math.max(1, num(x.nights))); d = cout;
    const hs = hotelsIn(x.area); const q = { cin, cout, rooms: Math.max(1, num(s.rooms)), adults: Math.max(1, num(s.adults)), children: num(s.children) };
    const priced = h => (offersFor(h, q) || []).filter(o => o.ok && !o.bad);
    let h = hs.find(y => y.id === s.hotels[i]); let opts = h ? priced(h) : [];
    if (!h || !opts.length) { const best = hs.map(y => ({ y, o: priced(y)[0] })).filter(z => z.o).sort((a, b) => conv(a.o.total, a.y.currency) - conv(b.o.total, b.y.currency))[0]; if (!h && best) { h = best.y; opts = priced(h); } }
    const o = opts.find(z => z.cat + '|' + z.meal === s.opt[i]) || opts[0];
    if (h && o) { const v = conv(o.total, h.currency); total += v; lines.push({ grp: 'Hotels', label: `${x.area}: ${h.name}, ${o.cat}${o.meal ? ' (' + (MEALN[o.meal] || o.meal) + ')' : ''} × ${x.nights} night${x.nights > 1 ? 's' : ''}`, v }); }
    else miss.push(x.area);
    return { ...x, cin, cout, hotel: h || null, opt: o || null, opts, hs }; });
  const trs = [];
  if (s.transfers && s.stops.length) { const ends = ['Airport', ...s.stops.map(x => x.area), 'Airport']; for (let i = 1; i < ends.length; i++) { const t = transfer(ends[i - 1], ends[i], P2); if (!t) continue; t.day = i === 1 ? 0 : i === ends.length - 1 ? nightsAll(s) : stays[i - 1].cin && nightsOf(s.start, stays[i - 1].cin); trs.push(t); if (t.onReq) miss.push(t.label); else { total += t.v; lines.push({ grp: 'Transfers', label: t.label, v: t.v }); } } }
  const all = idItems(); const tours = [];
  Object.entries(s.tours || {}).forEach(([k, on]) => { if (!on) return; const t = all.find(y => y.key === k); if (!t) return; const q = num(s.qty[k]) || UNIT_QTY(t.unit, P2); const v = conv(num(t.price), t.currency) * q; total += v; tours.push({ ...t, q, v, day: num(s.day[k]) || 0 }); lines.push({ grp: 'Tours', label: `${t.service}${q > 1 ? ' × ' + q : ''}`, v }); });
  return { total, perPerson: total / P2, pax: P2, lines, stays, trs, tours, miss, cur, nights: nightsAll(s) };
}
function idDays(s, r) {
  const out = []; const N = r.nights; const at = n => { let d = 0; for (const x of r.stays) { if (n < d + num(x.nights)) return x; d += num(x.nights); } return r.stays[r.stays.length - 1]; };
  for (let n = 0; n <= N; n++) { const x = n < N ? at(n) : null; const tr = r.trs.filter(t => t.day === n); const tu = r.tours.filter(t => (t.day || 0) - 1 === n);
    const title = n === 0 ? `Arrival · ${x?.area || 'Bali'}` : n === N ? 'Departure' : tr.length ? `${tr[0].from} to ${tr[0].to}` : x?.area || '';
    const desc = [n === 0 ? 'Meet and greet at Bali airport.' : '', ...tr.map(t => `Private transfer ${t.from} → ${t.to}${t.onReq ? ' (to be confirmed)' : ''}.`), ...tu.map(t => t.service + '.'), !tr.length && !tu.length && n && n < N ? 'Day at leisure, or add an excursion.' : '', n === N ? 'Check out and transfer to the airport for your flight.' : ''].filter(Boolean).join('\n');
    out.push({ title, description: desc, overnight: x?.hotel ? `${x.hotel.name}, ${x.area}` : n < N ? x?.area || '' : '' }); }
  return out;
}

/* ---------- autosave: right away in this browser, and as a draft quotation 3 seconds after the last change ---------- */
let saveT = null, saving = false;
function autoSave() { clearTimeout(saveT); saveT = setTimeout(saveDraft, 3000); }
async function saveDraft(force) { const s = st(); if (!s || !s.stops.length || saving || !S.me?.agentId || S.me?._preview) return; saving = true; const r = idPrice(s); const at = new Date().toISOString();
  const base = { agentId: S.me.agentId, userId: S.user.uid, byName: S.me.name || '', kind: 'id', title: s.title, qname: s.qname || '', routeText: s.stops.map(x => `${x.nights}N ${x.area}`).join(' · '), pax: r.pax, total: Math.round(r.total * 100) / 100, perPerson: Math.round(r.perPerson * 100) / 100, currency: r.cur, start: s.start || '', state: JSON.parse(JSON.stringify(s)), updatedAt: at };
  try { if (s.qid) await updateDoc(doc(db, 'agentQuotes', s.qid), force ? { ...base, versions: [...(((S.agentQuotes || []).find(x => x.id === s.qid) || {}).versions || []), { at, total: base.total, state: base.state }] } : base);
    else { const ref = doc(collection(db, 'agentQuotes')); const no = 'AQ-' + Date.now().toString(36).toUpperCase().slice(-6); await setDoc(ref, { ...base, no, versions: [{ at, total: base.total, state: base.state }], status: 'Draft', createdAt: at }); s.qid = ref.id; s.no = no; }
    UI.idSaved = at; const el = $('#idSaved'); if (el) el.textContent = 'Saved ' + at.slice(11, 16); } catch (e) { } saving = false; }

/* ---------- the Indonesia builder page ---------- */
const STEPS = [['trip', 'Places & dates'], ['hotels', 'Hotels'], ['tours', 'Tours'], ['price', 'Price & itinerary']];
P.idbuild = { title: 'Build an Indonesia package', render() {
  if (!UI.idb) UI.idb = fresh(); const s = st(); s.hotels = s.hotels || {}; s.opt = s.opt || {}; s.tours = s.tours || {}; s.qty = s.qty || {}; s.day = s.day || {};
  const r = idPrice(s), step = STEPS.some(x => x[0] === UI.idStep) ? UI.idStep : 'trip', si = STEPS.findIndex(x => x[0] === step); const m = v => money(v, r.cur);
  const areas = idAreas(); let body = '';
  if (step === 'trip') body = `<div class="card"><h2>Dates & travellers</h2><div class="slgrid"><label>Arrival<input type="date" min="${today()}" value="${esc(s.start)}" data-act-change="idF" data-k="start"></label><label>Adults<input type="number" min="1" value="${esc(s.adults)}" data-act-change="idF" data-k="adults"></label><label>Children (2–11)<input type="number" min="0" value="${esc(s.children)}" data-act-change="idF" data-k="children"></label><label>Rooms<input type="number" min="1" value="${esc(s.rooms)}" data-act-change="idF" data-k="rooms"></label></div></div>
    <div class="card"><h2>Where do you want to stay? <span class="sub">tap a place to add it, then set the nights</span></h2><div class="slareas">${areas.map(a => `<button class="chip" data-act="idAdd" data-id="${esc(a)}">+ ${esc(a)}</button>`).join('')}</div>
    ${s.stops.length ? `<div class="slroute" style="margin-top:12px">${s.stops.map((x, i) => `<div class="slstop"><span class="sln">${i + 1}</span><b>${esc(x.area)}</b><span class="note">${esc(niceD(r.stays[i]?.cin))} – ${esc(niceD(r.stays[i]?.cout))}</span><span class="sp"></span><div class="stepper"><button data-act="idN" data-id="${i}" data-k="-1" aria-label="One night less">−</button><b>${x.nights}</b><span>night${x.nights > 1 ? 's' : ''}</span><button data-act="idN" data-id="${i}" data-k="1" aria-label="One night more">+</button></div>${i ? `<button class="icon" data-act="idUp" data-id="${i}" aria-label="Move up">↑</button>` : ''}<button class="icon d" data-act="idDel" data-id="${i}" aria-label="Remove">✕</button></div>`).join('')}</div><p class="note" style="margin-top:8px">${r.nights} nights · ${esc(niceD(s.start))} – ${esc(niceD(addDays(s.start, r.nights)))}</p>` : '<p class="note" style="margin-top:10px">No places yet.</p>'}</div>
    <div class="card"><h2>Transfers</h2><label class="rdot"><input type="radio" name="idTr" data-act-change="idTr" data-id="1" ${s.transfers ? 'checked' : ''}><span>Include private transfers: airport, between hotels and back to the airport</span></label><label class="rdot"><input type="radio" name="idTr" data-act-change="idTr" data-id="" ${s.transfers ? '' : 'checked'}><span>No transfers</span></label>${r.trs.length ? `<ul class="slincl" style="margin-top:8px">${r.trs.map(t => `<li>${esc(t.label)}</li>`).join('')}</ul>` : ''}</div>`;
  if (step === 'hotels') body = r.stays.map((x, i) => `<div class="card"><h2>${i + 1}. ${esc(x.area)} <span class="sub">${x.nights} night${x.nights > 1 ? 's' : ''} · ${esc(niceD(x.cin))} – ${esc(niceD(x.cout))}</span></h2>
    ${x.hs.length ? `<div class="slgrid"><label>Hotel<select data-act-change="idHotel" data-id="${i}">${x.hs.map(h => `<option value="${esc(h.id)}" ${x.hotel?.id === h.id ? 'selected' : ''}>${esc(h.name)}${num(h.stars) ? ' ' + '★'.repeat(num(h.stars)) : ''}</option>`).join('')}</select></label>
    ${x.opts.length ? `<label>Room & meals<select data-act-change="idOpt" data-id="${i}">${x.opts.map(o => `<option value="${esc(o.cat + '|' + o.meal)}" ${x.opt && o.cat === x.opt.cat && o.meal === x.opt.meal ? 'selected' : ''}>${esc(o.cat)} · ${esc(MEALN[o.meal] || o.meal || 'Room only')}</option>`).join('')}</select></label>` : `<p class="warn">No price for these dates at this hotel. Choose another hotel.</p>`}</div>
    ${x.hotel ? `<div class="idh">${photoTag((x.hotel.photos || [])[0], 'width:130px;height:86px;object-fit:cover;border-radius:8px')}<div class="note">${esc((x.hotel.description || '').slice(0, 220))}${(x.hotel.description || '').length > 220 ? '…' : ''} <a href="#/hotel/${esc(x.hotel.id)}">Hotel details</a></div></div>` : ''}` : '<p class="note">No contracted hotel here yet. We add one in our reply.</p>'}</div>`).join('') || '<div class="empty">Add your places first.</div>';
  if (step === 'tours') { const one = (t, area) => { const on = !!s.tours[t.key]; return `<div class="idtour ${on ? 'on' : ''}"><label class="rdot sq"><input type="checkbox" data-act-change="idTour" data-id="${esc(t.key)}" ${on ? 'checked' : ''}><span><b>${esc(t.service)}</b><span class="note"> · ${esc(money(conv(num(t.price), t.currency), agentCur()))} ${esc(String(t.unit || '').toLowerCase())}</span></span></label>${on ? `<span class="sp"></span><label class="sm">Day<select data-act-change="idDay" data-id="${esc(t.key)}"><option value="">Any</option>${Array.from({ length: r.nights + 1 }, (_, n) => `<option value="${n + 1}" ${num(s.day[t.key]) === n + 1 ? 'selected' : ''}>Day ${n + 1}</option>`).join('')}</select></label><label class="sm">Qty<input type="number" min="1" value="${esc(num(s.qty[t.key]) || UNIT_QTY(t.unit, r.pax))}" data-act-change="idQty" data-id="${esc(t.key)}" style="width:64px"></label>` : ''}</div>`; };
    const q = String(UI.idTq || '').toLowerCase(); const f = t => !q || (t.service || '').toLowerCase().includes(q);
    body = `<div class="card"><input id="idTq" placeholder="Search tours, e.g. rafting, temple, ATV" value="${esc(UI.idTq || '')}" data-act-change="idTq" style="width:100%"></div>` + [...new Set(s.stops.map(x => x.area))].map(a => { const ts = toursFor(a).filter(f); return ts.length ? `<div class="card"><h2>Near ${esc(a)}</h2>${ts.map(t => one(t, a)).join('')}</div>` : ''; }).join('') + (() => { const ts = toursBali().filter(f); return ts.length ? `<div class="card"><h2>Across Bali <span class="sub">full-day and half-day tours with car and driver</span></h2>${ts.map(t => one(t)).join('')}</div>` : ''; })(); }
  if (step === 'price') body = `<div class="card"><h2>Price <span class="sub">${r.pax} guest${r.pax > 1 ? 's' : ''} · ${r.nights} nights</span></h2><div class="slpp"><div class="tot"><span>Per person</span><b>${esc(m(r.perPerson))}</b></div><div class="tot2"><span>Total</span><b>${esc(m(r.total))}</b></div></div></div>
    <div class="card"><h2>What is in the price</h2><ul class="slincl">${r.lines.map(l => `<li>${esc(l.label)}</li>`).join('')}</ul>${r.miss.length ? `<p class="warn">On request: ${esc(r.miss.join(', '))}. We confirm these in our reply.</p>` : ''}</div>
    <div class="card"><h2>Day by day</h2>${idDays(s, r).map((d, n) => `<div class="slday"><span class="dno">Day ${n + 1}</span><div><b>${esc(d.title)}</b><div class="note" style="white-space:pre-line">${esc(d.description)}</div>${d.overnight ? `<div class="note">Overnight: ${esc(d.overnight)}</div>` : ''}</div></div>`).join('')}</div>`;
  const head = `<div class="slhead"><div><p class="note"><a ${go('home')}>Home</a> / <a ${go('build')}>Build your package</a> / Indonesia</p><input class="sltitle" value="${esc(s.title)}" data-act-change="idF" data-k="title" aria-label="Package name"><p class="lead">${r.nights} nights · ${esc(s.stops.map(x => x.area).join(' → ') || 'add your first place')} <span class="note" id="idSaved">${UI.idSaved ? 'Saved ' + esc(UI.idSaved.slice(11, 16)) : 'Saves automatically'}</span></p></div><button class="btn" data-act="idReset">Start again</button></div>
  <div class="slsteps">${STEPS.map(([k, l], i) => `<button class="${k === step ? 'on' : i < si ? 'done' : ''}" data-act="idStep" data-id="${k}"><em>${i < si ? '✓' : i + 1}</em>${l}</button>`).join('')}</div>`;
  const nav = `<div class="slnav">${si > 0 ? `<button class="btn" data-act="idStep" data-id="${STEPS[si - 1][0]}">← ${STEPS[si - 1][1]}</button>` : '<span></span>'}${si < STEPS.length - 1 ? `<button class="btn p" data-act="idStep" data-id="${STEPS[si + 1][0]}">Next: ${STEPS[si + 1][1]} →</button>` : ''}</div>`;
  const cl = Math.ceil(withMk(r.total));
  const box = `<aside class="bbox slbox"><div class="note">Per person</div><div class="big">${esc(m(r.perPerson))}</div><div class="note">${esc(m(r.total))} total · ${r.pax} guest${r.pax > 1 ? 's' : ''} · ${r.nights} nights</div>
  <div class="mkbox"><b>Your profit</b><div class="row" style="gap:6px;margin-top:6px"><input id="amkV" type="number" step="any" value="${esc(amk().v)}" style="width:90px" aria-label="Your profit"><select id="amkT" aria-label="Profit type"><option value="pct" ${amk().t === 'pct' ? 'selected' : ''}>%</option><option value="amt" ${amk().t === 'amt' ? 'selected' : ''}>${esc(agentCur())} total</option></select><button class="btn s" data-act="amkSet">Apply</button></div><div class="note" style="margin-top:6px">Client price: <b>${esc(fmt(Math.ceil(cl / r.pax), agentCur()))}</b> per person · <b>${esc(fmt(cl, agentCur()))}</b> total</div></div>
  <label style="margin-top:10px">Quote name<input data-act-change="idF" data-k="qname" value="${esc(s.qname || '')}" placeholder="e.g. Mr Ahmad family"></label>
  <button class="btn p big" style="width:100%;margin-top:10px" data-act="idSave">Save quotation${s.qid ? ' (new version)' : ''}</button>
  <button class="btn" style="width:100%;margin-top:8px" data-act="idSend" ${s.stops.length ? '' : 'disabled'}>Check availability with us</button>
  <div class="bb-links"><button class="link" data-act="idPdf" data-k="client">⬇ Client PDF (your price)</button><button class="link" data-act="idPdf" data-k="net">⬇ Net quote</button></div></aside>`;
  return `${head}<div class="pcols"><div>${body}${nav}</div>${box}</div>`;
} };

const ch = () => { autoSave(); redraw(); };
const text = (s, r) => `Indonesia package: ${s.title}${s.qname ? ' (' + s.qname + ')' : ''}\nArrival: ${s.start} · ${r.nights} nights · ${r.pax} guests (${num(s.adults)} adults${num(s.children) ? ', ' + num(s.children) + ' children' : ''}) · ${num(s.rooms) || 1} room(s)\n\nHotels:\n${r.stays.map(x => `${x.area} ${x.nights}N: ${x.hotel ? x.hotel.name + (x.opt ? ', ' + x.opt.cat + ' ' + (MEALN[x.opt.meal] || x.opt.meal || '') : '') : 'please suggest'}`).join('\n')}\n\nTransfers:\n${r.trs.map(t => t.label).join('\n') || 'None'}\n\nTours:\n${r.tours.map(t => `${t.service}${t.q > 1 ? ' × ' + t.q : ''}${t.day ? ' (day ' + t.day + ')' : ''}`).join('\n') || 'None'}\n\nPortal price: ${money(r.total, r.cur)} total${s.no ? '\nQuotation: ' + s.no : ''}\n\nAgent: ${me().name || ''} · ${S.me?.name || ''}`;
Object.assign(AGENT_A, {
  buildGo(d) { if (d === 'Sri Lanka') { UI.slCountry = d; location.hash = '#/slbuild'; } else location.hash = '#/idbuild'; },
  idF(_, el) { const s = st(); const k = el.dataset.k; s[k] = el.type === 'number' ? Math.max(k === 'children' ? 0 : 1, num(el.value)) : el.value; if (k === 'adults' && num(s.rooms) > num(s.adults)) s.rooms = s.adults; ch(); },
  idAdd(a) { const s = st(); s.stops.push({ area: a, nights: 2 }); ch(); },
  idN(i, el) { const s = st(); const x = s.stops[+i]; if (!x) return; x.nights = Math.max(1, num(x.nights) + num(el.dataset.k)); ch(); },
  idUp(i) { const s = st(); i = +i; if (i < 1) return; [s.stops[i - 1], s.stops[i]] = [s.stops[i], s.stops[i - 1]]; const sw = o => { const a = o[i]; o[i] = o[i - 1]; o[i - 1] = a; }; sw(s.hotels); sw(s.opt); ch(); },
  idDel(i) { const s = st(); i = +i; s.stops.splice(i, 1); const sh = o => { const n = {}; Object.entries(o).forEach(([k, v]) => { k = +k; if (k < i) n[k] = v; else if (k > i) n[k - 1] = v; }); return n; }; s.hotels = sh(s.hotels); s.opt = sh(s.opt); ch(); },
  idTr(id) { st().transfers = !!id; ch(); },
  idHotel(i, el) { const s = st(); s.hotels[i] = el.value; delete s.opt[i]; ch(); },
  idOpt(i, el) { st().opt[i] = el.value; ch(); },
  idTour(k, el) { st().tours[k] = el.checked; ch(); },
  idDay(k, el) { st().day[k] = num(el.value); ch(); },
  idQty(k, el) { st().qty[k] = Math.max(1, num(el.value)); ch(); },
  idTq(_, el) { UI.idTq = el.value; redraw(); },
  idStep(id) { UI.idStep = id; saveDraft(); redraw(); scrollTo(0, 0); },
  idReset() { UI.idb = fresh(); UI.idStep = 'trip'; UI.idSaved = ''; redraw(); },
  async idSave(_, btn) { btn.disabled = true; await saveDraft(true); btn.disabled = false; toast('Quotation saved' + (st().no ? ' · ' + st().no : '')); redraw(); },
  idSend() { const s = st(); const r = idPrice(s); req(s.title, text(s, r), { arrival: s.start || '', destination: 'Indonesia' }); if (s.qid) updateDoc(doc(db, 'agentQuotes', s.qid), { status: 'Sent to us', sentAt: new Date().toISOString() }).catch(() => { }); },
  idOpen(id) { const q = (S.agentQuotes || []).find(x => x.id === id); if (!q) return; UI.idb = { ...fresh(), ...JSON.parse(JSON.stringify(q.state || {})), qid: q.id, no: q.no }; UI.idStep = 'price'; location.hash = '#/idbuild'; },
  async idPdf(_, el) { await loadProfile(); const s = st(); const r = idPrice(s); const client = el.dataset.k === 'client'; const to = agentCur(); const tot = client ? withMk(r.total) : r.total;
    printHtml(clientDoc({ title: s.qname ? `${s.title} · ${s.qname}` : s.title, sub: `Indonesia · ${r.nights} nights · ${r.pax} guests · arrival ${s.start}`, lines: [['Route', s.stops.map(x => `${x.nights}N ${x.area}`).join(' → ')], ['Hotels', r.stays.map(x => x.hotel ? `${x.area}: ${x.hotel.name}${x.opt ? ' · ' + x.opt.cat + ' (' + (MEALN[x.opt.meal] || x.opt.meal || 'Room only') + ')' : ''}` : `${x.area}: to be confirmed`).join('\n')], ['Transport', r.trs.map(t => t.label).join('\n') || 'Not included'], ['Tours & entrance', r.tours.map(t => t.service).join('\n') || 'None']],
      dayList: idDays(s, r), priceLines: [['Per person', fmt(Math.ceil(tot / r.pax), to)], ['Total package price', fmt(Math.ceil(tot), to)]], notes: 'Subject to availability at the time of booking.' + (r.miss.length ? '\nTo be confirmed: ' + r.miss.join(', ') : '') }), s.title); },
});
