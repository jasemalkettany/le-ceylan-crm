import { QCHAT_A, staffBar, markRead, visaWatch } from './qchat.js';
import { payWatch, PAY_A } from './paywatch.js';
import { setPwPage, setPwToken, pwMail, forgotMail } from './setpw.js';
import { auth, db, doc, getDoc, setDoc, writeBatch, collection, onAuthStateChanged, signInWithEmailAndPassword, signOut, sendPasswordResetEmail, createLogin, sysSend } from './fb.js';
import { IB_A, inboxNew } from './inbox.js';
import { PKG_A, pkgFrom } from './pkgprice.js';
import { uploadPhotos, hydratePhotos, programText, faceTag } from './core.js';
import { S, UI, $, esc, num, fmt, today, addDays, toast, clone, cfg, coById, agentName, supName, isStaff, isAdmin, curCo, totals, flatLines, save, remove, nextNo, savePortalCopy, startData, stopAll,
  openModal, closeModal, confirmBtn, download, csv, LINE_TYPES, DEST, CURS, tagFor, destsOk, destCur, dailyFx, tourNo, opCompanyFor, icAmount, countryCur, payLinks, received, nameSync, coNames, nextAgentCode } from './core.js';
import { V, EDIT, ratePicker, calcText, crumbs, DEFAULT_TERMS, DEFAULT_INC, DEFAULT_EXC } from './staff.js';
import { RATE_COLS, RATE_PAGES, accessFields, ROLE_PRESETS, SHEET_COLS, dayPicker } from './admin.js';
import { P } from './portal.js';
import { festPop } from './festpop.js';
import { amendBookingFromQuote, MORE_A, setRender, syncTiers, pendingCount, portalFooter } from './more.js';
import { AGENT_A, loadProfile, agentUnread, agentCur, agentMain, VIEW_CURS } from './agentx.js';
import { RH_A } from './rh.js';
import './idbuild.js';
import { VISA_A } from './visa.js';
import { BOOKS_A } from './books.js';
import { TEAMS_A, applyPerms } from './teams.js';
import { WL_A, wlStart, wlSignOut, drawBar } from './worklog.js';
import { alog, alogPage, AA_ACTS } from './agentlog.js';
import { geoInit } from './where.js';
import { CO_A } from './company.js';
import { AGT_A, agentCan, isAgencyAdmin } from './agentteam.js';
import { securityGate, finishEmailLink, savePassword } from './security.js';
import { CT_A, blankContract, ctAllowed } from './contracts.js';
import { readLogin, isConnError, offlineView } from './session.js';
import { startIdle, stopIdle, initPickers, badPhones, cleanLogo, noIdleFor } from './ux.js';
import { STUDIO_A, publicView, importContacts, publicHome } from './studio.js';
import { WA_A, waStart, waStop } from './wa.js';
const HOST = location.hostname; const ON_CRM = /^crm\./.test(HOST); const ON_OWN = /leceylan\.ae$/.test(HOST); const ON_AGENTS = /^agents\./.test(HOST);
// agents.leceylan.ae is the agent portal, crm.leceylan.ae is strictly for our team, www.leceylan.ae is the public site.
// Switch AGENTS_LIVE on once agents.leceylan.ae points to the agent portal (DNS).
const AGENTS_LIVE = true;
const CRM_LIVE = true; // switch on once crm.leceylan.ae is served
const CRM_URL = 'https://crm.leceylan.ae/', AGENT_URL = AGENTS_LIVE ? 'https://agents.leceylan.ae/' : 'https://www.leceylan.ae/';
window.LC_AGENT_URL = AGENT_URL; window.LC_AGENT_LOGIN_HERE = !AGENTS_LIVE || ON_AGENTS || (ON_OWN && !ON_CRM);
// On www.leceylan.ae the agent signs in on the front page; a hidden frame on agents.leceylan.ae (bridge.html)
// signs them in there, then we open the agent portal already logged in.
const VIA_BRIDGE = AGENTS_LIVE && ON_OWN && !ON_AGENTS && !ON_CRM;
function bridgeLogin(email, password) {
  return new Promise((ok, bad) => {
    const origin = new URL(AGENT_URL).origin; const fr = document.createElement('iframe');
    fr.style.display = 'none'; fr.src = AGENT_URL + 'bridge.html?v=1'; let sent = false;
    const done = (fn, v) => { window.removeEventListener('message', on); clearTimeout(t); fr.remove(); fn(v); };
    const on = e => { if (e.origin !== origin || !e.data) return;
      if (e.data.type === 'lc-bridge-ready' && !sent) { sent = true; fr.contentWindow.postMessage({ type: 'lc-login', email, password }, origin); }
      if (e.data.type === 'lc-login-result') e.data.ok ? done(ok, e.data.role || '') : done(bad, { code: e.data.code }); };
    const t = setTimeout(() => done(bad, { code: 'timeout' }), 25000);
    window.addEventListener('message', on); document.body.appendChild(fr);
  });
}
const WWW = 'https://www.leceylan.ae/';
async function publicOrLogin(msg) {
  // signed out on the agent portal: agents log in on the front page
  // agents sign in on agents.leceylan.ae itself (a sign-in inside a frame on www is not kept by browsers any more)
  if (ON_CRM) { loginView(msg); return; } if (msg) { loginView(msg); return; } root.innerHTML = '<div class="boot">Loading…</div>'; try { root.innerHTML = await publicHome(); const qp = new URLSearchParams(location.search), lm = qp.get('lm'), em = qp.get('em'); if (lm) { const e = document.getElementById('loginErr'); if (e) e.textContent = lm; document.getElementById('s-login')?.scrollIntoView(); history.replaceState(null, '', location.pathname); }
    if (em) { const i = document.querySelector('#loginForm [name=email]'); if (i) i.value = em; document.getElementById('s-login')?.scrollIntoView(); setTimeout(() => document.querySelector('#loginForm [name=password]')?.focus(), 300); history.replaceState(null, '', location.pathname); }
    else if (location.hash === '#s-login') setTimeout(() => document.getElementById('s-login')?.scrollIntoView(), 200);
    if (VIA_BRIDGE) document.querySelectorAll('a[href="#s-login"]').forEach(x => { x.href = AGENT_URL + '#s-login'; }); } catch (e) { loginView(); } }
