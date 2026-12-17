import { cleanLogo } from './ux.js';
import { db, doc, collection, updateDoc, setDoc, writeBatch, getDocs, getDoc, sysSend } from './fb.js';
var parseKitFn; export function setKitParser(f) { parseKitFn = f; }
import { S, UI, $, esc, num, fmt, today, cfg, coById, toast, openModal, closeModal, save, tagFor, table, field, inp, sel, CURS, photoTag, isAdmin, APPROVAL_COLS, flatLines, confirmBtn, userName, rateTo, compressPhoto } from './core.js';
import { withTeamCc, compressLogo } from './core.js';
import { V, EDIT } from './staff.js';
import { P } from './portal.js';
import { mediaFor } from './media.js';
import { money } from './agentx.js';
import { buildDoc, docPdf, supRef } from './docs.js';
import { mySig, sigEditor, SIG_A, sigText, sigsToSave } from './sig.js';

let rerender = () => { };
export const setRender = f => { rerender = f; UI.redraw = () => redraw(); };
export const redraw = () => rerender();
export const MORE_MODS = {};
const go = h => `href="#/${h}"`;
export const DEFAULT_TIERS = [{ id: 'A', name: 'Standard', markup: 15 }, { id: 'B', name: 'Preferred', markup: 10 }, { id: 'C', name: 'VIP', markup: 7 }];
export const tiers = () => (cfg().tiers?.length ? cfg().tiers : DEFAULT_TIERS);
const portal = () => cfg().portal || {};
const nightsOf = (a, b) => (a && b ? Math.max(0, Math.round((new Date(b) - new Date(a)) / 864e5)) : 0);
const isBoss = () => S.me?.role === 'admin';

/* ---------- approvals: data entry adds, only the admin confirms ---------- */
const OPEN = { rates: 'rate', offers: 'offer', itineraries: 'itinerary', dayplans: 'dayplan', suppliers: 'supplier' };
const KIND = { rates: 'Rate', offers: 'Offer', itineraries: 'Itinerary', dayplans: 'Day plan', suppliers: 'Supplier' };
const pending = () => APPROVAL_COLS.flatMap(c => (S[c] || []).filter(x => x.approved === false).map(x => ({ c, x })));
export const pendingCount = () => pending().length;
V.approvals = { title: 'Approvals', render() {
  const r = pending().sort((a, b) => (b.x.updatedAt || '').localeCompare(a.x.updatedAt || ''));
  const label = ({ c, x }) => c === 'rates' ? `${x.supplier || ''} · ${x.service || ''}${x.meal ? ' · ' + x.meal : ''} · ${fmt(x.cost, x.currency)}` : (x.title || x.name || 'Untitled');
  return `<div class="pagehead"><div><h1>Approvals</h1><p class="lead">Data entry adds rates, hotels, offers and itineraries. They stay out of quotations and the agent portal until the admin approves them.</p></div>${isBoss() && r.length ? `<button class="btn p" data-act="approveAll">Approve all ${r.length}</button>` : ''}</div>
  ${isBoss() ? '' : '<div class="warn">Only the admin can approve. You can open and check each entry.</div>'}
  ${(() => { const nw = [['agents', 'Agent', 'agent'], ['rates', 'Service', 'rate'], ['suppliers', 'Supplier', 'supplier']].flatMap(([c, k, o]) => (S[c] || []).filter(x => x.review).map(x => ({ c, k, o, x }))); return nw.length ? `<div class="card"><h2>Added by the team <span class="sub">new agents and services from operations, already usable · check the details, then mark as checked</span></h2>${table(['Type', 'Entry', 'Added by', 'Date', ''], nw.map(e => `<tr><td>${esc(e.k)}</td><td><a ${go(e.o + '/' + esc(e.x.id))}><b>${esc(e.c === 'rates' ? [e.x.supplier, e.x.service].filter(Boolean).join(' · ') : e.x.name || e.x.title || 'Untitled')}</b></a></td><td>${esc(e.x.reviewBy || '')}</td><td class="note">${esc((e.x.createdAt || '').slice(0, 10))}</td><td>${isBoss() ? `<button class="btn s p" data-act="reviewOk" data-id="${e.c}|${esc(e.x.id)}">Checked</button>` : ''}</td></tr>`))}</div>` : ''; })()}
  <div class="card">${table(['Type', 'Entry', 'Destination', 'Entered by', 'Date', ''], r.map(e => `<tr><td>${tagFor('Awaiting approval')} <span class="note">${KIND[e.c]}</span></td><td><a ${go(OPEN[e.c] + '/' + esc(e.x.id))}><b>${esc(label(e))}</b></a></td><td>${esc(e.x.destination || '')}</td><td>${esc(userName(e.x.updatedBy || e.x.createdBy))}</td><td class="note">${esc((e.x.updatedAt || '').slice(0, 10))}</td><td>${isBoss() ? `<div class="row"><button class="btn s p" data-act="approveRec" data-id="${e.c}|${esc(e.x.id)}">Approve</button><button class="btn s d" data-act="rejectRec" data-id="${e.c}|${esc(e.x.id)}">Reject</button></div>` : ''}</td></tr>`), 'Nothing waiting for approval.')}</div>`;
} };

/* ---------- agent portal: design, contacts, profit groups ---------- */
V.portalset = { title: 'Agent portal', render() {
  const p = portal(), t = tiers();
  const f = (id, l, v, type = 'text', ph = '') => `<label>${l}<input id="${id}" type="${type}" value="${esc(v ?? '')}" placeholder="${esc(ph)}"></label>`;
  const agentsIn = id => S.agents.filter(a => (a.tier || 'A') === id).length;
  return `<div class="pagehead"><div><h1>Agent portal</h1><p class="lead">What agents see when they sign in and where their requests go. Each agent's profit is set on that agent's page.</p></div><button class="btn p" data-act="publishPortal">Publish hotel & tour prices</button></div>
  <div class="card"><h2>Look and welcome</h2><div class="grid">${f('ps_head', 'Headline', p.headline, 'text', 'Welcome to Le Ceylan')}${f('ps_text', 'Welcome text', p.welcome, 'text', 'Current offers, hotels, tours and your bookings')}${f('ps_banner', 'Banner photo link (https)', p.banner, 'url', 'https://…')}</div></div>
  <div class="card"><h2>Where requests go <span class="sub">agents choose WhatsApp or email · each company's own WhatsApp is used first</span></h2><div class="grid">${f('ps_wa', 'WhatsApp number', p.whatsapp, 'text', '+971 58 …')}${f('ps_email', 'Requests email', p.email, 'email', 'reservation@…')}<label>Price currency for agents<select id="ps_cur">${CURS.map(c => `<option ${c === (p.currency || 'USD') ? 'selected' : ''}>${c}</option>`).join('')}</select></label></div></div>
  <div class="card"><h2>Page footer <span class="sub">company details come from each company in Settings · agents see their own company</span></h2><div class="grid">${f('ps_ig', 'Instagram link', p.instagram, 'url', 'https://instagram.com/…')}${f('ps_fb', 'Facebook link', p.facebook, 'url')}${f('ps_li', 'LinkedIn link', p.linkedin, 'url')}${f('ps_tt', 'TikTok link', p.tiktok, 'url')}</div>
  <label style="margin-top:10px">Payment options shown to agents<textarea id="ps_pay" style="min-height:80px" placeholder="Bank transfer · Visa / Mastercard · Payment link on request">${esc(p.payments || '')}</textarea></label></div>
  <div class="card"><h2>Help videos <span class="sub">one per line: Language | Title | YouTube link</span></h2><textarea id="ps_vid" style="min-height:90px" placeholder="Arabic | How to build a Sri Lanka package | https://youtu.be/…">${esc((p.videos || []).map(v => [v.lang, v.title, v.url].join(' | ')).join('\n'))}</textarea></div>
  <div class="card"><h2>Visa services <span class="sub">one per line: Country | fee | currency | documents (comma) | requirements</span></h2><textarea id="ps_visa" style="min-height:90px" placeholder="Sri Lanka | 50 | USD | Passport copy, Photo, Ticket | ETA approved within 48 hours">${esc((p.visa || []).map(v => [v.country, v.fee, v.currency, v.docs, v.requirements].join(' | ')).join('\n'))}</textarea></div>
<div class="row"><button class="btn p" data-act="savePortalSet">Save</button><span class="note">${p.published ? 'Prices last published ' + esc(p.published.slice(0, 16).replace('T', ' ')) : 'Prices not published yet'}. Publish again after you change rates or markups.</span></div>`;
} };

/* Profit & markups: the same settings with the profit groups on top */
V.profit = { title: 'Profit', render() { return '<div class="empty">Profit is set on each agent\'s page: Sales → Travel Agents → open the agent → Profit for this agent.</div>'; } };
V.profitOld = { title: 'Profit for all agents', render() {
  const h = V.portalset.render(); const i = h.indexOf('<div class="card" id="profitCard">'), j = h.indexOf('<div class="row"><button class="btn p" data-act="savePortalSet">');
  if (i < 0 || j < 0) return h;
  const head = `<div class="pagehead"><div><h1>Profit & markups</h1><p class="lead">Your markup on our net rates, per agent group and per service. Agents only see the final selling price, never the net rate or the markup. Save, then publish.</p></div><button class="btn p" data-act="publishPortal">Publish prices to agents</button></div>`;
  const rest = h.slice(h.indexOf('<div class="card">'), i);
  return head + h.slice(i, j) + h.slice(j) + `<details style="margin-top:14px"><summary class="note">Other portal settings</summary>${rest}</details>`;
} };

