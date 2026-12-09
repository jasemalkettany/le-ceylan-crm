import { auth, db, doc, getDoc, setDoc, deleteDoc, collection, onSnapshot, query, where, runTransaction } from './fb.js';

export const $ = s => document.querySelector(s);
export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const num = v => { const n = parseFloat(v); return isFinite(n) ? n : 0; };
/* currency shown with its sign where there is one: the new dirham and riyal signs (font CurSym) and US$; other currencies by their code */
export const curLabel = c => ({ AED: '\u20C3', SAR: '\u20C1' })[c] || c || '';
export const CUR_FONT = `@font-face{font-family:CurSym;src:url(data:font/woff2;base64,d09GMgABAAAAAAQAAAsAAAAACCgAAAOzAAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAHFQGYACCcAqEUINdATYCJAMICwYABCAFhDoHMBvsBhEVnBHJfiTYthbWh07qSpGTnFR9CR7wN+0lBNbBxMiZWHeuWjlX+1Pr/53aQfJBMjHPE+tYfpfcHO02qFCFKlShBsDENfnr/AV+YSMYQlVj0Zp2o9EGOLG2bmvw0gTzgUxBPEekg/UvgwBs8lIaWb5i9fpEdW/TvyfJUaBYQBwuunfp1AaPKEfVhAs8CKy2TWUZMRsT5AN5GJjuP148J5+QIDENEFW7Y4X2HE97ijQwxocW09R4SvvxEuj6EjABA8i5MqWoX6+viRH6c2Jgl+kV6ZlYhYC0p0Ihl77uHx4IEBbgR9BISvo5MWzmqYZKABRdegF43GtaUDO0k2KY33U3NFiwBOyAXqt1wAd+v7uggDSTv5BDQx0IcFNlej6Sye80YPT8pLezJjjTsqw7lyRJMMu+Eus8aqjJcSyP49kWdIK7GAq2VGHamjWu6w9qsVAH9NbCumGSZam1M81dk8kVY/TS4oG1hacGgrJ3GwY2al1cr71bOLO9L3tqmzOFztxJ9G9xl6RK5vfZEeJuEuFM6zB6NAk9xdJgZGR9f8rFSZP6EhK2V/etTvD5Mq4+nTH1J9lGo2lBq944CrLNTsyYrE77pqNb1/tAwbgYGRWepPO1TOu93sztuzCvb2DgwHBTD0sYUCesrOjUKWla23u14MkTrfGPufH53cO5Q3752/1etzbtumPDM8okIi6bRwrv6NzpssyPqx/nWJaqlcWtNq46EUpEFSzgLRTVIDZ5rf3p18TWzh2rSmWd0aNeh1vtxvfd/bipbjs2ti7TTw3PX7fo/2aJKlOmhD+t81sxIR/zhKxbt9M8o6GSNvmiY03TPi/HzX8yr1nc8E/5Jjzzpo1tZE6d+/H5+uz/+A94gRAbXKxGGuO/8Hi0vL2yU6vokt88jvEe4M3fHOE+u50RPI9AL+B7WlEjQsinRuoMkV4jR6SEF/4hXgnYxAUhGGM427dQ4Dw3YxhOzDVCYRwNKCQVYCJZAQspgNnkoHRrh3gEYolQ4Qg0LwqTRDEXM9C8AYV8ABP5Ahbyw2wa/r/tkFms2ovIkSkSsmlH2FmjmEtUrj2RmISz0JR1ySUGYklEmUyA75AurM2ZAo3OQO9sJlo78NFJMuaS5+y7qqLiTsrRmdkkIkemICGbdoSdNZVLrM+AQU/kWZJwFmgoqdsBA9+2JUaZTJXxHUgX1jJoprVodAbox6S15Grid4Av90oyMvoS3sPrOyo2G22rLxlHUSwAGTYSKViDgXXIstkMAA==) format('woff2');unicode-range:U+20C3}
@font-face{font-family:CurSym;src:url(data:font/woff2;base64,d09GMk9UVE8AAAKEAAkAAAAABTwAAAI+AAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAADYIsBmAALAE2AiQDCAQGBYRbByAbmgTILgt4auWwq0mp1sGRujS1TBqMuZ3+cT4/jATP11h7fwUzqVJJ5pmbTjPJLCKWvVuiRNoN00/s74/5/qLDMqjOk0aRbUnjEY7KxiNcN0AMDnei1TVdq9kT+VtdUMGrLydGvrtgaPqeBcfkRYKVHo4G8urLpgaMwsj3aYMOOCJ5NvANdL7bep4/NAgrYhCDfMAxVrVcKLdGMIKIpI6Wx+naj0UfASRS/5FWSNah0oTKxrnIbEoB5tJLARYz93JICwesSEqhQm/40IQtJusZl8qXce7Qb5RtllAA4sCImOdoXbzjnye8/d5OS6v8OksKenP5fPK2+5Hw94oP/h6w/+4yjndBEFwJf3xJc0NCM/1ivVEkueiDqr7TjvD0CmJu0Y0Ec9LNjYvKjPwtLC7e93n3tHd3fn6bcDnn7OFo59idJOyDVL77TX8VPaekofU62gMPalOdALbqMPInUZCOAArBdAL8FWeflX+gKJGQ+LpXAQSNACkYKgCDQaDi5w56+wEBjBbo9fQLSWbPkxSGAW/d5YBeG7m0jqiAOFvXWE52NTROVMOAQpXcgKJCY4NgAYp40qFJZw+GVGpgSWYWcaTQx+P5eAJoIk2iyTSFptI0lqFRSeZYNGISAUU3ICRhoUgjD5oybmEoohOWPJYQRwFTPN7yBNBEmkSTaQpNpWk8wwozDZdVDDHKjElzu7/HyFOkT400nUcs2WuFaqWKKw+l7/03MEmeDl3KNGmgooM2Oit8Qm2q6BJrHywEAAA=) format('woff2');unicode-range:U+20C1}`;
/* selling price per person for each room type used (and per child), for quotes with hotel rooms */
export function occPrices(q, t, keys) { t = t || totals(q); const qc = q.currency || 'AED', p = Math.max(1, num(q.adults) + num(q.children)), hs = q.hotelsIncluded === false ? [] : (q.hotels || []); if (!hs.length) return [];
  const nonHotel = (t.net - (t.bySec?.hotels || 0)) / p;
  const per = (k, occ) => { let sum = 0; for (const h of hs) { const n = nightsBetween(h.checkIn, h.checkOut); const r = num(h.rooms?.[k]?.rate) || (k === 'TPL' && num(h.rooms?.DBL?.rate) && num(h.rooms?.EXB?.rate) ? num(h.rooms.DBL.rate) + num(h.rooms.EXB.rate) : 0); if (!r) return NaN; sum += r * n * rateTo(h.currency || qc, q) / occ; } return sum; };
  const m = num(q.markup ?? 15), sell = v => (q.markupMethod === 'pp' ? v + m : q.markupMethod === 'fixed' ? v + m / p : v * (1 + m / 100)) * (1 - num(q.discountPct) / 100);
  const used = keys || ['SGL', 'DBL', 'TPL'].filter(k => hs.some(h => num(h.rooms?.[k]?.n) > 0));
  const out = used.map(k => ({ k, v: sell(per(k, { SGL: 1, DBL: 2, TPL: 3 }[k]) + nonHotel) })).filter(x => !isNaN(x.v));
  if (!keys && num(q.children)) { const ck = hs.some(h => num(h.rooms?.CWB?.n)) ? 'CWB' : 'CNB'; const c = per(ck, 1); out.push({ k: 'CHD', v: sell((isNaN(c) ? 0 : c) + nonHotel) }); }
  return out.map(o => ({ ...o, v: finalPP(q, t, o.v) })); }