const DEMO_AGENT = { id: '_demo', name: 'Demo agency (sample)', country: 'United Arab Emirates', currency: 'AED', tier: 'A', creditLimit: 50000, wallet: 5000 };
Object.assign(MORE_A, HA_A, PAY_A, QCHAT_A, HR_A, RUP_A, AGENT_A, STUDIO_A, RH_A, CT_A, VISA_A, BOOKS_A, COST_A, RS_A, TEAMS_A, CO_A, AGT_A, {
  previewAgent() { if (S.me?.role !== 'admin') return; const list = [...S.agents.filter(a => a.type !== 'Direct customer'), DEMO_AGENT];
    openModal('View the agent portal', `<p class="note">See the portal exactly as one of your agents sees it: their offers and prices in their currency, with the profit set on their page.</p><label>Agent<select id="pvAgent">${list.map(a => `<option value="${esc(a.id)}">${esc(a.name)}${a.country ? ' · ' + esc(a.country) : ''}${a.currency ? ' · ' + esc(a.currency) : ''}</option>`).join('')}</select></label><div class="row" style="margin-top:12px"><button class="btn p" data-act="startPreview">Open portal</button></div>`); },
  startPreview() { if (S.me?.role !== 'admin') return; const aid = $('#pvAgent').value; const a = aid === DEMO_AGENT.id ? DEMO_AGENT : S.agents.find(x => x.id === aid); if (!a) return; closeModal(); stopChat(); S.realMe = S.me; S.me = { ...S.me, role: 'agent', agentId: aid, tier: a.tier || 'A', _preview: true }; S.myAgent = { ...a }; uiSwitch(); shell(); startData(onData); location.hash = '#/home'; route(); },
  exitPreview() { if (!S.realMe) return; S.me = S.realMe; S.realMe = null; S.myAgent = null; uiSwitch(); shell(); startData(onData); startChat(onChat); location.hash = '#/dashboard'; route(); },
});
import { ROLES, roleName } from './core.js';
import { withTeamCc } from './core.js';
import { buildDoc, statement, showDoc, printDoc, pdfDoc, pdfSave, pdfShow, docLang, arEdit, arBack, arSave, receiptDoc, creditNoteDoc, salarySlip } from './docs.js';
import { myEmployee, leaveDays, HR_A } from './hr.js';
import { RUP_A } from './rateupload.js';
import { startChat, stopChat, chatView, openThread, closeThread, send, newChannel, newDM, unreadCount, chatState, drawMessages, uploadFile, downloadFile, CHAT_A, mentionPick, mentionPut } from './chat.js';
import { taskForm, myOpenTasks } from './tasks.js';
import './geo.js';
import { RS_A } from './ratesheet.js';
import { PEOPLE_A } from './people.js';
import { FU_A } from './followups.js';
import { ML_A } from './maillog.js';
import { BV_A } from './bkview.js';
import { AGENTBK_A } from './agentbk.js';
import { QM_A } from './quotemail.js';
import { brandedMail } from './mailtpl.js';
import { welcomeMail, resetMail, brandShell } from "./agentmail.js";
/* first-login link: the new login's one-time password travels only inside the welcome email; the page makes them choose their own */
const firstLink = (base, email, pw) => base + '?first=' + btoa(unescape(encodeURIComponent(JSON.stringify({ e: email.toLowerCase(), k: pw })))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const llcCo = () => ((cfg().companies || []).find(c => /uae|emirates/i.test(c.country || '') && !/curative/i.test((c.group || '') + c.name)) || {}).id || '';
export async function sendWelcome({ email, name, pw, isAgent, agentId, copyTo = S.me?.email || '' }) {
  const agency = isAgent ? (S.agents.find(a => a.id === agentId)?.name || '') : '';
  // first choice: the server's own link (valid 24 hours, used once); the older one-time link if the server is not answering
  try { await pwMail(email, isAgent ? 'welcome' : 'reset', { name, agency, strict: true }); return; } catch (e) { if (e.status && e.status < 500 && e.status !== 504) throw e; }
  const link = firstLink(isAgent ? AGENT_URL : CRM_URL, email, pw);
  const m = isAgent ? welcomeMail({ name, agency, link, login: email }) : resetMail({ name, link, login: email });
  await sysSend({ co: llcCo(), to: email, subject: m.subject, html: m.html, text: 'Welcome to Le Ceylan Destinations. Set your password here: ' + link });
  if (copyTo) { const c = isAgent ? welcomeMail({ name, agency, link: AGENT_URL, login: email }) : resetMail({ name, link: CRM_URL, login: email });
    await sysSend({ co: llcCo(), to: copyTo, subject: 'Copy: ' + m.subject + (agency ? ' – ' + agency : ''), html: c.html.replace(/(<body[^>]*>)/, '$1<div style="background:#FFF7E0;padding:10px 16px;font-family:Arial;font-size:13px;color:#7A5B00">Copy for Le Ceylan – sent to ' + esc(email) + '. The button in this copy only opens the portal.</div>'), text: 'Copy of the welcome email sent to ' + email }).catch(() => { }); }
}
globalThis.__sendWelcome = sendWelcome;
globalThis.__sysMail = (p) => sysSend({ co: llcCo(), ...p });
globalThis.__brandShell = brandShell;
import { HRPT_A } from './hotelreport.js';
import { SIG_A, sigEditor, sigText as sigText0, sigsToSave, mySig as mySig0, signsAsTeam, teamSig } from './sig.js';
const mySig = co => signsAsTeam() ? null : mySig0(co);
const sigText = co => signsAsTeam() ? teamSig(co) : sigText0(co);
import { HA_A, setAmendHost, bookingHotelHook, beforeBookingSave, syncTwinHotels } from './hotelamend.js';
import { COST_A, costHook, pickAgentFromText, newCostingDefaults, syncCost, syncHotels, daysFromRoute, learnRates } from './costing.js';

const root = $('#root');
const ICON = {
  dashboard: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z', quotes: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h5', bookings: 'M4 6h16v14H4zM8 3v6M16 3v6M4 11h16', agents: 'M8 11a4 4 0 100-8 4 4 0 000 8zM2 21c0-4 3-6 6-6s6 2 6 6M17 11a3 3 0 100-6M22 21c0-3-2-5-4-5.5',
  requests: 'M4 4h16v12H7l-3 3z', rateUpload: 'M12 16V4M6 10l6-6 6 6M4 20h16', hrCompany: 'M4 21V5l8-3 8 3v16M9 21v-5h6v5M8 9h2M14 9h2M8 13h2M14 13h2', hrDocs: 'M6 2h9l5 5v15H6zM14 2v6h6M9 13h8M9 17h6', hrRequests: 'M4 5h16v11H8l-4 4zM9 9h6M9 12h4', rateSheet: 'M3 4h18v16H3zM3 10h18M3 15h18M9 4v16M15 4v16', hotelRates: 'M3 21V8l9-5 9 5v13M9 21v-6h6v6', transportRates: 'M5 17h14M6 17V9l2-4h8l2 4v8M7 21v-2M17 21v-2', suppliers: 'M3 7h18v13H3zM8 7V4h8v3', activityRates: 'M12 3l2.5 6H21l-5 4 2 7-6-4-6 4 2-7-5-4h6.5z', guideRates: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 4-6 8-6s8 2 8 6',
  finance: 'M3 7.5A2.5 2.5 0 015.5 5H18v3M3 7.5V18a2 2 0 002 2h14a1 1 0 001-1v-3M3 7.5A2.5 2.5 0 005.5 10H20v3M20 13h-4a1.5 1.5 0 000 3h4z', itineraries: 'M5 19c3-10 11-4 14-14', offers: 'M3 12l9-9 9 9-9 9z', users: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 4-6 8-6s8 2 8 6', settings: 'M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1M15 4v4M9 10v4M17 16v4',
  home: 'M3 12l9-8 9 8M5 10v10h14V10', contracts: 'M7 3h8l4 4v14H7zM15 3v4h4M10 12h6M10 16h6M10 8h2', account: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 4-6 8-6s8 2 8 6',
};
const ico = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${ICON[k] || ICON.dashboard}"/></svg>`;
// modules across the top; each has its own side menu (RezLive-style layout, VoyEngine features)
const MODS_STAFF = [
  { k: 'dashboard', label: 'Dashboard', icon: 'dashboard', items: [['dashboard', 'Dashboard'], ['requests', 'Portal requests']] },
  { k: 'sales', label: 'Sales', icon: 'quotes', items: [['agents', 'Travel Agents & Customers'], ['requests', 'Portal requests'], ['aquotes', 'Agent quotations'], ['visareq', 'Visa requests'], ['enquiries', 'Website enquiries'], ['maillog', 'Sent emails'], ['registrations', 'Agent sign-ups'], ['agentActivity', 'Agent activity']] },
  { k: 'operations', label: 'Operations', icon: 'bookings', items: [['quotes', 'Quotations'], ['quote/new', 'New quotation'], ['bookings', 'Bookings'], ['pastbookings', 'Past bookings'], ['arrivals', 'Arrivals & departures'], ['passengers', 'Passengers'], ['drivers', 'Chauffeurs']] },
  { k: 'rates', label: 'Rates & supply', icon: 'hotelRates', items: [['rateSheet', 'Rate sheet'], ['rateUpload', 'Upload rates'], ['slkit', 'Package builder: areas & route order'], ['hotelRates', 'Hotels & Rates'], ['hotelReport', 'Hotels report'], ['transportRates', 'Transport & Tours'], ['sldist', 'Sri Lanka distances'], ['activityRates', 'Activities'], ['guideRates', 'Guides'], ['hotels', 'Hotels'], ['suppliers', 'Suppliers'], ['dayplans', 'Day plans'], ['itineraries', 'Itineraries'], ['offers', 'Portal Offers'], ['approvals', 'Waiting approval']] },
  { k: 'finance', label: 'Finance', icon: 'finance', items: [['finance/sales', 'Sales'], ['finance/recv', 'Invoices'], ['finance/remind', 'Payment reminders'], ['pastbookings', 'Past bookings'], ['finance/customers', 'Customers'], ['finance/pay', 'Bills & expenses'], ['finance/aging', 'Reports'], ['books/home', 'Books (accounting)'], ['finance/qb', 'QuickBooks']] },
  { k: 'hr', label: 'HR', icon: 'users', items: [['myfile', 'My file'], ['employees', 'Employees'], ['leave', 'Leave'], ['attendance', 'Attendance'], ['hrCompany', 'Company'], ['hrDocs', 'Company documents'], ['hrRequests', 'Service requests'], ['expiries', 'Expiry alerts']] },
  { k: 'chat', label: 'Chat & tasks', icon: 'requests', items: [['inbox', 'Inbox'], ['wa', 'WhatsApp'], ['chat', 'Team chat'], ['tasks', 'Tasks'], ['mysig', 'My email signature']] },
  { k: 'contracts', label: 'Contracts', icon: 'contracts', items: [['contracts', 'All contracts'], ['ctemplates', 'Contract templates']] },
  { k: 'admin', label: 'Admin', icon: 'settings', items: [['users', 'Team & Users'], ['rashid', 'Rashid (AI)'], ['teams', 'Teams & permissions'], ['worklog', 'Work log'], ['company', 'Company details'], ['approvals', 'Approvals'], ['settings', 'Settings'], ['portalset', 'Agent portal'], ['website', 'Website'], ['contacts', 'Agent contacts'], ['campaigns', 'Email campaigns']] },
];
/* which section's rights apply on a page: quotations follow the stronger of Sales/Operations; operations may add (not change) agents and non-hotel services */
const LV = k => (globalThis.__lvl ? globalThis.__lvl(k) : 2);
function permArea(navKey, name, id) {
  if (['quotes', 'quote/new'].includes(navKey) || name === 'quote') return LV('sales') > LV('operations') ? 'sales' : 'operations';
  if (name === 'agent' && LV('sales') < 2) return id === 'new' && LV('operations') >= 2 ? 'operations' : 'sales';
  return ROUTE_MOD(navKey).k;
}
const HR_ONLY = ['employees', 'employee', 'expiries', 'hrCompany', 'hrDocs', 'hrdoc', 'hrco'];
const MODS_AGENT = [
  { k: 'home', label: 'Main page', icon: 'dashboard', items: [['home', 'Main page'], ['dest/Sri%20Lanka', 'Sri Lanka'], ['dest/Indonesia', 'Indonesia'], ['dest/Maldives', 'Maldives'], ['dest/Thailand', 'Thailand'], ['dest/Malaysia', 'Malaysia'], ['dest/UAE', 'UAE']] },
  { k: 'hotels', label: 'Hotels', icon: 'hotelRates', items: [['hotels', 'Hotel search']] },
  { k: 'tours', label: 'Transfers & tours · soon', icon: 'bookings', items: [['tours', 'Transfers, tours & activities']] },
  { k: 'offerlist', label: 'Offers', icon: 'offers', items: [['offerlist', 'Hotel & resort offers']] },
  { k: 'packages', label: 'Full packages', icon: 'itineraries', items: [['packages', 'Full packages'], ['build', 'Build your package']] },
  { k: 'notifs', label: 'Notifications', icon: 'requests', items: [['notifs', 'Notifications']] },
  { k: 'requests', label: 'Requests', icon: 'requests', items: [['requests', 'My requests'], ['myquotes', 'My quotations'], ['request/new', 'Request availability']] },
  { k: 'bookings', label: 'Bookings', icon: 'bookings', items: [['bookings', 'My bookings'], ['cxreqs', 'Cancellation requests']] },
  { k: 'accounts', label: 'Accounts', icon: 'finance', items: [['invoices', 'Invoices'], ['credit', 'Credit statement'], ['statement', 'Statement of account']] },
  { k: 'visa', label: 'Visa', icon: 'requests', items: [['visa', 'Visa requests']] },
  { k: 'myteam', label: 'My team', icon: 'account', items: [['myteam', 'My team']] },
  { k: 'account', label: 'My account', icon: 'account', items: [['account', 'Profile & branding'], ['help', 'Help & tutorials']] },
];
export const SECTIONS_LIST = [['sales', 'Sales'], ['operations', 'Operations'], ['rates', 'Rates & supply'], ['finance', 'Finance'], ['admin', 'Admin']];
const canSee = k => !isStaff() ? (k !== 'accounts' || agentCan('accounts')) && (k !== 'requests' || agentCan('book') || agentCan('quotes')) && (k !== 'bookings' || agentCan('book')) : k === 'dashboard' || (k === 'contracts' && ctAllowed().length > 0) || k === 'chat' || k === 'hr' || S.me.role === 'admin' || (S.me.access ? !!S.me.access[k] && S.me.access[k] !== 'none' : (S.me.sections || ROLE_PRESETS[S.me.role] || ['sales']).includes(k));
/* phones: an app-style bar at the bottom with the four most used places and "More" (the full menu) */
function tabBar() {
  const T = isStaff() ? [['dashboard', 'Home', 'dashboard'], ['quotes', 'Quotations', 'quotes'], ['bookings', 'Bookings', 'bookings'], ['chat', 'Chat', 'requests']]
    : [['home', 'Home', 'home'], ['hotels', 'Hotels', 'hotelRates'], ['requests', 'Requests', 'requests'], ['bookings', 'Bookings', 'bookings']].filter(([k]) => k === 'home' || k === 'hotels' || canSee(k));
  return `<nav class="tabbar" id="tabbar">${T.map(([h, l, i]) => `<a href="#/${h}" data-tab="${h}">${ico(i)}<span>${l}</span>${h === 'chat' ? '<em class="badge" id="chatBadge2" hidden></em>' : ''}</a>`).join('')}<button type="button" data-act="menu" data-tab="_more"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg><span>More</span></button></nav>`; }
const ADMIN_ONLY = ['registrations', 'agentActivity', 'slkit', 'approvals', 'rateUpload', 'rashid'];
/* once a booking is paid its tax invoice is issued: the team (no finance edit) cannot change it; the change goes to the management for approval */
const TAX_FIELDS = ['invoiceNo', 'invoiceDate', 'invTerms', 'dueDate', 'invoiceItems', 'invoiceLines', 'invoiceNote', 'credits', 'currency', 'payLink'];
async function taxGuard(rec, by) {
  const orig = rec.id && S.bookings.find(x => x.id === rec.id); if (!orig || isAdmin() || (globalThis.__lvl ? globalThis.__lvl('finance') : 0) >= 2) return '';
  if (!(orig.payments || []).some(p => num(p.amount) > 0)) return '';
  const J = v => JSON.stringify(v ?? null); const ch = TAX_FIELDS.filter(k => J(rec[k]) !== J(orig[k])); if (!ch.length) return '';
  const wanted = Object.fromEntries(ch.map(k => [k, rec[k]])); ch.forEach(k => { if (orig[k] === undefined) delete rec[k]; else rec[k] = clone(orig[k]); });
  const bosses = (S.users || []).filter(u => ['admin', 'manager'].includes(u.role) && u.active !== false);
  for (const u of bosses) await save('tasks', { title: `Approve tax invoice change: ${rec.no || ''}`, notes: `${by} asked to change the tax invoice of booking ${rec.no || ''} (${rec.lead || ''}): ${ch.join(', ')}.\nRequested: ${JSON.stringify(wanted).slice(0, 900)}\nOpen the booking and make the change if you approve.`, assignee: u.id, due: today(), ref: rec.id, refType: 'booking', refLabel: 'Booking ' + (rec.no || ''), status: 'Open', by: S.user.uid }, { silent: true });
  return 'The tax invoice is already issued, so your change to it was sent to the management for approval. Everything else is saved.'; }
const mods = () => (isStaff() ? MODS_STAFF : MODS_AGENT).filter(m => canSee(m.k)).map(m => m.k === 'hr' && !UI.canHR ? { ...m, label: 'My workspace' } : m).map(m => isStaff() && !isAdmin() ? { ...m, items: m.items.filter(([h]) => !ADMIN_ONLY.includes(h)) } : m);
const ROUTE_MOD = (r) => { r = r || ''; if (!r) return (isStaff() ? MODS_STAFF : MODS_AGENT)[0]; const all = isStaff() ? MODS_STAFF : MODS_AGENT; return (all.find(m => m.k !== 'dashboard' && m.items.some(([h]) => h === r || h.split('/')[0] === r.split('/')[0])) || all[0]); };
const EDIT_COL = { contract: 'contracts', employee: 'employees', hrco: 'hrRecs', hrdoc: 'hrRecs', dayplan: 'dayplans', quote: 'quotes', booking: 'bookings', agent: 'agents', supplier: 'suppliers', passenger: 'passengers', rate: 'rates', itinerary: 'itineraries', offer: 'offers', request: 'requests' };
const EDIT_NAV = { passenger: 'passengers', contract: 'contracts', employee: 'employees', dayplan: 'dayplans', quote: 'quotes', booking: 'bookings', agent: 'agents', supplier: 'suppliers', itinerary: 'itineraries', offer: 'offers', request: 'requests' };

/* ---------- auth ---------- */
function loginView(msg = '') {
  if (ON_AGENTS && AGENTS_LIVE) { location.replace(WWW + (msg ? '?lm=' + encodeURIComponent(msg) : '') + '#s-login'); return; }
  if (ON_AGENTS) { root.innerHTML = `<div class="login"><div class="login-l"><div class="brand"><img src="logo.png" alt="Le Ceylan Destinations" class="lclogo"></div><form id="loginForm" method="post" action="#" autocomplete="on"><h1>Agent portal</h1><p class="lead">Sign in for net rates, packages, quotations and your bookings.</p>
  <label>Email<input name="email" type="email" autocomplete="username" required></label><label>Password<input name="password" type="password" autocomplete="current-password" required></label>
  <div class="err" id="loginErr">${esc(msg)}</div><button class="btn p big" type="submit">Sign in →</button><button class="link" type="button" data-act="forgot" style="justify-self:end">Forgot password?</button>
  <p class="note" style="border-top:1px solid var(--line);padding-top:14px;margin-top:6px">New agency? <a href="https://www.leceylan.ae/#/register">Register here</a> · <a href="https://www.leceylan.ae/">www.leceylan.ae</a></p></form></div>
  <div class="login-r"><h2>Your Le Ceylan<br><span>agent portal.</span></h2><p>Sri Lanka, Bali, Maldives, Thailand, Malaysia and UAE, at your net rates.</p>
  <ul><li><b>Hotels and packages</b><span>Live prices in your currency.</span></li><li><b>Quotations and tour requests</b><span>Send a request and track the reply.</span></li><li><b>Your bookings</b><span>Vouchers, invoices and statements in one place.</span></li></ul>
  <div class="dests">${DEST.slice(0, 8).map(d => `<span>${esc(d)}</span>`).join('')}</div></div></div>`; return; }
  root.innerHTML = `<div class="login"><div class="login-l"><div class="brand"><img src="logo.png" alt="Le Ceylan Destinations" class="lclogo"></div><form id="loginForm" method="post" action="#" autocomplete="on"><h1>Welcome back.</h1><p class="lead">Sign in to your travel workspace.</p>
  <label>Email<input name="email" type="email" autocomplete="username" required></label><label>Password<input name="password" type="password" autocomplete="current-password" required></label>
  <div class="err" id="loginErr">${esc(msg)}</div><button class="btn p big" type="submit">Sign in →</button><button class="link" type="button" data-act="forgot" style="justify-self:end">Forgot password?</button>
  <p class="note" style="border-top:1px solid var(--line);padding-top:14px;margin-top:6px">Travel agent? Sign in at <a href="${AGENT_URL}">${AGENT_URL.replace(/^https:\/\/|\/$/g, '')}</a>.</p></form></div>
  <div class="login-r"><h2>Every trip. Every detail.<br><span>One workspace.</span></h2><p>One workspace for the people, plans and details behind every journey.</p>
  <ul><li><b>Build the right quotation</b><span>Hotel rates, transport and activities together.</span></li><li><b>Keep every booking moving</b><span>Clear confirmations, passenger details and itineraries.</span></li><li><b>Know where your business stands</b><span>Invoices, supplier bills and multi-currency accounts.</span></li></ul>
  <div class="dests">${DEST.slice(0, 8).map(d => `<span>${esc(d)}</span>`).join('')}</div></div></div>`;
}
initPickers();
const FIRST = new URLSearchParams(location.search).get('first');
if (FIRST) firstLoginPage(root, FIRST); else if (setPwToken()) setPwPage(root); else finishEmailLink().catch(() => {}).finally(() => onAuthStateChanged(auth, async user => {
  stopAll(); stopChat(); waStop(); S.user = user; S.me = null; UI.edit = null;
  // logins listed in NO_IDLE (ux.js) stay signed in: no inactivity logout
  if (user && noIdleFor(user.email)) stopIdle();
  else if (user) startIdle(async () => { try { await wlSignOut('timeout'); } catch (e) { } signOut(auth); location.hash = ''; }); else { stopIdle(); try { sessionStorage.removeItem('lc_fp_seen'); } catch (e) { } }
  if (!user) { if (/^#\/(register|unsub)/.test(location.hash)) root.innerHTML = publicView(location.hash); else publicOrLogin(); return; }
  root.innerHTML = '<div class="boot">Opening the register…</div>';
  try {
    const ref = doc(db, 'users', user.uid); const s = await readLogin(() => getDoc(ref)); if (auth.currentUser?.uid !== user.uid) return;
    if (!s.exists()) { await signOut(auth); loginView('This login is not set up yet. Ask your account manager.'); return; }
    S.me = { id: s.id, ...s.data() };
    if (S.me.active === false) { await signOut(auth); loginView('This login is suspended.'); return; }
  } catch (e) { console.error(e);
    // a weak connection is not a reason to sign anyone out: keep the login and offer to try again
    if (isConnError(e)) { if (auth.currentUser?.uid === user.uid) offlineView(root, () => signOut(auth)); return; }
    await signOut(auth); loginView('Could not open your workspace: ' + (e.code || e.message)); return; }
  if (CRM_LIVE && ON_OWN && isStaff() && ON_AGENTS) { await signOut(auth); loginView('This is a Le Ceylan team login. Please use crm.leceylan.ae.'); return; }
  if (CRM_LIVE && ON_OWN && isStaff() && !ON_CRM) { location.href = CRM_URL; return; }
  if (ON_OWN && !isStaff() && (ON_CRM || (AGENTS_LIVE && !ON_AGENTS))) { await signOut(auth); location.href = AGENT_URL; return; }
  const open = () => { uiLoad(); shell(); startData(onData); try { wlStart(); } catch (e) { } try { if (isStaff()) setTimeout(waStart, 1500); } catch (e) { } try { if (!isStaff() && !sessionStorage.getItem('lcAlog_' + user.uid)) { sessionStorage.setItem('lcAlog_' + user.uid, '1'); alog('login', (navigator.userAgent.match(/iPhone|iPad|Android|Mac|Windows/) || ['web'])[0]); } } catch (e) { } vpnGuard(); if (isStaff()) startChat(onChat);
    if (!location.hash || location.hash === '#/') location.hash = isStaff() ? '#/dashboard' : '#/home'; else route(); };
  if (!S.me._preview && !(await securityGate(user, S.me, root, open))) return;
  open();
}));

/* ---------- shell and routing ---------- */
/* staff may not use the CRM through a VPN (the admin can) */
function vpnGuard(tries = 0) { if (!S.me) { if (tries < 40) setTimeout(() => vpnGuard(tries + 1), 500); return; } if (!isStaff() || S.me.role === 'admin' || cfg().blockVpn === false) return;
  geoInit().then(g => { if (!g?.vpn) return; const d = document.createElement('div'); d.className = 'vpnwall'; d.innerHTML = `<div><h2>Please turn off your VPN</h2><p>The CRM can't be used through a VPN. Your connection comes from <b>${esc(g.net || 'a VPN / hosting network')}</b> in ${esc([g.city, g.country].filter(Boolean).join(', ') || 'another country')}. You can work from any country, just with the VPN off.</p><p>Turn the VPN off, then press Try again.</p><button class="btn p" onclick="sessionStorage.removeItem('lc_geo2');location.reload()">Try again</button></div>`; document.body.appendChild(d); }); }
function shell() { if (!isStaff()) setTimeout(() => loadProfile(true).then(p => { const el = document.getElementById('agLogoHdr'); if (el && p?.logo) { el.hidden = false; const nm = p.name || S.myAgent?.name || ''; if (p._logoWhite === 'NAME') el.innerHTML = `<b class="aglogo-n">${esc(nm)}</b>`; else (p._logoClean ? Promise.resolve(p._logoClean) : cleanLogo(p.logo)).then(u => { el.innerHTML = `<img src="${esc(u)}" alt="${esc(nm)}">`; }); } }).catch(() => { }), 0);
  setTimeout(() => { drawBar(); if (window.__lcInstall) document.querySelectorAll('.lcinst').forEach(b => { b.hidden = false; }); }, 0); document.body.classList.toggle('staff', isStaff()); document.body.classList.toggle('agent', !isStaff()); document.documentElement.classList.toggle('staffx', isStaff());
  const initials = (S.me.name || S.me.email || '?').split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
  root.innerHTML = `<header class="hdr"><button class="btn s menu-btn" data-act="menu" aria-label="Menu">☰</button><button class="btn s" data-act="goBack" aria-label="Back" title="Back" style="margin-left:4px">←</button><div class="brand"><img src="${document.documentElement.classList.contains('cv') && isStaff() ? 'brand/cv-logo.png' : 'logo.png'}" alt="Le Ceylan Destinations" class="lclogo"><div class="brand-sub"><b id="brandName">${isStaff() ? 'CRM' : 'Agents'}</b><span></span></div></div><span class="sp"></span>
    ${isStaff() && S.me.role === 'admin' ? `<button class="btn s" data-act="previewAgent">View agent portal</button>` : ''}${isStaff() ? `<select id="coSel" aria-label="Company"></select>` : ''}${!isStaff() ? `<select class="vcur" data-act-change="vCur" aria-label="Show prices in" title="Show prices in">${[...new Set([agentMain(), ...VIEW_CURS])].filter(c => c === agentMain() || num((cfg().fx || {})[c])).map(c => `<option ${c === agentCur() ? 'selected' : ''}>${c}</option>`).join('')}</select>` : ''}${!isStaff() ? `<a class="btn s ntbell" href="#/notifs" title="Notifications" aria-label="Notifications">🔔<em id="ntBadge" hidden></em></a>` : ''}<input id="q" placeholder="Search…" aria-label="Search">
    ${isStaff() ? '<span id="workbar" class="workbar"></span>' : ''}<button class="btn s lcrel" onclick="location.reload()" title="Refresh" aria-label="Refresh">↻</button><button class="btn s lcinst" hidden onclick="var e=window.__lcInstall;if(e){e.prompt();e.userChoice.then(function(){window.__lcInstall=null;document.querySelectorAll('.lcinst').forEach(function(b){b.hidden=true})})}" title="Install as an app with the Le Ceylan icon">⬇ Install app</button>${isStaff() ? '' : `<span class="aglogo" id="agLogoHdr" hidden></span>`}<div class="me">${isStaff() ? `<label class="meface" title="Change my photo">${faceTag(S.me)}<input type="file" accept="image/*" class="facePick" data-uid="${esc(S.user?.uid || '')}" data-emp="${esc((S.employees || []).find(e => e.userId === S.user?.uid)?.id || '')}" hidden></label>` : `<i>${esc(initials)}</i>`}<div><b>${esc(S.me.name || S.me.email)}</b><span>${esc(isStaff() ? roleName(S.me.role) : 'Travel agent')}</span></div><button class="link" data-act="logout">Sign out</button></div></header>${S.me._preview ? `<div class="pvbar">Preview: you are seeing the agent portal as <b>${esc(S.myAgent?.name || '')}</b> sees it. Saving and sending are switched off. <button class="btn s" data-act="exitPreview">Back to the CRM</button></div>` : ''}
  <nav class="mods" id="mods">${isStaff() ? `<a class="modlogo" href="#/dashboard" aria-label="Dashboard"><img src="${document.documentElement.classList.contains('cv') ? 'brand/cv-logo-white.png' : 'brand/lc-logo-white.png'}" alt=""><span>CRM</span></a>` : ''}${mods().map(m => `<a href="#/${m.k === 'hr' && !UI.canHR ? 'leave' : m.items[0][0]}" data-mod="${m.k}">${ico(m.icon)}<span>${m.label}</span>${m.k === 'dashboard' && isStaff() ? '<em class="badge" id="reqBadge" hidden></em>' : m.k === 'chat' ? '<em class="badge" id="chatBadge" hidden></em>' : ''}</a>`).join('')}</nav>
  ${tabBar()}
  <div class="body"><aside class="sub" id="sub"></aside><main id="main"><div class="empty">Opening the register…</div></main></div>${isStaff() ? '' : '<footer class="pfoot" id="pfoot"></footer>'}`;
  hydratePhotos(document.querySelector('.hdr'));
  $('#q').addEventListener('input', () => { if (!UI.edit) render(); });
  $('#coSel')?.addEventListener('change', e => { try { localStorage.setItem('lc_co', e.target.value); } catch (x) { } if (/^#\/(booking|quote|supplier|agent|passenger|employee|contract|offer|itinerary|rate)\//.test(location.hash)) { location.hash = '#/dashboard'; return; } render(); });
}
if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', e => { const l = e.data && e.data.open; if (l) { const h = String(l).split('#')[1]; if (h) location.hash = '#' + h; } });
// phone menu: a tap outside it closes it
document.addEventListener('click', e => { if (document.body.classList.contains('mdrawer') && !e.target.closest('#sub') && !e.target.closest('[data-act="menu"]')) { document.body.classList.remove('mdrawer'); $('#sub')?.classList.remove('open'); } }, true);
const CHAT_APP = new URLSearchParams(location.search).get('app') === 'chat';
if (CHAT_APP) { document.documentElement.classList.add('chatapp'); if (!/^#\/(chat|tasks)/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search + '#/chat'); }
function drawNav(routeKey) {
  { const cur = (location.hash || '').replace(/^#\/?/, '').split(/[?/]/)[0]; const grp = { quote: 'quotes', booking: 'bookings', request: 'requests', hotel: 'hotels' }; document.querySelectorAll('#tabbar a[data-tab]').forEach(a => a.classList.toggle('on', a.dataset.tab === (grp[cur] || cur))); }
  if (document.body.classList.contains('mdrawer')) { document.body.classList.remove('mdrawer'); $('#sub')?.classList.remove('open'); }
  const m = ROUTE_MOD(routeKey);
  document.querySelectorAll('[data-mod]').forEach(a => a.classList.toggle('on', a.dataset.mod === m.k));
  const sub = $('#sub'); if (!sub) return;
  const full = (location.hash || '').replace(/^#\/?/, '').split('?')[0];
  if (isStaff()) { document.querySelectorAll('.mods .msub').forEach(x => x.remove()); const on = document.querySelector('.mods a.on[data-mod]'); if (on) { const its = m.items.filter(([h]) => UI.canHR || !HR_ONLY.includes(h)); if (its.length > 1) on.insertAdjacentHTML('afterend', `<div class="msub">${its.map(([h, l]) => `<a href="#/${h}" class="${h === full || h === routeKey ? 'on' : ''}">${esc(l)}</a>`).join('')}</div>`); } }
  sub.innerHTML = `<h3>${esc(m.label)}</h3><div class="subbox">${m.items.filter(([h]) => UI.canHR || !HR_ONLY.includes(h)).map(([h, l]) => `<a href="#/${h}" class="${h === full || h === routeKey ? 'on' : ''}">${esc(l)}</a>`).join('')}</div>
    ${isStaff() ? `<div class="subbox help"><b>Your account manager</b><span>${esc(cfg().companies.map(c => c.name).filter(Boolean).join(' · ') || 'Le Ceylan')}</span></div>` : `<div class="subbox help"><b>Your account manager</b><span>${esc(cfg().companies[0]?.phone || '')}</span><span>${esc(cfg().companies[0]?.email || '')}</span></div>`}`;
}
/* agent portal breadcrumb with a back button: Destinations › Indonesia › Bali › Hotels */
const COUNTRY_OF = { Bali: 'Indonesia', Jakarta: 'Indonesia', Puncak: 'Indonesia', Bandung: 'Indonesia', Yogyakarta: 'Indonesia', Lombok: 'Indonesia', 'Gili Islands': 'Indonesia', 'Labuan Bajo': 'Indonesia' };
function agentCrumb(name, id) {
  const link = (h, l) => `<a href="#/${h}">${esc(l)}</a>`; const parts = [link('home', 'Main page')];
  const country = d => COUNTRY_OF[d] || d; const addDest = (d, area) => { if (!d) return; const c = country(d); parts.push(link('dest/' + encodeURIComponent(c), c)); if (area && area !== c) parts.push(`<span>${esc(area)}</span>`); else if (c !== d) parts.push(`<span>${esc(d)}</span>`); };
  const it = x => (S.itineraries || []).find(i => i.id === x), of = x => (S.offers || []).find(o => o.id === x), ho = x => (S.portal || []).find(h => h.id === x);
  if (name === 'dest') { const d = decodeURIComponent(id || ''); parts.push(`<span>${esc(country(d))}</span>`); if (country(d) !== d) parts.push(`<span>${esc(d)}</span>`); }
  else if (name === 'hotels') { addDest(UI.hs?.dest, String(UI.hs?.city || '').replace(/^R:/, '')); parts.push('<span>Hotels</span>'); }
  else if (name === 'hotel') { const h = ho(id); addDest(h?.destination, h?.city); parts.push(link('hotels', 'Hotels'), `<span>${esc(h?.name || '')}</span>`); }
  else if (name === 'tours') { addDest(UI.tf?.dest); parts.push('<span>Tours & transfers</span>'); }
  else if (name === 'itinerary') { const i = it(id); addDest(i?.destination); parts.push(link('itineraries', 'Itineraries'), `<span>${esc(i?.title || '')}</span>`); }
  else if (name === 'offer') { const o = of(id); addDest(o?.destination); parts.push(`<span>${esc(o?.title || 'Offer')}</span>`); }
  else { const m = MODS_AGENT.find(x => x.items.some(([h]) => h.split('/')[0] === name)); parts.splice(0, 1, link('home', 'Home')); if (m) parts.push(`<span>${esc((m.items.find(([h]) => h.split('/')[0] === name) || [])[1] || m.label)}</span>`); }
  return `<div class="pcrumb"><button class="btn s" onclick="history.back()" aria-label="Back">←</button><nav>${parts.join('<i>›</i>')}</nav></div>`;
}
function fillCo() { const s = $('#coSel'); if (!s) return; const v = curCo(); const allowed = S.me?.companies?.length ? cfg().companies.filter(c => S.me.companies.includes(c.id)) : cfg().companies; s.innerHTML = (allowed.length > 1 ? '<option value="">All companies</option>' : '') + allowed.map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join(''); s.value = v; }
function parseHash() { const h = (location.hash || '').replace(/^#\/?/, ''); const [path, qs] = h.split('?'); const [name, id] = path.split('/'); const params = Object.fromEntries(new URLSearchParams(qs || '')); return { name: name || '', id, params }; }
let current = {};
function route() {
  if (!S.me) return; current = parseHash(); UI.edit = null; UI.multiDest = false; UI.step = 0; UI.agentQ = ''; closeModal(); if (current.name !== 'chat') closeThread();
  $('#sub')?.classList.remove('open');
  if (isStaff() && EDIT_COL[current.name]) startEdit();
  if (!isStaff()) try { alogPage(location.hash); } catch (e) { }
  render(); const back = NAVSTACK.length > 1 && NAVSTACK[NAVSTACK.length - 2] === location.hash;
  if (back) { NAVSTACK.pop(); const y = SCROLLS[location.hash] || 0; requestAnimationFrame(() => scrollTo(0, y)); setTimeout(() => scrollTo(0, y), 250); } else { if (NAVSTACK[NAVSTACK.length - 1] !== location.hash) NAVSTACK.push(location.hash); scrollTo(0, 0); }
}
const NAVSTACK = [location.hash], SCROLLS = {};
window.addEventListener('scroll', () => { SCROLLS[location.hash] = scrollY; }, { passive: true });
let LAST_HASH = location.hash;
window.addEventListener('beforeunload', e => { if (UI.edit?.kind === 'quote') { if (UI.edit.unsaved) quoteAutoSave(); return; } if (UI.edit?.dirty) { e.preventDefault(); e.returnValue = ''; } });
function askLeave(to) { const kind = UI.edit?.kind || '';
  openModal('Save your changes?', `<p>You have changes on this ${esc(kind === 'quote' ? 'quotation' : kind || 'page')} that are not saved yet.</p>`, `<button class="btn" data-act="leaveStay">Stay here</button><button class="btn d" data-act="leaveDiscard" data-id="${esc(to)}">Don't save</button><button class="btn p" data-act="leaveSave" data-id="${esc(to)}">Save and go</button>`); }
window.addEventListener('hashchange', () => { if (S.user && UI.edit?.kind === 'quote' && UI.edit.rec && (UI.edit.dirty || UI.edit.unsaved) && !UI.leaving) { const e = UI.edit; e.unsaved = true; clearTimeout(UI.qAutoT); quoteAutoSave(); e.dirty = false; }
  if (S.user && UI.edit?.dirty && !UI.leaving && location.hash !== LAST_HASH) { const to = location.hash; history.replaceState(null, '', LAST_HASH); askLeave(to); return; } UI.leaving = false; LAST_HASH = location.hash; if (!S.user) { if (/^#\/(register|unsub)/.test(location.hash)) root.innerHTML = publicView(location.hash); else if (!$('#loginForm')) publicOrLogin(); return; } route(); });
function startEdit() {
  const { name, id, params } = current; const col = EDIT_COL[name];
  if (id && id !== 'new') { const r = S[col].find(x => x.id === id); if (!r) { UI.edit = { kind: name, col, waiting: id }; return; } UI.edit = { kind: name, col, rec: clone(r) }; if (name === 'quote' && isStaff()) markRead(id); }
  else UI.edit = { kind: name, col, rec: name === 'contract' ? blankContract(params) : blank(name, params) };
  const r = UI.edit.rec;
  if (name === 'quote' && r && !r.id && params?.copy) { const src = S.quotes.find(x => x.id === params.copy); if (src) { const c = clone(src); for (const k of ['id', 'createdAt', 'createdBy', 'updatedAt', 'updatedBy', 'no', 'rev', 'versions', 'sentAt', 'sentRev', 'amendNote', 'bookingId', 'booking', 'request', 'followUp', 'lostReason']) delete c[k]; c.status = 'Draft'; c.copiedFrom = src.no || ''; UI.edit.rec = c; UI.step = 0; UI.edit.unsaved = true; nextNo('pf', 'PF-', 1000).then(n => { if (UI.edit?.rec === c && !c.no) { c.no = n; render(); } }); toast('Copy of ' + (src.no || 'quotation') + ': change the agent, dates or anything else, then Save'); } }
  else if (name === 'quote' && r && !r.id && !params?.req) { newCostingDefaults(r); UI.step = 0; if (!r.no) nextNo('pf', 'PF-', 1000).then(n => { if (UI.edit?.rec === r && !r.no) { r.no = n; render(); } }); }
  if (r && ['quote', 'booking'].includes(name)) for (const k of ['hotels', 'transport', 'activities', 'misc', 'payments', 'destinations', 'program']) r[k] = r[k] || [];
  if (name === 'quote' && r && !r.id && params?.req) { const q = S.requests.find(x => x.id === params.req); if (q) { Object.assign(r, { agent: q.agentId, lead: q.lead || '', adults: q.adults, children: q.children, childAges: q.childAges || '', nationality: q.nationality || '', arrival: q.arrival, departure: q.departure, agentRef: q.agentRef || '', notes: `${q.title ? q.title + '\n' : ''}${q.notes || ''}`, request: q.id, destinations: q.destination ? [q.destination] : [] }); const ag = S.agents.find(a => a.id === q.agentId); if (ag) { r.currency = ag.currency || r.currency; r.company = ag.company || r.company; } } }
}
function blank(kind) {
  const co = curCo() || cfg().companies[0]?.id || ''; const cur = coById(co).currency || 'AED';
  return ({ quote: { company: co, currency: cur, status: 'Draft', option: 'Option A', adults: 2, children: 0, destinations: [], hotelsIncluded: true, transportIncluded: true, hotels: [], transport: [], activities: [], misc: [], markupMethod: 'percent', markup: cfg().markup ?? 15, discountPct: 0, terms: DEFAULT_TERMS, inclusions: DEFAULT_INC, exclusions: DEFAULT_EXC, fx: {} },
    agent: { company: co, currency: 'USD', creditDays: 0, type: 'Travel Agent', _autoCode: true }, supplier: (() => { const t = UI.nextSupType || 'Hotel'; UI.nextSupType = ''; return { type: t, currency: destCur('Sri Lanka', t === 'Driver' ? 'Transfer' : t), destination: 'Sri Lanka' }; })(), passenger: { docs: [] },
    rate: { type: (UI.rateTypes || ['Hotel'])[0], currency: destCur('Sri Lanka', (UI.rateTypes || ['Hotel'])[0]), unit: (UI.rateTypes || ['Hotel'])[0] === 'Hotel' ? 'per room per night' : 'per person', meal: (UI.rateTypes || ['Hotel'])[0] === 'Hotel' ? 'BB' : '', destination: 'Sri Lanka' },
    itinerary: { destination: 'Sri Lanka', currency: 'USD', published: false, program: [], photos: [] }, offer: { destination: 'Sri Lanka', currency: 'AED', published: false, photos: [] }, dayplan: { destination: 'Sri Lanka', photos: [] }, employee: { status: 'Active', branch: 'UAE', company: co, annualLeave: 30, contractType: 'Full time', salaryCur: 'AED' }, hrdoc: { kind: 'companyDoc', company: co, category: 'Trade licence' }, hrco: { kind: 'company', company: UI.hrcoNew || co } })[kind] || {};
}
function badges() { const n = unreadCount() + myOpenTasks(); for (const c of [$('#chatBadge'), $('#chatBadge2')]) if (c) { c.hidden = !n; c.textContent = n; } }
function onChat() { badges(); if (current.name !== 'chat') return; const list = $('.chlist'); if (!list) { render(); return; } const tmp = document.createElement('div'); tmp.innerHTML = chatView(current.id); list.replaceWith(tmp.querySelector('.chlist')); const t1 = $('.chtitle'), t2 = tmp.querySelector('.chtitle'); if (t1 && t2) t1.innerHTML = t2.innerHTML; }
function onData() {
  if (isStaff() && (S.bookings || []).length && !globalThis.__pwT) globalThis.__pwT = setTimeout(() => payWatch().catch(e => console.warn('payWatch', e)), 20000);
  fillCo(); syncTiers(); document.body.dataset.role = S.me?.role || '';
  badges();
  const nb = $('#ntBadge'); if (nb && !isStaff()) { const n = current.name === 'notifs' ? 0 : agentUnread(); nb.hidden = !n; nb.textContent = n; }
  if (isStaff()) { staffBar(); visaWatch(); try { inboxNew(); } catch (e) { } }
  const b = $('#reqBadge'); if (b) { const n = S.requests.filter(r => r.kind !== 'qMsg' && r.kind !== 'staffQuote' && (r.status || 'New request') === 'New request').length; b.hidden = !n; b.textContent = n; }
  if (UI.edit?.waiting) { const r = S[UI.edit.col].find(x => x.id === UI.edit.waiting); if (r) { startEdit(); render(); } return; }
  if (UI.edit) return; // never re-render under someone typing
  if (current.name === 'chat') { onChat(); return; }
  if (!isStaff() && S.myAgent) { const bm = $('#brandName'); if (bm) bm.textContent = S.myAgent.name; }
  render();
}
const EDIT_TITLE = { passenger: 'Passengers', employee: 'Employees', dayplan: 'Day plans', quote: 'Quotations', booking: 'Bookings', agent: 'Travel Agents & Customers', supplier: 'Suppliers', rate: 'Rates', itinerary: 'Itineraries', offer: 'Portal Offers', request: 'Portal requests' };
function setCrumbs(t) { const c = $('#crumbs'); if (c) c.innerHTML = `<span>Workspace</span><span class="sep">›</span><b>${esc(t)}</b>`; document.title = t + (document.body.classList.contains('cv') ? ' · Curative' : ' · Le Ceylan'); }
setRender(() => render());
window.LC = { S, UI, save, del: (c, id) => isAdmin() ? remove(c, id) : false, importRates: () => importRates(), render: () => render(), buildDoc, docPdf: d => import('./docs.js').then(m => m.docPdf(d)),
  // tutorial filming: a picture of what is on screen now, saved as a JPG download
  snap: async name => { const m = await import('html2canvas'); const h2c = m.default || m; const c = await h2c(document.body, { scale: 1.5, useCORS: true, backgroundColor: '#ffffff', x: scrollX, y: scrollY, width: innerWidth, height: innerHeight, windowWidth: innerWidth, windowHeight: innerHeight }); const a = document.createElement('a'); a.href = c.toDataURL('image/jpeg', 0.92); a.download = name + '.jpg'; document.body.appendChild(a); a.click(); a.remove(); return [c.width, c.height]; } };
/* the CRM takes the look of the company chosen at the top: Curative logo and green, Le Ceylan logo and blue */
function applyTheme() { if (!isStaff()) return; coNames(); const al = S.me?.companies || []; const id = curCo() || (al.length === 1 ? al[0] : ''); const co = id ? coById(id) : {}; let cv = /curative/i.test((co.group || '') + ' ' + (co.name || ''));
  try { if (co.name) localStorage.setItem('lc_cv', cv ? '1' : '0'); else cv = !!id && localStorage.getItem('lc_cv') === '1'; } catch (e) { }
  const R = document.documentElement.style; const set = (k, v) => v ? R.setProperty(k, v) : R.removeProperty(k);
  const c = co.color && cv ? co.color : cv ? '#4F7942' : '';
  set('--indigo', c); set('--orange', c); set('--indigo-d', cv ? '#3B5E31' : ''); set('--orange-d', cv ? '#3B5E31' : ''); set('--indigo2', cv ? '#EEF3EA' : ''); set('--orange2', cv ? '#EEF3EA' : '');
  document.body.classList.toggle('cv', cv); document.documentElement.classList.toggle('cv', cv); { const fi = document.getElementById('favicon'); if (fi) fi.href = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='7' fill='%23" + (cv ? '4F7942' : '3F7BAB') + "'/%3E%3Ctext x='16' y='22' text-anchor='middle' font-family='Georgia,serif' font-size='16' font-weight='700' font-style='italic' fill='white'%3E" + (cv ? 'CV' : 'LC') + "%3C/text%3E%3C/svg%3E"; } document.querySelectorAll('.modlogo img').forEach(img => { const w = cv ? 'brand/cv-logo-white.png' : 'brand/lc-logo-white.png'; if (img.getAttribute('src') !== w) img.setAttribute('src', w); }); document.querySelectorAll('.hdr .brand img').forEach(img => { const want = cv ? (co.logo || 'brand/cv-logo.png') : 'logo.png'; if (img.getAttribute('src') !== want) { img.setAttribute('src', want); img.alt = cv ? (co.name || 'Curative') : 'Le Ceylan Destinations'; } }); }
// full text on hover for cells cut with …
document.addEventListener('mouseover', e => { const td = e.target.closest?.('table.stack td'); if (td && !td.title && td.scrollWidth > td.clientWidth) td.title = td.innerText.trim(); });
/* the page keeps its state when it is refreshed or reopened: search, chosen tab, the package being built */
const UI_KEYS = ['hs', 'rhTab', 'sl', 'slStep', 'slCountry', 'idb', 'idStep', 'amk', 'amkShow', 'dealTab', 'ofPer', 'df', 'pkC', 'ofC', 'dArea', 'tf', 'idTq'];
const uiKey = () => 'lc_ui_' + (S.user?.uid || '') + (S.me?._preview ? '_pv_' + (S.me.agentId || '') : '');
/* each agent (and each previewed agent) keeps its own searches and packages */
export function uiSwitch() { UI_KEYS.forEach(k => { delete UI[k]; }); UI.vcur = undefined; UI.prof = null; UI.aqMk = null; UI.slGrp = null; uiLoad(); }
function uiLoad() { try { const o = JSON.parse(localStorage.getItem(uiKey()) || 'null'); if (o) UI_KEYS.forEach(k => { if (o[k] !== undefined && UI[k] === undefined) UI[k] = o[k]; }); } catch (e) { } }
function uiStore() { try { const o = {}; UI_KEYS.forEach(k => { if (UI[k] !== undefined) o[k] = UI[k]; }); localStorage.setItem(uiKey(), JSON.stringify(o)); } catch (e) { } }
addEventListener('pagehide', uiStore);
function render() { try { renderIn(); } finally { if (S.me) setTimeout(uiStore, 0); if (S.me && !isStaff()) setTimeout(festPop, 400); } }
function renderIn() {
  const m = $('#main'); if (!m) return; document.body.dataset.role = S.me?.role || ''; applyTheme(); const pf = $('#pfoot'); if (pf) pf.innerHTML = portalFooter(); const { name, id, params } = current;
  const navKey = EDIT_NAV[name] || (name === 'rate' ? UI.ratePage || 'hotelRates' : name === 'finance' ? 'finance/' + (id || 'recv') : name === 'request' && !isStaff() ? 'request/new' : name);
  drawNav(navKey);
  const qRoute = ['quotes', 'quote/new'].includes(navKey) || name === 'quote';
  const modOk = canSee(ROUTE_MOD(navKey).k) || (qRoute && (canSee('operations') || canSee('sales'))) || (name === 'agent' && canSee('operations'));
  if (!modOk) { setCrumbs('No access'); m.innerHTML = `<div class="pagehead"><div><h1>No access</h1><p class="lead">Your login doesn't include this section. Ask your admin to add it.</p></div></div>`; return; }
  const wrap = (title, html) => html.includes('class="pagehead"') ? html : `<div class="pagehead"><div><h1>${esc(title)}</h1></div></div>${html}`;
  if (isStaff()) {
    if (!S.loaded.settings) { m.innerHTML = '<div class="empty">Opening the register…</div>'; return; }
    if (!cfg().companies.length && name !== 'settings') { setCrumbs('Welcome'); m.innerHTML = `<div class="pagehead"><div><h1>Welcome.</h1><p class="lead">Add your companies first, then everything else opens up.</p></div><a class="btn p" href="#/settings">Open Settings</a></div>`; return; }
    if (UI.edit) { setCrumbs(EDIT_TITLE[UI.edit.kind]); m.innerHTML = UI.edit.rec ? wrap(EDIT_TITLE[UI.edit.kind], EDIT[UI.edit.kind](UI.edit.rec)) : '<div class="empty">Opening…</div>'; bindPage(); hydratePhotos(m); applyPerms(m, permArea(navKey, name, id)); return; }
    if (HR_ONLY.includes(name) && !UI.canHR) { m.innerHTML = `<div class="pagehead"><div><h1>No access</h1><p class="lead">Only HR can open employee files.</p></div></div>`; return; }
    document.body.classList.toggle('chatopen', name === 'chat' && !!id);
    if (name === 'chat') { setCrumbs('Team chat'); const keep = $('#chatForm textarea')?.value; m.innerHTML = chatView(id); if (keep) $('#chatForm textarea').value = keep; if (id) { const seed = id.startsWith('bk_') ? (() => { const b = S.bookings.find(x => x.id === id.slice(3)); return { name: 'Booking ' + (b?.no || ''), dm: false, members: [], kind: 'booking', ref: id.slice(3), refType: 'booking' }; })() : id.startsWith('qt_') ? (() => { const q = S.quotes.find(x => x.id === id.slice(3)); return { name: 'Quotation ' + (q?.no || ''), dm: false, members: [], kind: 'booking', ref: id.slice(3), refType: 'quote' }; })() : null; openThread(id, seed); drawMessages(); } bindPage(); return; }
    const v = V[name] || V.dashboard; setCrumbs(v.title); m.innerHTML = wrap(v.title, v.render(id));
  } else {
    let v = P[name] || P.home, arg = id; if (name === 'request' && id === 'new') { v = P.newRequest; arg = params; }
    setCrumbs(v.title); m.innerHTML = (name && name !== 'home' ? agentCrumb(name, id) : '') + wrap(v.title, v.render(arg));
    if (name === 'statement') { const bx = $('#stmtBox'); if (bx) bx.innerHTML = statement(S.me.agentId).html; }
  }
  bindPage(); hydratePhotos(m); if (isStaff()) applyPerms(m, permArea(navKey, name, id)); tableSearch(m, name);
}
/* a search box on every list: filters the rows of each table as you type (name, number, email, anything in the row) */
function tableSearch(m, name) {
  UI.tq = UI.tq || {};
  [...m.querySelectorAll('table')].forEach((t, n) => {
    const rows = [...t.querySelectorAll(':scope > tbody > tr')].filter(r => !r.classList.contains('subrow')); if (rows.length < 6 || t.closest('.lines') || t.classList.contains('lines')) return;
    const box = t.closest('.card') || t.parentElement; if (!box || box.querySelector('input[data-filter], input.tsearch, input[placeholder^="Search"]')) return;
    const key = name + ':' + n; const inp = document.createElement('input'); inp.type = 'search'; inp.className = 'tsearch'; inp.placeholder = 'Search ' + rows.length + ' rows: name, number, email…'; inp.setAttribute('aria-label', 'Search this list'); inp.value = UI.tq[key] || '';
    const go = () => { const q = inp.value.trim().toLowerCase(); UI.tq[key] = inp.value; let shown = 0; rows.forEach(r => { const hit = !q || q.split(/\s+/).every(w => r.textContent.toLowerCase().includes(w)); r.style.display = hit ? '' : 'none'; let s = r.nextElementSibling; while (s && s.classList.contains('subrow')) { s.style.display = hit ? '' : 'none'; s = s.nextElementSibling; } if (hit) shown++; }); inp.dataset.n = q ? shown + ' found' : ''; cnt.textContent = inp.dataset.n; };
    const wrapEl = document.createElement('div'); wrapEl.className = 'tsearch-row'; const cnt = document.createElement('span'); cnt.className = 'note';
    wrapEl.append(inp, cnt); const anchor = t.closest('.scroll') || t; anchor.parentElement.insertBefore(wrapEl, anchor); inp.addEventListener('input', go); if (inp.value) go();
  });
}

/* ---------- editing ---------- */
/* quotation history: a full copy of each version is kept inside the quotation */
function qSnap(r, note) { const data = clone(r); ['versions', 'id', 'createdAt', 'createdBy', 'updatedAt'].forEach(k => delete data[k]); let total = 0; try { if (Array.isArray(data.route)) syncCost(data); total = totals(data).sell; } catch (e) { } r.versions = r.versions || []; r.versions.push({ rev: num(r.rev), at: new Date().toISOString(), by: S.me?.name || S.user?.email || '', note, status: r.status || 'Draft', total, currency: r.currency || '', data }); if (r.versions.length > 30) r.versions.splice(0, r.versions.length - 30); }
const NUMERIC = /\.(n|rate|km|perKm|days|perDay|extras|qty|price|pax|paid|amount)$|^(adults|children|markup|discountPct)$|^fx\./;
function getPath(obj, path) { return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj); }
function setPath(obj, path, val) { const ks = path.split('.'); let o = obj; for (let i = 0; i < ks.length - 1; i++) { const k = ks[i]; if (o[k] == null) o[k] = /^\d+$/.test(ks[i + 1]) ? [] : {}; o = o[k]; } o[ks[ks.length - 1]] = val; }
function store(el) { const r = UI.edit?.rec; if (!r || el.type === 'file') return; UI.edit.dirty = true;
  if (el.dataset.path) { setPath(r, el.dataset.path, NUMERIC.test(el.dataset.path) && el.value !== '' ? num(el.value) : el.value); { const pm = el.dataset.path.match(/^(\w+)\.(\d+)\.pays\.\d+\.amount$/); if (pm) { const it = (r[pm[1]] || [])[+pm[2]]; if (it) it.paid = (it.pays || []).reduce((a, p) => a + num(p.amount), 0); } } nameSync(r, el.dataset.path); if (el.dataset.path === 'status' && UI.edit?.kind === 'booking') (r.history = r.history || []).push({ at: new Date().toISOString(), by: S.me?.name || '', text: 'Status changed to ' + el.value }); const cm = /^(\w+)\.(\d+)\.conf$/.exec(el.dataset.path); if (cm && UI.edit?.kind === 'booking') { const ln = r[cm[1]]?.[+cm[2]]; if (ln) { ln.bookedBy = el.value ? (S.me?.name || S.user?.email || '') : ''; ln.confAt = el.value ? today() : ''; } } }
  else if (el.dataset.f) { r[el.dataset.f] = el.value;
    if ((el.dataset.f === 'invTerms' || el.dataset.f === 'invoiceDate') && r.invTerms) { const n = r.invTerms === 'Due on receipt' ? 0 : num(String(r.invTerms).replace(/\D/g, '')); r.dueDate = addDays(r.invoiceDate || today(), n); const d = document.querySelector('[data-f="dueDate"]'); if (d) d.value = r.dueDate; } } }
function refreshCalcs() { const q = UI.edit?.rec; if (!q) return; if (UI.edit.kind === 'quote' && Array.isArray(q.route)) syncCost(q);
  document.querySelectorAll('[data-calc]').forEach(el => { const k = el.dataset.calc; if (k.startsWith('room:')) { const [, ref, part] = k.split(':'); el.textContent = calcText('room:' + ref, q)[part]; } else el.innerHTML = calcText(k, q); }); }
document.addEventListener('input', e => { if (e.target.closest?.('#chatForm') && e.target.tagName === 'TEXTAREA') mentionPick(e.target); });
document.addEventListener('input', e => { if (e.target.id === 'agentQ') { UI.agentQ = e.target.value; const pos = e.target.selectionStart; render(); const n = $('#agentQ'); n.focus(); n.setSelectionRange(pos, pos); return; } if (!UI.edit || !e.target.closest('#main')) return; store(e.target); refreshCalcs(); markDirty(); });
document.addEventListener('change', e => {
  const el = e.target;
  if (/\.pays\.\d+\.amount$/.test(el.dataset?.path || '') && UI.edit) { store(el); markDirty(); render(); return; }
  if (el.id === 'contactsIn' && el.files?.[0]) { importContacts(el.files[0]).catch(x => toast('Could not read the file: ' + x.message)); el.value = ''; return; }
  if (el.dataset.actChange && (AGENT_A[el.dataset.actChange] || STUDIO_A[el.dataset.actChange] || RH_A[el.dataset.actChange] || CT_A[el.dataset.actChange] || BOOKS_A[el.dataset.actChange] || AA_ACTS[el.dataset.actChange])) { A[el.dataset.actChange](el.dataset.id, el); return; }
  if (el.dataset.filter) { UI.filter[el.dataset.filter] = el.value; render(); return; }
  if (el.dataset.actChange === 'useItin') { const it = S.itineraries.find(x => x.id === el.value); if (it && UI.edit?.rec) { Object.assign(UI.edit.rec, { itinerary: it.days || '', inclusions: it.inclusions || UI.edit.rec.inclusions || '', exclusions: it.exclusions || UI.edit.rec.exclusions || '' }); render(); toast('Itinerary copied'); } return; }
  if (el.id === 'roleSel' || el.id === 'roleEdit') { const box = el.id === 'roleSel' ? $('#accessBox') : $('#accessEdit'); if (box) box.innerHTML = accessFields({ role: el.value }); return; }
  if (el.id === 'rateFile' && el.files[0]) { readRates(el.files[0]); return; }
  if (el.id === 'chatFile' && el.files.length) { const files = [...el.files]; toast('Uploading…'); (async () => { UI.atts = UI.atts || []; for (const f of files) { try { UI.atts.push(await uploadFile(f)); } catch (e) { toast(e.message || 'Upload failed'); } } drawPend(); toast('Ready to send'); })(); el.value = ''; return; }
  if (el.id === 'dmPick' && el.value) { newDM(el.value).then(id => { location.hash = '#/chat/' + id; }); return; }
  if (el.dataset.actChange === 'taskStatus') { const t = S.tasks.find(x => x.id === el.dataset.id); if (t) save('tasks', { ...t, status: el.value, doneAt: el.value === 'Done' ? new Date().toISOString() : '' }, { silent: true }); return; }
  if (el.classList?.contains('fileIn') && el.files.length && UI.edit) { const path = el.dataset.path, files = [...el.files]; toast('Uploading…'); (async () => { const out = []; for (const f of files) { try { out.push(await uploadFile(f)); } catch (e) { toast((e.message || 'Could not upload') + ': ' + f.name); } } if (!out.length) return; const arr = getPath(UI.edit.rec, path) || []; setPath(UI.edit.rec, path, arr.concat(out)); markDirty(); render(); toast(out.length + ' file' + (out.length === 1 ? '' : 's') + ' added. Press Save to keep them.'); })(); return; }
  if (el.classList?.contains('facePick') && el.files.length) { const uid = el.dataset.uid, emp = el.dataset.emp; toast('Uploading photo…');
    uploadPhotos([el.files[0]]).then(async ([pid]) => { if (!pid) { toast('Please choose a photo (JPG or PNG)'); return; } const { db, doc, updateDoc } = await import('./fb.js'); let ok = 0, err = '';
      if (uid) { try { await updateDoc(doc(db, 'users', uid), { photo: pid }); ok++; const u = S.users.find(x => x.id === uid); if (u) u.photo = pid; if (uid === S.user?.uid) S.me.photo = pid; } catch (e) { err = e.code || e.message; } }
      if (emp) { try { await updateDoc(doc(db, 'employees', emp), { photo: pid }); ok++; const x = S.employees.find(y => y.id === emp); if (x) x.photo = pid; if (UI.edit?.rec?.id === emp) UI.edit.rec.photo = pid; } catch (e) { err = err || e.code || e.message; } }
      if (ok) { toast('Photo saved'); if (uid === S.user?.uid) shell(); render(); } else toast(/permission/i.test(err) ? 'Only an admin or HR can change photos – please ask them' : 'Could not save the photo: ' + err);
    }).catch(e => toast('Could not upload: ' + (e.message || e))); el.value = ''; return; }
  if (el.classList?.contains('photoIn') && el.files.length && UI.edit) { const path = el.dataset.path; toast('Uploading photos…'); uploadPhotos([...el.files]).then(ids => { const arr = getPath(UI.edit.rec, path) || []; setPath(UI.edit.rec, path, arr.concat(ids)); markDirty(); render(); toast(ids.length + ' photo' + (ids.length === 1 ? '' : 's') + ' added'); }).catch(e => { console.error(e); toast('Could not upload: ' + (e.code || e.message)); }); return; }
  if (el.dataset.actChange === 'copyItin' && UI.edit?.rec) { const it = S.itineraries.find(x => x.id === el.value); if (it) { const r = UI.edit.rec; r.program = clone(it.program || []); if (!r.program.length && it.days) r.itinerary = it.days; if (it.inclusions) r.inclusions = it.inclusions; if (it.exclusions) r.exclusions = it.exclusions; markDirty(); render(); toast('Copied: ' + it.title); } return; }
  if (el.classList?.contains('sheetIn') && el.files[0]) { routeSheet(el.files[0], el.dataset.kind); return; }
  if (el.classList?.contains('qbIn') && el.files[0]) { readQB(el.files[0], el.dataset.kind); return; }
  if (UI.edit?.kind === 'quote' && el.id === 'agentPick') { if (/^\+ New agent/.test(el.value)) { A.qAgentNew(''); return; } if (pickAgentFromText(UI.edit.rec, el.value)) { markDirty(); render(); } else if (String(el.value || '').trim().length > 1) A.qAgentNew(el.value.trim()); else toast('Pick the agent from the list'); return; }
  if (!UI.edit || !el.closest('#main')) return;
  store(el); markDirty();
  if (UI.edit.kind === 'booking' && bookingHotelHook(UI.edit.rec, el.dataset.path || '')) { render(); return; }
  if (UI.edit.kind === 'quote' && Array.isArray(UI.edit.rec.route)) { const pth = el.dataset.path || ''; if (pth === 'veh.guide') UI.edit.rec.veh.guide = el.value === '1'; if (costHook(UI.edit.rec, pth)) { render(); return; } }
  // suppliers and rates: the currency follows the destination (and type) until someone picks one by hand
  const fk = el.dataset.f || el.dataset.path || '';
  if (UI.edit.kind === 'agent' && fk === 'country' && !UI.edit.rec.id && !UI.edit.curSet) { UI.edit.rec.currency = countryCur(UI.edit.rec.country); render(); return; }
  if (UI.edit.kind === 'agent' && fk === 'currency') UI.edit.curSet = true;
  if (['supplier', 'rate'].includes(UI.edit.kind)) { const r = UI.edit.rec; if (fk === 'currency') UI.edit.curSet = true; else if ((fk === 'destination' || fk === 'type') && !UI.edit.curSet) { r.currency = destCur(r.destination, r.type); render(); return; } }
  if (el.tagName === 'SELECT' && /(^currency$|\.currency$|^markupMethod$|\.method$)/.test(fk)) render(); else refreshCalcs();
});
function markDirty() { if (UI.edit) UI.edit.dirty = true; const s = $('#saveState'); if (s) s.textContent = 'Unsaved changes'; if (UI.edit?.kind === 'quote') { UI.edit.unsaved = true; UI.edit.ver = (UI.edit.ver || 0) + 1; clearTimeout(UI.qAutoT); UI.qAutoT = setTimeout(quoteAutoSave, 3000); } }
/* quotations save themselves: 3 seconds after each change (each day, hotel or excursion added), and every 60 seconds as a safety net */
async function quoteAutoSave() { const e = UI.edit; if (!e || e.kind !== 'quote' || !e.unsaved || UI.autoSaving || !isStaff()) return; const r = e.rec; if (!r) return; UI.autoSaving = true; const v0 = e.ver || 0;
  try { if (Array.isArray(r.route)) syncCost(r); if ((r.program || []).length) r.itinerary = programText(r); if (!r.no) r.no = await nextNo('pf', 'PF-', 1000); if (!r.status) r.status = 'Draft';
    const id = await save('quotes', r, { silent: true }); if (id && UI.edit === e) { if (!r.id) { r.id = id; history.replaceState(null, '', '#/quote/' + id); LAST_HASH = location.hash; current = parseHash(); } if ((e.ver || 0) === v0) { e.unsaved = false; e.dirty = false; } const s = $('#saveState'); if (s) s.textContent = 'Saved automatically ' + new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); } }
  catch (x) { console.warn('autosave', x); } UI.autoSaving = false; }
setInterval(quoteAutoSave, 60000); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') quoteAutoSave(); });
function bindPage() {
  const d = $('#drop'); if (!d) return;
  d.ondragover = e => { e.preventDefault(); d.classList.add('over'); }; d.ondragleave = () => d.classList.remove('over');
  d.ondrop = e => { e.preventDefault(); d.classList.remove('over'); const f = e.dataTransfer.files[0]; if (!f) return; if ($('#rateFile')) readRates(f); else routeSheet(f, d.dataset.kind); };
}

/* ---------- uploads ---------- */
const isoDate = v => { if (!v) return ''; if (v instanceof Date) return new Date(v.getTime() - v.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); const s = String(v).trim(); let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/); if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`; m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})$/); if (m) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; } return s; };
async function readRates(file) {
  try {
    const XLSX = await import('xlsx');
    // CSV dates stay as text so 01/11/2026 is read day-first, not US-style
    const wb = XLSX.read(await file.arrayBuffer(), { cellDates: true, raw: /\.csv$/i.test(file.name) });
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' });
    const key = (o, names) => { for (const k of Object.keys(o)) { const n = k.toLowerCase().replace(/[^a-z]/g, ''); if (names.includes(n)) return o[k]; } return ''; };
    const out = [], bad = [];
    rows.forEach((o, i) => {
      const r = { type: String(key(o, ['type', 'servicetype', 'category']) || 'Hotel').trim(), destination: String(key(o, ['destination', 'country'])).trim(), city: String(key(o, ['city', 'area', 'location'])).trim(),
        supplier: String(key(o, ['supplier', 'hotel', 'hotelname', 'suppliername'])).trim(), service: String(key(o, ['service', 'roomtype', 'room', 'vehicle', 'description', 'tour'])).trim(), meal: String(key(o, ['meal', 'mealplan', 'board'])).trim().toUpperCase(),
        validFrom: isoDate(key(o, ['validfrom', 'from', 'start'])), validTo: isoDate(key(o, ['validto', 'to', 'end', 'until'])), cost: num(key(o, ['cost', 'rate', 'price', 'net', 'netrate'])), currency: String(key(o, ['currency', 'cur']) || 'USD').trim().toUpperCase(), unit: String(key(o, ['unit', 'per', 'basis'])).trim() || 'per room per night', notes: String(key(o, ['notes', 'remarks', 'note'])).trim() };
      const t = LINE_TYPES.find(x => x.toLowerCase() === r.type.toLowerCase()); r.type = t || (/(transport|car|van|vehicle)/i.test(r.type) ? 'Transfer' : 'Other');
      if (!r.supplier || !r.service || !r.cost) bad.push(i + 2); else out.push(r);
    });
    UI.pendingRates = out;
    $('#ratePreview').innerHTML = `<div style="margin-top:14px"><div class="row"><b>${out.length} rates ready from ${esc(file.name)}</b>${bad.length ? `<span class="tag bad">${bad.length} rows skipped (missing supplier, service or cost): rows ${bad.slice(0, 12).join(', ')}${bad.length > 12 ? '…' : ''}</span>` : ''}<span class="sp"></span><button class="btn p" data-act="importRates" ${out.length ? '' : 'disabled'}>Import ${out.length} rates</button></div>
      <div class="scroll" style="max-height:280px;margin-top:8px"><table><thead><tr><th>Type</th><th>Destination</th><th>Supplier</th><th>Service</th><th>Meal</th><th>Valid</th><th class="num">Cost</th></tr></thead><tbody>${out.slice(0, 50).map(r => `<tr><td>${esc(r.type)}</td><td>${esc(r.destination)}</td><td>${esc(r.supplier)}</td><td>${esc(r.service)}</td><td>${esc(r.meal)}</td><td>${esc(r.validFrom)} → ${esc(r.validTo)}</td><td class="num">${esc(fmt(r.cost, r.currency))}</td></tr>`).join('')}</tbody></table></div></div>`;
  } catch (e) { console.error(e); toast('Could not read that file'); }
}
async function importRates() {
  const rows = UI.pendingRates || []; if (!rows.length) return;
  const supByName = new Map(S.suppliers.map(s => [(s.name || '').toLowerCase(), s.id])); const now = new Date().toISOString();
  let batch = writeBatch(db), n = 0;
  const commit = async () => { if (n) { await batch.commit(); batch = writeBatch(db); n = 0; } };
  try {
    for (const r of rows) {
      const k = r.supplier.toLowerCase(); let sid = supByName.get(k);
      if (!sid) { const ref = doc(collection(db, 'suppliers')); sid = ref.id; supByName.set(k, sid); batch.set(ref, { name: r.supplier, type: r.type === 'Hotel' ? 'Hotel' : r.type === 'Transfer' ? 'Transport' : r.type === 'Guide' ? 'Guide' : 'Activity', destination: r.destination, city: r.city, currency: r.currency, ...(S.me.role === 'dataentry' ? { approved: false, published: false } : {}), createdAt: now, updatedAt: now, createdBy: S.user.uid }); n++; }
      batch.set(doc(collection(db, 'rates')), { ...r, supplierId: sid, ...(S.me.role === 'dataentry' ? { approved: false, published: false } : {}), createdAt: now, updatedAt: now, createdBy: S.user.uid }); n++;
      if (n >= 400) await commit();
    }
    await commit(); toast(`${rows.length} rates imported`); UI.pendingRates = null; render();
  } catch (e) { console.error(e); toast('Import stopped: ' + (e.code || e.message)); }
}
async function readItin(file) {
  try {
    const mammoth = file.name.endsWith('.docx') ? (await import('mammoth/mammoth.browser.js')).default : null;
    let text = mammoth ? (await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value : await file.text();
    text = text.replace(/\n{3,}/g, '\n\n').trim();
    const lines = text.split('\n').map(s => s.trim()).filter(Boolean);
    const title = (lines[0] || file.name.replace(/\.\w+$/, '')).slice(0, 120);
    const nights = num((text.match(/(\d+)\s*nights?/i) || [])[1]);
    const id = await save('itineraries', { title, days: lines.slice(1).join('\n'), nights: nights || '', destination: (['Sri Lanka', 'Maldives', 'Bali', 'Thailand', 'Malaysia', 'Turkey', 'Lebanon', 'Philippines', 'Indonesia', 'UAE'].find(d => text.includes(d)) || ''), currency: 'USD', published: false, source: file.name }, { silent: true });
    if (id) { toast('Draft created. Check it, then publish'); location.hash = '#/itinerary/' + id; }
  } catch (e) { console.error(e); toast('Could not read that file'); }
}

/* ---------- Excel import: offers and itineraries ---------- */
function routeSheet(file, kind) { if (/\.(docx|txt)$/i.test(file.name)) return readItin(file); readSheet(file, kind); }
async function sheetRows(file) { const XLSX = await import('xlsx'); const wb = XLSX.read(await file.arrayBuffer(), { cellDates: true, raw: /\.csv$/i.test(file.name) }); return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' }); }
const pick = (o, names) => { for (const k of Object.keys(o)) { const n = k.toLowerCase().replace(/[^a-z]/g, ''); if (names.includes(n)) return String(o[k] instanceof Date ? isoDate(o[k]) : o[k]).trim(); } return ''; };
const urls = v => String(v || '').split(/[\s,;]+/).filter(u => /^https:\/\//.test(u));
const yes = v => /^(y|yes|true|1|publish|published)$/i.test(String(v).trim());
async function readSheet(file, kind) {
  try {
    const rows = await sheetRows(file); let out = [];
    if (kind === 'offers') out = rows.map(o => ({ title: pick(o, ['title', 'offer', 'name']), destination: pick(o, ['destination', 'country']), priceFrom: num(pick(o, ['pricefrom', 'price', 'from'])), currency: (pick(o, ['currency', 'cur']) || 'AED').toUpperCase(), validTo: isoDate(pick(o, ['bookby', 'validto', 'validuntil', 'until'])), travel: pick(o, ['travelwindow', 'travel', 'traveldates']), body: pick(o, ['details', 'description', 'body', 'text']), photos: urls(pick(o, ['photourls', 'photos', 'photo', 'images', 'image'])), published: yes(pick(o, ['publish', 'published'])) })).filter(x => x.title);
    if (kind === 'dayplans') out = rows.map(o => ({ title: pick(o, ['title', 'day', 'name']), destination: pick(o, ['destination', 'country']), city: pick(o, ['city', 'area']), overnight: pick(o, ['overnight', 'stay']), meals: pick(o, ['meals']), description: pick(o, ['description', 'details', 'text']), photos: urls(pick(o, ['photourls', 'photos', 'photo', 'images', 'image'])) })).filter(x => x.title);
    if (kind === 'itineraries') { const map = new Map();
      rows.forEach(o => { const t = pick(o, ['title', 'itinerary', 'name']); if (!t) return; let it = map.get(t); if (!it) { it = { title: t, code: pick(o, ['code']), destination: pick(o, ['destination', 'country']), nights: num(pick(o, ['nights'])) || '', priceFrom: num(pick(o, ['pricefrom', 'price'])) || '', currency: (pick(o, ['currency']) || 'USD').toUpperCase(), validTo: isoDate(pick(o, ['validuntil', 'validto'])), summary: pick(o, ['summary', 'overview']), hotels: pick(o, ['hotels']), inclusions: pick(o, ['inclusions']), exclusions: pick(o, ['exclusions']), published: yes(pick(o, ['publish', 'published'])), photos: [], program: [], _days: [] }; map.set(t, it); }
        const day = pick(o, ['day']), dt = pick(o, ['daytitle']), txt = pick(o, ['daybyday', 'description', 'program', 'programme', 'details']), ph = urls(pick(o, ['photourls', 'photos', 'photo', 'images', 'image']));
        if (dt || (day && txt)) it.program.push({ title: dt || `Day ${day}`, description: txt, overnight: pick(o, ['overnight']), meals: pick(o, ['meals']), photos: ph }); else { if (txt) it._days.push(day ? `Day ${day} – ${txt}` : txt); if (ph.length) it.photos.push(...ph); } });
      out = [...map.values()].map(({ _days, ...it }) => { const r = { ...it, days: _days.join('\n') }; if (r.program.length) { r.days = programText(r); if (!r.photos.length) r.photos = (r.program.find(d => d.photos.length)?.photos || []).slice(0, 1); } return r; }); }
    UI.pendingSheet = { kind, out };
    $('#sheetPreview').innerHTML = `<div style="margin-top:14px"><div class="row"><b>${out.length} ${kind} ready from ${esc(file.name)}</b><span class="sp"></span><button class="btn p" data-act="importSheet" ${out.length ? '' : 'disabled'}>Import ${out.length}</button></div>
      <div class="scroll" style="max-height:260px;margin-top:8px"><table><thead><tr><th>Title</th><th>Destination</th><th>Price from</th><th>Publish</th></tr></thead><tbody>${out.slice(0, 40).map(x => `<tr><td>${esc(x.title)}</td><td>${esc(x.destination)}</td><td>${x.priceFrom ? esc(fmt(x.priceFrom, x.currency)) : ''}</td><td>${x.published ? 'Yes' : 'Draft'}</td></tr>`).join('')}</tbody></table></div></div>`;
  } catch (e) { console.error(e); toast('Could not read that file'); }
}
async function importSheet() {
  const p = UI.pendingSheet; if (!p?.out.length) return; const now = new Date().toISOString(); let batch = writeBatch(db), n = 0;
  try { for (const x of p.out) { batch.set(doc(collection(db, p.kind)), { ...x, ...(S.me.role === 'dataentry' ? { approved: false, published: false } : {}), createdAt: now, updatedAt: now, createdBy: S.user.uid }); if (++n >= 400) { await batch.commit(); batch = writeBatch(db); n = 0; } } if (n) await batch.commit(); toast(`${p.out.length} ${p.kind} imported`); UI.pendingSheet = null; render(); }
  catch (e) { console.error(e); toast('Import stopped: ' + (e.code || e.message)); }
}

/* ---------- QuickBooks import ---------- */
async function readQB(file, kind) {
  try {
    const rows = await sheetRows(file); let out = [];
    if (kind === 'customers') out = rows.map(o => { const name = pick(o, ['customer', 'name', 'displayname', 'company', 'companyname', 'customerfullname']); const ex = S.agents.find(a => (a.name || '').toLowerCase() === name.toLowerCase());
      return { name, email: pick(o, ['email', 'emailaddress']), phone: pick(o, ['phone', 'phonenumbers', 'mobile']), address: pick(o, ['billingaddress', 'billaddress', 'address', 'fulladdress']), currency: pick(o, ['currency']).toUpperCase().slice(0, 3), trn: pick(o, ['taxregno', 'trn', 'taxid', 'taxnumber']), ex }; }).filter(x => x.name);
    if (kind === 'payments') out = rows.map(o => { const ref = pick(o, ['invoiceno', 'invoicenumber', 'num', 'no', 'refno', 'reference', 'invoice', 'appliedto']); const amount = Math.abs(num(String(pick(o, ['amount', 'paymentamount', 'total'])).replace(/[^0-9.\-]/g, ''))); const date = isoDate(pick(o, ['date', 'paymentdate', 'transactiondate']));
      const b = S.bookings.find(x => x.invoiceNo && ref && (x.invoiceNo === ref || ref.includes(x.invoiceNo)));
      const dup = b && (b.payments || []).some(p => p.date === date && Math.abs(num(p.amount) - amount) < .01);
      return { ref, amount, date, method: pick(o, ['paymentmethod', 'method']) || 'Bank transfer', memo: pick(o, ['memo', 'description']), b, dup }; }).filter(x => x.amount);
    UI.pendingQB = { kind, out };
    const head = kind === 'customers' ? ['Customer', 'Email', 'Currency', 'Action'] : ['Date', 'Invoice', 'Amount', 'Match'];
    const body = out.slice(0, 60).map(x => kind === 'customers' ? `<tr><td>${esc(x.name)}</td><td>${esc(x.email)}</td><td>${esc(x.currency)}</td><td>${x.ex ? tagFor('Sent').replace(/>[^<]+</, '>Update<') : tagFor('Active').replace(/>[^<]+</, '>New agent<')}</td></tr>`
      : `<tr><td>${esc(x.date)}</td><td>${esc(x.ref)}</td><td class="num">${esc(fmt(x.amount))}</td><td>${!x.b ? '<span class="tag bad">No invoice found</span>' : x.dup ? '<span class="tag gr">Already recorded</span>' : '<span class="tag ok">' + esc(x.b.no) + '</span>'}</td></tr>`).join('');
    const ready = kind === 'customers' ? out.length : out.filter(x => x.b && !x.dup).length;
    $('#qbPreview').innerHTML = `<div class="card" style="margin-top:14px"><div class="row"><b>${ready} ${kind === 'customers' ? 'customers' : 'payments'} ready to import</b><span class="sp"></span><button class="btn p" data-act="importQB" ${ready ? '' : 'disabled'}>Import ${ready}</button></div><div class="scroll" style="max-height:300px;margin-top:8px"><table><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div></div>`;
  } catch (e) { console.error(e); toast('Could not read that file'); }
}
async function importQB() {
  const p = UI.pendingQB; if (!p) return; let n = 0;
  if (p.kind === 'customers') for (const x of p.out) { const { ex, ...d } = x; const clean = Object.fromEntries(Object.entries(d).filter(([, v]) => v)); if (ex) await save('agents', { ...ex, ...clean }, { silent: true }); else await save('agents', { ...clean, company: curCo() || cfg().companies[0]?.id || '', currency: clean.currency || 'USD', type: 'Travel Agent', creditDays: 0 }, { silent: true }); n++; }
  if (p.kind === 'payments') { const byB = new Map(); for (const x of p.out) { if (!x.b || x.dup) continue; const cur = byB.get(x.b.id) || clone(x.b); cur.payments = cur.payments || []; cur.payments.push({ date: x.date, amount: x.amount, method: x.method, ref: 'QuickBooks ' + (x.memo || x.ref) }); byB.set(x.b.id, cur); n++; }
    for (const b of byB.values()) { await save('bookings', b, { silent: true }); await savePortalCopy(b); } }
  toast(`${n} imported from QuickBooks`); UI.pendingQB = null; render();
}

/* ---------- QuickBooks CSV ---------- */
const qd = d => { if (!d) return ''; const [y, m, dd] = d.split('-'); return `${dd}/${m}/${y}`; };
function qbExport(kind) {
  const co = curCo(); if (!co && kind !== 'cust') { toast('Choose one company at the top first'); return; }
  const from = $('#qbFrom').value, to = $('#qbTo').value; const inR = d => (!from || d >= from) && (!to || d <= to);
  const bk = S.bookings.filter(b => b.company === co && b.status !== 'Cancelled'); const short = coById(co).short || 'all'; let rows;
  if (kind === 'inv') { rows = [['*InvoiceNo', '*Customer', '*InvoiceDate', '*DueDate', 'Memo', 'Item(Product/Service)', 'ItemDescription', 'ItemQuantity', 'ItemRate', '*ItemAmount', 'Currency']];
    bk.filter(b => inR(b.invoiceDate || '')).forEach(b => flatLines(b).forEach(l => rows.push([b.invoiceNo, agentName(b.agent), qd(b.invoiceDate), qd(b.dueDate || b.invoiceDate), `${b.no} ${b.lead || ''}`, 'Tour package - ' + l.type, (l.desc || l.type) + (l.date ? ' ' + l.date : ''), 1, l.sell.toFixed(2), l.sell.toFixed(2), b.currency]))); }
  if (kind === 'pay') { rows = [['Date', 'Customer', 'InvoiceNo', 'Amount', 'PaymentMethod', 'Reference', 'Currency']]; bk.forEach(b => (b.payments || []).filter(p => inR(p.date || '')).forEach(p => rows.push([qd(p.date), agentName(b.agent), b.invoiceNo, num(p.amount).toFixed(2), p.method, p.ref, b.currency]))); }
  if (kind === 'bills') { rows = [['BillNo', 'Supplier', 'BillDate', 'DueDate', 'Account', 'LineDescription', 'LineAmount', 'Currency']]; bk.filter(b => inR(b.arrival || '')).forEach(b => flatLines(b).forEach((l, i) => { if (!l.supplier) return; rows.push([`${b.no}-${i + 1}`, supName(l.supplier, l), qd(l.date || b.arrival), qd(l.date || b.arrival), 'Cost of sales - ' + l.type, `${l.desc || ''}${l.conf ? ' Conf ' + l.conf : ''}`, l.netLocal.toFixed(2), l.currency]); })); }
  if (kind === 'cust') { rows = [['Name', 'Company', 'Email', 'Phone', 'Billing Address', 'Currency', 'Tax Reg No']]; S.agents.filter(a => !co || a.company === co).forEach(a => rows.push([a.name, a.name, a.email, a.phone, (a.address || '').replace(/\n/g, ' '), a.currency, a.trn])); }
  if (rows.length < 2) { toast('Nothing in this date range'); return; }
  download(`quickbooks-${kind}-${short}-${today()}.csv`, csv(rows));
}

function drawPend() { const p = $('#pendAtts'); if (p) p.innerHTML = (UI.atts || []).map((a, i) => `<span class="chip">${esc(a.name)} <button type="button" data-act="rmAtt" data-id="${i}" aria-label="Remove">✕</button></span>`).join(''); }

/* ---------- access ---------- */
function readAccess(box, role) {
  const sections = [...box.querySelectorAll('input[name=sec]:checked')].map(i => i.value);
  const allCo = cfg().companies.map(c => c.id); const cos = [...box.querySelectorAll('input[name=co]:checked')].map(i => i.value);
  return { sections: role === 'admin' ? ROLE_PRESETS.admin : sections, companies: cos.length === allCo.length ? [] : cos };
}

/* ---------- actions ---------- */
const A = MORE_A; setAmendHost(A); UI.saveQuote = () => A.saveQuote(); UI.toBooking = () => A.toBooking();
Object.assign(A, AA_ACTS, WL_A, IB_A, PKG_A, PEOPLE_A, SIG_A, FU_A, ML_A, BV_A, HRPT_A, AGENTBK_A, CHAT_A, QM_A, WA_A);
for (const k of ['saveQuote', 'saveBooking', 'saveSimple']) { const f = A[k]; if (f) A[k] = async function (...a) { for (let w = 0; UI.autoSaving && w < 50; w++) await new Promise(res => setTimeout(res, 100)); clearTimeout(UI.qAutoT); const e = UI.edit; const before = e?.rec ? JSON.stringify(e.rec).length : 0; const r = await f.apply(this, a); if (e && (e.rec?.id || !before)) e.dirty = false; return r; }; }
Object.assign(A, {
  menu() { const sub = $('#sub'); if (!sub) return; const open = !sub.classList.contains('open');
    if (open && innerWidth <= 960) { // phone: one drawer with every section and its pages
      const cur = (location.hash || '').replace(/^#\/?/, '').split('?')[0];
      sub.innerHTML = `<div class="mdrawer-h"><b>Menu</b><button class="btn s" data-act="menu" aria-label="Close menu">✕</button></div>` + mods().map(m => `<details class="mgrp" ${m.items.some(([h]) => h === cur) ? 'open' : ''}><summary>${ico(m.icon)}<span>${esc(m.label)}</span></summary><div class="subbox">${m.items.filter(([h]) => UI.canHR || !HR_ONLY.includes(h)).map(([h, l]) => `<a href="#/${h}" class="${h === cur ? 'on' : ''}">${esc(l)}</a>`).join('')}</div></details>`).join('');
      document.body.classList.add('mdrawer'); }
    else document.body.classList.remove('mdrawer');
    sub.classList.toggle('open', open); },
  async logout() { try { await wlSignOut('signout'); } catch (e) { } signOut(auth); location.hash = ''; },
  addSupContact() { const r = UI.edit.rec; r.contacts = r.contacts || []; r.contacts.push({ role: r.contacts.length ? 'Reservations' : 'Sales', name: '', email: '', phone: '', whatsapp: '' }); markDirty(); render(); },
  delSupContact(k) { const r = UI.edit.rec; (r.contacts || []).splice(+k, 1); markDirty(); render(); },
  async forgot() { const em = document.querySelector('#loginForm [name=email]').value.trim(); if (!em) { $('#loginErr').textContent = 'Type your email first.'; return; } await forgotMail(em); $('#loginErr').textContent = 'If that email has a login, a reset link is on its way.'; },
  async myReset() { try { await pwMail(S.me.email, 'reset'); toast('Reset link sent to ' + S.me.email); } catch (e) { toast('Could not send the email'); } },
  closeModal, docLang,
  // saving the priced itinerary of a quotation counts as sending it: it starts the 24-hour follow-up clock
  pdfDoc() { pdfDoc(); },
  pdfSave() { pdfSave(); },
  printDoc() { printDoc(); const e = UI.edit; if (e?.kind === 'quote' && e.rec?.id && /Draft/.test(e.rec.status || 'Draft') && /itinPrice|quotePrice/.test(document.querySelector('#mbar b')?.textContent ? (UI.lastDocKind || '') : '')) { e.rec.status = 'Sent'; e.rec.sentAt = new Date().toISOString(); save('quotes', e.rec, { silent: true }); } }, arEdit, arBack, arSave,
  filter(id, el) { UI.filter[el.dataset.k] = id; render(); },
  tab(id, el) { UI.tab[el.dataset.k] = id; render(); },
  emailReceipt(i) { const b = UI.edit?.rec; if (!b) return; const p = (b.payments || [])[+i]; if (!p || !num(p.amount)) return toast('Add the payment amount first.'); const co = coById(b.company) || {}; const ag = S.agents.find(a => a.id === b.agent) || {};
    const d = receiptDoc(b, +i); if (!d) return; if (!p.receiptNo) { p.receiptNo = d.fn; markDirty(); }
    const to = b.direct ? (b.clientEmail || '') : (ag.accountsEmail || ag.email || ''); const dear = b.direct ? (b.clientName || b.lead || 'guest') : (ag.contact || ag.name || 'partner');
    const su = `Payment receipt ${d.fn} – ${b.no || ''}`; const body = [`Dear ${dear},`, '', `Thank you for your payment of ${fmt(num(p.amount), b.currency)}${p.method ? ' by ' + p.method : ''} for tour ${b.no || ''}. Please find the payment receipt attached.`, '', (sigText(co.id) ? 'Best regards,\n' + sigText(co.id) : co.emailSign || `Best regards,\n${co.name || ''}`)].join('\n');
    if (!cfg().mailServer) { showDoc(d); toast('System email is not set up yet – the receipt is shown so you can download it.'); return; }
    UI.mailDoc = { kind: 'receipt', co: co.id, idx: +i }; openModal('Email the payment receipt', `<div style="display:grid;gap:10px"><label>To<input id="mdTo" type="email" value="${esc(to)}"></label><label>Copy to<input id="mdCc" value=""></label><label>Subject<input id="mdSubj" value="${esc(su)}"></label><label>Message<textarea id="mdBody" style="min-height:200px">${esc(body)}</textarea></label><p class="note" style="margin:0">The payment receipt goes as a PDF attachment, sent by the system from ${esc(co.emailFrom || '')}.</p><div class="row"><span class="sp"></span><button class="btn" data-act="receiptDoc" data-id="${+i}">View receipt</button><button class="btn" data-act="closeModal">Cancel</button><button class="btn p" data-act="mailDocSend">Send email</button></div></div>`); },
  doc(kind) { UI.lastDocKind = kind; showDoc(buildDoc(kind, UI.edit.rec)); },
  receiptDoc(i) { const d = receiptDoc(UI.edit.rec, +i); if (!d) return; if (!UI.edit.rec.payments[+i].receiptNo) { UI.edit.rec.payments[+i].receiptNo = d.fn; markDirty(); } showDoc(d); },
  creditDoc(i) { const d = creditNoteDoc(UI.edit.rec, +i); if (!d) return; if (!UI.edit.rec.credits[+i].no) { UI.edit.rec.credits[+i].no = d.fn; markDirty(); } showDoc(d); },
  payslip() { const e = UI.edit.rec; if (!e?.id) { toast('Save the employee first'); return; } const m = new Date(); m.setUTCDate(0); const mm = m.toISOString().slice(0, 7);
    openModal('Salary slip — ' + (e.name || ''), `<div class="grid"><label>Month<input id="psMonth" type="month" value="${mm}"></label><label>Paid from <span class="note">empty = 1st of month</span><input id="psFrom" type="date"></label><label>Paid to <span class="note">empty = month end</span><input id="psTo" type="date"></label><label>Unpaid leave days<input id="psUnpaid" type="number" step="any" value="0"></label><label>Unpaid leave note<input id="psUnpaidNote" placeholder="29–31 October"></label><label>Additions (commission, bonus)<input id="psAdd" type="number" step="any" value="0"></label><label>Additions note<input id="psAddNote"></label><label>Deductions (advance, fines)<input id="psDed" type="number" step="any" value="0"></label><label>Deductions note<input id="psDedNote"></label></div><label style="margin-top:8px">Note on the slip<input id="psNote"></label>${(e.payslips || []).length ? `<p class="note" style="margin-top:10px">Issued before: ${(e.payslips || []).map(x => esc(x.month) + ' (' + esc(fmt(x.net, e.salaryCur || '')) + ')').join(' · ')}</p>` : ''}`, `<button class="btn p" data-act="payslipGo">Make salary slip</button>`); },
  async payslipGo() { const e = UI.edit.rec; const v = id => $('#' + id)?.value || ''; const p = { month: v('psMonth'), from: v('psFrom'), to: v('psTo'), unpaid: v('psUnpaid'), unpaidNote: v('psUnpaidNote'), additions: v('psAdd'), addNote: v('psAddNote'), deductions: v('psDed'), dedNote: v('psDedNote'), note: v('psNote') };
    const d = salarySlip(e, p); e.payslips = [...(e.payslips || []).filter(x => x.month !== p.month), { ...p, net: d.net, date: today() }]; await save('employees', e, { silent: true }); showDoc(d); },
  agentItin(id) { const i = S.itineraries.find(x => x.id === id); if (i) showDoc(buildDoc('itinPlain', { ...i, program: i.program || [] })); },
  myStatement() { showDoc(statement(S.me.agentId)); },
  agentDoc(id, el) { const b = S.bookings.find(x => x.id === id); if (b) showDoc(buildDoc(el.dataset.k, b)); },
  stmtOf(id) { showDoc(statement(id)); },
  stmt() { const a = $('#stmtAgent').value; if (!a) { toast('Choose an agent'); return; } showDoc(statement(a, $('#stmtFrom')?.value || '', $('#stmtTo')?.value || '')); },
  qb(kind) { qbExport(kind); },
  step(i, el) { const q = UI.edit?.rec; const to = +i;
    if (q && Array.isArray(q.route)) { if (to === 2) syncHotels(q); if (to === 4 && !(q.program || []).length) q.program = daysFromRoute(q); }
    UI.step = to; render(); scrollTo(0, 0); if (el?.dataset?.save && q && q.agent) A.saveQuote(); },
  rmAtt(i) { UI.atts.splice(+i, 1); drawPend(); },
  addLink() { openModal('Share a Google Drive link', `<form id="linkForm" style="display:grid;gap:12px"><label>Link<input name="url" required placeholder="https://drive.google.com/…"></label><label>Name<input name="name" placeholder="Hotel contract 2027"></label><div class="row"><span class="sp"></span><button class="btn p">Add to message</button></div></form>`); },
  viewPhoto(id) { openModal('Photo', `<div style="text-align:center">${`<img data-photo="${esc(id)}" style="max-width:100%;border-radius:12px">`}</div>`); hydratePhotos($('#mbody')); },
  dlFile(id) { toast('Downloading…'); downloadFile(id); },
  newTask(_, el) { const pre = {}; if (el?.dataset.ref) Object.assign(pre, { ref: el.dataset.ref, refType: el.dataset.reftype, refLabel: el.dataset.reflabel }); else if (current.name === 'chat' && chatState.open) { const c = chatState.channels.get(chatState.open); Object.assign(pre, { channel: chatState.open, ref: c?.ref || '', refType: c?.refType || '', refLabel: c?.ref ? c.name : '' }); } openModal('New task', taskForm(pre)); },
  taskFromMsg(mid) { const m = chatState.msgs.find(x => x.id === mid); const c = chatState.channels.get(chatState.open); openModal('Make a task', taskForm({ title: (m?.text || '').slice(0, 120), notes: m?.text || '', channel: chatState.open, ref: c?.ref || '', refType: c?.refType || '', refLabel: c?.ref ? c.name : '' })); },
  toggleTask(id) { const t = S.tasks.find(x => x.id === id); if (!t) return; const done = t.status !== 'Done'; save('tasks', { ...t, status: done ? 'Done' : 'Open', doneAt: done ? new Date().toISOString() : '' }, { silent: true }); toast(done ? 'Done' : 'Reopened'); },
  async saveEmployee() { const r = UI.edit.rec; if (!r.name) { toast('Name is needed'); return; } const id = await save('employees', r); if (id) location.hash = '#/employees'; },
  async leaveDecide(id, el) { const l = S.leaves.find(x => x.id === id); if (!l) return; await save('leaves', { ...l, status: el.dataset.k, decidedBy: S.user.uid, decidedAt: new Date().toISOString() }, { silent: true }); toast('Leave ' + el.dataset.k.toLowerCase()); },
  async checkIn() { const e = myEmployee(); if (!e) return; const t = new Date(); await save('attendance', { id: e.id + '_' + today(), employeeId: e.id, userId: S.user.uid, date: today(), in: t.toTimeString().slice(0, 5) }, { silent: true }); toast('Checked in'); },
  async checkOut() { const e = myEmployee(); const a = e && S.attendance.find(x => x.employeeId === e.id && x.date === today()); if (!a) return; await save('attendance', { ...a, out: new Date().toTimeString().slice(0, 5) }, { silent: true }); toast('Checked out'); },
  rmFile(i, el) { if (!confirm('Remove this file?')) return; const arr = getPath(UI.edit.rec, el.dataset.k) || []; arr.splice(+i, 1); markDirty(); render(); },
  openFile(i, el) { const f = (getPath(UI.edit.rec, el.dataset.k) || [])[+i]; if (!f) return; if (f.kind === 'photo') A.viewPhoto(f.id); else { toast('Opening ' + (f.name || 'file') + '…'); downloadFile(f.id); } },
  bkAmendH(i) { UI.bkAmend = UI.bkAmend === +i ? -1 : +i; const h = (UI.edit.rec.hotels || [])[+i]; if (h) { h.rooms = h.rooms || {}; if (!h.category && h.catSel && h.catSel !== '_other') h.category = h.catSel; } render(); },
  supPayOpen(id) { UI.supPay = UI.supPay === id ? '' : id; const [k, i] = id.split('.'); const it = (UI.edit.rec[k] || [])[+i]; if (it && !Array.isArray(it.pays)) { it.pays = num(it.paid) > 0 ? [{ date: it.paidDate || '', amount: num(it.paid), method: '', ref: '', files: [] }] : []; } render(); },
  supPayAdd(id) { const [k, i] = id.split('.'); const it = (UI.edit.rec[k] || [])[+i]; if (!it) return; it.pays = it.pays || []; it.pays.push({ date: today(), amount: '', method: 'Bank transfer', ref: '', files: [] }); markDirty(); render(); },
  supPayDel(j, el) { const [k, i] = el.dataset.k.split('.'); const it = (UI.edit.rec[k] || [])[+i]; if (!it?.pays || !confirm('Remove this payment?')) return; it.pays.splice(+j, 1); it.paid = it.pays.reduce((a, p) => a + num(p.amount), 0); markDirty(); render(); },
  rmPhoto(i, el) { const arr = getPath(UI.edit.rec, el.dataset.k) || []; arr.splice(+i, 1); markDirty(); render(); },
  addPhotoUrl(_, el) { const inp = el.parentElement.querySelector('.urlIn'); const u = (inp?.value || '').trim(); if (!/^https:\/\//.test(u)) { toast('Paste a web address starting with https://'); return; } const arr = getPath(UI.edit.rec, el.dataset.k) || []; setPath(UI.edit.rec, el.dataset.k, arr.concat(u)); markDirty(); render(); },
  pickDays() { openModal('Add days from your day plans', `<div id="dpBody">${dayPicker(UI.edit.rec)}</div>`); const wire = () => { $('#dpq').oninput = () => { const v = $('#dpq').value; $('#dpBody').innerHTML = dayPicker(UI.edit.rec, v); wire(); hydratePhotos($('#dpBody')); const q = $('#dpq'); q.focus(); q.setSelectionRange(v.length, v.length); }; }; wire(); hydratePhotos($('#dpBody')); },
  addDayPlan(id) { const d = S.dayplans.find(x => x.id === id); if (!d) return; const r = UI.edit.rec; (r.program = r.program || []).push({ dayId: d.id, title: d.title || '', description: d.description || '', overnight: d.overnight || '', meals: d.meals || '', photos: (d.photos || []).slice() }); markDirty(); toast('Day ' + r.program.length + ': ' + d.title); render(); },
  addDay() { const r = UI.edit.rec; (r.program = r.program || []).push({ title: '', description: '', overnight: '', meals: '', photos: [] }); markDirty(); render(); },
  moveDay(i, el) { const r = UI.edit.rec; i = +i; const j = i + +el.dataset.k; if (j < 0 || j >= r.program.length) return; [r.program[i], r.program[j]] = [r.program[j], r.program[i]]; markDirty(); render(); },
  rmDay(i) { UI.edit.rec.program.splice(+i, 1); markDirty(); render(); },
  async saveDayPlan() { const r = UI.edit.rec; if (!r.title) { toast('Title is needed'); return; } const id = await save('dayplans', r); if (id) location.hash = '#/dayplans'; },
  pickAgent(id) { const q = UI.edit.rec; q.agent = id; const ag = S.agents.find(a => a.id === id); if (ag) { q.currency = ag.currency || q.currency; if (ag.company) q.company = ag.company; } markDirty(); render(); },
  multiDestOn() { UI.multiDest = true; render(); },
  toggleDest(d) { const q = UI.edit.rec; q.destinations = q.destinations || []; const i = q.destinations.indexOf(d); const empty = !(q.route || []).some(x => x.to) && !(q.hotels || []).some(h => h.name); if (i >= 0) q.destinations.splice(i, 1); else if (empty && q.destinations.length === 1 && !UI.multiDest) q.destinations = [d]; else q.destinations.push(d); q.destination = q.destinations[0] || ''; markDirty(); render(); },
  setIncl(v, el) { UI.edit.rec[el.dataset.k] = v === '1'; markDirty(); render(); },
  addItem(_, el) { const q = UI.edit.rec; const k = el.dataset.k; const cur = q.currency || 'AED'; const pax = num(q.adults) + num(q.children);
    const item = { hotels: { name: '', category: 'Standard', meal: 'BB', checkIn: q.arrival || '', checkOut: q.departure || '', currency: 'USD', dest: (q.destinations || [])[0] || 'Sri Lanka', rooms: {} }, activities: { date: q.arrival || '', name: '', per: 'person', pax: pax || 1, price: '', currency: 'USD' }, misc: { date: '', desc: '', qty: 1, price: '', currency: cur }, payments: { date: today(), amount: '', method: 'Bank transfer', ref: '' }, credits: { date: today(), amount: '', reason: '', refund: '' } }[k];
    (q[k] = q[k] || []).push(item); markDirty(); render(); },
  rmItem(i, el) { UI.edit.rec[el.dataset.k].splice(+i, 1); markDirty(); render(); },
  addTransport(dest) { const q = UI.edit.rec; const saved = S.rates.filter(x => x.approved !== false && ['Transfer', 'Tour'].includes(x.type) && (!x.destination || x.destination === dest));
    openModal('Add transport — ' + dest, `<div class="grid" style="grid-template-columns:1fr"><label>Pricing method<select id="trMethod"><option value="mileage">Mileage — per km or day</option><option value="fixed">Fixed-price transfer or tour</option><option value="package">Resort package — per person</option></select></label>
      <label>Route / saved rate<select id="trRate"><option value="">Custom (enter manually)</option>${saved.map(x => `<option value="${esc(x.id)}">${esc(x.supplier)} · ${esc(x.service)} · ${esc(fmt(x.cost, x.currency))} ${esc(x.unit || '')}</option>`).join('')}</select></label>
      <p class="note">A saved rate fills the line. Everything stays editable on this costing only.</p><div class="row"><span class="sp"></span><button class="btn" data-act="closeModal">Cancel</button><button class="btn p" data-act="confirmTransport" data-id="${esc(dest)}">Add line</button></div></div>`); },
  confirmTransport(dest) { const q = UI.edit.rec; const method = $('#trMethod').value; const x = S.rates.find(r => r.id === $('#trRate').value); const pax = num(q.adults) + num(q.children);
    const t = { dest, method, date: q.arrival || '', desc: x ? x.service : '', supplierId: x?.supplierId || '', currency: x?.currency || 'USD' };
    if (method === 'fixed') Object.assign(t, { qty: 1, price: x ? x.cost : '' }); else if (method === 'package') Object.assign(t, { pax: pax || 1, price: x ? x.cost : '' }); else Object.assign(t, { vehicle: '', km: '', perKm: /km/i.test(x?.unit || '') ? x.cost : '', days: '', perDay: /day/i.test(x?.unit || '') ? x.cost : '', extras: '' });
    (q.transport = q.transport || []).push(t); closeModal(); markDirty(); render(); },
  pickRates(_, el) { const k = el.dataset.k; const titles = { hotels: 'Add from rate database', activities: 'Browse activities' }; openModal(titles[k] || 'Rates', `<div id="rpBody">${ratePicker(UI.edit.rec, k)}</div>`); const wire = () => { $('#rpq').oninput = () => { const v = $('#rpq').value; $('#rpBody').innerHTML = ratePicker(UI.edit.rec, k, v); wire(); const q = $('#rpq'); q.focus(); q.setSelectionRange(v.length, v.length); }; }; wire(); },
  addRate(id, el) { const x = S.rates.find(r => r.id === id); const q = UI.edit.rec; if (!x) return; const k = el.dataset.k; const pax = num(q.adults) + num(q.children);
    if (k === 'hotels') q.hotels.push({ name: x.supplier, supplierId: x.supplierId || '', category: x.service, meal: x.meal || 'BB', checkIn: q.arrival || '', checkOut: q.departure || '', currency: x.currency, dest: x.destination || (q.destinations || [])[0] || '', rooms: { DBL: { n: 1, rate: x.cost } }, rateId: x.id });
    else q.activities.push({ date: q.arrival || '', name: x.service + (x.supplier ? ' — ' + x.supplier : ''), supplierId: x.supplierId || '', per: /person|pax/i.test(x.unit || '') ? 'person' : 'group', pax: pax || 1, price: x.cost, currency: x.currency, rateId: x.id });
    closeModal(); markDirty(); render(); toast('Added: ' + (x.supplier || x.service)); },
  async saveQuote() { const r = UI.edit.rec; if (r.status === 'Sent' && !r.sentAt) r.sentAt = new Date().toISOString(); if (r.status === 'Sent' && r.sentRev !== num(r.rev)) { r.sentRev = num(r.rev); qSnap(r, 'Sent to agent'); } if (Array.isArray(r.route)) syncCost(r); if (!Array.isArray(r.route) && !destsOk(r.company, r.destinations)) { toast('Curative books Sri Lanka and the Maldives only. Choose Le Ceylan as the company.'); return; } if ((r.program || []).length) r.itinerary = programText(r); if (!r.no) r.no = await nextNo('pf', 'PF-', 1000); const id = await save('quotes', r); if (!id) return; if (!r.id) { r.id = id; history.replaceState(null, '', '#/quote/' + id); current = parseHash(); }
    if (r.request) { const q = S.requests.find(x => x.id === r.request); if (q && !q.quote) await save('requests', { ...q, quote: id, status: 'Quoted' }, { silent: true }); } learnRates(r).catch(() => { }); if (UI.edit) UI.edit.unsaved = false; render(); },
  qAmend() { const r = UI.edit.rec; if (!r.id) { toast('Save the quotation first'); return; } openModal('Amend quotation ' + esc(r.no || ''), `<p class="note">The current version is kept in the history (Rev ${num(r.rev)}). You then change the quotation and send it again as Rev ${num(r.rev) + 1}.</p><label>What does the agent want to change?<textarea id="qAmNote" rows="3" placeholder="e.g. Change Kandy hotel to Earl's Regency, add 1 night in Ella"></textarea></label><div class="row" style="margin-top:12px"><span class="sp"></span><button class="btn p" data-act="qAmendGo">Start amendment</button></div>`); },
  async qAmendGo() { const r = UI.edit.rec; const note = ($('#qAmNote')?.value || '').trim(); if (!note) { toast('Write what the agent asked to change'); return; } qSnap(r, 'Before amendment: ' + note); r.rev = num(r.rev) + 1; r.amendNote = note; r.status = 'Draft'; r.sentAt = ''; closeModal(); await A.saveQuote(); toast('Rev ' + r.rev + ' started. Make the changes, then email it to the agent.'); },
  qVerView(i) { const r = UI.edit.rec; const v = (r.versions || [])[+i]; if (!v) return; showDoc(buildDoc('itinPrice', { ...clone(v.data), id: r.id, no: (r.no || '') + (num(v.rev) ? ' Rev ' + v.rev : '') })); },
  async qVerRestore(i) { const r = UI.edit.rec; const v = (r.versions || [])[+i]; if (!v || !confirm('Go back to Rev ' + num(v.rev) + '? The current version is kept in the history first.')) return; qSnap(r, 'Before going back to Rev ' + num(v.rev)); const keep = { id: r.id, no: r.no, versions: r.versions, rev: num(r.rev) + 1, createdAt: r.createdAt, createdBy: r.createdBy }; Object.keys(r).forEach(k => delete r[k]); Object.assign(r, clone(v.data), keep, { status: 'Draft' }); await A.saveQuote(); toast('Restored the content of Rev ' + num(v.rev) + ' as Rev ' + r.rev); },
  dupQuote() { const r = clone(UI.edit.rec); delete r.id; delete r.createdAt; delete r.createdBy; r.status = 'Draft'; const o = (r.option || 'Option A').match(/([A-Z])$/); r.option = o ? 'Option ' + String.fromCharCode(o[1].charCodeAt(0) + 1) : 'Option B'; UI.edit.rec = r; history.replaceState(null, '', '#/quote/new'); current = parseHash(); toast('Copied as ' + r.option + '. Change it, then Save'); render(); },
  async toBooking() {
    const q = UI.edit.rec; if (!q.agent && !q.direct) { toast('Select the agent or Direct client first'); UI.step = 0; render(); return; }
    if (!q.id) { await A.saveQuote(); if (!q.id) return; }
    const ex = S.bookings.find(b => b.quote === q.id); if (ex) { try { const r = await amendBookingFromQuote(q, ex); if (r.changed) { await savePortalCopy({ ...ex }); await save('quotes', { ...q, status: 'Booked' }, { silent: true }); toast(`Booking ${ex.no} amended: ${r.changes.length} change${r.changes.length > 1 ? 's' : ''}. Send the amendment to the hotel – the new voucher shows it.`); } else toast('The booking already has these details'); } catch (e) { toast('Could not update the booking: ' + (e.code || e.message)); } location.hash = '#/booking/' + ex.id; return; }
    const { id, no, status, option, validUntil, createdAt, updatedAt, createdBy, ...rest } = q;
    const ag = S.agents.find(a => a.id === q.agent);
    const b = { ...clone(rest), quote: q.id, quoteNo: no, status: 'Under process', payments: [], no: '', invoiceNo: '', invoiceDate: today(), dueDate: addDays(today(), num(ag?.creditDays)) };
    b.no = await tourNo(q.company); b.invoiceNo = b.no; b.opCompany = q.opChoice === 'none' ? '' : (q.opChoice || opCompanyFor(b));
    const nid = await save('bookings', b, { silent: true }); if (!nid) return;
    await savePortalCopy({ ...b, id: nid });
    await save('quotes', { ...q, status: 'Booked' }, { silent: true });
    if (q.request) { const r = S.requests.find(x => x.id === q.request); if (r) await save('requests', { ...r, status: 'Confirmed' }, { silent: true }); }
    toast('Booking ' + b.no + ' created'); location.hash = '#/booking/' + nid;
  },
  fxNow() { dailyFx(true); },
  // Al Fardan rate email pasted by the team: "LKR 90.30" = rupees per 1 AED; saved as fixed rates for today
  async fardanPaste() { const t = ($('#fardanTxt')?.value || '').replace(/\s+/g, ' '); const found = {};
    for (const c of CURS) { const m = t.match(new RegExp('\\b' + c + '\\s+([0-9][0-9,]*\\.?[0-9]*)')); if (m && c !== 'AED') found[c] = num(m[1].replace(/,/g, '')); }
    if (!Object.keys(found).length) { toast('No rates found in the text'); return; }
    const st = S.settings || {}; const fx = { ...(st.fx || {}) }, lock = { ...(st.fxLock || {}) }, fard = { ...(st.fxFardan || {}) };
    for (const [c, r] of Object.entries(found)) { fx[c] = +(1 / r).toPrecision(6); fard[c] = today(); }
    try { await setDoc(doc(db, 'settings', 'main'), { fx, fxFardan: fard, fxLock: lock }, { merge: true }); toast('Al Fardan rates saved: ' + Object.entries(found).map(([c, r]) => c + ' ' + r).join(', ')); render(); } catch (e) { toast('Could not save: ' + (e.code || e.message)); } },
  emailDoc(kind) { const b = UI.edit?.rec; if (!b) return; const co = coById(b.company) || {}; const ag = S.agents.find(a => a.id === b.agent) || {}; const t = totals(b), bal = t.sell - received(b);
    const to = b.direct ? (b.clientEmail || '') : (ag.accountsEmail || ag.email || ''); const pl = payLinks(co, b, bal, b.currency);
    const dear = b.direct ? (b.clientName || b.lead || 'guest') : (ag.contact || ag.name || 'partner'); if (kind === 'confinv') { const su0 = `Booking confirmation & invoice ${b.no} – ${b.lead || ''}`; const body0 = [`Dear ${dear},`, '', `Thank you for your booking. Please find attached the confirmation voucher and invoice ${b.invoiceNo || b.no} for ${b.lead || 'your trip'} (${b.arrival || ''} to ${b.departure || ''}).`, `Amount due: ${fmt(bal, b.currency)}${b.dueDate ? ', due on ' + b.dueDate : ''}.`, '', pl.length ? 'Pay online:\n' + pl.map(x => `${x.label}: ${x.url}`).join('\n') : '', '', (sigText(co.id) ? 'Best regards,\n' + sigText(co.id) : co.emailSign || `Best regards,\n${co.name || ''}`)].filter((x, i, a) => x !== '' || a[i - 1] !== '').join('\n'); UI.mailDoc = { kind, co: co.id }; openModal('Email confirmation & invoice', `<div style="display:grid;gap:10px"><label>To<input id="mdTo" type="email" value="${esc(to)}"></label><label>Copy to<input id="mdCc" value=""></label><label>Subject<input id="mdSubj" value="${esc(su0)}"></label><label>Message<textarea id="mdBody" style="min-height:240px">${esc(body0)}</textarea></label><p class="note" style="margin:0">The confirmation voucher and the invoice go as PDF attachments${cfg().mailServer ? ', sent by the system from ' + esc(co.emailFrom || '') : ''}.</p><div class="row"><span class="sp"></span><button class="btn" data-act="closeModal">Cancel</button><button class="btn p" data-act="mailDocSend">Send email</button></div></div>`); return; }
    const su = kind === 'tax' ? `Invoice ${b.invoiceNo || b.no} – ${b.lead || ''} – ${co.name || ''}` : `Vouchers ${b.no} – ${b.lead || ''}`;
    const body = kind === 'tax' ? [`Dear ${dear},`, '', `Please find attached invoice ${b.invoiceNo || b.no} for ${b.lead || 'your guests'} (${b.arrival || ''} to ${b.departure || ''}).`, `Amount due: ${fmt(bal, b.currency)}${b.dueDate ? ', due on ' + b.dueDate : ''}.`, '', pl.length ? 'Pay online:\n' + pl.map(x => `${x.label}: ${x.url}`).join('\n') : '', co.bankName ? `Bank transfer: ${co.bankName}, ${co.accName || co.legalName || co.name}${co.iban ? ', IBAN ' + co.iban : co.accNo ? ', account ' + co.accNo : ''}${co.swift ? ', SWIFT ' + co.swift : ''}` : '', '', (sigText(co.id) ? 'Best regards,\n' + sigText(co.id) : co.emailSign || `Best regards,\n${co.name || ''}`)].filter((x, i, a) => x !== '' || a[i - 1] !== '').join('\n')
      : [`Dear ${dear},`, '', `Please find attached the vouchers for ${b.lead || 'your guests'}, tour ${b.no} (${b.arrival || ''} to ${b.departure || ''}).`, '', (sigText(co.id) ? 'Best regards,\n' + sigText(co.id) : co.emailSign || `Best regards,\n${co.name || ''}`)].join('\n');
    const u = new URL('https://mail.google.com/mail/'); u.searchParams.set('view', 'cm'); u.searchParams.set('fs', '1'); const from = co.emailFrom || (/curative/i.test(co.name || '') ? '' : 'reservation@leceylan.ae'); if (from) u.searchParams.set('authuser', from); if (to) u.searchParams.set('to', to);  if (co.emailBcc) u.searchParams.set('bcc', co.emailBcc); u.searchParams.set('su', su); u.searchParams.set('body', body + '\n\n-----\nSYSTEM GENERATED EMAIL');
    if (cfg().mailServer) { UI.mailDoc = { kind, co: co.id };
      openModal(kind === 'tax' ? 'Email the invoice' : 'Email the vouchers', `<div style="display:grid;gap:10px"><label>To<input id="mdTo" type="email" value="${esc(to)}"></label><label>Copy to<input id="mdCc" value=""></label><label>Subject<input id="mdSubj" value="${esc(su)}"></label><label>Message<textarea id="mdBody" style="min-height:240px">${esc(body)}</textarea></label><p class="note" style="margin:0">The ${kind === 'tax' ? 'invoice' : 'confirmation and hotel vouchers'} go${kind === 'tax' ? 'es' : ''} as PDF attachments. Sent by the system from ${esc(co.emailFrom || '')}.</p><div class="row"><span class="sp"></span><button class="btn" data-act="closeModal">Cancel</button><button class="btn p" data-act="mailDocSend">Send email</button></div></div>`); return; }
    if (co.mailVia === 'app') { location.href = `mailto:${encodeURIComponent(to)}?${co.emailBcc ? 'bcc=' + encodeURIComponent(co.emailBcc) + '&' : ''}subject=${encodeURIComponent(su)}&body=${encodeURIComponent(body + '\n\n-----\nSYSTEM GENERATED EMAIL')}`; return; }
    window.open(u.href, '_blank', 'noopener'); },
  async mailDocSend(_, btn) { const b = UI.edit?.rec, m = UI.mailDoc; if (!b || !m) return; const to = $('#mdTo').value.trim(); if (!/.+@.+\..+/.test(to)) { toast('Add the email address'); return; }
    btn.disabled = true; btn.textContent = 'Making the PDF…';
    try { const co0 = coById(m.co) || {}; const bal0 = totals(b).sell - (b.payments || []).reduce((x, p) => x + num(p.amount), 0) - (b.credits || []).reduce((x, c) => x + num(c.amount), 0); const payBtn = m.kind !== 'vouchers' && bal0 > 0.005 && (payLinks(co0, b, bal0, b.currency) || []).length > 0; const kinds = m.kind === 'receipt' ? ['receipt'] : m.kind === 'tax' ? ['tax'] : m.kind === 'confinv' || payBtn ? ['confirm', 'tax'] : ['confirm']; const atts = [];
      for (const k of kinds) { const d = k === 'receipt' ? receiptDoc(b, m.idx) : buildDoc(k, b); const blob = await window.LC.docPdf(d); const b64 = await new Promise(res => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1]); fr.readAsDataURL(blob); }); atts.push({ name: (d.fn || k) + '.pdf', type: 'application/pdf', b64 }); }
      btn.textContent = 'Sending…'; const text = $('#mdBody').value; const co = coById(m.co) || {}; const tt = totals(b); const bal = tt.sell - (b.payments || []).reduce((x, p) => x + num(p.amount), 0) - (b.credits || []).reduce((x, c) => x + num(c.amount), 0); const pl = payLinks(co, b, bal, b.currency) || [];
      const sgH = mySig(co.id)?.html || ''; const st = sigText(co.id); const html = brandedMail({ co, sig: sgH, title: m.kind === 'receipt' ? 'Payment received – thank you' : m.kind === 'tax' ? 'Your invoice' : m.kind === 'confinv' ? 'Booking confirmed' : 'Your booking confirmation', text: sgH && st ? text.replace(st, '').trim() : text, rows: [['Booking no.', b.no || ''], ['Lead guest', b.lead || ''], ['Travel dates', b.arrival ? `${b.arrival} – ${b.departure || ''}` : ''], ...(m.kind !== 'vouchers' ? [['Invoice no.', b.invoiceNo || ''], ['Amount due', bal > 0.005 ? fmt(bal, b.currency) : 'Paid'], ['Due date', bal > 0.005 ? (b.dueDate || '') : '']] : [])], button: m.kind !== 'vouchers' && bal > 0.005 && pl[0] ? { label: 'Pay online', url: pl[0].url } : null, note: 'The documents are attached as PDF files.' });
      await sysSend({ co: m.co, to, cc: $('#mdCc').value.trim(), subject: $('#mdSubj').value.trim(), html, text: text + '\n\n-----\nSYSTEM GENERATED EMAIL', attachments: atts });
      const entry = { at: new Date().toISOString(), to, subject: $('#mdSubj').value.trim(), by: S.me?.name || '', byUid: S.user.uid, sec: m.kind === 'receipt' ? 'receipt' : m.kind === 'tax' ? 'invoice' : 'vouchers', idx: 0, via: 'system', files: atts.map(a => a.name) };
      const list = [...(b.emails || []), entry]; b.emails = list; await save('bookings', { ...b, emails: list }, { silent: true }); closeModal(); toast('Email sent to ' + to);
    } catch (e) { btn.disabled = false; btn.textContent = 'Send email'; toast('Not sent: ' + (e.message || e)); } },
  finCo(id) { try { localStorage.setItem('lc_co', id || ''); } catch (x) { } const cs = $('#coSel'); if (cs) cs.value = id || ''; render(); },
  async icPaid() { const r = UI.edit.rec; if (!r.ic?.no) return; const amt = r.ic.amount != null ? num(r.ic.amount) : icAmount(r); if (num(r.ic.paid) >= amt - .5) { r.ic.paid = 0; r.ic.paidDate = ''; } else { r.ic.paid = amt; r.ic.paidDate = today(); } const id = await save('bookings', r); if (id) { toast(r.ic.paid ? 'Intercompany invoice marked paid' : 'Marked unpaid'); render(); } },
  async icIssue() { const r = UI.edit.rec; const op = r.opCompany ?? opCompanyFor(r); if (!op) { toast('Choose the local company first'); return; }
    r.opCompany = op; const c = coById(op); const pre = (/curative/i.test(c.name) ? 'CV' : /bali/i.test(c.name) ? 'LCB' : 'LCSL') + '/IC/' + today().slice(2, 4) + '/';
    r.ic = { no: pre + String(await nextNo('ic_' + op, '', 0)).padStart(4, '0'), date: today(), due: addDays(today(), 30), amount: icAmount(r), currency: r.currency, from: op, to: r.company };
    const id = await save('bookings', r); if (id) { toast('Intercompany invoice ' + r.ic.no + ' issued'); render(); } },
  bkCancelAsk() { openModal('Cancel booking ' + (UI.edit.rec.no || ''), `<p>Write why this booking is cancelled. ${isAdmin() ? 'As admin or manager you can confirm it on the next screen.' : 'The admin or a manager confirms it before it is cancelled.'}</p><label>Reason<textarea id="cxReason" rows="4" placeholder="Guest cancelled, agent request, visa refused…"></textarea></label>`, `<button class="btn" data-act="closeModal">Back</button><button class="btn d" data-act="bkCancelSend">Ask to cancel</button>`); },
  async bkCancelSend() { const reason = ($('#cxReason')?.value || '').trim(); if (reason.length < 4) { toast('Write the reason for cancelling'); return; }
    const r = UI.edit.rec; r.cancel = { reason, by: S.user.uid, at: new Date().toISOString(), prev: r.status || 'Under process' }; r.status = 'Cancellation requested';
    closeModal(); const id = await save('bookings', r); if (id) { await savePortalCopy(r); toast(isAdmin() ? 'Request saved. Confirm it below.' : 'Sent to the admin and managers for confirmation'); render(); } },
  async bkCancelDecide(yes, btn) { if (!isAdmin()) { toast('Only the admin or a manager can confirm'); return; } const r = UI.edit.rec; if (!r.cancel) return;
    if (yes === 'yes' && !UI.cxOutcome) { const cur = r.currency || 'USD';
      openModal('Confirm cancellation ' + (r.no || ''), `<p>How is this booking cancelled?</p><div style="display:grid;gap:8px">${[['refundable', 'Refundable'], ['nonref', 'Non refundable'], ['partial', 'Partially refunded'], ['nocharge', 'Cancelled with no charge']].map(([v, l]) => `<label class="inl" style="display:flex;gap:8px;align-items:center"><input type="radio" name="cxo" value="${v}" style="width:auto" onchange="document.getElementById('cxAmtW').style.display=this.value==='nocharge'?'none':'block';document.getElementById('cxAmtL').textContent=this.value==='nonref'?'Cancellation charge (${cur})':'Amount refunded (${cur})'"> ${l}</label>`).join('')}</div><label id="cxAmtW" style="display:none;margin-top:10px"><span id="cxAmtL">Amount (${esc(cur)})</span><input id="cxAmt" type="number" step="any" min="0"></label>`, `<button class="btn" data-act="closeModal">Back</button><button class="btn d" data-act="bkCancelOutcome">Cancel the booking</button>`); return; }
    const note = yes === 'no' ? (prompt('Why is the cancellation rejected? (optional)') || '') : '';
    Object.assign(r.cancel, { decision: yes, decidedBy: S.user.uid, decidedAt: new Date().toISOString(), note }, yes === 'yes' && UI.cxOutcome ? UI.cxOutcome : {}); UI.cxOutcome = null; r.status = yes === 'yes' ? 'Cancelled' : (r.cancel.prev || 'Under process');
    const id = await save('bookings', r); if (id) { await savePortalCopy(r); toast(yes === 'yes' ? 'Booking cancelled' : 'Cancellation rejected'); render(); } },
  bkCancelOutcome() { const o = document.querySelector('input[name="cxo"]:checked')?.value; if (!o) { toast('Choose how it is cancelled'); return; } const amt = num($('#cxAmt')?.value); if (o !== 'nocharge' && !(amt > 0)) { toast('Add the amount'); return; }
    UI.cxOutcome = { outcome: o, amount: o === 'nocharge' ? 0 : amt }; closeModal(); A.bkCancelDecide('yes'); },
  async bkHideDash(v) { const r = UI.edit?.rec; if (!r?.id) return; r.hideDash = v !== '0'; const id = await save('bookings', r, { silent: true }); if (id) { toast(r.hideDash ? 'Removed from the dashboard (still in bookings)' : 'Back on the dashboard'); render(); } },
  async saveBooking() { const now = new Date().toISOString(), by = S.me?.name || S.user?.email || ''; (UI.edit.rec.payments || []).forEach(p => { if (!p.at && num(p.amount)) { p.at = now; p.by = by; } }); ['hotels', 'transport', 'activities', 'tours', 'others', 'guides'].forEach(k => (UI.edit.rec[k] || []).forEach(it => (it.pays || []).forEach(p => { if (!p.at && num(p.amount)) { p.at = now; p.by = by; } }))); if ((UI.edit.rec.program || []).length) UI.edit.rec.itinerary = programText(UI.edit.rec); const sync = !!UI.edit.rec.hotelSync; delete UI.edit.rec.hotelSync; const pm = beforeBookingSave(UI.edit.rec); const taxMsg = await taxGuard(UI.edit.rec, by); const id = await save('bookings', UI.edit.rec); if (id) { await savePortalCopy(UI.edit.rec); if (sync) await syncTwinHotels(UI.edit.rec); render(); if (pm) setTimeout(() => toast(pm), 400); if (taxMsg) setTimeout(() => toast(taxMsg), pm ? 4500 : 400); } },
  goBack() { if (history.length > 1) history.back(); else location.hash = '#/dashboard'; },
  leaveStay() { closeModal(); },
  leaveDiscard(to) { closeModal(); if (UI.edit) UI.edit.dirty = false; UI.leaving = true; location.hash = to; },
  async leaveSave(to) { closeModal(); const btn = document.querySelector('#main [data-act="saveQuote"], #main [data-act="saveBooking"], #main [data-act="saveSimple"]'); if (!btn) { A.leaveDiscard(to); return; }
    const e = UI.edit; await A[btn.dataset.act](btn.dataset.id, btn); if (UI.edit === e && e?.rec && !e.rec.id) return; if (UI.edit) UI.edit.dirty = false; UI.leaving = true; location.hash = to; },
  async saveSimple(col) { if (!UI.edit.rec.name) { toast('Name is needed'); return; } if (badPhones()) { toast('Please correct the phone number marked in red'); return; }
    if (col === 'agents' && !UI.edit.rec.code) UI.edit.rec.code = nextAgentCode();
    const id = await save(col, UI.edit.rec); if (id) location.hash = '#/' + col; },
  async delRec(col, btn) { if (!confirmBtn(btn, 'Click again to delete')) return; const id = UI.edit.rec.id; if (await remove(col, id)) { if (col === 'bookings') remove('portalBookings', id); location.hash = '#/' + col; } },
  async saveRate() { const r = UI.edit.rec; if (!r.supplier || !r.service) { toast('Supplier and service are needed'); return; } const s = S.suppliers.find(x => (x.name || '').toLowerCase() === r.supplier.toLowerCase()); if (s) r.supplierId = s.id; else { const sid = await save('suppliers', { name: r.supplier, type: r.type === 'Hotel' ? 'Hotel' : 'Other', destination: r.destination, currency: r.currency }, { silent: true }); r.supplierId = sid; } r.cost = num(r.cost); if (await save('rates', r)) location.hash = '#/' + (UI.ratePage || 'hotelRates'); },
  rateTemplate() { download('rates-template.csv', csv([RATE_COLS, ['Hotel', 'Sri Lanka', 'Kandy', 'Earl\'s Regency', 'Deluxe Room', 'BB', '2026-11-01', '2027-04-30', '120', 'USD', 'per room per night', 'Extra bed USD 35'], ['Transfer', 'Sri Lanka', 'Colombo', 'Island Cabs', 'Airport to Negombo - car', '', '2026-11-01', '2027-10-31', '25', 'USD', 'per car', ''], ['Activity', 'Bali', 'Ubud', 'Bali Swing', 'Swing with lunch', '', '2026-11-01', '2027-10-31', '450000', 'IDR', 'per person', '']])); },
  importRates, importSheet, importQB,
  sheetTemplate(kind) { const ex = { offers: ['Maldives early-bird 4th night free', 'Maldives', '4999', 'AED', '2027-01-31', '1 Feb – 30 Apr 2027', 'Stay 4 pay 3 at selected resorts. Seaplane transfers included.', 'https://example.com/photo.jpg', 'Yes'], itineraries: ['Sri Lanka Highlights', 'SL-7N', 'Sri Lanka', '7', '899', 'USD', '2027-10-31', 'Culture, tea country and beach in one week.', '1', 'Arrival in Colombo', 'Meet and greet at the airport, transfer to Negombo.', 'Negombo', 'Dinner', 'https://example.com/day1.jpg', 'Jetwing Lagoon; Earl\'s Regency', 'Private car and chauffeur guide', 'Flights', 'Yes'], dayplans: ['Colombo to Kandy', 'Sri Lanka', 'Kandy', 'Kandy', 'Breakfast, Dinner', 'Drive to Kandy via the Pinnawala elephant orphanage. Evening visit to the Temple of the Tooth.', 'https://example.com/kandy.jpg'] }[kind]; download(kind + '-template.csv', csv([SHEET_COLS[kind], ex])); },
  async delRates(_, btn) { const f = UI.filter; let r = S.rates.filter(x => (UI.rateTypes || []).includes(x.type)); const q = ($('#q')?.value || '').toLowerCase(); if (f.rdest) r = r.filter(x => x.destination === f.rdest); if (q) r = r.filter(x => JSON.stringify(x).toLowerCase().includes(q)); if (!confirmBtn(btn, `Click again to delete ${r.length} rates`)) return; let batch = writeBatch(db), n = 0; for (const x of r) { batch.delete(doc(db, 'rates', x.id)); if (++n >= 400) { await batch.commit(); batch = writeBatch(db); n = 0; } } if (n) await batch.commit(); toast(r.length + ' rates deleted'); },
  async saveItin() { const r = UI.edit.rec; if (!r.title) { toast('Title is needed'); return; } if (pkgFrom(r)) r.priceFrom = pkgFrom(r); if ((r.program || []).length) { r.days = programText(r); if (!r.nights) r.nights = Math.max(0, r.program.length - 1); } const id = await save('itineraries', r); if (id && !r.id) location.hash = '#/itinerary/' + id; },
  async publishItin(f) { const r = UI.edit.rec; if (!r.title) { toast('Title is needed'); return; } if ((r.program || []).length) r.days = programText(r); r.published = f === '1'; const id = await save('itineraries', r, { silent: true }); if (id) { r.id = id; toast(r.published ? 'Published to the agent portal' : 'Unpublished'); render(); } },
  async saveOffer() { const r = UI.edit.rec; if (!r.title) { toast('Title is needed'); return; } if (pkgFrom(r)) r.priceFrom = pkgFrom(r); const id = await save('offers', r); if (id && !r.id) location.hash = '#/offer/' + id; },
  async publishOffer(f) { const r = UI.edit.rec; if (!r.title) { toast('Title is needed'); return; } r.published = f === '1'; const id = await save('offers', r, { silent: true }); if (id) { r.id = id; toast(r.published ? 'Published to the agent portal' : 'Unpublished'); render(); } },
  async saveRequest() { if (await save('requests', UI.edit.rec)) location.hash = '#/requests'; },
  reqToQuote() { location.hash = '#/quote/new?req=' + UI.edit.rec.id; },
  mailSet(id) { const u = S.users.find(x => x.id === id); if (!u) return; const via = u.mailVia || (/@leceylan\.ae$/i.test(u.email || '') ? 'gmail' : 'app');
    openModal('Email & signature — ' + (u.name || u.email), `<div style="display:grid;gap:12px"><label>Send emails through<select id="msVia"><option value="gmail" ${via === 'gmail' ? 'selected' : ''}>Gmail: one click from the CRM (Google accounts, @leceylan.ae)</option><option value="app" ${via === 'app' ? 'selected' : ''}>Their email app: the CRM writes the email, they press Send (Tasjeel accounts, .me and curativevacations.com)</option></select></label>
      <label>Send from (shown to hotels and agents)<input id="msFrom" type="email" value="${esc(u.sendFrom || u.email || '')}" placeholder="reservation@leceylan.me"></label>
      ${sigEditor(u)}
      <label>Plain text signature (used when the design is off)<textarea id="msSig" style="min-height:100px" placeholder="Best regards,&#10;Name&#10;Reservations · Le Ceylan Destinations&#10;+971 …">${esc(u.signature || '')}</textarea></label>
      <p class="note">For the shared reservations mailbox, put reservation@leceylan.me in "Send from" for each person who uses it. Their own name and signature go at the bottom.</p>
      <div class="row"><span class="sp"></span><button class="btn" data-act="closeModal">Cancel</button><button class="btn p" data-act="mailSetSave" data-id="${esc(id)}">Save</button></div></div>`); },
  async mailSetSave(id) { const u = S.users.find(x => x.id === id); if (!u) return; const sendFrom = $('#msFrom').value.trim();
    if (sendFrom && !/.+@.+\..+/.test(sendFrom)) { toast('Check the send-from address'); return; }
    if (await save('users', { ...u, mailVia: $('#msVia').value, sendFrom, signature: $('#msSig').value.trim(), ...sigsToSave(u) }, { silent: true })) { closeModal(); toast('Email settings saved'); } },
  editAccess(id) { const u = S.users.find(x => x.id === id); if (!u) return;
    openModal('Access — ' + (u.name || u.email), `<div style="display:grid;gap:14px"><label style="max-width:240px">Role<select id="roleEdit">${ROLES.map(([v, l]) => `<option value="${v}" ${u.role === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label><div id="accessEdit">${accessFields(u)}</div>
      <div class="row"><span class="sp"></span><button class="btn" data-act="closeModal">Cancel</button><button class="btn p" data-act="saveAccess" data-id="${esc(id)}">Save access</button></div></div>`); },
  async saveAccess(id) { const u = S.users.find(x => x.id === id); if (!u) return; const role = $('#roleEdit').value; const acc = readAccess($('#mbody'), role);
    if (!acc.companies.length && ![...$('#mbody').querySelectorAll('input[name=co]:checked')].length) { toast('Tick at least one company'); return; }
    if (await save('users', { ...u, role, ...acc }, { silent: true })) { closeModal(); toast('Access updated'); } },
  agLoginNew(id) { const a = S.agents.find(x => x.id === id); if (!a) return;
    openModal('Create portal login · ' + (a.name || ''), `<form id="newLogin" style="display:grid;gap:12px"><input type="hidden" data-f="agentId" value="${esc(a.id)}"><label>Full name<input data-f="name" required value="${esc(a.contact || a.name || '')}"></label><label>Login email<input data-f="email" type="email" required value="${esc(a.email || a.resEmail || '')}"></label><p class="note" style="margin:0">They get an email to set their own password. They can add their own staff from their portal (My account → My team).</p><div><button class="btn p" type="submit">Create login</button></div></form>`); },
  async resetPw(id) { const u = S.users.find(x => x.id === id); if (!u) return; try { await pwMail(u.email, 'reset'); toast('Password email sent to ' + u.email); } catch (e) { toast('Could not send: ' + (e.code || '')); } },
  async toggleUser(id, btn) { const u = S.users.find(x => x.id === id); if (!u) return; if (u.active !== false && !confirmBtn(btn, 'Click again to suspend')) return; await save('users', { ...u, active: u.active === false }, { silent: true }); toast(u.active === false ? 'Reactivated' : 'Suspended'); },
  addCo() { collectSettings(); S.settings.companies.push({ id: 'co' + Date.now().toString(36), name: '', currency: 'AED' }); render(); },
  rmCo(i, btn) { if (!confirmBtn(btn, 'Click again to remove')) return; collectSettings(); S.settings.companies.splice(+i, 1); render(); },
  async saveSettings() { collectSettings(); try { await setDoc(doc(db, 'settings', 'main'), clone(S.settings)); toast('Settings saved'); } catch (e) { toast('Could not save: ' + (e.code || '')); } },
});
function collectSettings() {
  if (!S.settings) S.settings = { companies: [], fx: { AED: 1, USD: 3.6725 }, markup: 15 };
  document.querySelectorAll('[data-co]').forEach(el => { const c = S.settings.companies[+el.dataset.co]; if (c) c[el.dataset.k] = el.value; });
  S.settings.fxLock = {}; document.querySelectorAll('.fxlock').forEach(el => { if (el.checked) S.settings.fxLock[el.dataset.cur] = true; }); S.settings.fx = S.settings.fx || {}; document.querySelectorAll('.fxin').forEach(el => { if (el.value !== '') S.settings.fx[el.dataset.cur] = num(el.value); else delete S.settings.fx[el.dataset.cur]; });
  const m = $('#dMarkup'); if (m) S.settings.markup = num(m.value); const im = $('#iMarkup'); if (im) S.settings.interMarkup = num(im.value); const fd = $('#fxDate'); if (fd) S.settings.fxDate = fd.value; const gc = $('#gClient'); if (gc) S.settings.googleClientId = gc.value.trim();
}
document.addEventListener('click', e => {
  if (e.target.id === 'modal') { closeModal(); return; }
  const t = e.target.closest('[data-act]'); if (t && t.dataset.act === 'rhSearch' && !isStaff()) try { const v = k => document.getElementById(k)?.value || ''; alog('search', [(UI.rhTab || 'hotels'), v('rb_where'), v('rb_cin') && (v('rb_cin') + (v('rb_cout') ? ' → ' + v('rb_cout') : '')), v('rb_ad') && v('rb_ad') + ' adults', +v('rb_ch') ? v('rb_ch') + ' children' : ''].filter(Boolean).join(' · ')); } catch (x) { }
  if (t) { if (t.tagName === 'A') e.preventDefault(); if (S.me?._preview && ['slSave', 'saveBrand', 'visaSend', 'hsSend', 'newReqSubmit'].includes(t.dataset.act)) { toast('Preview only: this works for the agent'); return; } A[t.dataset.act]?.(t.dataset.id, t, e); return; }
  const g = e.target.closest('[data-go]'); if (g && !e.target.closest('button,a,input,select')) location.hash = '#/' + g.dataset.go;
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); if (e.key === 'Enter' && !e.shiftKey && e.target.closest?.('#chatForm')) { e.preventDefault(); const mb = $('#mentBox'); if (mb && !mb.hidden && mb.querySelector('button')) { mentionPut(mb.querySelector('button').dataset.id); return; } $('#chatForm').requestSubmit(); } });

/* ---------- forms ---------- */
document.addEventListener('submit', async e => {
  e.preventDefault(); const f = e.target; const fd = Object.fromEntries(new FormData(f));
  if (f.id === 'enqForm') { STUDIO_A.siteEnq(f); return; }
  if (f.id === 'loginForm' && VIA_BRIDGE) { $('#loginErr').textContent = 'Opening the agent portal…'; location.href = AGENT_URL + '?em=' + encodeURIComponent(fd.email.trim()) + '&lm=' + encodeURIComponent('Please enter your password to sign in.') + '#s-login'; return; } if (false) { try { const role = await bridgeLogin(fd.email.trim(), fd.password);
      if (role === 'none') { $('#loginErr').textContent = 'This login is not set up yet. Please contact Le Ceylan.'; return; }
      if (role && role !== 'agent') { $('#loginErr').innerHTML = 'This is a Le Ceylan team login. Please sign in at <a href="' + CRM_URL + '">crm.leceylan.ae</a>.'; return; }
      savePassword(fd.email.trim(), fd.password); location.href = AGENT_URL; } catch (x) { $('#loginErr').textContent = /invalid|wrong|not-found/.test(x.code || '') ? 'Email or password is not right.' : 'Could not sign in: ' + (x.code || x.message); } return; }
  if (f.id === 'loginForm') { $('#loginErr').textContent = ''; try { await signInWithEmailAndPassword(auth, fd.email.trim(), fd.password); savePassword(fd.email.trim(), fd.password); } catch (x) { $('#loginErr').textContent = /invalid|wrong|not-found/.test(x.code || '') ? 'Email or password is not right.' : 'Could not sign in: ' + (x.code || x.message); } return; }
  if (f.id === 'newLogin') {
    const data = Object.fromEntries([...f.querySelectorAll('[data-f]')].map(el => [el.dataset.f, el.value.trim()]));
    const isAgent = 'agentId' in data; if (isAgent && !data.agentId) { toast('Choose the agent company'); return; }
    const btn = f.querySelector('button[type=submit]'); btn.disabled = true; btn.textContent = 'Creating…';
    try {
      const pw = Array.from(crypto.getRandomValues(new Uint8Array(18)), b => 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789!#%'[b % 57]).join('');
      const uid = await createLogin(data.email, pw);
      const access = isAgent ? {} : readAccess(f, data.role);
      await setDoc(doc(db, 'users', uid), { email: data.email.toLowerCase(), name: data.name, role: isAgent ? 'agent' : data.role, agentId: isAgent ? data.agentId : '', ...(isAgent ? { agentAdmin: true } : {}), active: true, ...access, firstLogin: true, createdAt: new Date().toISOString(), createdBy: S.user.uid });
      await sendWelcome({ email: data.email, name: data.name, pw, isAgent, agentId: data.agentId });
      toast('Login created. The welcome email went to ' + data.email + ' from reservation@leceylan.me'); f.reset(); if (f.closest('#modal')) closeModal();
    } catch (x) { toast(x.code === 'auth/email-already-in-use' ? 'That email already has a login' : 'Could not create: ' + (x.code || x.message)); }
    btn.disabled = false; btn.textContent = 'Create login'; return;
  }
  if (f.id === 'chatForm') { const text = f.querySelector('textarea').value; const atts = UI.atts || []; if (!text.trim() && !atts.length) return; f.querySelector('textarea').value = ''; UI.atts = []; drawPend(); await send(text, atts); return; }
  if (f.id === 'newChannel') { const id = await newChannel(fd.name || ''); if (id) location.hash = '#/chat/' + id; return; }
  if (f.id === 'linkForm') { if (!/^https:\/\//.test(fd.url)) { toast('Use a link that starts with https://'); return; } (UI.atts = UI.atts || []).push({ kind: 'link', url: fd.url, name: fd.name || 'Shared link' }); closeModal(); drawPend(); return; }
  if (f.id === 'taskForm') { const id = await save('tasks', { title: fd.title, notes: fd.notes, assignee: fd.assignee, due: fd.due, ref: fd.ref, refType: fd.refType, refLabel: fd.refLabel, channel: fd.channel, status: 'Open', by: S.user.uid }, { silent: true });
    if (id) { closeModal(); toast('Task created for ' + (S.users.find(u => u.id === fd.assignee)?.name || 'teammate')); if (fd.channel && chatState.open === fd.channel) send(`Task for ${S.users.find(u => u.id === fd.assignee)?.name || 'teammate'}: ${fd.title}${fd.due ? ' (due ' + fd.due + ')' : ''}`); } return; }
  if (f.id === 'hrReqForm') { const me = myEmployee(); if (!me) return; const d = Object.fromEntries([...f.querySelectorAll('[data-f]')].map(el => [el.dataset.f, el.value.trim()])); if (!d.type) return;
    await save('leaves', { kind: 'request', employeeId: me.id, userId: S.user.uid, type: d.type, details: d.details || '', needBy: d.needBy || '', status: 'Pending' }); f.reset(); return; }
  if (f.id === 'leaveForm') { const me = myEmployee(); if (!me) return; const d = Object.fromEntries([...f.querySelectorAll('[data-f]')].map(el => [el.dataset.f, el.value])); if (!d.from || !d.to || d.to < d.from) { toast('Check the dates'); return; }
    if (await save('leaves', { employeeId: me.id, userId: S.user.uid, type: d.type, from: d.from, to: d.to, reason: d.reason, status: 'Pending', days: leaveDays(d) }, { silent: true })) { toast('Leave request sent'); f.reset(); } return; }
  if (f.id === 'reqForm') {
    const btn = f.querySelector('button[type=submit]'); btn.disabled = true;
    const it = S.itineraries.find(i => i.id === fd.itineraryId);
    const id = await save('requests', { ...fd, destination: fd.destination || it?.destination || '', adults: num(fd.adults), children: num(fd.children), agentId: S.me.agentId, byName: S.me.name || S.me.email, status: 'New request' }, { silent: true });
    if (id) { toast('Request sent. We will reply here soon.'); location.hash = '#/requests'; } else btn.disabled = false;
  }
});

/* the welcome email's link: sign in with the one-time password, then choose your own */
async function firstLoginPage(root, tok) {
  let e = '', k = ''; try { const j = JSON.parse(decodeURIComponent(escape(atob(tok.replace(/-/g, '+').replace(/_/g, '/'))))); e = j.e; k = j.k; } catch (x) { }
  const box = inner => { root.innerHTML = `<div class="login"><div class="login-l"><div class="brand"><img src="logo.png" alt="Le Ceylan Destinations" class="lclogo"></div><div style="display:grid;gap:12px">${inner}</div></div><div class="login-r"><h2>Your Le Ceylan<br><span>account.</span></h2><p>Choose a password you do not use anywhere else.</p><p dir="rtl" style="text-align:right">اختاروا كلمة مرور لا تستخدمونها في أي مكان آخر.</p></div></div>`; };
  const done = () => { history.replaceState(null, '', location.pathname); location.reload(); };
  box('<p class="lead">Checking your link…</p>');
  try { await signOut(auth).catch(() => { }); await signInWithEmailAndPassword(auth, e, k); }
  catch (x) { box(`<h1>This link was already used</h1><p class="lead">Your password is already set. Sign in with your email and password.</p><p class="lead" dir="rtl" style="text-align:right">تم استخدام هذا الرابط من قبل. يرجى تسجيل الدخول بالبريد الإلكتروني وكلمة المرور.</p><button class="btn p big" id="flGo">Go to sign in</button>`); document.getElementById('flGo').onclick = () => { history.replaceState(null, '', location.pathname + '#s-login'); location.reload(); }; return; }
  box(`<h1>Set your password</h1><p class="lead">For <b>${esc(e)}</b></p>
    <form id="flForm" style="display:grid;gap:12px"><input type="email" autocomplete="username" value="${esc(e)}" hidden>
    <label>New password<input id="fl1" type="password" autocomplete="new-password" minlength="8" required></label>
    <label>Type it again<input id="fl2" type="password" autocomplete="new-password" minlength="8" required></label>
    <p class="note" style="margin:0">At least 8 characters. Mix letters and numbers. · ٨ أحرف على الأقل</p>
    <div class="err" id="flErr"></div><button class="btn p big" type="submit">Save password →</button></form>`);
  document.getElementById('flForm').onsubmit = async ev => { ev.preventDefault(); const a = document.getElementById('fl1').value, b = document.getElementById('fl2').value, err = document.getElementById('flErr');
    if (a.length < 8) { err.textContent = 'Use at least 8 characters.'; return; } if (a !== b) { err.textContent = 'The two passwords are not the same.'; return; }
    try { const { updatePassword, updateDoc } = await import('./fb.js'); await updatePassword(auth.currentUser, a); await updateDoc(doc(db, 'users', auth.currentUser.uid), { pwChangedAt: new Date().toISOString(), emailVerifiedAt: new Date().toISOString() }).catch(() => { }); try { savePassword(e, a); } catch (x) { } done(); }
    catch (x) { err.textContent = 'Could not save: ' + (x.code || x.message); } };
}