/* the agent editor gets the profit group (admin only) */
const agentEdit = EDIT.agent;
EDIT.agent = r => { const h = agentEdit(r); if (!isAdmin()) return h; const card = '' && `<div class="card"><h2>Profit group <span class="sub">sets the prices this agent sees in the portal</span></h2><div class="grid">${field('Group', sel('tier', tiers().map(t => [t.id, `${t.id} · ${t.name} (${t.markup}%)`]), r.tier || 'A'))}</div>${r.id ? `<div class="row" style="margin-top:10px;gap:8px;align-items:end"><label style="max-width:220px">Or type this agent's own markup %<input id="agMkPct" type="number" step="any" placeholder="e.g. 12" value="${esc((tiers().find(t => t.agentId === r.id) || {}).markup ?? '')}"></label><button class="btn s p" data-act="agMkSet">Set %</button><span class="note">applies to hotels, transport, tours and other services</span></div>` : ''}${r.id ? `<div class="row" style="margin-top:8px">${tiers().some(t => t.agentId === r.id) ? '<span class="tag ok">Special contract group</span> <a class="link" href="#/portalset">Edit its markups</a>' : `<button class="btn s" data-act="agentContract">Make a special contract for this agent</button><span class="note">copies the current group so you can set this agent's own markups</span>`}</div>` : ''}</div>`; const lg = r.id ? `<div class="card"><h2>Agent logo <span class="sub">shown on their portal and on itineraries they download</span></h2><div class="row" style="gap:14px;align-items:center"><div id="agLogoBox" class="logobox" style="min-width:160px;min-height:60px;display:flex;align-items:center"><span class="note">Loading…</span></div><input type="file" id="agLogoIn" accept="image/*" style="max-width:260px"><button class="btn s p" data-act="agLogoSave">Upload logo</button></div></div>` : '';
  if (r.id) setTimeout(() => getDoc(doc(db, 'agentProfiles', r.id)).then(d => { const b = document.getElementById('agLogoBox'); if (b) { if (d.exists() && d.data().logo) cleanLogo(d.data().logo).then(u => { b.innerHTML = `<img src="${esc(u)}" alt="Logo" style="max-height:70px;max-width:220px">`; }); else b.innerHTML = '<span class="note">No logo yet</span>'; } }).catch(() => { const b = document.getElementById('agLogoBox'); if (b) b.innerHTML = '<span class="note">No logo yet</span>'; }), 50);
  const k = '<div class="row"><button class="btn p"'; return h.includes(k) ? h.replace(k, card + lg + k) : h + card + lg; };

/* agent logins carry their group so they can only read their own prices */
const syncing = new Set();
export function syncTiers() {
  if (!isAdmin()) return;
  for (const u of S.users.filter(u => u.role === 'agent' && u.agentId)) { const a = S.agents.find(x => x.id === u.agentId); const t = a?.tier || 'A'; if (a && (u.tier || 'A') !== t && !syncing.has(u.id)) { syncing.add(u.id); updateDoc(doc(db, 'users', u.id), { tier: t }).catch(() => { }).finally(() => syncing.delete(u.id)); } }
}

/* turn approved net rates into selling prices per profit group */
const slug = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 90);
const mkKey = type => type === 'Hotel' ? 'Hotel' : type === 'Transfer' || type === 'Transport' ? 'Transfer' : type === 'Guide' ? 'Guide' : type === 'Visa' ? 'Visa' : type === 'Package' ? 'Package' : ['Tour', 'Activity', 'Entrance'].includes(type) ? 'Tour' : 'Other';
const mkFor = (t, type) => { const m = t.mk || {}; const k = mkKey(type); return m[k] !== undefined && m[k] !== '' ? num(m[k]) : num(t.markup); };
// selling price from net: percentage or a fixed amount (in the portal currency) per service, as set on the profit group
export const applyMk = (t, type, net) => { const k = mkKey(type); const mode = (t.mkMode || {})[k] || 'pct';
  if (!mode.startsWith('fixed')) return net * (1 + mkFor(t, type) / 100);
  // a fixed amount, in the portal currency or in the currency chosen next to it (e.g. AED), converted to the portal currency
  const pc = portal().currency || 'USD', cur = mode.slice(5) || pc, fx = cfg().fx || {}; let amt = num((t.mk || {})[k]);
  if (cur !== pc) { const a = num(fx[cur]), b = num(fx[pc]); amt = a && b ? amt * a / b : (cur === 'AED' && pc === 'USD' ? amt / 3.6725 : amt); }
  return net + amt; };
const SUPP = /extra (bed|mattress|person|adult|child)|child (bed|supplement|sharing)|supplement|upgrade|surcharge|gala dinner/i;
/* profit by destination: each destination has its own markup per kind of service; it replaces every other markup for that destination */
export const mkDestTable = (md, ci, cm, mcur) => `<div class="scroll"><table class="lines"><thead><tr><th>Destination</th>${MK_CATS.map(([, l]) => `<th>${esc(l)}</th>`).join('')}</tr></thead><tbody>${MK_DESTS.map(d => `<tr><td><b>${esc(d)}</b><label class="mkall" title="Type one profit and it is copied to every service of ${esc(d)}"><input type="checkbox" class="mkallcb"> same for all</label><details class="mkcopy"><summary>Apply to…</summary><div class="mkcopy-box"><div class="mkc-h">Countries</div><label><input type="checkbox" class="mkcpall"> <b>All</b></label>${MK_DESTS.filter(x => x !== d).map(x => `<label><input type="checkbox" class="mkcd" value="${esc(x)}"> ${esc(x)}</label>`).join('')}<div class="mkc-h">Services</div><label><input type="checkbox" class="mkcsall" checked> <b>All services</b></label>${MK_CATS.map(([c, l]) => `<label><input type="checkbox" class="mkcs" value="${c}" checked> ${esc(l.replace(/ \(.*\)$/, ''))}</label>`).join('')}<button type="button" class="btn s p mkcopygo">Apply</button></div></details></td>${MK_CATS.map(([c]) => { const r = (md[d] || {})[c] || {}; return `<td><span class="mkpair"><input class="${ci}" data-d="${esc(d)}" data-c="${c}" type="number" step="any" value="${esc(r.v ?? '')}" style="width:70px"><select class="${cm}" data-d="${esc(d)}" data-c="${c}"><option value="pct">%</option>${[...new Set([mcur || portal().currency || 'USD', 'USD', 'AED'])].flatMap(cu => (c === 'Hotel' ? [['fixed', 'night']] : [['pp', 'person'], ['fixed', 'service']]).map(([m, l]) => `<option value="${m}:${cu}" ${(c === 'Hotel' && r.m === 'pp' ? 'fixed' : r.m) === m && (r.cur || portal().currency || 'USD') === cu ? 'selected' : ''}>${cu} / ${l}</option>`)).join('')}</select></span></td>`; }).join('')}</tr>`).join('')}</tbody></table></div>`;
export const readMkDest = (box, ci, cm) => { const o = {}; box.querySelectorAll('.' + ci).forEach(i => { if (i.value === '') return; const se = box.querySelector(`.${cm}[data-d="${i.dataset.d}"][data-c="${i.dataset.c}"]`); const [m, cu] = String(se?.value || 'pct').split(':'); (o[i.dataset.d] = o[i.dataset.d] || {})[i.dataset.c] = m === 'pct' ? { v: num(i.value), m } : { v: num(i.value), m, cur: cu || '' }; }); return o; };
globalThis.__mkDestTable = (...a) => mkDestTable(...a);
globalThis.__readMkDest = (...a) => readMkDest(...a);
/* the agent's own profit: stored on the agent's own price tier */
globalThis.__saveAgentProfit = async (id, md) => { const a = S.agents.find(x => x.id === id) || { id, name: '' }; const ts = JSON.parse(JSON.stringify(tiers())); let t = ts.find(x => x.agentId === id);
  if (!t) { t = { id: 'ag' + id.slice(0, 8), name: 'Agent: ' + (a.name || ''), agentId: id, markup: 0, mk: {}, mkMode: {} }; ts.push(t); } t.mkDest = md || {};
  await setDoc(doc(db, 'settings', 'main'), { tiers: ts }, { merge: true }); S.settings.tiers = ts; await setDoc(doc(db, 'agents', id), { tier: t.id }, { merge: true }); for (const u of (S.users || []).filter(u => u.agentId === id)) await setDoc(doc(db, 'users', u.id), { tier: t.id }, { merge: true }).catch(() => { }); publishPortal(); };
export const MK_DESTS = ['Sri Lanka', 'Maldives', 'Indonesia', 'Thailand', 'Malaysia', 'UAE'];
export const MK_CATS = [['Package', 'Full package'], ['Hotel', 'Hotel only (per night)'], ['Transfer', 'Transport & transfers'], ['Tour', 'Tours & activities'], ['Meals', 'Meal plans'], ['Extra', 'Extra adult'], ['Child', 'Extra child'], ['Other', 'Other services']];
const mkCat = x => { const sv = String(x.service || '') + ' ' + String(x.suppKind || ''); if (x.type === 'Hotel') { if (/seaplane|speed ?boat|transfer|domestic flight/i.test(sv)) return 'Transfer'; if (/green tax|tax|levy|gala|festive|compulsory|upgrade/i.test(sv)) return 'Other'; if (/child|infant|kid/i.test(sv) && (x.supplement || SUPP.test(sv))) return 'Child'; if (/extra (adult|person|bed|mattress)|third (adult|person)/i.test(sv)) return 'Extra'; if ((x.supplement || /supplement/i.test(sv)) && /half board|full board|all inclusive|meal|dinner|lunch|\b(hb|fb|ai)\b/i.test(sv)) return 'Meals'; return 'Hotel'; }
  const k = mkKey(x.type); return k === 'Visa' || k === 'Guide' ? 'Other' : k === 'Package' ? 'Package' : k; };
const destOf = d => { const v = String(d || ''); return /^(bali|lombok|gili|nusa)/i.test(v) ? 'Indonesia' : v; };
/* profit comes only from what is set on the agent's own page; nothing set = the net price */
const destRule = (t, dest, cat) => { const ok = r => r && r.v !== '' && r.v != null && num(r.v) !== 0; const a = ((t.mkDest || {})[destOf(dest)] || {})[cat]; return ok(a) ? a : null; };
const nightsIn = x => { const m = String((x.unit || '') + ' ' + (x.service || '')).match(/(\d+)\s*-?\s*(n\b|nights?)/i); return m ? num(m[1]) : 1; };
/* our profit on one rate: a %, an amount per person, or an amount per service (hotels: per room per night); amounts can be in the agent's currency */
const occOf = x => { const s = String(x.service || ''); return /\((SGL|SINGLE)\)|single/i.test(s) ? 1 : /\((TPL|TRIPLE)\)|triple/i.test(s) ? 3 : /child|extra (adult|person|bed)/i.test(s) ? 1 : 2; };
const withRule = (r, net, x, pc) => { if (r.m !== 'fixed' && r.m !== 'pp') return net * (1 + num(r.v) / 100);
  const fx = cfg().fx || {}; let v = num(r.v); if (r.cur && r.cur !== pc) { const a = num(fx[r.cur]), b = num(fx[pc]); if (a && b) v = v * a / b; }
  const hotel = mkCat(x) === 'Hotel', perNight = hotel || /night/i.test(x.unit || ''), perPax = /person|pax|adult|child/i.test(x.unit || '');
  const k = 1; /* hotels: the amount is per room per night, never per person */ return net + v * k * (perNight ? nightsIn(x) : 1); };
export function buildPortal(kitT) {
  const pc = portal().currency || 'USD', fx = cfg().fx || {};
  const conv = (v, c) => { if (!c || c === pc) return v; const a = num(fx[c]), b = num(fx[pc]); return a && b ? v * a / b : NaN; };
  const rates = S.rates.filter(x => x.approved !== false && (num(x.cost) || x.supplement) && (!x.validTo || x.validTo >= today()));
  const hotels = {}, tours = {}; let skipped = 0;
  const supOf = x => S.suppliers.find(s => s.id === x.supplierId) || S.suppliers.find(s => (s.name || '').toLowerCase() === (x.supplier || '').toLowerCase()) || {};
  for (const x of rates) {
    if (isNaN(conv(1, x.currency))) { skipped++; continue; }
    if (x.type === 'Hotel') { const k = `${x.destination}|${x.supplier}`; const s = supOf(x); (hotels[k] = hotels[k] || { kind: 'hotel', roomInfo: (s.roomInfo || []).filter(r => r.name).map(r => ({ name: r.name, size: r.size || '', beds: r.beds || '', desc: r.desc || '', photos: (r.photos || []).slice(0, 6) })), name: x.supplier || s.name || '', destination: x.destination || s.destination || '', city: x.city || s.city || '', area: s.area || '', stars: s.stars || '', description: s.description || mediaFor(x.supplier || s.name)?.about || '', photos: ((s.photos || []).length ? s.photos : mediaFor(x.supplier || s.name)?.photos || []).slice(0, 5), amenities: String(s.amenities || '').split(',').map(x => x.trim()).filter(Boolean), mapQ: s.mapQ || '', minStay: String(s.minStayText || '').split('\n').map(l => l.split('|').map(x => x.trim())).filter(c => /^\d{4}-\d\d-\d\d$/.test(c[0]) && /^\d{4}-\d\d-\d\d$/.test(c[1]) && num(c[2])).map(c => ({ from: c[0], to: c[1], nights: num(c[2]) })), noOut: String(s.noOutText || '').split('\n').map(l => l.split('|').map(x => x.trim())).filter(c => /^\d{4}-\d\d-\d\d$/.test(c[0])).map(c => ({ from: c[0], to: /^\d{4}-\d\d-\d\d$/.test(c[1] || '') ? c[1] : c[0] })), website: s.website || '', address: s.address || '', bkScore: s.bkScore || '', bkReviews: s.bkReviews || '', taScore: s.taScore || '', taReviews: s.taReviews || '', cancelDef: s.cancel || '', freeDaysDef: s.freeDays || '', company: x.company || s.company || '', driverRoom: s.driverRoom === 'Yes', rates: [] }).rates.push(x); }
    else if (x.type !== 'Guide') { const k = x.destination || 'Other'; (tours[k] = tours[k] || { kind: 'tour', name: k, destination: x.destination || '', rates: [] }).rates.push(x); }
  }
  /* Maldives resorts we contract but have no rates loaded yet: listed for agents with photos and details, price on request */
  for (const sp of S.suppliers || []) { if (sp.active === false || !/maldiv/i.test(sp.destination || '') || !/hotel|resort/i.test(sp.type || 'Hotel') || !sp.name) continue;
    const nm = sp.name.replace(/,\s*maldives$/i, '').trim(), nk = s0 => String(s0 || '').replace(/,\s*maldives$/i, '').trim().toLowerCase(); const k = `${sp.destination}|${nm}`; if (Object.keys(hotels).some(x => nk(x.split('|')[1]) === nk(nm))) continue; const md = mediaFor(nm) || {};
    hotels[k] = { kind: 'hotel', onRequest: true, roomInfo: (sp.roomInfo || []).filter(r => r.name).map(r => ({ name: r.name, size: r.size || '', beds: r.beds || '', desc: r.desc || '', photos: (r.photos || []).slice(0, 6) })), name: nm, destination: sp.destination, city: sp.city || '', area: sp.area || md.area || '', stars: sp.stars || md.stars || '', description: sp.description || md.about || '', photos: ((sp.photos || []).length ? sp.photos : md.photos || []).slice(0, 5), amenities: String(sp.amenities || '').split(',').map(x => x.trim()).filter(Boolean), mapQ: sp.mapQ || '', rates: [] }; }
  const out = {};
  for (const t of tiers()) {
    const isMv = x => /maldiv/i.test(x.destination || '');
    const price = x => { const c = mkCat(x); if (isMv(x) && c === 'Hotel') return price0(x); const dr = destRule(t, x.destination, c); if (dr) return Math.ceil(withRule(dr, conv(num(x.cost), x.currency), x, pc)); return price0(x); };
    // Maldives is sold as a package: the agent's "Full package" profit is added once to the stay, not per night
    const mvMk = () => { const r = destRule(t, 'Maldives', 'Package'); if (!r) return null; if (r.m === 'pct' || !r.m) return { m: 'pct', v: num(r.v) }; let v = num(r.v); if (r.cur && r.cur !== pc) { const a = num(fx[r.cur]), b = num(fx[pc]); if (a && b) v = v * a / b; } return { m: r.m, v: Math.round(v * 100) / 100 }; };
    const price0 = x => Math.ceil(conv(num(x.cost), x.currency)); // no profit set for this agent: net, nothing added
    for (const [k, h] of Object.entries(hotels)) { const { rates: rs, ...rest } = h; out[`${t.id}_h_${slug(k)}`] = { ...rest, tier: t.id, currency: pc, pkgMk: /maldiv/i.test(rest.destination || '') ? mvMk() : null, rooms: rs.map(x => ({ cancel: x.cancel || rest.cancelDef || '', freeDays: num(x.freeDays) || num(rest.freeDaysDef) || 0, service: x.service || '', meal: x.meal || '', validFrom: x.validFrom || '', validTo: x.validTo || '', price: price(x), unit: x.unit || '', notes: x.agentNote || '', extra: !!x.supplement || SUPP.test(x.service || ''), kind: x.suppKind || '' })).sort((a, b) => (a.extra - b.extra) || a.price - b.price) }; }
    for (const [k, g] of Object.entries(tours)) { const { rates: rs, ...rest } = g; out[`${t.id}_t_${slug(k)}`] = { ...rest, tier: t.id, currency: pc, items: rs.map(x => ({ service: x.service || '', type: x.type || '', kind: x.kind || x.type || '', city: x.city || '', from: x.from || '', to: x.to || '', vehicle: x.vehicle || '', pax: num(x.pax) || '', bags: num(x.bags) || '', validFrom: x.validFrom || '', validTo: x.validTo || '', price: price(x), priceSaarc: num(x.costSaarc) ? price({ ...x, cost: x.costSaarc, markup: num(x.markup) ? x.markup : x.markup, markupPct: x.markupPct }) : '', unit: x.unit || '', notes: x.agentNote || '' })).sort((a, b) => a.service.localeCompare(b.service)) }; }
  }
  for (const kt of (Array.isArray(kitT) ? kitT : kitT ? [kitT] : [])) { const k = { ...(parseKitFn || (t => t))(kt), country: kt.country || 'Sri Lanka' }; const kc = k.currency || 'USD'; const kid = k.country === 'Sri Lanka' ? 'slkit' : 'kit_' + slug(k.country);
    // a Sri Lanka package is one combined product: when the group has a combined-package markup it replaces the per-service markups
    for (const t of tiers()) { const pr = destRule(t, k.country, 'Package'); const pk = (t.mk || {}).Package !== undefined && (t.mk || {}).Package !== ''; const m = (v, type) => pr && pr.m !== 'fixed' && pr.m !== 'pp' ? Math.round(conv(num(v), kc) * (1 + num(pr.v) / 100) * 100) / 100 : Math.round(conv(num(v), kc) * 100) / 100;
      const pkF = pr && (pr.m === 'fixed' || pr.m === 'pp') ? { m: pr.m, v: Math.round((pr.cur && pr.cur !== pc && num(fx[pr.cur]) && num(fx[pc]) ? num(pr.v) * num(fx[pr.cur]) / num(fx[pc]) : num(pr.v)) * 100) / 100 } : null;
      out[`${t.id}_${kid}`] = { ...k, kind: 'slkit', tier: t.id, currency: pc, pkgMk: pkF, noChart: true, vehicles: k.vehicles.map(v => ({ ...v, perKm: m(v.perKm, 'Transfer') })), guideDay: m(k.guideDay, 'Guide'), guideRoom: m(k.guideRoom, 'Guide'), driverRoom: m(k.driverRoom, 'Transfer'), charges: (k.charges || []).map(c => ({ ...c, amount: c.cur && c.cur !== kc ? Math.round(conv(num(c.amount), c.cur) * 100) / 100 : m(c.amount, 'Transfer'), cur: '' })), tours: (k.tours || []).map(x => ({ ...x, price: x.sell ? Math.round(conv(x.sell, x.cur || kc) * 100) / 100 : m(conv(x.net, x.cur || kc) / (conv(1, kc) || 1), 'Activity'), priceSaarc: x.saarc ? Math.round(conv(x.saarc, x.cur || kc) * 100) / 100 : '', net: undefined, sell: undefined, saarc: undefined, cur: '' })), tiers: (k.tiers || []).map(x => ({ upTo: x.upTo === Infinity ? 1e12 : Math.round(conv(x.upTo, kc) * 100) / 100, add: Math.round(conv(x.add, kc) * 100) / 100 })), wayStops: (k.wayStops || []).map(w => ({ ...w, fee: m(w.fee, 'Activity') })), markupPP: Math.round(conv(num(t.slPP !== undefined && t.slPP !== '' ? t.slPP : k.markupPP), kc) * 100) / 100 }; } }
  return { out, skipped, hotels: Object.keys(hotels).length, tours: Object.values(tours).reduce((s, g) => s + g.rates.length, 0) };
}
async function publishPortal(btn) {
  if (btn) { btn.disabled = true; btn.textContent = 'Publishing…'; }
  try {
    const kitT = []; for (const c of ['Sri Lanka', 'Indonesia', 'Maldives', 'Thailand', 'Malaysia', 'UAE']) { try { const ks = await getDoc(doc(db, 'settings', c === 'Sri Lanka' ? 'srilanka' : 'kit_' + c.toLowerCase().replace(/[^a-z]+/g, ''))); if (ks.exists()) kitT.push({ ...ks.data(), country: c }); } catch (e) { } }
    const { out, skipped, hotels, tours } = buildPortal(kitT); const now = new Date().toISOString();
    const say = t => { document.querySelectorAll('[data-act="publishPortal"]').forEach(b => { b.disabled = true; b.textContent = t; }); };
    say('Publishing… checking');
    const old = await getDocs(collection(db, 'portalHotels'));
    // only write what changed: unchanged hotels and tours are skipped, so a publish takes seconds instead of minutes
    const stab = v => Array.isArray(v) ? '[' + v.map(stab).join(',') + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).filter(k => k !== 'updatedAt' && v[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + stab(v[k])).join(',') + '}' : JSON.stringify(v ?? null);
    const same = (a, b) => stab(a) === stab(b);
    const prev = {}; old.docs.forEach(d => { prev[d.id] = d.data(); });
    const todo = Object.entries(out).filter(([id, v]) => !prev[id] || !same(JSON.parse(JSON.stringify(v)), prev[id]));
    const dels = old.docs.filter(d => !out[d.id]); const total = todo.length + dels.length; let done = 0;
    let batch = writeBatch(db), n = 0; const flush = async () => { if (n) { await batch.commit(); done += n; say(`Publishing… ${Math.round(done / Math.max(total, 1) * 100)}%`); batch = writeBatch(db); n = 0; } };
    for (const d of dels) { batch.delete(d.ref); if (++n >= 200) await flush(); }
    for (const [id, v] of todo) { batch.set(doc(db, 'portalHotels', id), { ...v, updatedAt: now }); if (++n >= 200) await flush(); }
    await flush();
    await setDoc(doc(db, 'settings', 'main'), { portal: { ...portal(), published: now } }, { merge: true });
    toast(`Published ${hotels} hotels and ${tours} tours (${total} updated)${skipped ? ` · ${skipped} rates skipped (missing exchange rate)` : ''}`);
  } catch (e) { console.error(e); toast('Could not publish: ' + (e.code || e.message)); }
  document.querySelectorAll('[data-act="publishPortal"]').forEach(b => { b.disabled = false; b.textContent = 'Publish prices to agents'; });
}

/* ---------- Gmail: each user sends from his own mailbox ---------- */
let gTok = null, gExp = 0;
function loadGIS() { if (window.google?.accounts?.oauth2) return Promise.resolve(); return new Promise((res, rej) => { if (document.getElementById('gis')) { document.getElementById('gis').addEventListener('load', res); return; } const s = document.createElement('script'); s.id = 'gis'; s.src = 'https://accounts.google.com/gsi/client'; s.onload = res; s.onerror = rej; document.head.appendChild(s); }); }
function gToken() {
  if (gTok && gExp > Date.now() + 60e3) return Promise.resolve(gTok);
  const cid = cfg().googleClientId; if (!cid) return Promise.reject(new Error('The admin needs to add the Google client ID in Settings first.'));
  if (!window.google?.accounts?.oauth2) return Promise.reject(new Error('Google is still loading, press Send again.'));
  return new Promise((res, rej) => { const tc = google.accounts.oauth2.initTokenClient({ client_id: cid, scope: 'https://www.googleapis.com/auth/gmail.send', login_hint: S.me?.email || '', callback: r => { if (r.error) rej(new Error(r.error_description || r.error)); else { gTok = r.access_token; gExp = Date.now() + (r.expires_in || 3500) * 1000; res(gTok); } }, error_callback: e => rej(new Error(e?.message || 'Google sign-in was closed')) }); tc.requestAccessToken(); });
}
const b64 = s => btoa(unescape(encodeURIComponent(s)));
const b64url = s => b64(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export function mime({ to, cc, subject, text, from, atts, sig, sys = true }) {
  const html = `<div style="font:14px Arial,sans-serif;color:#1D2B38">${esc(text).replace(/\n/g, '<br>')}</div>${sig?.html || ''}${sys ? '<div style="margin-top:22px;border-top:1px solid #D0D5DD;padding-top:6px;font:10px Arial,sans-serif;letter-spacing:.1em;color:#9AA3AF">SYSTEM GENERATED EMAIL</div>' : ''}`;
  const wrapB = x => (x.match(/.{1,76}/g) || ['']).join('\r\n'); const id = () => 'lc' + Math.random().toString(36).slice(2, 10);
  const head = [from ? 'From: ' + from : '', 'To: ' + to, cc ? 'Cc: ' + cc : '', 'Subject: =?UTF-8?B?' + b64(subject) + '?=', 'MIME-Version: 1.0'].filter(Boolean);
  const htmlPart = ['Content-Type: text/html; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', wrapB(b64(html))];
  // the signature photo travels inside the email (cid), so it shows without loading anything
  let body = htmlPart; const ph = sig?.photo && /^data:image\/(\w+);base64,/.exec(sig.photo);
  if (ph) { const bd = id(); body = [`Content-Type: multipart/related; boundary="${bd}"`, '', `--${bd}`, ...htmlPart, `--${bd}`, `Content-Type: image/${ph[1]}; name="photo.${ph[1]}"`, 'Content-Transfer-Encoding: base64', 'Content-ID: <sigphoto>', 'Content-Disposition: inline; filename="photo.' + ph[1] + '"', '', wrapB(sig.photo.split(',')[1]), `--${bd}--`]; }
  if ((atts || []).length) { const bd = id(); body = [`Content-Type: multipart/mixed; boundary="${bd}"`, '', `--${bd}`, ...body, ...atts.flatMap(a => [`--${bd}`, `Content-Type: ${a.type}; name="${a.name}"`, `Content-Disposition: attachment; filename="${a.name}"`, 'Content-Transfer-Encoding: base64', '', wrapB(a.b64)]), `--${bd}--`]; }
  return [...head, ...body, ''].join('\r\n');
}
export async function gmailSend(msg, threadId) {
  if (false && msg.sys !== false && (/reservation@leceylan\.(ae|me)/i.test(msg.from || '') || /reservation@leceylan\.(ae|me)/i.test(S.me?.email || ''))) msg = { ...msg, cc: withTeamCc(msg.cc, msg.to) };
  const tok = await gToken();
  const r = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', { method: 'POST', headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: JSON.stringify({ raw: b64url(mime(msg)), ...(threadId ? { threadId } : {}) }) });
  const j = await r.json().catch(() => ({})); if (!r.ok) { if (r.status === 401) gTok = null; throw new Error(j.error?.message || 'Gmail refused the email (' + r.status + ')'); } return j;
}
/* each company sends from its own mailbox: Le Ceylan from Gmail (reservation@leceylan.ae), Curative from its Tasjeel mailbox through the mail app */
const mailCo = () => { const b = UI.edit?.rec; return b ? coById(b.opCompany || b.company) || {} : {}; };
const mailVia = () => mailCo().mailVia || S.me?.mailVia || (/@leceylan\.ae$/i.test(S.me?.email || '') ? 'gmail' : 'app');
const mailFrom = () => mailCo().emailFrom || S.me?.sendFrom || S.me?.email || '';
const hvName = (b, idx) => { const h = (b.hotels || [])[+idx] || {}; return ['HV', supRef(b), h.name || '', b.lead || ''].filter(Boolean).join(' - ').replace(/[\/\\:*?"<>|]+/g, '-'); };
const supFor = it => S.suppliers.find(s => s.id === it.supplierId) || S.suppliers.find(s => (s.name || '').toLowerCase() === (it.supplierName || it.name || '').toLowerCase()) || null;
function mailDraft(b, k, idx) {
  const it = (b[k] || [])[+idx] || {}; const sup = supFor(it); const line = flatLines(b).find(x => x.sec === k && x.idx == idx) || {};
  const key = sup?.id || it.supplierName || it.name || ''; const prev = (b.emails || []).filter(e => e.supplier === key).slice(-1)[0];
  const co = mailCo(); const ref = supRef(b) || b.tourNo || b.no || '';
  const subject = prev ? (/^re:/i.test(prev.subject) ? prev.subject : 'Re: ' + prev.subject) : `Booking request ${ref} – ${b.lead || 'Guest'} – ${line.date || b.arrival || ''}`;
  const pax = `${num(b.adults)} adults${num(b.children) ? `, ${num(b.children)} children${b.childAges ? ' (' + b.childAges + ')' : ''}` : ''}`;
  const text = `Dear ${sup?.contact || 'Reservations team'},\n\n${prev ? 'Following up on our booking below.' : 'Kindly book and confirm the following:'}\n\nOur reference: ${ref}\nGuest name: ${b.lead || ''}${b.nationality ? '\nNationality: ' + b.nationality : ''}\nService: ${line.desc || it.name || ''}\nDate: ${line.date || ''}${line.meal ? '\nMeal plan: ' + line.meal : ''}\nPax: ${pax}${it.notes ? '\nNotes: ' + it.notes : ''}\n\nPlease reply with the confirmation number.\n\n${mySig(co.id) ? `Best regards,` : S.me?.signature || `Best regards,\n${S.me?.name || ''}\n${co.legalName || co.name || ''}${co.address ? '\n' + String(co.address).replace(/\n/g, ', ') : ''}${co.phone ? '\nTel ' + co.phone : ''}\n${co.resEmail || co.emailFrom || S.me?.sendFrom || S.me?.email || ''}${co.web ? '\n' + co.web : ''}`}`;
  return { to: sup?.email || (sup?.contacts || []).find(c => /reserv/i.test(c.role || ''))?.email || (sup?.contacts || [])[0]?.email || '', cc: mailFrom(), subject, text, key, threadId: prev?.threadId || '', supName: sup?.name || it.supplierName || it.name || '' };
}
const emailLog = b => (b.emails || []).length ? `<div class="card"><h2>Emails sent to suppliers</h2>${table(['Sent', 'To', 'Subject', 'By'], b.emails.slice().reverse().map(e => `<tr><td class="note">${esc((e.at || '').slice(0, 16).replace('T', ' '))}</td><td>${esc(e.supName || '')}<div class="note">${esc(e.to)}</div></td><td>${esc(e.subject)}</td><td>${esc(e.by)}</td></tr>`))}</div>` : '';
/* ---------- Curative as Le Ceylan's ground handler in Sri Lanka ---------- */
const curCo = () => (cfg().companies || []).find(c => /curative/i.test(c.group || '') || /curative/i.test(c.name || ''));
const isLC = id => { const c = coById(id); return !/curative/i.test(c.group || c.name || ''); };
const SECS4 = ['hotels', 'transport', 'activities', 'misc'];
function linkCard(b) {
  const cv = curCo(); if (!b.id || !cv) return '';
  if (b.linkedFrom) { const lc = S.bookings.find(x => x.id === b.linkedFrom); return `<div class="card" style="border-left:4px solid var(--red)"><h2>From Le Ceylan booking ${esc(b.linkedNo || lc?.no || '')}</h2><p class="note" style="margin:0">Curative handles the services. Le Ceylan invoices the agent and collects the payment; this file invoices Le Ceylan. Confirmation numbers you enter here appear on the Le Ceylan booking automatically.</p></div>`; }
  if (b.linkedTo) { const x = S.bookings.find(y => y.id === b.linkedTo); return `<div class="card" style="border-left:4px solid var(--red)"><h2>Handled by ${esc(cv.name)} <span class="sub">${esc(x?.no || '')} · ${esc(x?.status || '')}</span></h2><p class="note" style="margin:0">Curative's team books and confirms the services. Their confirmation numbers fill in here. You invoice the agent and collect the payment as usual.</p></div>`; }
  if (b.company === cv.id || !isLC(b.company) || !(b.destinations || []).includes('Sri Lanka')) return '';
  return `<div class="card"><h2>Sri Lanka ground handling</h2><div class="row"><p class="note" style="margin:0;flex:1">Send this booking to ${esc(cv.name)}. They get the full file with the same guests, dates and services, so nothing is typed twice. You keep the invoice and payment.</p><button class="btn p" data-act="toCurative">Send to ${esc(cv.name)}</button></div></div>`;
}
function pullConf(b) {
  const x = S.bookings.find(y => y.id && (y.id === b.linkedTo || y.id === b.linkedFrom)); if (!x) return;
  for (const k of SECS4) (b[k] || []).forEach((it, i) => { const o = x[k]?.[i] || {}; for (const f of ['conf', 'confBy']) if (o[f] && !it[f]) it[f] = o[f]; });
}
const bookingEdit = EDIT.booking;
/* history: when the booking was created and sent to the local company, every time their team opened it, emails to suppliers and confirmations */
function noteSeen(b) { const op = b.opCompany; if (!b.id || !op || !S.me || S.me.role === 'agent') return; const mine = S.me.companies || []; if (!mine.includes(op) || mine.includes(b.company)) return;
  const k = 'seen_' + b.id; if (UI[k]) return; UI[k] = 1; const e = { at: new Date().toISOString(), by: S.me.name || S.me.email || '', company: op };
  const list = [...(b.seen || []), e]; updateDoc(doc(db, 'bookings', b.id), { seen: list }).then(() => { b.seen = list; }).catch(() => { }); }