/* how the price shows on the quotation: automatic, or chosen by the team */
export const PRICE_SHOW = [['', 'Automatic (by the rooms booked)'], ['GRP', 'Total for the family / group (e.g. 2 adults and 2 children in 2 double rooms)'], ['PP', 'Per person'], ['DBL', 'Per person in a double room'], ['SGL', 'Per person in a single room'], ['DBL,SGL', 'Per person: double and single'], ['DBL,SGL,TPL', 'Per person: double, single and triple'], ['GRP,PP', 'Family / group total and per person'], ['GRP,DBL', 'Family / group total and per person in a double room'], ['GRP,DBL,SGL', 'Family / group total, double and single']];
export function shownPrices(q, t) { t = t || totals(q); return String(q.priceShow || '').split(',').filter(Boolean).flatMap(k => k === 'GRP' ? [{ k, v: t.sell }] : k === 'PP' ? [{ k, v: t.perPax }] : occPrices(q, t, [k])).filter(o => !isNaN(o.v) && o.v > 0); }
/* the same rounding / typed total applied to a price per person */
export function finalPP(q, t, v) { if (isNaN(v)) return v; if (num(q.manualTotal) > 0 && t?.base) return v * t.sell / t.base; if (rnd(q).r) return roundBy(q, v); return v; }
/* roundUp holds '10' (up), 'd10' (down) or 'n10' (nearest) */
const rnd = q => { const m = String(q.roundUp || '').match(/^([dn]?)(\d+)$/); return m ? { mode: m[1] || 'u', r: +m[2] } : { r: 0 }; };
export function roundBy(q, v) { const { mode, r } = rnd(q); if (!r) return v; const f = mode === 'd' ? Math.floor : mode === 'n' ? Math.round : Math.ceil; return f(v / r + (mode === 'u' ? -1e-9 : mode === 'd' ? 1e-9 : 0)) * r; }
export const fmt = (v, c) => { const n = num(v); const d = c ? curDec(c) : 2; return (c ? curLabel(c) + ' ' : '') + n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }); };
export const PAY_METHODS = (co, cur) => [...new Set(['Credit / debit card', 'Bank transfer', 'Wio Bank – AED', 'Wio Bank – USD', 'Wio Bank – EUR', 'Whish', 'Cash', 'Cheque', 'Payment link', ...String(co?.payAccounts || '').split('\n').map(s => s.trim()).filter(Boolean), ...(cur ? [cur] : [])])];
export const today = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
export const addDays = (d, n) => { if (!d) return ''; const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + num(n)); return t.toISOString().slice(0, 10); };
export const toast = m => { const t = $('#toast'); t.textContent = m; t.style.display = 'block'; clearTimeout(t._h); t._h = setTimeout(() => t.style.display = 'none', 2800); };
export const clone = o => JSON.parse(JSON.stringify(o ?? null));

export const LINE_TYPES = ['Hotel', 'Transfer', 'Tour', 'Activity', 'Guide', 'Meals', 'Entrance', 'Visa', 'Flight', 'Other'];
export const MEALS = ['RO', 'BB', 'HB', 'FB', 'AI'];
export const DEST = ['Sri Lanka', 'Maldives', 'Bali', 'Indonesia', 'Thailand', 'Malaysia', 'China', 'Seychelles', 'Singapore', 'UAE', 'Turkey', 'Lebanon', 'Philippines', 'Poland', 'Czech Republic', 'Austria', 'Hungary', 'Slovakia', 'Germany', 'Switzerland', 'Italy', 'France', 'United Kingdom', 'Georgia', 'Azerbaijan', 'Other'];
// the currencies we use most come first, then every current ISO 4217 currency
export const CURS_MAIN = ['AED', 'USD', 'EUR', 'IDR', 'LKR', 'MVR', 'THB', 'MYR', 'CNY', 'SAR', 'PHP', 'SCR', 'SGD', 'TRY', 'GBP', 'QAR', 'KWD', 'BHD', 'OMR', 'JOD', 'LBP', 'JPY', 'INR', 'EGP', 'AUD', 'CAD', 'CHF', 'VND', 'KRW'];
export const CURS = [...CURS_MAIN, ...['AFN', 'ALL', 'AMD', 'AOA', 'ARS', 'AWG', 'AZN', 'BAM', 'BBD', 'BDT', 'BIF', 'BMD', 'BND', 'BOB', 'BRL', 'BSD', 'BTN', 'BWP', 'BYN', 'BZD', 'CDF', 'CLP', 'COP', 'CRC', 'CUP', 'CVE', 'CZK', 'DJF', 'DKK', 'DOP', 'DZD', 'ERN', 'ETB', 'FJD', 'FKP', 'GEL', 'GHS', 'GIP', 'GMD', 'GNF', 'GTQ', 'GYD', 'HKD', 'HNL', 'HTG', 'HUF', 'ILS', 'IQD', 'IRR', 'ISK', 'JMD', 'KES', 'KGS', 'KHR', 'KMF', 'KPW', 'KYD', 'KZT', 'LAK', 'LRD', 'LSL', 'LYD', 'MAD', 'MDL', 'MGA', 'MKD', 'MMK', 'MNT', 'MOP', 'MRU', 'MUR', 'MWK', 'MXN', 'MZN', 'NAD', 'NGN', 'NIO', 'NOK', 'NPR', 'NZD', 'PAB', 'PEN', 'PGK', 'PKR', 'PLN', 'PYG', 'RON', 'RSD', 'RUB', 'RWF', 'SBD', 'SDG', 'SEK', 'SHP', 'SLE', 'SOS', 'SRD', 'SSP', 'STN', 'SYP', 'SZL', 'TJS', 'TMT', 'TND', 'TOP', 'TTD', 'TWD', 'TZS', 'UAH', 'UGX', 'UYU', 'UZS', 'VES', 'VUV', 'WST', 'XAD', 'XAF', 'XCD', 'XCG', 'XOF', 'XPF', 'YER', 'ZAR', 'ZMW', 'ZWG']];
// decimals per currency (JPY 0, KWD 3 ...), IDR and LKR shown without cents
const DEC = {}; export const curDec = c => { if (c === 'IDR' || c === 'LKR') return 0; if (DEC[c] === undefined) { try { DEC[c] = new Intl.NumberFormat('en', { style: 'currency', currency: c }).resolvedOptions().maximumFractionDigits; } catch (e) { DEC[c] = 2; } } return DEC[c]; };
// the currency suppliers charge in: hotels in local money in Indonesia, Thailand, China and Malaysia; Seychelles in euro;
// UAE in dirhams; Maldives and Sri Lanka hotels in US dollars; Sri Lanka local services (transport, guides, activities) in rupees
export const DEST_CUR = { Bali: 'IDR', Indonesia: 'IDR', Thailand: 'THB', China: 'CNY', Malaysia: 'MYR', Seychelles: 'EUR', UAE: 'AED', Maldives: 'USD', 'Sri Lanka': 'USD', Turkey: 'EUR', Philippines: 'PHP', Singapore: 'SGD', Poland: 'PLN', 'Czech Republic': 'CZK', Hungary: 'HUF', Austria: 'EUR', Slovakia: 'EUR', Germany: 'EUR', Italy: 'EUR', France: 'EUR', Switzerland: 'CHF', 'United Kingdom': 'GBP', Georgia: 'GEL', Azerbaijan: 'AZN' };
// suggested billing currency from the agent's country (Lebanon in US dollars)
const CTRY_CUR = { 'united arab emirates': 'AED', 'saudi arabia': 'SAR', qatar: 'QAR', kuwait: 'KWD', bahrain: 'BHD', oman: 'OMR', jordan: 'JOD', lebanon: 'USD', 'sri lanka': 'LKR', indonesia: 'IDR', china: 'CNY', japan: 'JPY', india: 'INR', 'united kingdom': 'GBP', malaysia: 'MYR', thailand: 'THB', singapore: 'SGD', egypt: 'EGP', iraq: 'USD', turkey: 'TRY', 'turkiye': 'TRY', philippines: 'PHP', maldives: 'USD', 'united states': 'USD', switzerland: 'CHF', australia: 'AUD', canada: 'CAD' };
const EURO = /^(germany|france|italy|spain|portugal|netherlands|belgium|austria|ireland|greece|finland|cyprus|malta|luxembourg|slovakia|slovenia|estonia|latvia|lithuania|croatia)$/i;
export const countryCur = c => { const k = String(c || '').trim().toLowerCase(); return CTRY_CUR[k] || (EURO.test(k) ? 'EUR' : 'USD'); };
export const destCur = (dest, type) => dest === 'Sri Lanka' && type && type !== 'Hotel' ? 'LKR' : DEST_CUR[dest] || 'USD';
export const STAFF_ROLES = ['admin', 'manager', 'salesmgr', 'salesexec', 'operations', 'accountant', 'dataentry', 'staff'];
export const ROLES = [['admin', 'Admin'], ['manager', 'Manager'], ['salesmgr', 'Sales Manager'], ['salesexec', 'Sales Executive'], ['operations', 'Operations'], ['accountant', 'Accountant'], ['dataentry', 'Data Entry']];
export const roleName = r => (ROLES.find(x => x[0] === r) || [r, r === 'staff' ? 'Staff' : r])[1];
export const APPROVAL_COLS = ['rates', 'offers', 'itineraries', 'dayplans', 'suppliers'];

