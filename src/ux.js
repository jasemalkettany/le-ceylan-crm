// Small helpers used everywhere: logout after inactivity, and country / nationality pickers with flags.
import { COUNTRIES } from './countries.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const flagImg = code => code ? `<img class="flag" src="https://flagcdn.com/w40/${esc(code)}.png" alt="" width="20" height="15" loading="lazy">` : '';
export const countryCode = name => (COUNTRIES.find(c => c.name.toLowerCase() === String(name || '').trim().toLowerCase()) || {}).code || '';

/* ---------- logout after inactivity ---------- */
// 20 minutes without any activity shows a warning; with no answer in 1 minute the person is logged out.
const IDLE_MS = 20 * 60 * 1000, WARN_S = 60;
let idleT = null, warnT = null, onLogout = null, armed = false;
// All open CRM tabs share one "last active" time: signing out in one tab signs out every tab, so a tab left in the
// background must not end the session while the person is working in another one.
const ACT = 'lc_last_active'; let lastAct = 0;
const sharedAct = () => { let v = 0; try { v = +localStorage.getItem(ACT) || 0; } catch (e) { } return Math.max(lastAct, Math.min(v, Date.now())); };
function markAct() { const now = Date.now(); if (now - lastAct < 1000) return; lastAct = now; try { localStorage.setItem(ACT, String(now)); } catch (e) { } }
function armIdle(ms) { clearTimeout(idleT); idleT = setTimeout(checkIdle, ms); }
function checkIdle() { const left = IDLE_MS - (Date.now() - sharedAct()); if (left > 0) armIdle(left); else showWarn(); }
function resetIdle() { if (!armed || warnT) return; markAct(); armIdle(IDLE_MS); }
function showWarn() {
  const shownAt = Date.now();
  let left = WARN_S; const box = document.createElement('div'); box.className = 'idlebox'; box.setAttribute('role', 'alertdialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'idleH');
  box.innerHTML = `<div class="idlecard"><h2 id="idleH">Are you still there?</h2><p>For security, you will be logged out in <b id="idleS">${left}</b> seconds.</p><div class="row"><button class="btn p" id="idleGo">Continue my session</button><button class="btn" id="idleOut">Log out</button></div></div>`;
  document.body.appendChild(box); box.querySelector('#idleGo').focus();
  const close = () => { clearInterval(warnT); warnT = null; box.remove(); };
  box.querySelector('#idleGo').onclick = () => { close(); resetIdle(); };
  box.querySelector('#idleOut').onclick = () => { close(); onLogout && onLogout(); };
  warnT = setInterval(() => { if (sharedAct() > shownAt) { close(); checkIdle(); return; } left--; const s = box.querySelector('#idleS'); if (s) s.textContent = left; if (left <= 0) { close(); onLogout && onLogout(); } }, 1000);
}
export function startIdle(logout) { onLogout = logout; if (armed) { resetIdle(); return; } armed = true; ['pointerdown', 'pointermove', 'keydown', 'scroll', 'touchstart', 'wheel'].forEach(e => addEventListener(e, resetIdle, { passive: true, capture: true })); resetIdle(); }
/* logins that never sign out for inactivity: the owner and Rashid (AI operations assistant) */
const NO_IDLE = ['jasem', 'rashid'].map(n => n + '@' + 'leceylan.ae');
export const noIdleFor = e => NO_IDLE.includes(String(e || '').toLowerCase());
export function stopIdle() { armed = false; clearTimeout(idleT); if (warnT) { clearInterval(warnT); warnT = null; document.querySelector('.idlebox')?.remove(); } }

/* ---------- country and nationality pickers ---------- */
// Any country or nationality box gets a searchable list with flags. It still accepts free text.
const SEL = 'input[data-f="country"],input[data-f="nationality"],input[data-path="nationality"],input[data-path="country"],input[name="country"],input[name="nationality"],input[data-country]';
let pop = null, field = null, hi = 0;
function list(q) { q = q.trim().toLowerCase(); const all = COUNTRIES; if (!q) return all; const a = all.filter(c => c.name.toLowerCase().startsWith(q)), b = all.filter(c => !c.name.toLowerCase().startsWith(q) && c.name.toLowerCase().includes(q)); return a.concat(b); }
function draw() {
  if (!pop || !field) return; const items = list(field.value).slice(0, 60); hi = Math.min(hi, Math.max(0, items.length - 1));
  pop.innerHTML = items.length ? items.map((c, i) => `<li role="option" id="cp_${c.code}" aria-selected="${i === hi}" data-name="${esc(c.name)}">${flagImg(c.code)}<span>${esc(c.name)}</span></li>`).join('') : '<li class="none">No match. You can keep what you typed.</li>';
  field.setAttribute('aria-activedescendant', items[hi] ? 'cp_' + items[hi].code : '');
  const r = field.getBoundingClientRect(); Object.assign(pop.style, { left: r.left + scrollX + 'px', top: r.bottom + scrollY + 4 + 'px', width: Math.max(r.width, 240) + 'px' });
  pop.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
}
function open(el) { field = el; hi = 0; if (!pop) { pop = document.createElement('ul'); pop.className = 'cpick'; pop.id = 'cpick'; pop.setAttribute('role', 'listbox'); pop.addEventListener('pointerdown', e => { const li = e.target.closest('li[data-name]'); if (li) { e.preventDefault(); choose(li.dataset.name); } }); document.body.appendChild(pop); }
  el.setAttribute('role', 'combobox'); el.setAttribute('aria-autocomplete', 'list'); el.setAttribute('aria-controls', 'cpick'); el.setAttribute('aria-expanded', 'true'); el.setAttribute('autocomplete', 'off'); pop.hidden = false; draw(); showFlag(el); }
function close() { if (pop) pop.hidden = true; if (field) field.setAttribute('aria-expanded', 'false'); field = null; }
function choose(name) { const el = field; if (!el) return; el.value = name; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); showFlag(el); close(); }
function showFlag(el) { const code = countryCode(el.value); el.style.backgroundImage = code ? `url(https://flagcdn.com/w40/${code}.png), var(--chev)` : ''; el.classList.toggle('hasflag', !!code); }
/* ---------- city list follows the country; phone numbers get the dialling code and are checked per country ---------- */
const scopeOf = el => el.closest('.card, form, .modal, .grid') || document;
const countryNear = el => { const sc = scopeOf(el); const c = [...sc.querySelectorAll(SEL)].find(x => !/nationality/i.test(x.dataset.f || x.name || x.dataset.path || '') && countryCode(x.value)) || [...sc.querySelectorAll(SEL)].find(x => countryCode(x.value)); return c ? countryCode(c.value).toUpperCase() : ''; };
const CITY_SEL = 'input[data-f="city"], input[name="city"], input[data-path$=".city"], input[data-city]';
const cityCache = {};
async function cityList(el) { const cc = countryNear(el); if (!cc) return; const id = 'cl_' + cc; el.setAttribute('list', id); if (document.getElementById(id)) return;
  try { const data = cityCache[cc] || (cityCache[cc] = await (await fetch('/cities/' + cc + '.json')).json()); const dl = document.createElement('datalist'); dl.id = id;
    const seen = new Set(); for (const [st, arr] of Object.entries(data)) for (const c of arr) { if (seen.has(c)) continue; seen.add(c); const o = document.createElement('option'); o.value = c; if (st) o.label = st; dl.appendChild(o); }
    document.body.appendChild(dl); } catch (e) { } }