/* amendments: what the supplier was sent each time, so a resend shows only what changed (no PDFs kept) */
const lineSnap = (b, k, idx) => { const l = (b[k] || [])[+idx] || {}; const g = String(b.rooming || b.lead || '').split(/\n+/).filter(Boolean).join(', ');
  if (k === 'hotels') return { Hotel: l.name || '', 'Check-in': l.checkIn || '', 'Check-out': l.checkOut || '', 'Room type': [l.category || (l.catSel && l.catSel !== '_other' ? l.catSel : ''), l.view].filter(Boolean).join(' · '), Rooms: Object.entries(l.rooms || {}).filter(([, v]) => +v?.n).map(([t, v]) => v.n + ' ' + t).join(', '), Meal: l.meal || '', Rate: Object.entries(l.rooms || {}).filter(([, v]) => +v?.n && +v?.rate).map(([t, v]) => `${t} ${fmt(+v.rate, l.currency || b.currency)}`).join(', '), Guests: g, Notes: l.notes || '', Amenities: l.amenities || '' };
  return { Service: l.name || l.desc || l.service || '', Date: l.date || '', Details: [l.vehicle, l.pax].filter(Boolean).join(' · '), Guests: g, Notes: l.notes || '' }; };
/* amended quotation → its booking (and Curative's copy): services, dates and guests change; numbers, payments, invoices, emails and confirmation numbers stay */
const SVC = ['hotels', 'transport', 'activities', 'misc', 'tours', 'others', 'guides'];
const KEEP_LINE = ['conf', 'confBy', 'confAt', 'bookedBy', 'pays', 'availBy', 'rateBy'];
const sameLine = (a, b) => !!a && !!b && ((a.supplierId && a.supplierId === b.supplierId) || String(a.name || a.desc || a.service || '').trim().toLowerCase() === String(b.name || b.desc || b.service || '').trim().toLowerCase());
const mergeLines = (oldL, newL) => (newL || []).map((n, i) => { const o = (oldL || [])[i]; const x = JSON.parse(JSON.stringify(n)); if (sameLine(o, n)) for (const f of KEEP_LINE) if (o[f] !== undefined && (x[f] === undefined || x[f] === '')) x[f] = o[f]; return x; });
const TRIP_KEYS = ['program', 'route', 'arrival', 'departure', 'adults', 'children', 'childAges', 'infants', 'nationality', 'destinations', 'hotelsIncluded', 'lead', 'leadTitle', 'leadFirst', 'leadMiddle', 'leadLast', 'guests', 'notes', 'clientNote', 'inclusions', 'exclusions', 'itinerary', 'rooming', 'paging', 'flightIn', 'flightOut'];
const bkSummary = (oldB, newB) => { const out = []; SVC.forEach(k => { const a = oldB[k] || [], c = newB[k] || []; for (let i = 0; i < Math.max(a.length, c.length); i++) { const d = snapDiff(a[i] ? lineSnap(oldB, k, i) : {}, c[i] ? lineSnap(newB, k, i) : {}).filter(x => !/^Guests:/.test(x)); if (d.length) out.push(...d); } }); ['arrival', 'departure', 'adults', 'children', 'lead'].forEach(k => { if (String(oldB[k] ?? '') !== String(newB[k] ?? '')) out.push(`${k}: ${oldB[k] || '–'} → ${newB[k] || '–'}`); }); return [...new Set(out)]; };
function applyTrip(b, src, svcOnlyFromSrc) { const nb = { ...b }; for (const k of TRIP_KEYS) { const v = src[k]; if (v === undefined) continue; if (['rooming', 'paging', 'flightIn', 'flightOut'].includes(k) && !v && b[k]) continue; nb[k] = JSON.parse(JSON.stringify(v)); } for (const k of SVC) if (src[k] !== undefined || b[k] !== undefined) nb[k] = mergeLines(b[k], src[k] || []); if (!svcOnlyFromSrc) for (const k of ['sellTotal', 'flat', 'markupMethod', 'markup', 'discountPct', 'currency', 'costing', 'occ', 'perPax']) if (src[k] !== undefined) nb[k] = JSON.parse(JSON.stringify(src[k])); return nb; }
export async function amendBookingFromQuote(q, ex) { const by = S.me?.name || S.me?.email || '', at = new Date().toISOString();
  const nb = applyTrip(ex, q, false); const ch = bkSummary(ex, nb); if (!ch.length) return { changed: false, changes: [] };
  nb.history = [...(ex.history || []), { at, by, text: `Amended from quotation ${q.no || ''}${num(q.rev) ? ' Rev ' + num(q.rev) : ''}${q.amendNote ? ' (' + q.amendNote + ')' : ''}: ${ch.join('; ')}` }]; nb.amendCount = num(ex.amendCount) + 1; nb.amendedAt = at;
  await save('bookings', nb, { silent: true }); Object.assign(ex, nb);
  const tw = ex.linkedTo && S.bookings.find(y => y.id === ex.linkedTo); if (tw) { const nt = applyTrip(tw, nb, true); nt.history = [...(tw.history || []), { at, by, text: `Amended by Le Ceylan (${ex.no || ''}): ${ch.join('; ')}` }]; nt.amendCount = num(tw.amendCount) + 1; nt.amendedAt = at; await save('bookings', nt, { silent: true }); }
  return { changed: true, changes: ch, booking: nb }; }
