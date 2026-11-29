import { photoTag, dayDate, prettyDate } from './core.js';
import { photosField, programBuilder, dayPicker } from './widgets.js';
export { dayPicker };
import { S, UI, esc, num, fmt, today, cfg, agentName, userName, byNew, tagFor, qMatch, sel, inp, area, field, agentOpts, table, LINE_TYPES, MEALS, DEST, CURS, isAdmin, destArt, ROLES, roleName } from './core.js';
import { V, EDIT } from './staff.js';

const go = h => `href="#/${h}"`;
/* ---------- day plans library ---------- */
V.dayplans = { title: 'Day plans', render() {
  const f = UI.filter.ddest || ''; const r = S.dayplans.filter(qMatch).filter(d => !f || d.destination === f).sort((a, b) => (a.destination || '').localeCompare(b.destination || '') || (a.title || '').localeCompare(b.title || ''));
  return `<div class="pagehead"><div><h1>Day plans</h1><p class="lead">Your library of ready-written days with photos. Pick them in a quotation and the itinerary writes itself.</p></div><a class="btn p" ${go('dayplan/new')}>+ New day plan</a></div>
  <div class="card"><h2>Import day plans from Excel <span class="sub"><a href="#" data-act="sheetTemplate" data-id="dayplans">download the template</a> · photos as web addresses, or add them after</span></h2>
  <div class="drop" id="drop" data-kind="dayplans"><b>Drop the file here</b> or <label class="link" style="display:inline;cursor:pointer">choose a file<input type="file" class="sheetIn" data-kind="dayplans" accept=".xlsx,.xls,.csv" hidden></label></div><div id="sheetPreview"></div></div>
  <div class="row" style="margin-bottom:12px">${sel('ddest', [['', 'All destinations'], ...DEST], f, 'data-filter="ddest" style="width:auto"')}<span class="note">${r.length} day plans</span></div>
  <div class="tiles">${r.map(d => `<a class="tile" style="text-decoration:none;color:inherit" ${go('dayplan/' + esc(d.id))}><div class="cover">${photoTag((d.photos || [])[0])}</div><div class="bd"><span class="note">${esc(d.destination)}${d.city ? ' · ' + esc(d.city) : ''}</span><h3>${esc(d.title || 'Untitled')}</h3><p class="note" style="margin:0">${esc((d.description || '').slice(0, 110))}</p><span class="note">${(d.photos || []).length} photo${(d.photos || []).length === 1 ? '' : 's'}${d.overnight ? ' · overnight ' + esc(d.overnight) : ''}</span></div></a>`).join('') || '<div class="empty">No day plans yet.</div>'}</div>`;
} };
EDIT.dayplan = r => `<div class="pagehead"><div><h1>${esc(r.title || 'New day plan')}</h1><p class="lead">${esc(r.destination || '')}</p></div><a class="link" href="#/dayplans">All day plans</a></div>
  <div class="card"><div class="grid">${field('Title', inp('title', r.title, 'text', 'placeholder="Colombo to Kandy via Pinnawala"'))}${field('Destination', sel('destination', DEST, r.destination))}${field('City / area', inp('city', r.city))}${field('Overnight', inp('overnight', r.overnight))}${field('Meals', inp('meals', r.meals, 'text', 'placeholder="Breakfast, Dinner"'))}</div>
  <label style="margin-top:10px">Description<textarea data-f="description" style="min-height:160px">${esc(r.description)}</textarea></label></div>
  <div class="card"><h2>Photos <span class="sub">the first photo is the cover</span></h2>${photosField('photos', r.photos)}</div>
  <div class="row"><button class="btn p" data-act="saveDayPlan">Save</button><span class="sp"></span>${r.id ? `<button class="btn d s" data-act="delRec" data-id="dayplans">Delete</button>` : ''}</div>`;

