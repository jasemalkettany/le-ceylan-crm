// Small helpers used everywhere: logout after inactivity, and country / nationality pickers with flags.
import { COUNTRIES } from './countries.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const flagImg = code => code ? `<img class="flag" src="https://flagcdn.com/w40/${esc(code)}.png" alt="" width="20" height="15" loading="lazy">` : '';
export const countryCode = name => (COUNTRIES.find(c => c.name.toLowerCase() === String(name || '').trim().toLowerCase()) || {}).code || '';

/* ---------- logout after inactivity ---------- */
// 20 minutes without any activity shows a warning; with no answer in 1 minute the person is logged out.
const IDLE_MS = 20 * 60 * 1000, WARN_S = 60;
let idleT = null, warnT = null, onLogout = null, armed = false;
function resetIdle() { if (!armed || warnT) return; clearTimeout(idleT); idleT = setTimeout(showWarn, IDLE_MS); }
function showWarn() {
  let left = WARN_S; const box = document.createElement('div'); box.className = 'idlebox'; box.setAttribute('role', 'alertdialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'idleH');
  box.innerHTML = `<div class="idlecard"><h2 id="idleH">Are you still there?</h2><p>For security, you will be logged out in <b id="idleS">${left}</b> seconds.</p><div class="row"><button class="btn p" id="idleGo">Continue my session</button><button class="btn" id="idleOut">Log out</button></div></div>`;
  document.body.appendChild(box); box.querySelector('#idleGo').focus();
  const close = () => { clearInterval(warnT); warnT = null; box.remove(); };
  box.querySelector('#idleGo').onclick = () => { close(); resetIdle(); };
  box.querySelector('#idleOut').onclick = () => { close(); onLogout && onLogout(); };
  warnT = setInterval(() => { left--; const s = box.querySelector('#idleS'); if (s) s.textContent = left; if (left <= 0) { close(); onLogout && onLogout(); } }, 1000);
}
export function startIdle(logout) { onLogout = logout; if (armed) { resetIdle(); return; } armed = true; ['pointerdown', 'pointermove', 'keydown', 'scroll', 'touchstart', 'wheel'].forEach(e => addEventListener(e, resetIdle, { passive: true, capture: true })); resetIdle(); }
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
function showFlag(el) { const code = countryCode(el.value); el.style.backgroundImage = code ? `url(https://flagcdn.com/w40/${code}.png)` : ''; el.classList.toggle('hasflag', !!code); }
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
async function phoneFocus(el) { if (el.value.trim()) return; const cc = countryNear(el); if (!cc) return; try { const { getCountryCallingCode } = await lpn(); el.value = '+' + getCountryCallingCode(cc) + ' '; } catch (e) { } }
async function phoneCheck(el) { const v = el.value.trim(); const msg = el.parentElement.querySelector('.phmsg'); const say = t => { let m = msg; if (!m) { m = document.createElement('div'); m.className = 'phmsg'; el.insertAdjacentElement('afterend', m); } m.textContent = t; };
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
export function initPickers() {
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