const PHONE_SEL = 'input[type="tel"], input[data-f="phone"], input[data-f="mobile"], input[data-f="mobile2"], input[data-f="landline"], input[data-f="whatsapp"], input[name="phone"], input[data-path$=".phone"], input[data-path$=".whatsapp"]';
let LPN = null; const lpn = async () => LPN || (LPN = await import('libphonenumber-js/max'));
async function phoneFocus(el) { if (el.value.trim() || el.dataset.ccdone || el.classList.contains('phnum')) return; const cc = countryNear(el); if (!cc) return; try { const { getCountryCallingCode } = await lpn(); el.value = '+' + getCountryCallingCode(cc) + ' '; } catch (e) { } }
async function phoneCheck(el) { if (el.classList.contains('phnum')) { await new Promise(r => setTimeout(r, 0)); const real = el.parentElement?.querySelector('[data-ccdone]'); if (!real) return; el = real; } const host = el.closest('.phwrap') || el; const v = el.value.trim(); const msg = host.parentElement.querySelector('.phmsg'); const say = t => { let m = msg; if (!m) { m = document.createElement('div'); m.className = 'phmsg'; host.insertAdjacentElement('afterend', m); } m.textContent = t; };
  el.classList.remove('ph-bad'); if (msg) msg.textContent = '';
  if (!v || /^\+\d{1,4}$/.test(v)) { if (/^\+\d{1,4}$/.test(v)) el.value = ''; return; }
  try { const { parsePhoneNumberFromString } = await lpn(); const cc = countryNear(el); const p = parsePhoneNumberFromString(v, cc || undefined);
    if (!p || !p.isValid()) { const name = (COUNTRIES.find(c => c.code === (p?.country || cc || '').toLowerCase()) || {}).name; el.classList.add('ph-bad'); say(`Invalid ${name ? name + ' ' : ''}number. Please enter a valid telephone number with its country code.`); return; }
    el.value = p.formatInternational(); el.dataset.e164 = p.number; el.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) { } }