export const RATE_COLS = ['Type', 'Destination', 'City', 'Supplier', 'Service', 'Meal', 'Valid from', 'Valid to', 'Cost', 'Currency', 'Unit', 'Notes'];
export const UNITS = ['per room per night', 'per person', 'per person per night', 'per car', 'per car per day', 'per day', 'per group', 'per trip'];

/* ---------- rates & supply: one page per kind, same upload everywhere ---------- */
export const RATE_PAGES = {
  hotelRates: ['Hotels & Rates', 'Find the perfect stay', 'Your contracted hotels by country, city and validity. Every selected rate is copied into the quotation.', ['Hotel']],
  transportRates: ['Transport & Tours', 'Transport & tours', 'Routes, transfers and tour prices per country.', ['Transfer', 'Tour']],
  activityRates: ['Activities', 'Activities', 'Experiences, entrance fees and meals, ready for every trip.', ['Activity', 'Entrance', 'Meals', 'Other']],
  guideRates: ['Guides', 'Guides', 'Local guides by destination and language. Rates are saved per guide.', ['Guide']],
};
for (const [key, [title, head, lead, types]] of Object.entries(RATE_PAGES)) V[key] = { title, render() {
  UI.rateTypes = types; UI.ratePage = key;
  const f = UI.filter; let r = S.rates.filter(x => types.includes(x.type)).filter(qMatch);
  if (f.rdest) r = r.filter(x => x.destination === f.rdest);
  r.sort((a, b) => (a.destination || '').localeCompare(b.destination || '') || (a.supplier || '').localeCompare(b.supplier || '') || (a.service || '').localeCompare(b.service || ''));
  const shown = r.slice(0, 400);
  return `<div class="pagehead"><div><h1>${esc(head)}</h1><p class="lead">${esc(lead)}</p></div><div class="row"><a class="btn" ${go('rate/new')}>+ Add one</a></div></div>
  <div class="card"><h2>Upload from Excel <span class="sub">or CSV · <a href="#" data-act="rateTemplate">download the template</a></span></h2>
    <div class="drop" id="drop"><b>Drop the file here</b> or <label class="link" style="display:inline;cursor:pointer;color:var(--blue)">choose a file<input type="file" id="rateFile" accept=".xlsx,.xls,.csv" hidden></label><div class="note" style="margin-top:6px">Columns: ${RATE_COLS.join(', ')}</div></div>
    <div id="ratePreview"></div></div>
  <div class="card"><div class="row" style="margin-bottom:10px">${sel('rdest', [['', 'All destinations'], ...DEST], f.rdest, 'data-filter="rdest" style="width:auto"')}<span class="note">${r.length} ${r.length === 1 ? 'rate' : 'rates'}</span><span class="sp"></span>${isAdmin() && r.length ? `<button class="btn d s" data-act="delRates">Delete these ${r.length}</button>` : ''}</div>
  ${table(['Destination', 'Supplier', 'Service', 'Meal', 'Valid', 'Cost ', 'Unit'], shown.map(x => `<tr class="click" data-go="rate/${esc(x.id)}"><td>${esc(x.destination)}<div class="note">${esc(x.city)}</div></td><td><b>${esc(x.supplier)}</b></td><td>${esc(x.service)}${x.approved === false ? ' ' + tagFor('Awaiting approval') : ''}${types.length > 1 ? ` <span class="note">${esc(x.type)}</span>` : ''}</td><td>${esc(x.meal)}</td><td>${esc(x.validFrom)} → ${esc(x.validTo)}${x.validTo && x.validTo < today() ? ' ' + tagFor('Expired') : ''}</td><td class="num">${esc(fmt(x.cost, x.currency))}</td><td class="note">${esc(x.unit)}</td></tr>`), 'Nothing saved yet. Upload your rate sheet above.')}${r.length > shown.length ? `<p class="note">Showing ${shown.length} of ${r.length}. Use the filter or search to narrow.</p>` : ''}</div>`;
} };
EDIT.rate = r => `<div class="card"><h2>${esc(r.service || 'New rate')}</h2><div class="grid">${field('Type', sel('type', LINE_TYPES, r.type))}${field('Destination', sel('destination', DEST, r.destination))}${field('City / area', inp('city', r.city))}${field('Supplier / hotel', inp('supplier', r.supplier, 'text', 'list="supList"'))}${field('Service / room / vehicle', inp('service', r.service))}${field('Meal plan', sel('meal', ['', ...MEALS], r.meal))}${field('Valid from', inp('validFrom', r.validFrom, 'date'))}${field('Valid to', inp('validTo', r.validTo, 'date'))}${field('Cost', inp('cost', r.cost, 'number', 'step="any"'))}${field('Currency', sel('currency', CURS, r.currency))}${field('Unit', sel('unit', UNITS, r.unit))}${field('Free cancellation (days before arrival)', inp('freeDays', r.freeDays, 'number', 'placeholder="e.g. 7"'))}${field('Cancellation note', inp('cancel', r.cancel, 'text', 'placeholder="or: Non-refundable"'))}</div><div style="margin-top:10px">${field('Notes (child policy, supplements…)', area('notes', r.notes))}</div>
  <datalist id="supList">${S.suppliers.map(s => `<option value="${esc(s.name)}">`).join('')}</datalist></div>
  <div class="row"><button class="btn p" data-act="saveRate">Save</button><a class="btn" href="#/${UI.ratePage || 'hotelRates'}">Back</a><span class="sp"></span>${r.id ? `<button class="btn d" data-act="delRec" data-id="rates">Delete</button>` : ''}</div>`;