/* voucher: amendment no. and what changed since the last email to that supplier */
globalThis.__hvAmend = (r0, idx) => { const r = r0._hOff != null ? { ...r0, hotels: Object.assign([], { [idx]: (r0.hotels || [])[idx - r0._hOff] }) } : r0; const prev = (r.emails || []).filter(e => e.sec === 'hotels' && +e.idx === +idx); const last = [...prev].reverse().find(e => e.snap); const ch = last ? snapDiff(last.snap, lineSnap(r, 'hotels', idx)).filter(x => !/^(Notes|Amenities):/.test(x)) : []; return { n: prev.filter(e => e.amend).length + (ch.length ? 1 : 0), changes: ch, cancelled: prev.some(e => e.cancel) && !prev.slice(prev.map(e => e.cancel).lastIndexOf(true) + 1).length }; };
const snapDiff = (a, c) => Object.keys({ ...a, ...c }).filter(x => !(a && !(x in a) && x === 'Rate')).filter(x => String(a?.[x] ?? '') !== String(c?.[x] ?? '')).map(x => `${x}: ${a?.[x] || '–'} → ${c?.[x] || '–'}`);
const amendInfo = (b, k, idx) => { const prev = [...(b.emails || [])].reverse().find(e => e.sec === k && +e.idx === +idx && e.snap); const snap = lineSnap(b, k, idx); return { snap, amend: !!prev, changes: prev ? snapDiff(prev.snap, snap) : [] }; };
function historyCard(b) { const ev = []; const t = x => (x || '').slice(0, 16).replace('T', ' ');
  if (b.createdAt) ev.push([b.createdAt, `Booking created${b.opCompany ? ' and sent to ' + coById(b.opCompany).name : ''}`, userName(b.createdBy) || '']);
  (b.seen || []).forEach((e, i) => ev.push([e.at, `Received by ${coById(e.company).name || 'the local company'}${i ? ' (opened again)' : ''}`, e.by]));
  (b.ack || []).forEach(e => ev.push([e.at, `Receipt confirmed by ${coById(e.company).name || 'the local company'}`, e.by]));
  (b.emails || []).forEach(e => ev.push([e.at, `${e.cancel ? 'Cancellation sent to' : e.amend ? 'Amendment sent to' : e.kind === 'new' ? 'New booking sent to' : 'Email to'} ${e.supName || e.to}: ${e.subject || ''}${e.amend ? ' — ' + ((e.changes || []).join('; ') || 'no change in the details') : ''}`, e.by]));
  ['hotels', 'transport', 'activities', 'misc'].forEach(k => (b[k] || []).forEach(l => { if (l.conf && l.confAt) ev.push([l.confAt, `Confirmed: ${l.name || l.desc || l.service || k} · conf. ${l.conf}${l.confBy ? ' · by ' + l.confBy : ''}`, l.bookedBy || '']); }));
  (b.history || []).forEach(e => ev.push([e.at, e.text, e.by]));
  if (!ev.length) return ''; ev.sort((x, y) => String(y[0]).localeCompare(String(x[0])));
  const opened = (b.seen || []).length;
  return `<div class="card"><h2>History <span class="sub">${b.opCompany ? `${opened ? `opened ${opened}× by ${esc(coById(b.opCompany).name || '')}` : `not opened yet by ${esc(coById(b.opCompany).name || '')}`}${(b.ack || []).length ? ' · receipt confirmed' : ''}` : ''}</span></h2>
  ${b.opCompany && (S.me?.companies || []).includes(b.opCompany) && !(S.me?.companies || []).includes(b.company) && !(b.ack || []).length ? '<button class="btn p s" data-act="bkAck" style="margin-bottom:8px">Confirm we received this booking</button>' : ''}
  ${table(['When', 'What', 'Who'], ev.map(([at, w, by]) => `<tr><td class="note" style="white-space:nowrap">${esc(t(at))}</td><td>${esc(w)}</td><td>${esc(by || '')}</td></tr>`))}</div>`; }