export const badPhones = () => document.querySelectorAll('#main .ph-bad').length;
/* date pairs: picking the first date fills the second with the next day and opens it */
const DPAIR = [['arrival', 'departure', 1], ['checkIn', 'checkOut', 1], ['cin', 'cout', 1], ['start', 'end', 1], ['startDate', 'endDate', 1], ['dateFrom', 'dateTo', 0], ['validFrom', 'validTo', 0], ['from', 'to', 0]];
const dkey = el => el.dataset.path || el.dataset.f || el.name || el.id || '';
function datePair(el) {
  const k = dkey(el); if (!k || !el.value) return;
  for (const [a, b, add] of DPAIR) {
    const re = new RegExp('(^|[._])' + a + '$'); if (!re.test(k)) continue;
    const want = k.replace(new RegExp(a + '$'), b); const sc = el.closest('.grid,form,.card,.modal') || document;
    const other = [...sc.querySelectorAll('input[type=date]')].find(x => dkey(x) === want); if (!other) return;
    const d = new Date(el.value + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + add); const min = d.toISOString().slice(0, 10);
    other.min = min;
    if (!other.value || other.value < min || add) { if (!other.value || other.value <= el.value) { other.value = min; other.dispatchEvent(new Event('input', { bubbles: true })); other.dispatchEvent(new Event('change', { bubbles: true })); } }
    setTimeout(() => { try { other.focus(); other.showPicker?.(); } catch (e) { } }, 60);
    return;
  }
}