/* ---------- itineraries ---------- */
V.itineraries = { title: 'Itineraries', render() {
  const r = S.itineraries.filter(qMatch).sort(byNew);
  return `<div class="pagehead"><div><h1>Itineraries</h1><p class="lead">Ready-made programmes. Publish them and agents see them in their portal.</p></div><a class="btn p" ${go('itinerary/new')}>+ New itinerary</a></div>
  <div class="card"><h2>Import itineraries <span class="sub">Excel or CSV for many at once · Word for one draft · <a href="#" data-act="sheetTemplate" data-id="itineraries">download the Excel template</a></span></h2>
  <div class="drop" id="drop" data-kind="itineraries"><b>Drop the file here</b> or <label class="link" style="display:inline;cursor:pointer">choose a file<input type="file" class="sheetIn" data-kind="itineraries" accept=".xlsx,.xls,.csv,.docx,.txt" hidden></label><div class="note" style="margin-top:6px">Excel: one row per itinerary, or one row per day with the same Title</div></div><div id="sheetPreview"></div></div>
  <div class="tiles">${r.map(i => `<a class="tile" style="text-decoration:none;color:inherit" ${go('itinerary/' + esc(i.id))}><div class="cover">${photoTag((i.photos || [])[0] || ((i.program || [])[0]?.photos || [])[0])}</div><div class="bd"><div class="row">${tagFor(i.published ? 'Published' : 'Draft')}<span class="note">${num(i.nights) ? num(i.nights) + ' nights' : ''}</span></div><h3>${esc(i.title || 'Untitled')}</h3><p class="note" style="margin:0">${esc((i.summary || '').slice(0, 110))}</p>${num(i.priceFrom) ? `<div class="price">From ${esc(fmt(i.priceFrom, i.currency))}</div>` : ''}</div></a>`).join('') || '<div class="empty">No itineraries yet.</div>'}</div>`;
} };
EDIT.itinerary = r => `<div class="pagehead"><div><h1>${esc(r.title || 'New itinerary')}</h1><p class="lead">${tagFor(r.published ? 'Published' : 'Draft')}</p></div><a class="link" href="#/itineraries">All itineraries</a></div>
  <div class="card"><div class="grid">${field('Title', inp('title', r.title, 'text', 'placeholder="Sri Lanka Highlights 7 Nights"'))}${field('Code', inp('code', r.code))}${field('Destination', sel('destination', DEST, r.destination))}${field('Nights', inp('nights', r.nights, 'number'))}${field('Price from (per person)', inp('priceFrom', r.priceFrom, 'number', 'step="any"'))}${field('Currency', sel('currency', CURS, r.currency))}${field('Valid until', inp('validTo', r.validTo, 'date'))}</div>
  <label style="margin-top:10px">Short summary<textarea data-f="summary" style="min-height:70px">${esc(r.summary)}</textarea></label></div>
  <div class="card"><h2>Photos <span class="sub">cover and gallery shown to agents</span></h2>${photosField('photos', r.photos)}</div>
  ${programBuilder(r)}
  ${(r.program || []).length ? '' : `<div class="card"><h2>Day-by-day text <span class="sub">used when there are no programme days above</span></h2><textarea data-f="days" style="min-height:200px">${esc(r.days)}</textarea></div>`}
  <div class="g2"><div class="card"><h2>Hotels</h2><textarea data-f="hotels">${esc(r.hotels)}</textarea></div><div class="card"><h2>Inclusions</h2><textarea data-f="inclusions">${esc(r.inclusions)}</textarea></div><div class="card"><h2>Exclusions</h2><textarea data-f="exclusions">${esc(r.exclusions)}</textarea></div></div>
  <div class="row"><button class="btn p" data-act="saveItin">Save</button>${r.published ? `<button class="btn" data-act="publishItin" data-id="0">Unpublish</button>` : `<button class="btn a" data-act="publishItin" data-id="1">Publish to agent portal</button>`}<button class="btn" data-act="doc" data-id="itinBrochure">Preview brochure</button><span class="sp"></span>${r.id ? `<button class="btn d s" data-act="delRec" data-id="itineraries">Delete</button>` : ''}</div>`;