const sentChip = (b, k, idx) => { const l = (b.emails || []).filter(e => e.sec === k && +e.idx === +idx); return l.length ? `<span class="tag" title="${esc(l.map(e => (e.at || '').slice(0, 16).replace('T', ' ') + ' · ' + (e.by || '')).join('\n'))}">Sent ${l.length}×</span>` : ''; };
EDIT.booking = b => { pullConf(b); noteSeen(b); let h = bookingEdit(b); h = h.replace(/(<button class="btn s" data-act="mailSup" data-k="(\w+)" data-id="(\d+)">Email<\/button>)/g, (m, btn, k, idx) => btn + sentChip(b, k, idx)); const k = '<div class="row"><button class="btn p"'; const card = linkCard(b); return (card && h.includes(k) ? h.replace(k, card + k) : h + card) + historyCard(b) + emailLog(b); };

/* ---------- agent portal: hotel search and tours ---------- */
const hs = () => (UI.hs = UI.hs || { dest: '', city: '', cin: '', cout: '', rooms: 1, name: '', stars: '', max: '', sort: 'price', open: {} });
const myCo = () => coById(S.myAgent?.company);
const waNo = () => String(portal().whatsapp || myCo().whatsapp || myCo().phone || '+971 58 575 5815').replace(/[^\d]/g, '');
const reqEmail = () => portal().email || myCo().email || 'reservation@leceylan.me';
const stars = n => num(n) ? `<span style="color:#E0A100;letter-spacing:1px">${'★'.repeat(num(n))}</span>` : '';
const roomOk = (r, cin) => !cin || ((!r.validFrom || r.validFrom <= cin) && (!r.validTo || r.validTo >= cin));
const perNight = u => /night/.test(u || '');
P.hotels = { title: 'Hotels', render() {
  const s = hs(); const all = (S.portal || []).filter(d => d.kind === 'hotel');
  const dests = [...new Set(all.map(h => h.destination).filter(Boolean))].sort(); if (!s.dest && dests.length) s.dest = dests[0];
  const cities = [...new Set(all.filter(h => h.destination === s.dest).map(h => h.city).filter(Boolean))].sort();
  const n = nightsOf(s.cin, s.cout), rooms = Math.max(1, num(s.rooms));
  let res = all.filter(h => h.destination === s.dest && (!s.city || h.city === s.city) && (!s.name || (h.name || '').toLowerCase().includes(s.name.toLowerCase())) && (!s.stars || num(h.stars) >= num(s.stars)))
    .map(h => ({ h, rs: (h.rooms || []).filter(r => roomOk(r, s.cin)) })).filter(x => x.rs.length).map(x => ({ ...x, min: Math.min(...x.rs.map(r => r.price)) }))
    .filter(x => !num(s.max) || x.min <= num(s.max));
  res.sort(s.sort === 'stars' ? (a, b) => num(b.h.stars) - num(a.h.stars) || a.min - b.min : s.sort === 'name' ? (a, b) => (a.h.name || '').localeCompare(b.h.name || '') : (a, b) => a.min - b.min);
  const total = r => perNight(r.unit) && n ? r.price * n * rooms : 0;
  const card = ({ h, rs, min }) => { const open = s.open[h.id]; return `<div class="card hres"><div class="hph">${photoTag((h.photos || [])[0], 'width:100%;height:100%;object-fit:cover;display:block')}</div><div class="hbd"><div class="row"><h3 style="margin:0">${esc(h.name)}</h3>${stars(h.stars)}</div><div class="note">${esc([h.area, h.city, h.destination].filter(Boolean).join(' · '))}</div>${h.description ? `<p class="note" style="margin:8px 0 0">${esc(h.description.slice(0, 220))}${h.description.length > 220 ? '…' : ''}</p>` : ''}
    <div class="row" style="margin-top:10px"><span class="note">${rs.length} room ${rs.length === 1 ? 'option' : 'options'}</span><span class="sp"></span><div style="text-align:right"><div class="note">from</div><b style="font-size:20px;color:var(--indigo)">${esc(fmt(min, h.currency))}</b><div class="note">${esc(rs[0]?.unit || '')}</div></div></div>
    <div class="row" style="margin-top:8px"><button class="btn s" data-act="hsOpen" data-id="${esc(h.id)}">${open ? 'Hide rooms' : 'View rooms & meals'}</button><span class="sp"></span><button class="btn s p" data-act="hsReq" data-id="${esc(h.id)}">Check & request</button></div>
    ${open ? `<div class="scroll" style="margin-top:10px">${table(['Room', 'Meal', 'Valid', 'Price', n ? `${n} nights × ${rooms} room${rooms > 1 ? 's' : ''}` : '', ''], rs.map((r, i) => `<tr><td><b>${esc(r.service)}</b>${r.notes ? `<div class="note">${esc(r.notes)}</div>` : ''}</td><td>${esc(r.meal)}</td><td class="note">${esc(r.validFrom)} → ${esc(r.validTo)}</td><td class="num">${esc(fmt(r.price, h.currency))}<div class="note">${esc(r.unit)}</div></td><td class="num">${total(r) ? esc(fmt(total(r), h.currency)) : ''}</td><td><button class="btn s" data-act="hsReq" data-id="${esc(h.id)}" data-k="${(h.rooms || []).indexOf(r)}">Request</button></td></tr>`))}</div>` : ''}</div></div>`; };
  return `<div class="pagehead"><div><h1>Hotels</h1><p class="lead">Our contracted hotels and tariffs. Availability is on request: choose a room and send it to us by WhatsApp or email.</p></div></div>
  <div class="card"><div class="grid hsearch"><label>Destination<select id="hs_dest">${dests.map(d => `<option ${d === s.dest ? 'selected' : ''}>${esc(d)}</option>`).join('') || '<option value="">No hotels yet</option>'}</select></label><label>City / area<select id="hs_city"><option value="">All areas</option>${cities.map(c => `<option ${c === s.city ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label><label>Check-in<input id="hs_cin" type="date" value="${esc(s.cin)}"></label><label>Check-out<input id="hs_cout" type="date" value="${esc(s.cout)}"></label><label>Rooms<input id="hs_rooms" type="number" min="1" value="${esc(s.rooms)}"></label><div style="align-self:end"><button class="btn p" data-act="hsSearch" style="width:100%">Search</button></div></div></div>
  <div class="hlayout"><div class="card hfilter"><h2>Filter</h2><label>Hotel name<input id="hs_name" value="${esc(s.name)}" placeholder="Type a name"></label><label>Stars<select id="hs_stars"><option value="">Any</option>${[5, 4, 3, 2].map(x => `<option value="${x}" ${String(x) === String(s.stars) ? 'selected' : ''}>${x} stars and up</option>`).join('')}</select></label><label>Max price from<input id="hs_max" type="number" value="${esc(s.max)}" placeholder="Any"></label><label>Sort by<select id="hs_sort">${[['price', 'Lowest price'], ['stars', 'Stars'], ['name', 'Name']].map(([v, l]) => `<option value="${v}" ${v === s.sort ? 'selected' : ''}>${l}</option>`).join('')}</select></label><button class="btn" data-act="hsSearch">Apply</button></div>
  <div><p class="note">${res.length} ${res.length === 1 ? 'hotel' : 'hotels'}${n ? ` · ${n} nights` : ''}</p>${res.map(card).join('') || '<div class="empty">No hotels match. Try another area or remove a filter.</div>'}</div></div>`;
} };
/* total for the group: per person × guests, or per vehicle × vehicles needed */
function tourTotal(x, f) { const pax = Math.max(1, num(f.pax) || 2);
  if (/person|pax/i.test(x.unit || '')) return { total: x.price * pax, how: `${pax} guest${pax > 1 ? 's' : ''} × ${money(x.price, x.currency)}` };
  const cars = x.pax ? Math.max(1, Math.ceil(pax / num(x.pax))) : 1; return { total: x.price * cars, how: `${cars} vehicle${cars > 1 ? 's' : ''} for ${pax} guest${pax > 1 ? 's' : ''}` }; }
P.tours = { title: 'Transfers & tours', render() {
  const f = UI.tf = UI.tf || { dest: '', kind: '', from: '', to: '', car: '', pax: '', bags: '', name: '', sort: 'price' };
  const items = (S.portal || []).filter(d => d.kind === 'tour').flatMap(d => (d.items || []).map((x, i) => ({ ...x, kind: x.kind || x.type, d, i, destination: d.destination, currency: d.currency }))).filter(x => !x.validTo || x.validTo >= today());
  const uniq = k => [...new Set(items.filter(x => !f.dest || x.destination === f.dest).map(x => x[k]).filter(Boolean))].sort();
  const dests = [...new Set(items.map(x => x.destination).filter(Boolean))].sort();
  const sel = (id, label, list, v, all = 'Any') => `<label>${label}<select id="${id}"><option value="">${all}</option>${list.map(d => `<option ${String(d) === String(v) ? 'selected' : ''}>${esc(d)}</option>`).join('')}</select></label>`;
  const r = items.filter(x => (!f.dest || x.destination === f.dest) && (!f.kind || x.kind === f.kind) && (!f.from || x.from === f.from) && (!f.to || x.to === f.to) && (!f.car || x.vehicle === f.car)
    && (!f.date || ((!x.validFrom || x.validFrom <= f.date) && (!x.validTo || x.validTo >= f.date))) && (!f.bags || !x.bags || +x.bags >= +f.bags) && (!f.name || [x.service, x.city, x.from, x.to].join(' ').toLowerCase().includes(f.name.toLowerCase())))
    .sort((a, b) => f.sort === 'name' ? a.service.localeCompare(b.service) : a.price - b.price);
  const title = x => x.from ? `${esc(x.from)} → ${esc(x.to)}` : esc(x.service);
  const car = x => x.vehicle ? `${esc(x.vehicle)}<div class="note">${x.pax ? `Up to ${x.pax} guests` : ''}${x.bags ? ` · ${x.bags} large bags` : ''}</div>` : '';
  return `<div class="pagehead"><div><h1>Tours & transfers</h1><p class="lead">Transfers, cars with chauffeur and tours at your prices. Send a request and we confirm.</p></div></div>
  <div class="card"><div class="grid">${sel('tf_dest', 'Destination', dests, f.dest, 'All')}${sel('tf_kind', 'Service', uniq('kind'), f.kind, 'All')}${sel('tf_from', 'From', uniq('from'), f.from)}${sel('tf_to', 'To', uniq('to'), f.to)}${sel('tf_car', 'Car type', uniq('vehicle'), f.car)}
  <label>Date<input id="tf_date" type="date" min="${today()}" value="${esc(f.date || '')}"></label><label>Guests<input id="tf_pax" type="number" min="1" value="${esc(f.pax)}" placeholder="2"></label><label>Large bags<input id="tf_bags" type="number" min="0" value="${esc(f.bags)}" placeholder="Any"></label>
  <label>Search<input id="tf_name" value="${esc(f.name)}" placeholder="Tour, area or hotel area"></label><label>Sort by<select id="tf_sort"><option value="price" ${f.sort === 'price' ? 'selected' : ''}>Lowest price</option><option value="name" ${f.sort === 'name' ? 'selected' : ''}>Name</option></select></label>
  <div style="align-self:end" class="row"><button class="btn p" data-act="tfApply">Apply</button><button class="btn" data-act="tfClear">Clear</button></div></div></div>
  <div class="rp-list">${r.length ? r.map(x => { const t = tourTotal(x, f); return `<div class="card tr-card"><div><b>${title(x)}</b><div class="note">${esc(x.kind || '')} · ${esc(x.destination)}${x.city ? ' · ' + esc(x.city) : ''}</div>${x.notes ? `<div class="note">${esc(x.notes)}</div>` : ''}</div><div>${car(x)}</div><div class="rp-tot"><b>${esc(money(t.total, x.currency))}</b><span class="note">${esc(t.how)}</span></div><button class="btn p" data-act="tourReq" data-id="${esc(x.d.id)}" data-k="${x.i}">Book</button></div>`; }).join('') : '<div class="empty">Nothing matches. Try removing a filter.</div>'}</div>`;
} };
export function reqModal(title, text, extra = {}) {
  UI.hsReq = { title, text, ...extra };
  openModal(UI.hsReq.title && /^Check availability/.test(UI.hsReq.title) ? 'Check availability' : 'Send request', `<p class="note">We check availability with the hotel and reply with the confirmation. Choose how to send your request.</p><textarea id="hsText" style="min-height:190px">${esc(text)}</textarea><div class="row" style="margin-top:12px"><button class="btn p" data-act="hsSend" data-k="wa" ${waNo() ? '' : 'disabled'}>Send on WhatsApp</button><button class="btn" data-act="hsSend" data-k="mail" ${reqEmail() ? '' : 'disabled'}>Send by email</button><button class="btn" data-act="hsSend" data-k="portal">Send to Le Ceylan here</button></div>`);
}

/* ---------- agent portal footer, RezLive style ---------- */
const SOC = { instagram: ['Instagram', 'M7 3h10a4 4 0 014 4v10a4 4 0 01-4 4H7a4 4 0 01-4-4V7a4 4 0 014-4zM12 16a4 4 0 100-8 4 4 0 000 8zM17.5 6.5h.01'], facebook: ['Facebook', 'M15 3h-2a4 4 0 00-4 4v3H7v4h2v7h4v-7h3l1-4h-4V7a1 1 0 011-1h2z'], linkedin: ['LinkedIn', 'M4 9h4v12H4zM6 3a2 2 0 110 4 2 2 0 010-4zM10 9h4v2c.6-1.2 2-2.2 4-2.2 3 0 4 2 4 5V21h-4v-6c0-1.5-.5-2.5-2-2.5S14 13.6 14 15v6h-4z'], tiktok: ['TikTok', 'M14 3v11.5a3.5 3.5 0 11-3.5-3.5M14 3c.5 2.5 2.5 4.5 5 4.8']};
const sIco = d => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
export function portalFooter() {
  const p = portal(), co = myCo(); const lines = s => esc(s || '').replace(/\n/g, '<br>');
  const soc = Object.entries(SOC).filter(([k]) => /^https:\/\//.test(p[k] || '')).map(([k, [l, d]]) => `<a href="${esc(p[k])}" target="_blank" rel="noopener" aria-label="${l}">${sIco(d)}</a>`).join('');
  const wa = waNo();
  return `<div class="pf-in"><div><b class="pf-h">${esc(co.name || 'Le Ceylan')}</b><div class="pf-t">${lines(co.address)}</div>${co.trn ? `<div class="pf-t">TRN ${esc(co.trn)}</div>` : ''}</div>
  <div><b class="pf-h">Contact us</b>${co.phone ? `<div class="pf-t">${esc(co.phone)}</div>` : ''}${wa ? `<div class="pf-t"><a href="https://wa.me/${wa}" target="_blank" rel="noopener">WhatsApp</a></div>` : ''}${reqEmail() ? `<div class="pf-t"><a href="mailto:${esc(reqEmail())}">${esc(reqEmail())}</a></div>` : ''}${co.web ? `<div class="pf-t"><a href="${esc(/^https?:/.test(co.web) ? co.web : 'https://' + co.web)}" target="_blank" rel="noopener">${esc(co.web.replace(/^https?:\/\//, ''))}</a></div>` : ''}</div>
  <div><b class="pf-h">Payment options</b><div class="pf-t">${lines(p.payments || 'Bank transfer')}</div>${co.bank ? `<div class="pf-t" style="margin-top:6px">${lines(co.bank)}</div>` : ''}</div>
  <div><b class="pf-h">Follow us</b><div class="pf-soc">${soc || '<span class="pf-t">—</span>'}</div></div></div>
  <div class="pf-bot">© ${new Date().getFullYear()} ${esc(co.name || 'Le Ceylan')}. All rights reserved.</div>`;
}

/* ---------- actions ---------- */
export const MORE_A = {
  async toCurative(_, btn) {
    const b = UI.edit?.rec, cv = curCo(); if (!b?.id || !cv) return; if (!confirmBtn(btn, 'Click again to send')) return; btn.disabled = true;
    try {
      const me = coById(b.company);
      let ag = S.agents.find(a => a.company === cv.id && (a.internalFor === b.company || (a.name || '').toLowerCase() === (me.name || '').toLowerCase()));
      const agId = ag?.id || await save('agents', { name: me.name || 'Le Ceylan', company: cv.id, type: 'Travel Agent', currency: me.currency || 'USD', email: me.email || '', phone: me.phone || '', internalFor: b.company, creditDays: 30 }, { silent: true });
      const { id, emails, payments, invoiceNo, invoiceDate, dueDate, linkedTo, ...rest } = b;
      const pre = (cv.short && /[/\-]$/.test(cv.short) ? cv.short : 'CV{YY}-').replace('{YY}', today().slice(2, 4)); const no = pre + ((String(b.no || '').match(/(\d+)\D*$/) || [])[1] || Date.now().toString().slice(-6));
      const cvId = await save('bookings', { ...rest, company: cv.id, agent: agId, no, currency: rest.currency || 'USD', markupMethod: 'fixed', markup: (() => { const k = rateTo('USD', rest); return 10 * (isNaN(k) ? 1 : k); })(), discountPct: 0, payments: [], linkedFrom: b.id, linkedNo: b.no || '', agentRef: b.no || '', status: 'Under process' }, { silent: true });
      if (!cvId) throw new Error('save failed');
      await updateDoc(doc(db, 'bookings', b.id), { linkedTo: cvId, handledBy: cv.id }); b.linkedTo = cvId; b.handledBy = cv.id;
      toast('Sent to ' + cv.name + ' as ' + no); rerender();
    } catch (e) { toast('Could not send: ' + (e.code || e.message)); btn.disabled = false; }
  },
  async reviewOk(v, btn) { const [c, id] = v.split('|'); btn.disabled = true; try { await updateDoc(doc(db, c, id), { review: false, reviewedBy: S.user.uid, reviewedAt: new Date().toISOString() }); toast('Marked as checked'); } catch (e) { toast('Could not save: ' + (e.code || e.message)); btn.disabled = false; } },
  async approveRec(v, btn) { const [c, id] = v.split('|'); btn.disabled = true; try { await updateDoc(doc(db, c, id), { approved: true, approvedBy: S.user.uid, approvedAt: new Date().toISOString() }); toast('Approved'); } catch (e) { toast('Could not approve: ' + (e.code || '')); btn.disabled = false; } },
  async approveAll(_, btn) { if (!confirmBtn(btn, `Click again to approve ${pendingCount()}`)) return; btn.disabled = true; let n = 0; try { let b = writeBatch(db), k = 0; for (const { c, x } of pending()) { b.update(doc(db, c, x.id), { approved: true, approvedBy: S.user.uid, approvedAt: new Date().toISOString() }); n++; if (++k >= 400) { await b.commit(); b = writeBatch(db); k = 0; } } if (k) await b.commit(); toast(n + ' approved'); } catch (e) { toast('Could not approve: ' + (e.code || '')); } btn.disabled = false; },
  async rejectRec(v, btn) { if (!confirmBtn(btn, 'Click again to delete')) return; const [c, id] = v.split('|'); const { deleteDoc } = await import('./fb.js'); try { await deleteDoc(doc(db, c, id)); toast('Rejected and removed'); } catch (e) { toast('Could not remove: ' + (e.code || '')); } },
  async agentMkSave(id) { const a = S.agents.find(x => x.id === id); if (!a) return; const md = readMkDest(document.querySelector('#agMkCard'), 'aDst', 'aDM'); const ts = JSON.parse(JSON.stringify(tiers())); let t = ts.find(x => x.agentId === id);
    if (!t) { const base = ts.find(x => x.id === (a.tier || 'A')) || ts[0] || { markup: 15, mk: {}, mkMode: {} }; const nid = 'ag' + id.slice(0, 8); t = { ...JSON.parse(JSON.stringify(base)), id: nid, name: 'Special: ' + (a.name || ''), agentId: id }; ts.push(t); }
    t.mkDest = md; try { await setDoc(doc(db, 'settings', 'main'), { tiers: ts }, { merge: true }); if ((a.tier || 'A') !== t.id) await save('agents', { ...a, tier: t.id }, { silent: true }); syncTiers(); toast('Profit saved for ' + (a.name || 'the agent') + '. Updating their prices…'); setTimeout(() => publishPortal(null), 800); } catch (e) { toast('Could not save: ' + (e.code || e.message)); } },
  addTier() { const box = $('#tierRows'); const used = [...box.querySelectorAll('.tierRow')].map(x => x.dataset.id); const id = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').find(l => !used.includes(l)); if (!id) return; box.insertAdjacentHTML('beforeend', `<div class="grid tierRow" data-id="${id}" style="margin-bottom:8px"><label>Group ${id} name<input class="tName" value=""></label><label>Markup %<input class="tMk" type="number" step="any" value="12"></label></div>`); },
  async agLogoSave() { const r = UI.edit?.rec; const f = $('#agLogoIn')?.files?.[0]; if (!r?.id || !f) return toast('Choose the logo file first.');
    try { let logo = await compressLogo(f); await setDoc(doc(db, 'agentProfiles', r.id), { logo, agentId: r.id, updatedAt: new Date().toISOString() }, { merge: true }); const b = document.getElementById('agLogoBox'); if (b) b.innerHTML = `<img src="${logo}" alt="Logo" style="max-height:70px;max-width:220px">`; toast('Logo saved – it shows on their portal'); } catch (e) { toast('Could not save: ' + (e.code || e.message)); } },
  async agMkSet() { const r = UI.edit?.rec; if (!r?.id) return; const v = $('#agMkPct').value; if (v === '' || isNaN(+v)) return toast('Type the % first.'); const pct = num(v);
    const ts = tiers(); let t = ts.find(x => x.agentId === r.id); const svs = ['Hotel', 'Transfer', 'Tour', 'Guide', 'Visa', 'Other'];
    if (!t) { const base = ts.find(x => x.id === (r.tier || 'A')) || ts[0] || { markup: 15 }; const used = ts.map(x => x.id); const id = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').concat(Array.from({ length: 50 }, (_, i) => 'S' + (i + 1))).find(l => !used.includes(l)); t = { ...JSON.parse(JSON.stringify(base)), id, name: 'Special: ' + (r.name || ''), agentId: r.id }; ts.push(t); }
    t.markup = pct; t.mk = { ...(t.mk || {}) }; t.mkMode = { ...(t.mkMode || {}) }; svs.forEach(sv => { t.mk[sv] = pct; t.mkMode[sv] = 'pct'; });
    try { await setDoc(doc(db, 'settings', 'main'), { tiers: ts }, { merge: true }); r.tier = t.id; await save('agents', r, { silent: true }); toast(`${pct}% set for ${r.name}. Publish prices in Agent portal settings to update their portal.`); redraw(); } catch (e) { toast('Could not save: ' + (e.code || e.message)); } },
  async agentContract() { const r = UI.edit?.rec; if (!r?.id) return; const ts = tiers(); const base = ts.find(t => t.id === (r.tier || 'A')) || ts[0] || { markup: 15 };
    const used = ts.map(t => t.id); const id = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').concat(Array.from({ length: 50 }, (_, i) => 'S' + (i + 1))).find(l => !used.includes(l));
    const nt = { ...JSON.parse(JSON.stringify(base)), id, name: 'Special: ' + (r.name || ''), agentId: r.id };
    try { await setDoc(doc(db, 'settings', 'main'), { tiers: [...ts, nt] }, { merge: true }); r.tier = id; await save('agents', r, { silent: true }); toast('Special contract group ' + id + ' made. Set its markups in Agent portal, then publish prices.'); redraw(); } catch (e) { toast('Could not save: ' + (e.code || e.message)); } },
  async savePortalSet() {
    const v = id => ($('#' + id)?.value || '').trim();
    const banner = v('ps_banner'); if (banner && !/^https:\/\//.test(banner)) { toast('The banner link must start with https://'); return; }
    const t = [...document.querySelectorAll('.tierRow')].map(r => ({ id: r.dataset.id, name: r.querySelector('.tName').value.trim() || 'Group ' + r.dataset.id, markup: num(r.querySelector('.tMk').value), mk: Object.fromEntries([...r.querySelectorAll('.tSv')].filter(i => i.value !== '').map(i => [i.dataset.sv, num(i.value)])), mkMode: Object.fromEntries([...r.querySelectorAll('.tMode')].filter(i => i.value === 'fixed').map(i => [i.dataset.sv, 'fixed'])), agentId: (tiers().find(x => x.id === r.dataset.id) || {}).agentId || '', slPP: r.querySelector('.tSl')?.value === '' ? '' : num(r.querySelector('.tSl')?.value), mkDest: (tiers().find(x => x.id === r.dataset.id) || {}).mkDest || {} }));
    try { await setDoc(doc(db, 'settings', 'main'), { portal: { ...portal(), headline: v('ps_head'), welcome: v('ps_text'), banner, whatsapp: v('ps_wa'), email: v('ps_email'), instagram: v('ps_ig'), facebook: v('ps_fb'), linkedin: v('ps_li'), tiktok: v('ps_tt'), payments: ($('#ps_pay')?.value || '').trim(), videos: ($('#ps_vid')?.value || '').split('\n').map(l => l.split('|').map(x => x.trim())).filter(c => c[0] && c[2]).map(([lang, title, url]) => ({ lang, title, url })), visa: ($('#ps_visa')?.value || '').split('\n').map(l => l.split('|').map(x => x.trim())).filter(c => c[0]).map(([country, fee, currency, docs, requirements]) => ({ country, fee: num(fee), currency: currency || 'USD', docs: docs || '', requirements: requirements || '' })), currency: v('ps_cur') || 'USD' }, tiers: t, mkDest: readMkDest(document.querySelector('#profitCard') || document, 'tDst', 'tDM') }, { merge: true }); toast('Saved. Publishing prices…'); setTimeout(() => publishPortal(null), 800); } catch (e) { toast('Could not save: ' + (e.code || '')); }
  },
  publishPortal(_, btn) { publishPortal(btn); },
  async clearAllProfits(_, btn) { if (S.me?.role !== 'admin') return; const ts = JSON.parse(JSON.stringify(tiers())).map(t => ({ ...t, mkDest: {}, mk: {}, mkMode: {}, markup: 0 })); await setDoc(doc(db, 'settings', 'main'), { tiers: ts, mkDest: {} }, { merge: true }); S.settings.tiers = ts; S.settings.mkDest = {}; toast('All profits removed · publishing net prices'); publishPortal(btn); },
  async bkAck() { const b = UI.edit?.rec; if (!b?.id) return; const e = { at: new Date().toISOString(), by: S.me?.name || S.me?.email || '', company: b.opCompany }; const list = [...(b.ack || []), e]; try { await updateDoc(doc(db, 'bookings', b.id), { ack: list }); b.ack = list; toast('Receipt confirmed'); rerender(); } catch (x) { toast('Could not save: ' + (x.code || x.message)); } },
  mailSup(idx, el) {
    const b = UI.edit?.rec; if (!b) return; if (!b.id) { toast('Save the booking first'); return; }
    const d = mailDraft(b, el.dataset.k, idx); UI.mail = { ...d, k: el.dataset.k, idx, kind: 'new', base: { subject: String(d.subject || '').replace(/^(re:\s*)+/i, ''), text: d.text || '' } };
    loadGIS().catch(() => { });
    openModal('Email ' + (d.supName || 'supplier'), `<div style="display:grid;gap:10px"><div class="segm" id="mKindSeg">${[['new', 'New booking'], ['amend', 'Amendment'], ['cancel', 'Cancellation']].map(([v, l]) => `<button type="button" class="${v === 'new' ? 'on' : ''}" data-act="mailKind" data-id="${v}">${l}</button>`).join('')}</div><label>To<input id="mTo" type="email" value="${esc(d.to)}" placeholder="hotel reservations email"></label><label>Copy to<input id="mCc" value="${esc(d.cc)}"></label><label>Subject<input id="mSubj" value="${esc(d.subject)}"></label><label>Message<textarea id="mBody" style="min-height:280px">${esc(d.text)}</textarea></label>${el.dataset.k === 'hotels' ? `<label class="inl" style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="mAtt" checked style="width:auto"> Attach the hotel voucher as a PDF <span class="note">(${esc(hvName(b, idx))}.pdf, with ${esc(mailCo().name || '')} details)</span> <button type="button" class="btn s" data-act="hvPreview" data-id="${esc(idx)}">👁 View the PDF</button></label>` : ''}
      <div class="row"><span class="note">${cfg().mailServer ? `Sent by the system from ${esc(mailCo().emailFrom || '')}.` : mailVia() === 'gmail' ? `Sends from Gmail as ${esc(mailFrom())}. ${d.threadId ? 'Goes in the same email thread as before.' : ''}` : `Opens your email app with this email ready, sent from ${esc(mailFrom() || 'your mailbox')}. Press Send there.`}</span><span class="sp"></span><button class="btn p" data-act="mailSend">${cfg().mailServer || mailVia() === 'gmail' ? 'Send email' : 'Open in my email app'}</button></div></div>`);

    // a hotel line picks its own kind: cancelled → Cancellation, changed since its last email → Amendment, never emailed → New booking
    if (el.dataset.k === 'hotels') { const h = (b.hotels || [])[+idx] || {}; const ai = amendInfo(b, 'hotels', idx); const k = h.cancelled ? 'cancel' : ai.amend && ai.changes.length ? 'amend' : ''; if (k) MORE_A.mailKind(k); }
  },
  mailKind(v) { const m = UI.mail, b = UI.edit?.rec; if (!m || !b) return; m.kind = v; document.querySelectorAll('#mKindSeg button').forEach(x => x.classList.toggle('on', x.dataset.id === v));
    const ai = amendInfo(b, m.k, m.idx); const subj = $('#mSubj'), body = $('#mBody'), att = $('#mAtt');
    if (v === 'new') { subj.value = m.base.subject; body.value = m.base.text; if (att) att.checked = true; }
    if (v === 'amend') { subj.value = 'AMENDMENT – ' + m.base.subject; body.value = 'Dear Reservations team,\n\nPlease amend the booking below.' + (ai.changes.length ? '\n\nChanges:\n' + ai.changes.map(x => '• ' + x).join('\n') : '') + '\n\n' + m.base.text.replace(/^Dear[^\n]*\n+/, '').replace(/^Following up[^\n]*\n+/, ''); if (att) att.checked = true; }
    if (v === 'cancel') { subj.value = 'CANCELLATION – ' + m.base.subject; body.value = 'Dear Reservations team,\n\nPlease cancel the booking below and confirm the cancellation by return email.\n\n' + m.base.text.replace(/^Dear[^\n]*\n+/, '').replace(/^Following up[^\n]*\n+/, '').replace(/Please reply with the confirmation number\.?/i, 'Please reply with the cancellation number.'); if (att) att.checked = true; } },
  async hvPreview(idx, el) { const b = UI.edit?.rec; if (!b) return; el.disabled = true; el.textContent = 'Making the PDF…'; const w = window.open('', '_blank');
    try { const blob = await docPdf(buildDoc('hotelv', { ...b, hotels: [b.hotels[+idx]], _hOff: +idx, _vKind: UI.mail?.kind || '' })); const u = URL.createObjectURL(blob); if (w) w.location = u; else location.href = u; } catch (e) { if (w) w.close(); toast('Could not make the PDF: ' + (e.message || e)); }
    el.disabled = false; el.textContent = '👁 View the PDF'; },
  async mailSend(_, btn) {
    const m = UI.mail, b = UI.edit?.rec; if (!m || !b) return;
    if (UI.edit?.dirty || UI.edit?.unsaved) { try { await save('bookings', b, { silent: true }); UI.edit.dirty = false; UI.edit.unsaved = false; } catch (e) { } }
    const to = $('#mTo').value.trim(), cc = $('#mCc').value.trim(), subject = $('#mSubj').value.trim(), text = $('#mBody').value;
    if (!/.+@.+\..+/.test(to)) { toast('Add the supplier email'); return; }
    let pdf = null; if ($('#mAtt')?.checked) { btn.disabled = true; btn.textContent = 'Making the PDF…'; try { const blob = await docPdf(buildDoc('hotelv', { ...b, hotels: [b.hotels[+m.idx]], _hOff: +m.idx, _vKind: m.kind || '' })); pdf = new File([blob], hvName(b, m.idx) + '.pdf', { type: 'application/pdf' }); } catch (e) { btn.disabled = false; btn.textContent = mailVia() === 'gmail' ? 'Send email' : 'Open in my email app'; toast('Could not make the PDF: ' + (e.message || e)); return; } btn.disabled = false; }
    if (cfg().mailServer) { // sent by the system from the company's own mailbox – nothing opens
      btn.disabled = true; btn.textContent = 'Sending…';
      try { const atts = pdf ? [{ name: pdf.name, type: 'application/pdf', b64: await new Promise(res => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1]); fr.readAsDataURL(pdf); }) }] : [];
        const sg = mySig(mailCo().id); const html = `<div style="font:14px Arial,sans-serif;color:#1D2B38">${esc(text).replace(/\n/g, '<br>')}</div>${sg?.html || ''}<div style="margin-top:22px;border-top:1px solid #D0D5DD;padding-top:6px;font:10px Arial,sans-serif;letter-spacing:.1em;color:#9AA3AF">SYSTEM GENERATED EMAIL</div>`;
        await sysSend({ co: mailCo().id, to, cc, subject, html, text: text + (sg ? '\n' + sigText(mailCo().id) : '') + '\n\n-----\nSYSTEM GENERATED EMAIL', attachments: atts });
        const entry = { at: new Date().toISOString(), to, cc, subject, by: S.me?.name || S.me?.email || '', byUid: S.user.uid, supplier: m.key, supName: m.supName, sec: m.k, idx: +m.idx, ...amendInfo(b, m.k, m.idx), kind: m.kind || 'new', amend: m.kind === 'amend', cancel: m.kind === 'cancel', via: 'system', files: atts.map(a => a.name) };
        const list = [...((S.bookings.find(x => x.id === b.id) || {}).emails || []), entry];
        await updateDoc(doc(db, 'bookings', b.id), { emails: list }); b.emails = list; closeModal(); toast('Email sent to ' + to); rerender();
      } catch (e) { btn.disabled = false; btn.textContent = 'Send email'; toast('Not sent: ' + (e.message || e)); }
      return; }
    if (mailVia() === 'app' && pdf) { // mail app: share the PDF straight into Mail where the computer allows it, otherwise download it to drag in
      if (navigator.canShare?.({ files: [pdf] })) { try { await navigator.share({ files: [pdf], title: subject, text }); } catch (e) { } } else { const a = document.createElement('a'); a.href = URL.createObjectURL(pdf); a.download = pdf.name; document.body.appendChild(a); a.click(); a.remove(); toast('Voucher PDF downloaded – drag it into the email'); } }
    if (mailVia() === 'app') { // Tasjeel mailboxes: hand the ready email to the person's own mail app
      location.href = `mailto:${encodeURIComponent(to)}?cc=${encodeURIComponent(cc)}&subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text + (mySig(mailCo().id) ? '\n' + sigText(mailCo().id) : '') + '\n\n-----\nSYSTEM GENERATED EMAIL')}`;
      const entry = { at: new Date().toISOString(), to, cc, subject, by: S.me?.name || S.me?.email || '', byUid: S.user.uid, supplier: m.key, supName: m.supName, sec: m.k, idx: +m.idx, ...amendInfo(b, m.k, m.idx), kind: m.kind || 'new', amend: m.kind === 'amend', cancel: m.kind === 'cancel', via: 'mail app' };
      const list = [...((S.bookings.find(x => x.id === b.id) || {}).emails || []), entry];
      try { await updateDoc(doc(db, 'bookings', b.id), { emails: list }); b.emails = list; } catch (e) { }
      closeModal(); toast('Your email app is open. Press Send there.'); rerender(); return; }
    btn.disabled = true; btn.textContent = 'Sending…';
    try {
      const fa = mailFrom(); const sf = fa && fa.toLowerCase() !== (S.me?.email || '').toLowerCase() ? `${mailCo().name || S.me?.name || ''} <${fa}>` : ''; // Gmail "send mail as" address, e.g. reservation@leceylan.ae
      const atts = pdf ? [{ name: pdf.name, type: 'application/pdf', b64: await new Promise(res => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1]); fr.readAsDataURL(pdf); }) }] : [];
      const r = await gmailSend({ to, cc, subject, text, from: sf, atts, sig: mySig(mailCo().id) }, m.threadId);
      const entry = { at: new Date().toISOString(), to, cc, subject, by: S.me?.name || S.me?.email || '', byUid: S.user.uid, supplier: m.key, supName: m.supName, sec: m.k, idx: +m.idx, ...amendInfo(b, m.k, m.idx), kind: m.kind || 'new', amend: m.kind === 'amend', cancel: m.kind === 'cancel', threadId: r.threadId || '' };
      const list = [...((S.bookings.find(x => x.id === b.id) || {}).emails || []), entry];
      await updateDoc(doc(db, 'bookings', b.id), { emails: list }); b.emails = list;
      closeModal(); toast('Email sent to ' + to); rerender();
    } catch (e) { toast(e.message || 'Could not send'); btn.disabled = false; btn.textContent = 'Send email'; }
  },
  hsSearch() { const s = hs(); const v = id => $('#' + id)?.value ?? ''; const nd = v('hs_dest'); if (nd !== s.dest) s.city = ''; Object.assign(s, { dest: nd, city: nd !== s.dest ? '' : v('hs_city'), cin: v('hs_cin'), cout: v('hs_cout'), rooms: v('hs_rooms') || 1, name: v('hs_name'), stars: v('hs_stars'), max: v('hs_max'), sort: v('hs_sort') || 'price' }); if (s.cin && s.cout && s.cout <= s.cin) { toast('Check-out must be after check-in'); s.cout = ''; } rerender(); },
  hsOpen(id) { const s = hs(); s.open[id] = !s.open[id]; rerender(); },
  hsReq(id, el) {
    const h = (S.portal || []).find(d => d.id === id); if (!h) return; const s = hs(); const r = el.dataset.k !== undefined ? (h.rooms || [])[+el.dataset.k] : null; const n = nightsOf(s.cin, s.cout);
    const text = `Hello, please check availability:\n\nHotel: ${h.name}${h.city ? ', ' + h.city : ''} (${h.destination})${r ? `\nRoom: ${r.service}\nMeal: ${r.meal}\nRate: ${fmt(r.price, h.currency)} ${r.unit}` : ''}\nCheck-in: ${s.cin || '…'}\nCheck-out: ${s.cout || '…'}${n ? ` (${n} nights)` : ''}\nRooms: ${num(s.rooms) || 1}\nGuests: \nNationality: \n\nAgent: ${S.myAgent?.name || ''} · ${S.me?.name || ''}`;
    reqModal(`${h.name}${r ? ' · ' + r.service : ''}`, text, { arrival: s.cin, departure: s.cout, destination: h.destination });
  },
  tfApply() { const f = UI.tf, v = id => $('#' + id)?.value || ''; const dest = v('tf_dest'); Object.assign(f, { date: v('tf_date'), kind: v('tf_kind'), from: v('tf_from'), to: v('tf_to'), car: v('tf_car'), pax: v('tf_pax'), bags: v('tf_bags'), name: v('tf_name'), sort: v('tf_sort') || 'price' }); if (dest !== f.dest) Object.assign(f, { from: '', to: '', car: '' }); f.dest = dest; rerender(); },
  tfClear() { UI.tf = null; rerender(); },
  tourReq(id, el) { const d = (S.portal || []).find(x => x.id === id); const x = d?.items?.[+el.dataset.k]; if (!x) return; const f = UI.tf || {}; const t = tourTotal({ ...x, currency: d.currency }, f); reqModal(x.service, `Hello, please book:\n\n${x.kind || x.type || 'Tour'}: ${x.service}${x.vehicle ? ' (' + x.vehicle + ')' : ''} (${d.destination}${x.city ? ', ' + x.city : ''})\nDate: ${f.date || ''}\nGuests: ${num(f.pax) || 2}\nPrice: ${money(t.total, d.currency)} (${t.how})\n\nPick-up hotel / flight:\nGuest names:\n\nAgent: ${S.myAgent?.name || ''} · ${S.me?.name || ''}`, { destination: d.destination }); },
  async hsSend(_, el) {
    const q = UI.hsReq; if (!q) return; const text = $('#hsText').value;
    const url = el.dataset.k === 'portal' ? '' : el.dataset.k === 'wa' ? `https://wa.me/${waNo()}?text=${encodeURIComponent(text)}` : `mailto:${reqEmail()}?subject=${encodeURIComponent('Availability request · ' + q.title)}&body=${encodeURIComponent(text)}`;
    if (url) window.open(url, '_blank');
    closeModal();
    await save('requests', { agentId: S.me.agentId, byName: S.me.name || '', title: q.title, arrival: q.arrival || '', departure: q.departure || '', destination: q.destination || '', notes: text, status: 'New request', channel: el.dataset.k === 'wa' ? 'WhatsApp' : el.dataset.k === 'portal' ? 'Portal' : 'Email' }, { silent: true });
    toast('Request saved in My requests');
  },
  async seedCos(_, btn) {
    if (!confirmBtn(btn, 'Click again to set up the four companies')) return;
    const cos = (cfg().companies || []).map(c => ({ ...c }));
    const has = re => cos.find(c => re.test(c.name || ''));
    const base = has(/le ceylan/i);
    if (base && !/uae|sri|bali/i.test(base.name)) Object.assign(base, { name: 'Le Ceylan UAE', group: 'Le Ceylan', country: 'UAE', currency: base.currency || 'AED' });
    const add = (name, extra) => { if (!has(new RegExp(name.replace(/ /g, '.*'), 'i'))) cos.push({ id: 'co' + Math.random().toString(36).slice(2, 8), name, ...extra }); };
    add('Le Ceylan UAE', { group: 'Le Ceylan', country: 'UAE', currency: 'AED', short: 'LC', vat: 5 });
    add('Le Ceylan Sri Lanka', { group: 'Le Ceylan', country: 'Sri Lanka', currency: 'USD', short: 'LK' });
    add('Le Ceylan Bali', { group: 'Le Ceylan', country: 'Indonesia', currency: 'USD', short: 'BL' });
    const cur = has(/curative/i); if (cur) Object.assign(cur, { name: /vacation/i.test(cur.name) ? cur.name : 'Curative Vacations Sri Lanka', group: 'Curative', country: 'Sri Lanka' }); else add('Curative Vacations Sri Lanka', { group: 'Curative', country: 'Sri Lanka', currency: 'USD', short: 'CV' });
    try { await setDoc(doc(db, 'settings', 'main'), { companies: cos }, { merge: true }); toast('Companies set up. Fill in their details and save.'); } catch (e) { toast('Could not save: ' + (e.code || '')); }
  },
};