/* phone fields: a flag and country code picker in front of the number */
const CC = [['AE', '971'], ['SA', '966'], ['KW', '965'], ['QA', '974'], ['BH', '973'], ['OM', '968'], ['JO', '962'], ['LB', '961'], ['IQ', '964'], ['SY', '963'], ['PS', '970'], ['YE', '967'], ['EG', '20'], ['MA', '212'], ['DZ', '213'], ['TN', '216'], ['LY', '218'], ['SD', '249'], ['LK', '94'], ['ID', '62'], ['MV', '960'], ['TH', '66'], ['MY', '60'], ['SG', '65'], ['PH', '63'], ['IN', '91'], ['PK', '92'], ['BD', '880'], ['NP', '977'], ['AF', '93'], ['IR', '98'], ['TR', '90'], ['CN', '86'], ['JP', '81'], ['KR', '82'], ['AU', '61'], ['GB', '44'], ['DE', '49'], ['FR', '33'], ['IT', '39'], ['ES', '34'], ['NL', '31'], ['CH', '41'], ['RU', '7'], ['US', '1']];
const flagOf = cc => String.fromCodePoint(...[...cc].map(c => 127397 + c.charCodeAt(0)));
const ccOf = v => { const d = String(v || '').replace(/[^\d+]/g, ''); if (!d.startsWith('+')) return ''; const n = d.slice(1); return CC.map(x => x[1]).filter(c => n.startsWith(c)).sort((a, b) => b.length - a.length)[0] || ''; };
function phoneFlag(el) { if (el.dataset.ccdone || el.closest('.phwrap') || el.classList.contains('phnum')) return; el.dataset.ccdone = '1';
  // the real field stays (hidden) and keeps the full number "+971 50 123 4567"; people see the flag + code once and type only the number
  const w = document.createElement('span'); w.className = 'phwrap'; el.parentNode.insertBefore(w, el);
  const sel = document.createElement('select'); sel.className = 'ccsel'; sel.setAttribute('aria-label', 'Country code');
  sel.innerHTML = '<option value="">🌐 Code</option>' + CC.map(([c, n]) => `<option value="${n}" data-cc="${c}">${flagOf(c)} +${n}</option>`).join('');
  const num = document.createElement('input'); num.type = 'tel'; num.className = 'phnum'; num.inputMode = 'tel'; num.placeholder = 'Phone number'; num.setAttribute('aria-label', 'Phone number'); num.disabled = el.disabled; num.readOnly = el.readOnly; sel.disabled = el.disabled || el.readOnly;
  w.append(sel, num, el); el.style.display = 'none'; el.tabIndex = -1;
  const split = () => { const v = String(el.value || '').trim(); const c = ccOf(v); sel.value = c && [...sel.options].some(o => o.value === c) ? c : ''; num.value = c ? v.replace(/^\+\s*/, '').slice(c.length).trim() : v; };
  split(); if (!sel.value && !num.value) { const near = countryNear(el); const hit = near && CC.find(x => x[0] === near); sel.value = hit ? hit[1] : '971'; }
  const push = () => { const n = num.value.trim().replace(/^\+?0*/, m => (m.startsWith('+') ? '' : '')); const body = num.value.trim().startsWith('+') ? num.value.trim() : (sel.value ? `+${sel.value} ${num.value.trim().replace(/^0+/, '')}` : num.value.trim()); el.value = num.value.trim() ? body : ''; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
  num.addEventListener('change', push); sel.addEventListener('change', () => { if (num.value.trim()) push(); });
  num.addEventListener('input', () => { const v = num.value.trim(); if (v.startsWith('+')) { const c = ccOf(v); if (c) { sel.value = c; num.value = v.slice(1 + c.length).trim(); } } }); }
// choosing a country puts its dialling code on the empty phone fields next to it
async function countryToPhones(el) { if (/nationality/i.test(el.dataset.f || el.name || el.dataset.path || '')) return; const cc = countryCode(el.value).toUpperCase(); if (!cc) return; let dial = (CC.find(x => x[0] === cc) || [])[1];
  if (!dial) { try { const { getCountryCallingCode } = await lpn(); dial = String(getCountryCallingCode(cc)); } catch (e) { return; } }
  scopeOf(el).querySelectorAll('.phwrap').forEach(w => { const sel = w.querySelector('.ccsel'), num = w.querySelector('.phnum'); if (!sel || !num || num.value.trim()) return;
    if (![...sel.options].some(o => o.value === dial)) { const o = document.createElement('option'); o.value = dial; o.textContent = `${flagOf(cc)} +${dial}`; sel.appendChild(o); } sel.value = dial; }); }
document.addEventListener('change', e => { const el = e.target; if (el?.matches?.(SEL)) countryToPhones(el); });
export function initPhoneFlags() { const run = () => document.querySelectorAll(PHONE_SEL).forEach(phoneFlag); run(); new MutationObserver(run).observe(document.body, { childList: true, subtree: true }); }
export function initPickers() {
  initPhoneFlags();
  document.addEventListener('change', e => { if (e.target?.type === 'date') datePair(e.target); }, true);
  // a click anywhere on a date or time field opens the calendar, not only the small icon in the corner
  document.addEventListener('click', e => { const t = e.target; if (t?.matches?.('input[type="date"],input[type="datetime-local"],input[type="month"],input[type="time"]') && !t.disabled && !t.readOnly && t.showPicker) { try { t.showPicker(); } catch (err) { } } });
  document.addEventListener('focusin', e => { const c = e.target.closest?.(CITY_SEL); if (c) cityList(c); const p = e.target.closest?.(PHONE_SEL); if (p) phoneFocus(p); });
  document.addEventListener('focusout', e => { const p = e.target.closest?.(PHONE_SEL); if (p) phoneCheck(p); });
  document.addEventListener('focusin', e => { const el = e.target.closest?.(SEL); if (el) open(el); else if (!e.target.closest?.('.cpick')) close(); });
  document.addEventListener('input', e => { if (e.target === field) { hi = 0; draw(); showFlag(field); } });
  document.addEventListener('keydown', e => {
    if (!field || e.target !== field || pop?.hidden) return; const n = pop.querySelectorAll('li[data-name]').length;
    if (e.key === 'ArrowDown') { e.preventDefault(); hi = Math.min(n - 1, hi + 1); draw(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); hi = Math.max(0, hi - 1); draw(); }
    else if (e.key === 'Enter') { const li = pop.querySelector('[aria-selected="true"]'); if (li && field.value.trim()) { e.preventDefault(); choose(li.dataset.name); } }
    else if (e.key === 'Escape') close();
    else if (e.key === 'Tab') { const li = pop.querySelector('[aria-selected="true"]'); if (li && field.value.trim() && !countryCode(field.value)) choose(li.dataset.name); else close(); }
  });
  addEventListener('resize', () => draw());
  new MutationObserver(() => document.querySelectorAll(SEL).forEach(el => { if (!el.dataset.flagged) { el.dataset.flagged = '1'; showFlag(el); } })).observe(document.body, { childList: true, subtree: true });
}

/* ---------- searchable drop-downs ---------- */
// Any drop-down with more than 8 choices opens a small list with a search box: type C, then O… and it narrows down.
let sp = null, spSel = null, spHi = 0;
const spClose = () => { sp?.remove(); sp = null; spSel = null; };
function spDraw(q) {
  const qq = q.trim().toLowerCase(); const opts = [...spSel.options].filter(o => !o.disabled && o.value !== '' || o.text.trim());
  const a = opts.filter(o => !qq || o.text.toLowerCase().startsWith(qq)), b = qq ? opts.filter(o => !o.text.toLowerCase().startsWith(qq) && o.text.toLowerCase().includes(qq)) : [];
  const list = [...a, ...b]; spHi = Math.min(spHi, Math.max(0, list.length - 1));
  sp.querySelector('ul').innerHTML = list.length ? list.map((o, i) => `<li role="option" data-v="${esc(o.value)}" class="${i === spHi ? 'hi' : ''} ${o.value === spSel.value ? 'cur' : ''}">${esc(o.text)}</li>`).join('') : '<li class="none">No match</li>';
  sp.querySelector('li.hi')?.scrollIntoView({ block: 'nearest' });
}
function spPick(v) { const s = spSel; spClose(); if (!s || s.value === v) { s?.focus(); return; } s.value = v; s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true })); s.focus(); }
function spOpen(sel, first = '') {
  spClose(); spSel = sel; spHi = 0; const r = sel.getBoundingClientRect();
  sp = document.createElement('div'); sp.className = 'spop'; sp.innerHTML = `<input type="text" placeholder="Type to search…" aria-label="Search the list"><ul role="listbox"></ul>`;
  document.body.appendChild(sp); const w = Math.max(r.width, 220); sp.style.width = w + 'px'; sp.style.left = Math.min(r.left + scrollX, scrollX + innerWidth - w - 8) + 'px'; const below = innerHeight - r.bottom > 260; sp.style.top = (below ? r.bottom + scrollY + 2 : r.top + scrollY - 2 - Math.min(300, 40 + sel.options.length * 30)) + 'px';
  const inp = sp.querySelector('input'); inp.value = first; spDraw(first); inp.focus();
  inp.addEventListener('input', () => { spHi = 0; spDraw(inp.value); });
  inp.addEventListener('keydown', e => { const lis = [...sp.querySelectorAll('li[data-v]')]; if (e.key === 'ArrowDown') { spHi = Math.min(spHi + 1, lis.length - 1); spDraw(inp.value); e.preventDefault(); } else if (e.key === 'ArrowUp') { spHi = Math.max(spHi - 1, 0); spDraw(inp.value); e.preventDefault(); } else if (e.key === 'Enter') { const li = lis[spHi]; if (li) spPick(li.dataset.v); e.preventDefault(); } else if (e.key === 'Escape' || e.key === 'Tab') { const s = spSel; spClose(); s?.focus(); } });
  sp.addEventListener('mousedown', e => { const li = e.target.closest('li[data-v]'); if (li) { e.preventDefault(); spPick(li.dataset.v); } });
}
const spOk = el => el && el.tagName === 'SELECT' && !el.multiple && !el.disabled && el.options.length > 8 && !el.closest('.spop');
addEventListener('mousedown', e => { if (sp && !e.target.closest('.spop')) spClose(); const el = e.target; if (spOk(el) && e.button === 0) { e.preventDefault(); el.focus(); spOpen(el); } }, true);
addEventListener('keydown', e => { const el = e.target; if (!spOk(el) || sp) return; if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); spOpen(el, e.key); } else if (e.key === 'Enter' || e.key === ' ' || (e.altKey && e.key === 'ArrowDown')) { e.preventDefault(); spOpen(el); } }, true);
addEventListener('scroll', e => { if (sp && !e.target.closest?.('.spop')) spClose(); }, true);