export const S = {
  user: null, me: null, settings: null, loaded: {}, contracts: [], ctpl: {},
  agents: [], suppliers: [], rates: [], dayplans: [], employees: [], leaves: [], hrRecs: [], hrReqs: [], attendance: [], tasks: [], itineraries: [], offers: [], inquiries: [], quotes: [], bookings: [], requests: [], users: [],
  myAgent: null,
};
export const UI = { edit: null, tab: {}, filter: {} };

export const cfg = () => S.settings || { companies: [], fx: { AED: 1, USD: 3.6725 }, markup: 15 };
/* every email that goes out from reservation@leceylan.ae (Le Ceylan companies) is copied to the team */
export const TEAM_CC = ['riny@leceylan.me', 'reshelle@leceylan.ae', 'jasem@leceylan.ae', 'emile@leceylan.ae', 'saif@leceylan.ae'];
export const withTeamCc = (cc, to) => { const list = (cfg().teamCc ? String(cfg().teamCc).split(/[,;\s]+/) : TEAM_CC).filter(Boolean); const have = String(cc || '').split(/[,;]\s*/).map(x => x.trim()).filter(Boolean); const skip = new Set([...have, ...String(to || '').split(/[,;]\s*/)].map(x => x.trim().toLowerCase())); return [...have, ...list.filter(x => !skip.has(x.toLowerCase()))].join(', '); };
globalThis.__teamCc = (coId, cc, to) => cc; const __teamCcOld = (coId, cc, to) => { const c = (cfg().companies || []).find(x => x.id === coId) || {}; const from = c.emailFrom || ''; const lc = /reservation@leceylan\.(ae|me)/i.test(from) || (!/curative/i.test((c.group || '') + ' ' + (c.name || '')) && !from); return lc ? withTeamCc(cc, to) : cc; };
export const isStaff = () => STAFF_ROLES.includes(S.me?.role) && S.me?.active !== false;
export const isAdmin = () => ['admin', 'manager'].includes(S.me?.role) && S.me?.active !== false;
export const coById = id => cfg().companies.find(c => c.id === id) || { name: '', currency: 'AED' };
// Curative only sells Sri Lanka and the Maldives; Le Ceylan sells everything
export const CV_DEST = ['Sri Lanka', 'Maldives'];
export const isCurative = id => /curative/i.test(coById(id).name || '');
export const destsOk = (coId, ds) => !isCurative(coId) || (ds || []).every(d => CV_DEST.includes(d));
export const agentName = id => (S.agents.find(a => a.id === id) || (S.myAgent?.id === id ? S.myAgent : {}) || {}).name || '';
export const bkAgent = b => agentName(b.agent) || (b.direct ? (b.clientName ? b.clientName + ' (direct)' : 'Direct client') : '') || b.agentLabel || '';
export const supName = (id, l) => (S.suppliers.find(a => a.id === id) || {}).name || l?.supplierName || '';
export const userName = id => { const u = S.users.find(x => x.id === id); return u?.name || u?.email || ''; };
export const curCo = () => { let v = ''; try { v = localStorage.getItem('lc_co') || ''; } catch (e) { } const al = S.me?.companies || []; if (al.length && !al.includes(v)) return al.length === 1 ? al[0] : ''; return v; };
/* Agent-side records (agents, sign-ups, visa and portal requests) belong to Le Ceylan LLC; Indonesia also to PT Le Ceylan Bali; Sri Lanka also to Le Ceylan Sri Lanka and Curative. */
const agentSide = r => !r.company && !!(r.agentId || r.agency || /^AG-/.test(r.code || '') || r.fileCount !== undefined);
export const coFor = r => { const cos = cfg().companies || []; const id = f => (cos.find(f) || {}).id; const grp = c => (c.group || '') + ' ' + (c.name || '');
  const llc = id(c => /uae|emirates/i.test(c.country || '') && !/curative/i.test(grp(c))) || id(c => /llc/i.test(c.name || '')); const out = [llc];
  const t = r.agency ? '' : [r.country && r.fileCount !== undefined ? r.country : '', r.destination, r.dest, r.title, r.routeText, r.rec?.dest].filter(Boolean).join(' ');
  if (/indonesia|bali|lombok|komodo|java/i.test(t)) out.push(id(c => /indonesia/i.test(c.country || '')));
  if (/sri ?lanka|colombo|kandy|galle|ella|sigiriya|bentota/i.test(t)) out.push(id(c => /sri lanka/i.test(c.country || '') && !/curative/i.test(grp(c))), id(c => /curative/i.test(grp(c))));
  return out.filter(Boolean); };
export const inCo = r => { if (agentSide(r)) { const cs = coFor(r); if (curCo()) return cs.includes(curCo()); const al = S.me?.companies; return !al?.length || cs.some(c => al.includes(c)); }
  if (curCo()) return !r.company || r.company === curCo() || r.opCompany === curCo(); const al = S.me?.companies; return !al?.length || !r.company || al.includes(r.company); };
export const fx = (amt, from, to) => { const r = cfg().fx || {}; if (from === to) return num(amt); const a = num(r[from]), b = num(r[to]); if (!a || !b) return NaN; return num(amt) * a / b; };
globalThis.__cs = v => typeof v === 'string' ? v : v && v.seconds !== undefined ? new Date(v.seconds * 1000).toISOString() : v && typeof v.toDate === 'function' ? v.toDate().toISOString() : v ? String(v) : '';
export const byNew = (a, b) => __cs(b.createdAt).localeCompare(__cs(a.createdAt));
export const search = () => ($('#q')?.value || '').trim().toLowerCase();
export const qMatch = r => { const q = search(); if (!q) return true; return JSON.stringify(r).toLowerCase().includes(q) || agentName(r.agent).toLowerCase().includes(q); };

