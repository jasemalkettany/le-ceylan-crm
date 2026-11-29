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
export function initPickers() {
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