/* ---------- offers ---------- */
export const SHEET_COLS = { offers: ['Title', 'Destination', 'Price from', 'Currency', 'Book by', 'Travel window', 'Details', 'Photo URLs', 'Publish'], itineraries: ['Title', 'Code', 'Destination', 'Nights', 'Price from', 'Currency', 'Valid until', 'Summary', 'Day', 'Day title', 'Day by day', 'Overnight', 'Meals', 'Photo URLs', 'Hotels', 'Inclusions', 'Exclusions', 'Publish'], dayplans: ['Title', 'Destination', 'City', 'Overnight', 'Meals', 'Description', 'Photo URLs'] };
V.offers = { title: 'Portal offers', render() {
  const r = S.offers.filter(qMatch).sort(byNew);
  return `<div class="pagehead"><div><h1>Portal offers</h1><p class="lead">Published offers are the first thing agents see when they sign in.</p></div><a class="btn p" ${go('offer/new')}>+ New offer</a></div>
  <div class="card"><h2>Import offers from Excel <span class="sub"><a href="#" data-act="sheetTemplate" data-id="offers">download the template</a></span></h2>
  <div class="drop" id="drop" data-kind="offers"><b>Drop the file here</b> or <label class="link" style="display:inline;cursor:pointer">choose a file<input type="file" class="sheetIn" data-kind="offers" accept=".xlsx,.xls,.csv" hidden></label></div><div id="sheetPreview"></div></div>
  <div class="tiles">${r.map(o => `<a class="tile" style="text-decoration:none;color:inherit" ${go('offer/' + esc(o.id))}><div class="cover">${photoTag((o.photos || [])[0])}</div><div class="bd"><div class="row">${tagFor(o.published ? (o.validTo && o.validTo < today() ? 'Expired' : 'Published') : 'Draft')}${o.validTo ? `<span class="note">until ${esc(o.validTo)}</span>` : ''}</div><h3>${esc(o.title || 'Untitled')}</h3>${num(o.priceFrom) ? `<div class="price">From ${esc(fmt(o.priceFrom, o.currency))}</div>` : ''}</div></a>`).join('') || '<div class="empty">No offers yet.</div>'}</div>`;
} };
EDIT.offer = r => `<div class="card"><h2>${esc(r.title || 'New offer')} ${tagFor(r.published ? 'Published' : 'Draft')}</h2><div class="grid">${field('Title', inp('title', r.title, 'text', 'placeholder="Maldives early-bird: 4th night free"'))}${field('Destination', sel('destination', DEST, r.destination))}${field('Price from', inp('priceFrom', r.priceFrom, 'number', 'step="any"'))}${field('Currency', sel('currency', CURS, r.currency))}${field('Book by', inp('validTo', r.validTo, 'date'))}${field('Travel window', inp('travel', r.travel, 'text', 'placeholder="1 Jan – 31 Mar 2027"'))}</div><div style="margin-top:10px">${field('Offer details', area('body', r.body, 'style="min-height:180px"'))}</div></div>
  <div class="card"><h2>Photos <span class="sub">the first photo is the cover agents see</span></h2>${photosField('photos', r.photos)}</div>
  <div class="row"><button class="btn p" data-act="saveOffer">Save</button>${r.published ? `<button class="btn" data-act="publishOffer" data-id="0">Unpublish</button>` : `<button class="btn a" data-act="publishOffer" data-id="1">Publish to agent portal</button>`}<a class="btn" href="#/offers">Back</a><span class="sp"></span>${r.id ? `<button class="btn d" data-act="delRec" data-id="offers">Delete</button>` : ''}</div>`;