export function tagFor(s) {
  const ok = ['Confirmed', 'Accepted', 'Booked', 'Completed', 'Paid', 'Published', 'Active', 'Done'];
  const bad = ['Lost', 'Rejected', 'Cancelled', 'Overdue', 'Suspended', 'Declined'];
  const acc = ['Cancellation requested', 'Sent', 'Quoted', 'In progress', 'Under process', 'Part paid', 'Working', 'New request', 'Pending', 'Awaiting approval'];
  const gr = ['Draft', 'Expired', 'Unpaid'];
  const c = s === 'On tour' ? 'hot' : ok.includes(s) ? 'ok' : bad.includes(s) ? 'bad' : acc.includes(s) ? 'acc' : gr.includes(s) ? 'gr' : '';
  return `<span class="tag ${c}">${esc(s || 'New')}</span>`;
}

/* money — a costing has four sections, each line in its own currency */
export const ROOM_TYPES = [['SGL', 'Single', 1], ['DBL', 'Double', 2], ['TPL', 'Triple', 3], ['QUAD', 'Quad', 4], ['EXB', 'Extra bed', 1], ['CWB', 'Child w/ bed', 1], ['CNB', 'Child no bed', 1], ['GUIDE', 'Guide room', 0]];
export const nightsBetween = (a, b) => (a && b) ? Math.max(0, Math.round((new Date(b + 'T00:00:00Z') - new Date(a + 'T00:00:00Z')) / 864e5)) : 0;
/* hotel supplements (gala dinners, Perahera, extra bed…): price × how many, worked out from the rooms, guests and nights */
export const SUPP_PER = [['pp', 'Per person'], ['ppn', 'Per person per night'], ['room', 'Per room'], ['rn', 'Per room per night'], ['once', 'Once']];
export function suppQty(x, h) { if (num(x.qty) > 0) return num(x.qty); const n = nightsBetween(h.checkIn, h.checkOut) || 1; const rooms = ROOM_TYPES.filter(([k]) => !['EXB', 'CWB', 'CNB', 'GUIDE'].includes(k)).reduce((s, [k]) => s + num(h.rooms?.[k]?.n), 0) || 1; const pax = Math.max(1, hotelPax(h));
  return { pp: pax, ppn: pax * n, room: rooms, rn: rooms * n, once: 1 }[x.per || 'pp'] || 1; }
export const suppNet = h => (h.supps || []).reduce((s, x) => s + num(x.price) * suppQty(x, h), 0);
/* other room types booked in the same hotel (e.g. 1 Deluxe double + 1 Suite double), each with its own rate */
export const OCC_N = { SGL: 1, DBL: 2, TPL: 3, QUAD: 4 };
export const moreNet = h => { const n = nightsBetween(h.checkIn, h.checkOut); return (h.more || []).reduce((s, m) => s + num(m.n) * num(m.rate) * n, 0); };
export const moreText = (h, mode) => (h.more || []).filter(m => num(m.n) && m.cat).map(m => `${num(m.n)} × ${m.cat}${mode === 'short' ? ' ' + (m.occ || 'DBL') : ` (${({ SGL: 'single', DBL: 'double', TPL: 'triple', QUAD: 'quad' })[m.occ || 'DBL']})`}`).join(', ');
export function hotelNet(h) { if (h?.cancelled) return 0; const n = nightsBetween(h.checkIn, h.checkOut); return ROOM_TYPES.reduce((s, [k]) => s + num(h.rooms?.[k]?.n) * num(h.rooms?.[k]?.rate) * n, 0) + moreNet(h) + suppNet(h); }
export function hotelPax(h) { return ROOM_TYPES.reduce((s, [k, , occ]) => s + num(h.rooms?.[k]?.n) * occ, 0) + (h.more || []).reduce((s, m) => s + num(m.n) * (OCC_N[m.occ || 'DBL'] || 2), 0); }
export function transportNet(t) { if (t.method === 'fixed') return num(t.qty || 1) * num(t.price); if (t.method === 'package') return num(t.pax) * num(t.price); return num(t.km) * num(t.perKm) + num(t.days) * num(t.perDay) + num(t.extras); }
/* entrance fees: adults at the adult price; children at their own price, or half the adult price when none is given */
export const activityNet = a => (a.per === 'group' ? num(a.price) : num(a.pax) * num(a.price) + num(a.kids) * (a.childPrice !== undefined && a.childPrice !== '' && a.childPrice !== null ? num(a.childPrice) : num(a.price) * 0.5)) * Math.max(1, num(a.qty || 1));
export const isSaarc = nat => /india|pakistan|bangladesh|nepal|bhutan|maldiv|afghan|sri lanka|saarc/i.test(nat || '');
export const miscNet = m => num(m.qty || 1) * num(m.price);
export function rateTo(cur, q) { const sc = q.currency || 'AED'; if (!cur || cur === sc) return 1; const own = num(q.fx?.[cur]); if (own) return own; const r = cfg().fx || {}; const a = num(r[cur]), b = num(r[sc]); return a && b ? a / b : NaN; }
export const SECTIONS = [['hotels', 'Hotels', hotelNet], ['transport', 'Transport & tours', transportNet], ['activities', 'Activities & entrance fees', activityNet], ['misc', 'Miscellaneous', miscNet]];
export function totals(q) {
  if (q.sellTotal != null) { const pax = Math.max(1, num(q.adults) + num(q.children)); return { net: 0, sell: num(q.sellTotal), profit: 0, perPax: num(q.sellTotal) / pax, bySec: {}, bad: false }; }
  let net = 0, bad = false; const bySec = {};
  for (const [k, , fn] of SECTIONS) {
    let s = 0; const off = (k === 'hotels' && q.hotelsIncluded === false) || (k === 'transport' && q.transportIncluded === false);
    if (!off) for (const it of q[k] || []) { const v = fn(it) * rateTo(it.currency || q.currency, q); if (isNaN(v)) bad = true; else s += v; }
    bySec[k] = s; net += s;
  }
  const pax = Math.max(1, num(q.adults) + num(q.children));
  const m = num(q.markup ?? 15);
  const profit = q.markupMethod === 'fixed' ? m : q.markupMethod === 'pp' ? m * pax : net * m / 100;
  const discount = (net + profit) * num(q.discountPct) / 100;
  const base = net + profit - discount; let sell = base;
  // a total typed by hand wins; otherwise the price per person can be rounded up
  if (num(q.manualTotal) > 0) sell = num(q.manualTotal); else if (rnd(q).r) sell = roundBy(q, base / pax) * pax;
  return { net, profit: profit + (sell - base), discount, base, adj: sell - base, sell, perPax: sell / pax, margin: sell ? (sell - net) / sell * 100 : 0, cost: net, bySec, bad };
}
// every costing line as one flat list, with its share of the selling price
export function flatLines(q) {
  if (q.flat) return q.flat;
  const t = totals(q); const ratio = t.net ? t.sell / t.net : 1; const out = [];
  const push = (sec, idx, it, type, date, desc, netLocal) => { const net = netLocal * rateTo(it.currency || q.currency, q); out.push({ sec, idx, type, date: date || '', desc, supplier: it.supplierId || '', supplierName: it.supplierName || it.name || '', meal: it.meal || '', conf: it.conf || '', paid: Array.isArray(it.pays) ? it.pays.reduce((a, p) => a + num(p.amount), 0) : num(it.paid), currency: it.currency || q.currency, netLocal, net, sell: isNaN(net) ? 0 : net * ratio }); };
  if (q.hotelsIncluded !== false) (q.hotels || []).forEach((h, i) => { const n = nightsBetween(h.checkIn, h.checkOut); const rooms = [ROOM_TYPES.filter(([k]) => num(h.rooms?.[k]?.n)).map(([k]) => num(h.rooms[k].n) + ' ' + k).join(', '), moreText(h, 'short')].filter(Boolean).join(' + '); push('hotels', i, h, 'Hotel', h.checkIn, `${h.cancelled ? 'CANCELLED · ' : ''}${h.name || 'Hotel'}${h.category ? ' · ' + h.category : ''} · ${rooms || 'rooms'} · ${n} night${n === 1 ? '' : 's'}${h.meal ? ' · ' + h.meal : ''}${(h.supps || []).filter(x => x.name && num(x.price)).length ? ' · incl. ' + h.supps.filter(x => x.name && num(x.price)).map(x => x.name).join(', ') : ''}`, hotelNet(h)); });
  if (q.transportIncluded !== false) (q.transport || []).forEach((t, i) => push('transport', i, t, t.method === 'package' ? 'Package' : 'Transport', t.date, t.desc || t.vehicle || 'Transport', transportNet(t)));
  (q.activities || []).forEach((a, i) => push('activities', i, a, 'Activity', a.date, a.name || 'Activity', activityNet(a)));
  (q.misc || []).forEach((m, i) => push('misc', i, m, 'Other', m.date, m.desc || 'Service', miscNet(m)));
  return out;
}
export const lineCalc = (l) => ({ cost: l.net, sell: l.sell, costLocal: l.netLocal });
export const received = b => (b.payments || []).reduce((s, p) => s + num(p.amount), 0);