V.mysig = { title: 'My email signature', render() { if (!S.me) return ''; return `<div class="pagehead"><div><h1>My email signature</h1><p class="lead">Your name, photo, company logo, font and colour. It goes at the bottom of every email you send from the CRM.</p></div></div>${sigEditor(S.me)}<div class="row" style="margin-top:12px"><button class="btn p" data-act="sigSaveMe">Save</button></div>`; } };
Object.assign(SIG_A, { async sigSaveMe() { try { const v = sigsToSave(S.me); await updateDoc(doc(db, 'users', S.user.uid), v); S.me.sigs = v.sigs; toast('Signature saved'); } catch (e) { toast(e.code === 'permission-denied' ? 'Ask Jasem to publish the new database rules, then save again' : 'Could not save: ' + (e.code || e.message)); } } });
export { SIG_A };


/* profit table, one-off copies only:
   - "same for all": the profit you last typed in this row is copied once to every service of the row; afterwards each box is changed on its own
   - "Apply to…": this row's profits for the ticked services are copied once to the ticked countries */
document.addEventListener('input', e => { const el = e.target; if (el.matches?.('.mkpair input[type=number]')) { const tr = el.closest('tr'); if (tr) tr.dataset.last = el.dataset.c || ''; } });
document.addEventListener('change', e => { const el = e.target; if (el.matches?.('.mkpair select')) { const tr = el.closest('tr'); if (tr) tr.dataset.last = el.dataset.c || ''; } });
document.addEventListener('change', e => { const el = e.target; if (!el.matches?.('.mkallcb') || !el.checked) return; const tr = el.closest('tr');
  const ins = [...tr.querySelectorAll('.mkpair input[type=number]')]; const src = ins.find(i => i.dataset.c === tr.dataset.last && i.value !== '') || ins.find(i => i.value !== '');
  if (src) { const sel = src.closest('.mkpair').querySelector('select'); tr.querySelectorAll('.mkpair').forEach(p => { p.querySelector('input').value = src.value; if (sel) p.querySelector('select').value = sel.value; }); }
  setTimeout(() => { el.checked = false; }, 600); });