/* ---------- portal requests ---------- */
V.requests = { title: 'Portal requests', render() {
  const r = S.requests.filter(qMatch).sort(byNew);
  return `<div class="card">${table(['Received', 'Agent', 'Request', 'Dates', 'Pax', 'Status'], r.map(x => `<tr class="click" data-go="request/${esc(x.id)}"><td>${esc((x.createdAt || '').slice(0, 10))}</td><td><b>${esc(agentName(x.agentId))}</b><div class="note">${esc(x.byName)}</div></td><td>${esc(x.title || 'Availability request')}</td><td>${esc(x.arrival)} → ${esc(x.departure)}</td><td>${num(x.adults)}A ${num(x.children) ? num(x.children) + 'C' : ''}</td><td>${tagFor(x.status || 'New request')}</td></tr>`), 'No requests from agents yet.')}</div>`;
} };
EDIT.request = r => `<div class="card"><h2>${esc(r.title || 'Availability request')} ${tagFor(r.status || 'New request')}</h2>
  <div class="grid"><div><span class="note">Agent</span><div><b>${esc(agentName(r.agentId))}</b> · ${esc(r.byName)}</div></div><div><span class="note">Dates</span><div>${esc(r.arrival)} → ${esc(r.departure)}</div></div><div><span class="note">Pax</span><div>${num(r.adults)} adults${num(r.children) ? ', ' + num(r.children) + ' children' : ''}</div></div><div><span class="note">Nationality</span><div>${esc(r.nationality)}</div></div></div>
  <p style="white-space:pre-line">${esc(r.notes)}</p>
  <div class="grid">${field('Status', sel('status', ['New request', 'In progress', 'Quoted', 'Confirmed', 'Declined'], r.status || 'New request'))}</div><div style="margin-top:10px">${field('Reply shown to the agent', area('reply', r.reply))}</div></div>
  <div class="row"><button class="btn p" data-act="saveRequest">Save</button>${r.quote ? `<a class="btn" ${go('quote/' + esc(r.quote))}>Open quotation</a>` : `<button class="btn a" data-act="reqToQuote">Create quotation</button>`}<a class="btn" href="#/requests">Back</a></div>`;