/* ---------- type-ahead boxes ---------- */
// Any text box with suggestions (a datalist) shows its own list under the box: type a letter and it narrows down, words starting with it first.
let ta = null, taEl = null, taHi = 0;
const taClose = () => { ta?.remove(); ta = null; taEl = null; };
function taOpts(el) { if (!el._ta) { const dl = el.list || (el.getAttribute('list') && document.getElementById(el.getAttribute('list'))); el._ta = dl ? [...dl.options].map(o => o.value).filter(Boolean) : []; if (el.getAttribute('list')) { el.dataset.taList = el.getAttribute('list'); el.removeAttribute('list'); } el.setAttribute('autocomplete', 'off'); } return el._ta; }
function taDraw() {
  if (!ta || !taEl) return; const q = taEl.value.trim().toLowerCase(); const all = taOpts(taEl);
  const a = all.filter(v => !q || v.toLowerCase().startsWith(q)), b = q ? all.filter(v => !v.toLowerCase().startsWith(q) && v.toLowerCase().includes(q)) : [];
  const list = [...new Set([...a, ...b])].slice(0, 80); taHi = Math.min(taHi, Math.max(0, list.length - 1));
  if (!list.length || (list.length === 1 && list[0].toLowerCase() === q)) { ta.hidden = true; return; } ta.hidden = false;
  ta.querySelector('ul').innerHTML = list.map((v, i) => `<li role="option" data-v="${esc(v)}" class="${i === taHi ? 'hi' : ''}">${esc(v)}</li>`).join('');
  const r = taEl.getBoundingClientRect(); const w = Math.max(r.width, 240); ta.style.width = w + 'px'; ta.style.left = Math.min(r.left + scrollX, scrollX + innerWidth - w - 8) + 'px'; ta.style.top = r.bottom + scrollY + 2 + 'px';
  ta.querySelector('li.hi')?.scrollIntoView({ block: 'nearest' });
}
function taPick(v) { const el = taEl; taClose(); if (!el) return; el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); taClose(); }
function taOpen(el) { if (taEl === el && ta) { taDraw(); return; } taClose(); taEl = el; taHi = 0; ta = document.createElement('div'); ta.className = 'spop tapop'; ta.innerHTML = '<ul role="listbox"></ul>'; document.body.appendChild(ta);
  ta.addEventListener('mousedown', e => { const li = e.target.closest('li[data-v]'); if (li) { e.preventDefault(); taPick(li.dataset.v); } }); taDraw(); }