document.addEventListener('change', e => { const el = e.target; const box = el.closest?.('.mkcopy-box'); if (!box) return;
  if (el.matches('.mkcpall')) box.querySelectorAll('.mkcd').forEach(i => { i.checked = el.checked; });
  if (el.matches('.mkcsall')) box.querySelectorAll('.mkcs').forEach(i => { i.checked = el.checked; }); });
document.addEventListener('click', e => { const b = e.target.closest?.('.mkcopygo'); if (!b) return; e.preventDefault(); const box = b.closest('.mkcopy-box'), tr = b.closest('tr'), tb = b.closest('table');
  const to = [...box.querySelectorAll('.mkcd:checked')].map(i => i.value), cats = [...box.querySelectorAll('.mkcs:checked')].map(i => i.value); if (!to.length || !cats.length) return;
  cats.forEach(c => { const src = tr.querySelector(`input[type=number][data-c="${c}"]`), sel = tr.querySelector(`select[data-c="${c}"]`); to.forEach(d => { const i = tb.querySelector(`input[type=number][data-d="${d}"][data-c="${c}"]`), s2 = tb.querySelector(`select[data-d="${d}"][data-c="${c}"]`); if (i && src) i.value = src.value; if (s2 && sel) s2.value = sel.value; }); });
  b.closest('details').open = false; box.querySelectorAll('.mkcd, .mkcpall').forEach(i => { i.checked = false; }); });