/* ---------- users and logins ---------- */
export const SECS = [['sales', 'Sales'], ['operations', 'Operations'], ['rates', 'Rates & supply'], ['finance', 'Finance'], ['hr', 'HR'], ['admin', 'Admin']];
export const ROLE_PRESETS = { staff: ['sales'], salesexec: ['sales'], salesmgr: ['sales', 'rates'], operations: ['operations', 'rates'], accountant: ['finance'], dataentry: ['rates'], manager: ['sales', 'operations', 'rates', 'finance', 'hr'], admin: ['sales', 'operations', 'rates', 'finance', 'hr', 'admin'] };
export const accessFields = (u = {}) => { const secs = u.sections || ROLE_PRESETS[u.role || 'staff']; const cos = u.companies || [];
  return `<div><b style="font-size:12.5px">Sections this login can open</b><div class="checks">${SECS.map(([k, l]) => `<label><input type="checkbox" name="sec" value="${k}" ${secs.includes(k) ? 'checked' : ''}>${l}</label>`).join('')}</div></div>
  <div><b style="font-size:12.5px">Companies</b><div class="checks">${cfg().companies.map(c => `<label><input type="checkbox" name="co" value="${esc(c.id)}" ${!cos.length || cos.includes(c.id) ? 'checked' : ''}>${esc(c.name)}</label>`).join('')}</div></div>`; };
V.users = { title: 'Team & Users', render() {
  const ft = UI.tab.users || 'staff';
  const tabs = [['staff', 'Team logins'], ['agents', 'Agent portal logins']].map(([k, l]) => `<button class="${ft === k ? 'on' : ''}" data-act="tab" data-k="users" data-id="${k}">${l}</button>`).join('');
  const isA = ft === 'agents';
  const list = S.users.filter(u => isA ? u.role === 'agent' : u.role !== 'agent').filter(qMatch);
  const secTxt = u => u.role === 'admin' ? 'Every section' : (u.sections || ROLE_PRESETS[u.role] || []).map(k => (SECS.find(x => x[0] === k) || [k, k])[1]).join(', ');
  const coTxt = u => !u.companies?.length ? 'All companies' : u.companies.map(id => cfg().companies.find(c => c.id === id)?.short || id).join(', ');
  const form = isAdmin() ? `<div class="card"><h2>${isA ? 'Issue an agent portal login' : 'Create a team login'}</h2><form id="newLogin" style="display:grid;gap:14px"><div class="grid">
    ${isA ? field('Agent company', sel('agentId', agentOpts(), '', 'required')) : field('Role', sel('role', ROLES, 'salesexec', 'id="roleSel"'))}
    ${field('Full name', inp('name', '', 'text', 'required'))}${field('Email', inp('email', '', 'email', 'required'))}</div>
    ${isA ? '' : `<div id="accessBox">${accessFields({ role: 'salesexec' })}</div>`}
    <div><button class="btn p" type="submit">Create login</button></div></form>
    <p class="note">They get an email to set their own password. Nobody else sees it.</p></div>` : '';
  return `<div class="pagehead"><div><h1>Team & Users</h1><p class="lead">Each staff login opens only the sections and companies you choose. Agent logins only see their own portal.</p></div></div><div class="tabs">${tabs}</div>${form}<div class="card">${table(isA ? ['Name', 'Email', 'Agent', 'Status', ''] : ['Name', 'Email', 'Role', 'Sections', 'Companies', 'Status', ''], list.map(u => `<tr><td><b>${esc(u.name)}</b></td><td>${esc(u.email)}</td>${isA ? `<td>${esc(agentName(u.agentId))}</td>` : `<td>${esc(roleName(u.role))}</td><td class="note">${esc(secTxt(u))}</td><td class="note">${esc(coTxt(u))}</td>`}<td>${tagFor(u.active === false ? 'Suspended' : 'Active')}</td><td class="num">${isAdmin() && !isA ? `<button class="btn s" data-act="mailSet" data-id="${esc(u.id)}">Email & signature</button> ` : ''}${isAdmin() && u.id !== S.user.uid ? `${isA ? '' : `<button class="btn s" data-act="editAccess" data-id="${esc(u.id)}">Edit access</button> `}<button class="btn s" data-act="resetPw" data-id="${esc(u.id)}">Password email</button> <button class="btn s ${u.active === false ? '' : 'd'}" data-act="toggleUser" data-id="${esc(u.id)}">${u.active === false ? 'Reactivate' : 'Suspend'}</button>` : ''}</td></tr>`), 'No logins yet.')}</div>`;
} };