const taOk = el => el && el.tagName === 'INPUT' && (el.getAttribute('list') || el.dataset.taList || el._ta) && !el.closest('.spop') && !el.matches(SEL);
addEventListener('focusin', e => { if (taOk(e.target)) taOpen(e.target); });
addEventListener('input', e => { if (taOk(e.target) && e.isTrusted) { taHi = 0; taOpen(e.target); } });
addEventListener('keydown', e => { if (!ta || e.target !== taEl) return; const n = ta.querySelectorAll('li[data-v]').length;
  if (e.key === 'ArrowDown') { taHi = Math.min(taHi + 1, n - 1); taDraw(); e.preventDefault(); } else if (e.key === 'ArrowUp') { taHi = Math.max(taHi - 1, 0); taDraw(); e.preventDefault(); }
  else if (e.key === 'Enter' && !ta.hidden && n) { const li = ta.querySelectorAll('li[data-v]')[taHi]; if (li) { e.preventDefault(); taPick(li.dataset.v); } } else if (e.key === 'Escape' || e.key === 'Tab') taClose(); }, true);
addEventListener('mousedown', e => { if (ta && e.target !== taEl && !e.target.closest('.tapop')) taClose(); }, true);
addEventListener('scroll', e => { if (ta && !e.target.closest?.('.tapop')) taClose(); }, true);
addEventListener('hashchange', taClose);