/* photos: compressed in the browser and kept in the database (works on the free plan) */
const photoCache = {};
/* logos keep their see-through background (PNG); only very large ones fall back to a JPEG on white */
export async function compressLogo(file) { const bmp = await createImageBitmap(file);
  for (const max of [500, 360, 260]) { const k = Math.min(1, max / Math.max(bmp.width, bmp.height)); const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); const u = c.toDataURL('image/png'); if (u.length < 300000) return u; }
  return compressPhoto(file, 320); }
export async function compressPhoto(file, max = 1400) {
  const bmp = await createImageBitmap(file); const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
  let q = .78, url = c.toDataURL('image/jpeg', q); while (url.length > 850000 && q > .35) { q -= .1; url = c.toDataURL('image/jpeg', q); }
  return url;
}
export async function uploadPhotos(files) {
  const ids = [];
  for (const f of files) { if (!/^image\//.test(f.type)) continue; const data = await compressPhoto(f); const ref = doc(collection(db, 'photos')); await setDoc(ref, { data, name: f.name, createdAt: new Date().toISOString(), createdBy: S.user?.uid || '' }); photoCache[ref.id] = data; ids.push(ref.id); }
  return ids;
}
// a photo is either an uploaded id or a web address (from Excel)
export const faceOf = u => u?.photo || (u?.id && (S.employees || []).find(e => e.userId === u.id)?.photo) || '';
export const faceTag = (u, cls = 'av') => { const ph = faceOf(u), ini = String(u?.name || u?.email || '?').split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase(); return ph ? `<i class="${cls} hasimg">${photoTag(ph)}</i>` : `<i class="${cls}">${esc(ini)}</i>`; };
export const facePick = (uid, empId, label = 'Photo') => `<label class="btn s facebtn" title="Upload a photo">${label}<input type="file" accept="image/*" class="facePick" data-uid="${esc(uid || '')}" data-emp="${esc(empId || '')}" hidden></label>`;
export const photoTag = (p, style = '') => !p ? '' : /^https:\/\//.test(p) ? `<img src="${esc(p)}" alt="" style="${style}" loading="lazy">` : `<img data-photo="${esc(p)}" alt="" style="${style}">`;
export async function hydratePhotos(root = document) {
  for (const img of root.querySelectorAll('img[data-photo]')) {
    const id = img.dataset.photo; if (img.src && img.dataset.done) continue;
    if (!photoCache[id]) { try { const s = await getDoc(doc(db, 'photos', id)); photoCache[id] = s.exists() ? s.data().data : ''; } catch (e) { photoCache[id] = ''; } }
    if (photoCache[id]) { img.src = photoCache[id]; img.dataset.done = '1'; }
  }
}

/* day-by-day programme shared by itineraries and quotations */
export const programText = (rec) => (rec.program || []).map((d, i) => `Day ${i + 1} – ${d.title || ''}${d.description ? '\n' + d.description : ''}${d.overnight ? '\nOvernight: ' + d.overnight : ''}${d.meals ? '\nMeals: ' + d.meals : ''}`).join('\n\n');
export const dayDate = (rec, i) => rec.arrival ? addDays(rec.arrival, i) : '';
export const prettyDate = d => d ? new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '';

/* data */
const unsubs = [];
export function stopAll() { while (unsubs.length) try { unsubs.pop()(); } catch (e) { } }
function sub(name, q, onData) {
  unsubs.push(onSnapshot(q, s => { const all = s.docs.map(d => ({ id: d.id, ...d.data() }));
    // HR keeps company files and documents in the employees collection, and service requests in leaves, marked by kind
    if (name === 'employees') { S.hrRecs = all.filter(x => x.kind); S[name] = all.filter(x => !x.kind); } else if (name === 'leaves') { S.hrReqs = all.filter(x => x.kind === 'request'); S[name] = all.filter(x => x.kind !== 'request'); } else S[name] = all;
    S.loaded[name] = true; onData(); },
    e => { console.error(name, e); S.loaded[name] = true; onData(); }));
}
// exchange rates refresh once a day, the first time the admin or a manager opens the CRM that day.
// Stored as the value of 1 unit in AED. Rates the team locked by hand are kept.
let fxBusy = false;
export async function dailyFx(force) {
  const st = S.settings; if (!st || fxBusy || !isAdmin()) return; const day = today();
  if (!force && st.fxDate === day) return; fxBusy = true;
  try { const r = await fetch('https://open.er-api.com/v6/latest/AED'); const j = await r.json(); if (j.result !== 'success') throw new Error('rates not available');
    const lock = st.fxLock || {}; const fx = { ...(st.fx || {}), AED: 1 };
    const recent = d => d && (Date.now() - new Date(d + 'T12:00:00')) / 864e5 <= 7; const keepF = Object.fromEntries(Object.entries(st.fxFardan || {}).filter(([, d]) => recent(d)));
    for (const c of CURS) if (c !== 'AED' && j.rates?.[c] && !lock[c] && !keepF[c]) fx[c] = +(1 / j.rates[c]).toPrecision(6);
    // Al Fardan Exchange bank-transfer rates (from their emails, foreign units per 1 AED) win when they are 7 days old or less
    const fard = { ...keepF }; try { const f = await (await fetch('/fx-fardan.json?' + day, { cache: 'no-store' })).json();
      for (const [c, x] of Object.entries(f.rates || {})) if (CURS.includes(c) && !lock[c] && num(x.rate) && (Date.now() - new Date(x.date + 'T12:00:00')) / 864e5 <= 7) { fx[c] = +(1 / num(x.rate)).toPrecision(6); fard[c] = x.date; } } catch (e) { }
    await setDoc(doc(db, 'settings', 'main'), { fx, fxDate: day, fxAt: new Date().toISOString(), fxSource: j.time_last_update_utc || '', fxFardan: fard }, { merge: true });
    if (force) toast('Exchange rates updated');
  } catch (e) { if (force) toast('Could not update the rates: ' + (e.message || e)); } fxBusy = false;
}
export function startData(onData) {
  stopAll();
  unsubs.push(onSnapshot(doc(db, 'settings', 'main'), s => { S.settings = s.exists() ? s.data() : null; S.loaded.settings = true; onData(); dailyFx(); coNames(); }, e => { S.loaded.settings = true; onData(); }));
  if (isStaff()) {
    const own = S.me.role === 'salesexec';
    for (const c of ['agents', 'suppliers', 'rates', 'itineraries', 'offers', 'dayplans', 'inquiries', 'quotes', 'bookings', 'requests', 'users', 'tasks', 'agentQuotes', 'visaRequests', 'registrations', 'contacts', 'campaigns', 'accounts', 'passengers']) sub(c, own && ['quotes', 'bookings'].includes(c) ? query(collection(db, c), where('createdBy', '==', S.user.uid)) : collection(db, c), onData);
    UI.canHR = S.me.role === 'admin' || (S.me.sections || []).includes('hr');
    { const boss = ['admin', 'manager'].includes(S.me.role); const secs = S.me.sections || ({ staff: ['sales'], salesexec: ['sales'], salesmgr: ['sales', 'rates'], operations: ['operations', 'rates'], accountant: ['finance'], dataentry: ['rates'] }[S.me.role] || ['sales']); const ct = boss ? null : [...(secs.includes('sales') ? ['Agent', 'Client'] : []), ...(secs.includes('rates') || secs.includes('operations') ? ['Hotel', 'Supplier', 'Driver'] : []), ...(secs.includes('hr') ? ['Employee'] : [])];
      if (boss) sub('contracts', collection(db, 'contracts'), onData); else if (ct.length) sub('contracts', query(collection(db, 'contracts'), where('type', 'in', ct)), onData); else S.contracts = [];
      unsubs.push(onSnapshot(doc(db, 'settings', 'contracts'), s => { S.ctpl = s.exists() ? (s.data().tpl || {}) : {}; onData(); }, () => { })); }
    for (const c of ['employees', 'leaves', 'attendance']) sub(c, UI.canHR ? collection(db, c) : query(collection(db, c), where('userId', '==', S.user.uid)), onData);
  } else if (S.me?.role === 'agent' && S.me.agentId) {
    const aid = S.me.agentId;
    unsubs.push(onSnapshot(doc(db, 'agents', aid), s => { S.myAgent = s.exists() ? { id: s.id, ...s.data() } : (S.me?._preview ? S.myAgent : null); onData(); }, () => { }));
    sub('offers', query(collection(db, 'offers'), where('published', '==', true)), onData);
    sub('itineraries', query(collection(db, 'itineraries'), where('published', '==', true)), onData);
    sub('bookings', query(collection(db, 'portalBookings'), where('agent', '==', aid)), onData);
    sub('requests', query(collection(db, 'requests'), where('agentId', '==', aid)), onData);
    sub('portal', query(collection(db, 'portalHotels'), where('tier', '==', S.me.tier || 'A')), onData);
    sub('agentQuotes', query(collection(db, 'agentQuotes'), where('agentId', '==', aid)), onData);
    sub('visaRequests', query(collection(db, 'visaRequests'), where('agentId', '==', aid)), onData);
  }
}

export const nextAgentCode = () => 'AG-' + (Math.max(2300, ...(S.agents || []).map(a => +(String(a.code || '').match(/^AGT?-0*(\d+)$/i) || [])[1] || 0).filter(n => n < 100000)) + 1);
/* who did what: name of the person logged in, kept on quotations, bookings, invoices and agents */
const AUDIT_COLS = ['quotes', 'bookings', 'invoices', 'agents', 'payments', 'bills'];
function audit(col, id, data, now) {
  const who = S.me?.name || S.user?.email || 'Someone', uid = S.user?.uid || ''; const prev = id ? (S[col] || []).find(x => x.id === id) : null;
  const log = Array.isArray(data.log) ? data.log.slice(-79) : [];
  const add = act => { const l = log[log.length - 1]; if (l && l.act === act && l.uid === uid && act === 'Edited' && Date.parse(now) - Date.parse(l.at) < 30 * 60000) { l.at = now; return; } log.push({ at: now, uid, who, act }); };
  if (!id) { add('Created'); data.createdByName = who; }
  else if (prev && (prev.status || '') !== (data.status || '')) { add('Status: ' + (data.status || 'Draft')); const st = String(data.status || '');
    if (/confirm/i.test(st)) { data.confirmedBy = uid; data.confirmedByName = who; data.confirmedAt = now; }
    if (/cancel/i.test(st)) { data.cancelledBy = uid; data.cancelledByName = who; data.cancelledAt = now; } }
  else add('Edited');
  if (!data.createdByName && data.createdBy) data.createdByName = (S.users || []).find(u => u.id === data.createdBy)?.name || '';
  data.updatedBy = uid; data.updatedByName = who; data.log = log;
}
export const auditLine = r => { const p = [['Created by', r.createdByName || (S.users || []).find(u => u.id === r.createdBy)?.name, r.createdAt], ['Confirmed by', r.confirmedByName, r.confirmedAt], ['Cancelled by', r.cancelledByName, r.cancelledAt], ['Last change by', r.updatedByName, r.updatedAt]].filter(x => x[1]);
  return p.length ? `<div class="auditline">${p.map(([k, n, t]) => `<span>${k} <b>${esc(n)}</b>${t ? ' · ' + esc(String(t).slice(0, 16).replace('T', ' ')) : ''}</span>`).join('')}${(r.log || []).length ? `<details class="auditlog"><summary>History (${r.log.length})</summary>${r.log.slice().reverse().map(l => `<div class="kvrow"><span>${esc(String(l.at || '').slice(0, 16).replace('T', ' '))} · <b>${esc(l.who || '')}</b></span><span>${esc(l.act || '')}</span></div>`).join('')}</details>` : ''}</div>` : ''; };
export async function save(col, rec, { silent } = {}) {
  if (col === 'agents' && !rec.id && (rec._autoCode || !String(rec.code || '').trim())) rec.code = nextAgentCode();
  if (col === 'agents') delete rec._autoCode;
  const { id, ...data } = rec;
  const now = new Date().toISOString();
  if (S.me?.role === 'dataentry' && APPROVAL_COLS.includes(col)) { data.approved = false; data.published = false; }
  { const L = k => (globalThis.__lvl ? globalThis.__lvl(k) : 2); const need = { agents: 'sales', rates: 'rates', suppliers: 'rates' }[col]; if (!id && need && S.me?.role !== 'admin' && L(need) < 2) { data.review = true; data.reviewBy = S.me?.name || S.user?.email || ''; } }
  data.updatedAt = now; if (!data.createdAt) data.createdAt = now; if (!data.createdBy) data.createdBy = S.user?.uid || '';
  if (AUDIT_COLS.includes(col)) audit(col, id, data, now);
  const ref = id ? doc(db, col, id) : doc(collection(db, col));
  try { await setDoc(ref, clone(data)); if (!silent) toast('Saved'); if (UI.edit && UI.edit.rec === rec) { UI.edit.dirty = false; UI.edit.unsaved = false; if (!rec.id) { rec.id = ref.id; rec.createdAt = data.createdAt; } } return ref.id; }
  catch (e) { console.error(e); toast('Could not save: ' + (e.code || e.message)); return null; }
}
// Agents never read the real booking (it holds your costs and markups).
// They read this copy, which carries selling prices only.
/* online payment: PayPal.me with the amount, the company's Ziina / Wio links, or a link pasted on the booking */
/* people's names: title, first, middle (optional) and last name; the full name is kept in lead / clientName for everything else */
export const TITLES = ['Mr.', 'Mrs.', 'Ms.', 'Miss', 'Dr.', 'Master'];
const NAME_FULL = { lead: 'lead', client: 'clientName' };
export function splitName(full) { const w = String(full || '').trim().split(/\s+/).filter(Boolean); let t = ''; const w0 = (w[0] || '').replace('.', '').toLowerCase(); const hit = w.length ? TITLES.find(x => x.replace('.', '').toLowerCase() === w0) : null; if (hit) { t = hit; w.shift(); }
  return { Title: t, First: w.length ? w[0] : '', Middle: w.length > 2 ? w.slice(1, -1).join(' ') : '', Last: w.length > 1 ? w[w.length - 1] : '' }; }
export function nameSync(r, path) { const m = /^(lead|client)(Title|First|Middle|Last)$/.exec(path || ''); if (!m) return false; const k = m[1], d = splitName(r[NAME_FULL[k]]);
  ['Title', 'First', 'Middle', 'Last'].forEach(x => { if (r[k + x] === undefined) r[k + x] = d[x]; }); r[NAME_FULL[k]] = ['Title', 'First', 'Middle', 'Last'].map(x => String(r[k + x] || '').trim()).filter(Boolean).join(' '); return true; }
export function personFields(r, k, label) { const d = splitName(r[NAME_FULL[k]]); const v = x => r[k + x] !== undefined ? r[k + x] : d[x];
  return `<div class="namegrp"><span class="nlab">${esc(label)} <span class="note">(optional)</span></span><div class="namerow"><select data-path="${k}Title" aria-label="Title"><option value="">Title</option>${TITLES.map(t => `<option ${t === v('Title') ? 'selected' : ''}>${t}</option>`).join('')}</select><input data-path="${k}First" placeholder="First name" value="${esc(v('First'))}" aria-label="First name"><input data-path="${k}Middle" placeholder="Middle (optional)" value="${esc(v('Middle'))}" aria-label="Middle name"><input data-path="${k}Last" placeholder="Last name" value="${esc(v('Last'))}" aria-label="Last name"></div></div>`; }
export function payLinks(co, b, amount, cur) { co = co || {}; const out = []; const amt = Math.max(0, Math.round(num(amount) * 100) / 100);
  if (b?.payLink) out.push({ label: b.payLinkLabel || 'Pay online', url: b.payLink });
  if (co.paypalMe) { const u = String(co.paypalMe).replace(/^https?:\/\/(www\.)?paypal\.me\//i, '').replace(/\/.*$/, ''); if (u) out.push({ label: 'PayPal', url: `https://paypal.me/${encodeURIComponent(u)}${amt ? '/' + amt + (cur || '') : ''}` }); }
  if (co.ziinaLink) out.push({ label: 'Ziina (card, Apple Pay, Google Pay)', url: co.ziinaLink });
  if (co.wioLink) out.push({ label: 'Wio payment link', url: co.wioLink });
  if (co.otherLink) out.push({ label: co.otherLinkName || 'Pay online', url: co.otherLink });
  return out.filter(x => /^https?:\/\//i.test(x.url)); }
/* the four companies carry their legal names (renamed once, by the first admin who opens the CRM) */
let coNamesDone = false;
export async function coNames() { if (coNamesDone || !S.settings || S.settings.coNamesV2 || !['admin', 'manager'].includes(S.me?.role)) return; coNamesDone = true;
  const cos = JSON.parse(JSON.stringify(S.settings.companies || [])); const set = (c, name, country, group) => { c.name = name; c.legalName = name; if (!c.country) c.country = country; if (group && !c.group) c.group = group; };
  cos.forEach(c => { const n = String(c.name || ''); if (/curative/i.test(n)) set(c, 'Curative Wellness & Vacations (PVT) LTD', 'Sri Lanka', 'Curative'); else if (/bali|indonesia/i.test(n)) set(c, 'PT LECEYLAN DESTINATION BALI', 'Indonesia'); else if (/sri lanka/i.test(n)) set(c, 'Le Ceylan Destinations (PVT) LTD', 'Sri Lanka'); else if (/uae|llc|emirates/i.test(n)) set(c, 'Le Ceylan LLC', 'UAE'); });
  try { await setDoc(doc(db, 'settings', 'main'), { companies: cos, coNamesV2: true }, { merge: true }); } catch (e) { coNamesDone = false; } }
export async function savePortalCopy(b) {
  if (!b.id) return;
  const qc = b.currency || 'AED';
  const t = totals(b);
  const copy = { sellTotal: +t.sell.toFixed(2), flat: flatLines(b).filter(l => !(l.sec === 'hotels' && b.hotels?.[l.idx]?.cancelled)).map(l => ({ type: l.type, date: l.date, desc: l.desc, meal: l.meal, conf: l.conf, supplierName: supName(l.supplier, l), sell: +(l.sell || 0).toFixed(2) })), agent: b.agent, company: b.company, no: b.no, invoiceNo: b.invoiceNo || '', invRev: num(b.invRev) || 0, invoiceDate: b.invoiceDate || '', dueDate: b.dueDate || '', status: b.status || '', currency: qc,
    lead: b.lead || '', adults: b.adults || 0, children: b.children || 0, nationality: b.nationality || '', arrival: b.arrival || '', departure: b.departure || '', agentRef: b.agentRef || '',
    flightIn: b.flightIn || '', flightOut: b.flightOut || '', rooming: b.rooming || '', itinerary: b.itinerary || '', inclusions: b.inclusions || '', exclusions: b.exclusions || '', discount: b.discount || 0,
    payments: (b.payments || []).map(p => ({ date: p.date || '', amount: num(p.amount) })), payLinks: payLinks((cfg().companies || []).find(c => c.id === b.company), b, t.sell - (b.payments || []).reduce((s, p) => s + num(p.amount), 0), qc),
    program: (b.program || []).map(d => ({ title: d.title || '', description: d.description || '', overnight: d.overnight || '', meals: d.meals || '', photos: (d.photos || []).slice(0, 3) })), hotelNames: (b.hotelsIncluded === false ? [] : (b.hotels || []).filter(h => !h.cancelled).sort((x, y) => String(x.checkIn || '').localeCompare(String(y.checkIn || '')))).map(h => ({ name: h.name || '', category: h.category || (h.catSel && h.catSel !== '_other' ? h.catSel : ''), view: h.view || '', checkIn: h.checkIn || '', checkOut: h.checkOut || '', meal: h.meal || '' })), destinations: b.destinations || [], terms: b.terms || '', createdAt: b.createdAt || '', cancel: b.cancel ? { outcome: b.cancel.outcome || '', amount: num(b.cancel.amount) } : null,
    updatedAt: new Date().toISOString() };
  try { await setDoc(doc(db, 'portalBookings', b.id), copy); } catch (e) { console.error('portal copy', e); }
}
export async function remove(col, id) { try { await deleteDoc(doc(db, col, id)); toast('Deleted'); return true; } catch (e) { toast('Could not delete: ' + (e.code || '')); return false; } }

// tour numbers run per company: the prefix comes from the company (Tour number prefix, {YY} = year), 6 digits,
// and the agent invoice carries the same number as the tour, as in QuickBooks (LCD/26/002622)
export const DEFAULT_PREFIX = n => /curative/i.test(n) ? 'CV{YY}-' : /bali|indonesia/i.test(n) ? 'LCB/{YY}/' : /sri lanka|destinations \(pvt\)|\(pvt\) ltd/i.test(n) ? 'LCSL/{YY}/' : 'LCD/{YY}/';
export async function tourNo(coId) { const c = coById(coId); const pre = (c.short && /[/\-]$/.test(c.short) ? c.short : DEFAULT_PREFIX(c.name || '')).replace('{YY}', today().slice(2, 4));
  const n = await nextNo('tour_' + (coId || 'x'), '', 0); return pre + String(num(n)).padStart(6, '0'); }
// the local company that runs the tour on the ground: Sri Lanka by Le Ceylan Sri Lanka (Curative for Curative agents), Bali and Indonesia by Le Ceylan Bali
export function opCompanyFor(b) { const cos = cfg().companies || []; const d = (b.destinations || []).join(' ');
  const find = re => (cos.find(c => re.test(c.name || '')) || {}).id || '';
  if (/sri lanka/i.test(d)) { const ag = (S.agents || []).find(a => a.id === b.agent); return (ag && /curative/i.test(coById(ag.company).name || '')) || /curative/i.test(coById(b.company).name || '') ? find(/curative/i) : find(/le ceylan (sri lanka|destinations)/i); }
  if (/bali|indonesia/i.test(d)) return find(/bali/i);
  return ''; }
// what the local company charges Le Ceylan LLC: the agent invoice less USD 10 (for now)
export const IC_PROFIT_USD = 10;
// the local company invoices Le Ceylan LLC its net cost plus USD 10 handling, which is its profit
export function icAmount(b) { const t = totals(b); const r = rateTo('USD', b); const fee = IC_PROFIT_USD * (isNaN(r) ? 1 : r); return Math.round(((t.net || t.sell - fee) + fee) * 100) / 100; }
export async function nextNo(key, prefix, base = 0) {
  const ref = doc(db, 'settings', 'counters');
  try {
    const n = await runTransaction(db, async tx => { const s = await tx.get(ref); const cur = num(s.exists() ? s.data()[key] : 0) + 1; tx.set(ref, { [key]: cur }, { merge: true }); return cur; });
    return prefix + String(n + base).padStart(4, '0');
  } catch (e) { console.error(e); return prefix + Date.now().toString().slice(-6); }
}

/* small render helpers */
export const sel = (name, opts, val, extra = '') => `<select data-f="${name}" ${extra}>${opts.map(o => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}" ${String(v) === String(val ?? '') ? 'selected' : ''}>${esc(l)}</option>`; }).join('')}</select>`;
export const inp = (name, val, type = 'text', extra = '') => `<input data-f="${name}" type="${type}" value="${esc(val ?? '')}" ${extra}>`;
export const area = (name, val, extra = '') => `<textarea data-f="${name}" ${extra}>${esc(val)}</textarea>`;
export const field = (l, h) => `<label>${esc(l)}${h}</label>`;
export const coOpts = () => cfg().companies.map(c => [c.id, c.name]);
export const agentOpts = (blank = '— choose agent —') => [['', blank], ...S.agents.filter(inCo).sort((a, b) => (a.name || '').localeCompare(b.name || '')).map(a => [a.id, a.name + (a.code ? ' · ' + a.code : '')])];
export const supOpts = () => [['', '—'], ...S.suppliers.slice().sort((a, b) => (a.name || '').localeCompare(b.name || '')).map(a => [a.id, a.name + (a.destination ? ' · ' + a.destination : '')])];
export function table(head, rows, empty) {
  if (!rows.length) return `<div class="empty">${empty}</div>`;
  const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  // dates read as "4 Nov 2026" and stay on one line
  const body = rows.join('').replace(/>(\d{4})-(\d{2})-(\d{2})</g, (m, y, mo, d) => `>${+d} ${M[+mo - 1]} ${y}<`);
  return `<div class="scroll"><table class="stack"><thead><tr>${head.map(h => `<th class="${h.endsWith(' ') ? 'num' : ''}">${esc(h.trim())}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>`;
}
// label cells for the stacked mobile table
new MutationObserver(() => { for (const c of document.querySelectorAll('table.stack td:not([data-l])')) { let i = 0, p = c; while ((p = p.previousElementSibling)) i += p.colSpan; c.dataset.l = c.closest('table').rows[0].cells[i]?.textContent || ''; } }).observe(document, { childList: true, subtree: true });

export function download(name, text, type = 'text/csv') {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
export const csv = rows => rows.map(r => r.map(v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(',')).join('\r\n');

export function openModal(title, bodyHtml, actionsHtml = '') {
  $('#mbar').innerHTML = `<b>${esc(title)}</b>${actionsHtml}<button class="btn s" data-act="closeModal">Close</button>`;
  $('#mbody').innerHTML = bodyHtml; $('#modal').classList.add('open'); $('#modal').setAttribute('aria-hidden', 'false');
}
export function closeModal() { $('#modal').classList.remove('open'); $('#modal').setAttribute('aria-hidden', 'true'); }

export function confirmBtn(btn, label = 'Click again to confirm') { if (btn.dataset.sure === '1') return true; btn.dataset.sure = '1'; btn.dataset.old = btn.textContent; btn.textContent = label; setTimeout(() => { if (btn.isConnected) { btn.dataset.sure = ''; btn.textContent = btn.dataset.old; } }, 4000); return false; }

// decorative route art (horizon with a travel arc)
export const routeArt = (w = 520, h = 220) => `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMaxYMax slice" aria-hidden="true"><defs><linearGradient id="sea" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#3C79A9" stop-opacity=".55"/><stop offset="1" stop-color="#13233A" stop-opacity="0"/></linearGradient></defs><circle cx="${w * .78}" cy="${h * .62}" r="${h * .28}" fill="#E2A03F" opacity=".9"/><rect x="0" y="${h * .66}" width="${w}" height="${h * .34}" fill="url(#sea)"/><path d="M${w * .08} ${h * .7} Q ${w * .45} ${h * .02} ${w * .9} ${h * .5}" stroke="#73B3DE" stroke-width="2.5" fill="none" stroke-dasharray="2 9" stroke-linecap="round"/><circle cx="${w * .08}" cy="${h * .7}" r="5" fill="#73B3DE"/><circle cx="${w * .9}" cy="${h * .5}" r="5" fill="#fff"/>${[0, 1, 2].map(i => `<path d="M${w * (.12 + i * .1)} ${h * .86 + i * 4} q 18 -8 36 0" stroke="#fff" stroke-opacity=".25" stroke-width="2" fill="none"/>`).join('')}</svg>`;
export const destArt = (d) => { const pal = { 'Sri Lanka': ['#2F7D62', '#E2A03F'], 'Maldives': ['#3C79A9', '#73B3DE'], 'Bali': ['#2F7D62', '#C9A86A'], 'Indonesia': ['#2F7D62', '#C9A86A'], 'Thailand': ['#9A6413', '#E2A03F'], 'Malaysia': ['#13233A', '#3C79A9'], 'UAE': ['#9A6413', '#E9C89B'], 'Turkey': ['#C2553D', '#E2A03F'], 'Lebanon': ['#2B3B52', '#73B3DE'], 'Philippines': ['#3C79A9', '#E2A03F'] }[d] || ['#13233A', '#3C79A9']; return `<svg viewBox="0 0 300 120" preserveAspectRatio="xMidYMid slice" width="100%" height="100%" aria-hidden="true"><rect width="300" height="120" fill="${pal[0]}"/><circle cx="230" cy="48" r="26" fill="${pal[1]}"/><path d="M0 92 Q 75 70 150 90 T 300 84 V120 H0Z" fill="#000" opacity=".18"/><path d="M0 104 Q 80 88 160 104 T 300 100 V120 H0Z" fill="#000" opacity=".22"/></svg>`; };