/* ---------- settings ---------- */
V.settings = { title: 'Settings', render() {
  const c = cfg();
  const coForm = (co, i) => { const f = (k, l, t = 'text') => `<label>${l}<input data-co="${i}" data-k="${k}" type="${t}" value="${esc(co[k] ?? '')}"></label>`; return `<div class="card" style="background:var(--sand);box-shadow:none"><div class="grid">${f('name', 'Company name')}${f('short', 'Tour number prefix')}${f('group', 'Group (Le Ceylan or Curative)')}${f('country', 'Country')}${f('whatsapp', 'WhatsApp for agents')}<label>Base currency<select data-co="${i}" data-k="currency">${CURS.map(x => `<option ${x === co.currency ? 'selected' : ''}>${x}</option>`).join('')}</select></label>${f('trn', 'TRN / tax no')}${f('vat', 'VAT %', 'number')}${f('phone', 'Phone')}${f('email', 'Email')}${f('web', 'Website')}</div><div class="grid" style="margin-top:10px"><label>Address<textarea data-co="${i}" data-k="address">${esc(co.address)}</textarea></label><label>Bank details on invoices<textarea data-co="${i}" data-k="bank">${esc(co.bank)}</textarea></label></div><div class="row" style="margin-top:8px"><button class="btn s d" data-act="rmCo" data-id="${i}">Remove company</button></div></div>`; };
  return `<div class="card"><h2>Your companies <span class="sub">each prints its own details on invoices and vouchers</span></h2>${(c.companies || []).map(coForm).join('')}<div class="row"><button class="btn" data-act="addCo">Add company</button><button class="btn" data-act="seedCos">Set up Le Ceylan UAE, Sri Lanka, Bali and Curative</button></div><p class="note">Le Ceylan UAE, Sri Lanka and Bali are branches of the Le Ceylan group. Curative is a separate company. Each one keeps its own quotes, bookings, invoices and numbering; pick it from the company box at the top.</p></div>
  <div class="card"><h2>Exchange rates <span class="sub">value of 1 unit in AED · update from XE.com</span></h2><div class="grid">${CURS.map(k => `<label>${k}<input class="fxin" data-cur="${k}" type="number" step="any" value="${esc((c.fx || {})[k] ?? '')}"></label>`).join('')}</div>
  <div class="grid" style="margin-top:12px"><label>Default markup %<input id="dMarkup" type="number" step="any" value="${esc(c.markup ?? 15)}"></label><label>Curative markup to Le Ceylan %<input id="iMarkup" type="number" step="any" value="${esc(c.interMarkup ?? 10)}"></label><label>Rates last updated<input id="fxDate" type="date" value="${esc(c.fxDate || '')}"></label></div></div>
  <div class="card"><h2>Email from the CRM <span class="sub">staff send hotel and supplier emails from their own Gmail</span></h2><div class="grid"><label>Google client ID<input id="gClient" value="${esc(c.googleClientId || '')}" placeholder="….apps.googleusercontent.com"></label></div><p class="note">Each person signs in to Google once from the Email button. Copies go to the sender and the email stays in their Sent folder.</p></div>
  <div class="row"><button class="btn p" data-act="saveSettings">Save settings</button></div>`;
} };