/* agent logos: when a logo was uploaded with a solid background (black, dark or any flat colour), make that background see-through,
   so it sits cleanly on a white box. Works on the corners' colour; logos already on white or transparent are left as they are. */
export function cleanLogo(src) { return new Promise(res => { try { const im = new Image(); im.onload = () => { try {
  const w = im.naturalWidth, h = im.naturalHeight; if (!w || !h) return res(src); const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, w, h), p = d.data;
  const at = (i, j) => { const k = (j * w + i) * 4; return [p[k], p[k + 1], p[k + 2], p[k + 3]]; }; const cs = [at(0, 0), at(w - 1, 0), at(0, h - 1), at(w - 1, h - 1)];
  if (cs.some(q => q[3] < 30)) return res(src); const avg = [0, 1, 2].map(n => cs.reduce((a, q) => a + q[n], 0) / 4); const near = (q, t) => Math.abs(q[0] - avg[0]) + Math.abs(q[1] - avg[1]) + Math.abs(q[2] - avg[2]) < t;
  if (!cs.every(q => near(q, 60))) return res(src); if (avg[0] > 235 && avg[1] > 235 && avg[2] > 235) return res(src);
  for (let k = 0; k < p.length; k += 4) { const df = Math.abs(p[k] - avg[0]) + Math.abs(p[k + 1] - avg[1]) + Math.abs(p[k + 2] - avg[2]); if (df < 60) p[k + 3] = 0; else if (df < 110) p[k + 3] = Math.round(p[k + 3] * (df - 60) / 50); }
  const dark = (avg[0] + avg[1] + avg[2]) / 3 < 90; if (dark) { let light = 0, n = 0; for (let k = 0; k < p.length; k += 4) if (p[k + 3] > 128) { n++; if ((p[k] + p[k + 1] + p[k + 2]) / 3 > 200) light++; } if (n && light / n > .6) return res(src); }
  x.putImageData(d, 0, 0); res(c.toDataURL('image/png')); } catch (e) { res(src); } }; im.onerror = () => res(src); im.src = src; } catch (e) { res(src); } }); }

/* an agent logo for the cover photo: background removed, every mark turned white */
export function whiteLogo(src) { return new Promise(res => { try { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => { try {
  const w = im.naturalWidth, h = im.naturalHeight; if (!w || !h) return res(src); const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, w, h), p = d.data;
  const at = (i, j) => { const k = (j * w + i) * 4; return [p[k], p[k + 1], p[k + 2], p[k + 3]]; }; const cs = [at(0, 0), at(w - 1, 0), at(0, h - 1), at(w - 1, h - 1), at(Math.floor(w / 2), 0), at(0, Math.floor(h / 2))];
  const clear = cs.filter(q => q[3] < 30).length >= 3; const op = cs.filter(q => q[3] >= 30); const avg = [0, 1, 2].map(n => op.reduce((a, q) => a + q[n], 0) / Math.max(1, op.length));
  for (let k = 0; k < p.length; k += 4) { let a = p[k + 3];
    if (!clear && a > 0) { const df = Math.abs(p[k] - avg[0]) + Math.abs(p[k + 1] - avg[1]) + Math.abs(p[k + 2] - avg[2]); a = df < 70 ? 0 : df < 130 ? Math.round(a * (df - 70) / 60) : a; }
    p[k] = p[k + 1] = p[k + 2] = 255; p[k + 3] = a; }
  let on = 0; for (let k = 3; k < p.length; k += 4) if (p[k] > 100) on++; if (on < w * h * .01) return res('');
  x.putImageData(d, 0, 0); res(c.toDataURL('image/png')); } catch (e) { res(src); } }; im.onerror = () => res(src); im.src = src; } catch (e) { res(src); } }); }
