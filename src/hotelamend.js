/* Booking → hotel amendments.
   Amend on a hotel line offers: same hotel (dates, nights, room type, meal, rooms), another hotel (all nights or the chosen
   nights), or cancel this hotel. Moving nights shortens (or cancels) the old hotel line and adds a new hotel line for those
   nights, so the old hotel gets an Amendment (or Cancellation) voucher and the new hotel a Confirmation voucher, each sent
   one by one from its own Email button. Saving re-prices the booking; an unpaid booking gets the next proforma (/2, /3 …). */
import { S, UI, $, esc, num, fmt, toast, openModal, closeModal, totals, nightsBetween, addDays, clone, field, save, received } from './core.js';
import { autoRate, catsOf } from './costing.js';

const P = (path, val, type = 'text', extra = '') => `<input data-path="${path}" type="${type}" value="${esc(val ?? '')}" ${extra}>`;
const PS = (path, opts, val, extra = '') => `<select data-path="${path}" ${extra}>${opts.map(o => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}" ${String(v) === String(val ?? '') ? 'selected' : ''}>${esc(l)}</option>`; }).join('')}</select>`;
const OCC = [['SGL', 'Single'], ['DBL', 'Double'], ['TPL', 'Triple'], ['QUAD', 'Quad'], ['EXB', 'Extra bed'], ['CWB', 'Child with bed'], ['CNB', 'Child no bed']];
const nice = d => d ? new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }) : '';
const who = () => S.me?.name || S.user?.email || '';
const rec = () => UI.edit?.kind === 'booking' ? UI.edit.rec : null;
const dirty = () => { if (UI.edit) UI.edit.dirty = true; const s = $('#saveState'); if (s) s.textContent = 'Unsaved changes'; };
const redraw = () => UI.redraw && UI.redraw();
const credits = b => (b.credits || []).reduce((s, c) => s + num(c.amount), 0);
const hist = (b, text) => { b.history = [...(b.history || []), { at: new Date().toISOString(), by: who(), text }]; };
/* the price before the first change since the last save, so Save can show (and apply) the difference */
const keepBase = b => { if (!b.priceBase) { const t = totals(b); b.priceBase = { net: t.net, sell: t.sell }; } b.hotelSync = true; };
const nightsOf = h => { const out = []; for (let d = h.checkIn; d && h.checkOut && d < h.checkOut; d = addDays(d, 1)) out.push(d); return out; };

/* the new-hotel panel under a line added by "Another hotel" */
export function newHotelPanel(b, i) {
  const h = (b.hotels || [])[i] || {}; const old = (b.hotels || [])[h.swapOf] || {};
  const dst = h.dest || old.dest || (b.destinations || [])[0] || 'Sri Lanka';
  const oldSup = (S.suppliers || []).find(x => x.id === old.supplierId); const city = String(oldSup?.city || old.area || h.area || '').toLowerCase();
  const list = (S.suppliers || []).filter(x => x.type === 'Hotel' && (!x.destination || x.destination === dst) && x.id !== old.supplierId)
    .sort((a, c) => (String(c.city || '').toLowerCase() === city) - (String(a.city || '').toLowerCase() === city) || String(a.city || '').localeCompare(String(c.city || '')) || String(a.name).localeCompare(String(c.name)));
  const cats = h.supplierId && h.supplierId !== '_other' ? catsOf(h.supplierId) : [];
  const n = nightsBetween(h.checkIn, h.checkOut);
  const net = OCC.reduce((s, [k]) => s + num(h.rooms?.[k]?.n) * num(h.rooms?.[k]?.rate) * n, 0);
  return `<tr class="subrow"><td></td><td colspan="6"><div class="suppay"><b>New hotel</b> <span class="note">instead of ${esc(old.name || 'the old hotel')} · ${esc(nice(h.checkIn))} → ${esc(nice(h.checkOut))} · ${n} night${n === 1 ? '' : 's'} · then Save, and Email each hotel</span>
  <div class="grid" style="margin-top:8px"><label>Hotel${PS(`hotels.${i}.supplierId`, [['', list.length ? 'Choose a hotel…' : 'No contracted hotel – type below'], ...list.map(s => [s.id, s.city ? `${s.name} · ${s.city}` : s.name]), ['_other', 'Other hotel (type the name)']], h.supplierId || (h.name ? '_other' : ''))}</label>
  ${h.supplierId === '_other' || (!h.supplierId && h.name) ? field('Hotel name', P(`hotels.${i}.name`, h.name, 'text', 'placeholder="Type the hotel name"')) : ''}
  ${cats.length ? `<label>Room category${PS(`hotels.${i}.catSel`, [['', 'Choose…'], ...cats.map(c => [c, c]), ['_other', 'Other (type)']], h.catSel || (h.category && cats.includes(h.category) ? h.category : h.category ? '_other' : ''))}</label>` : ''}
  ${!cats.length || h.catSel === '_other' ? field('Room category', P(`hotels.${i}.category`, h.category, 'text', 'placeholder="e.g. Deluxe"')) : ''}
  ${field('Meal plan', PS(`hotels.${i}.meal`, ['RO', 'BB', 'HB', 'FB', 'AI'], h.meal || 'BB'))}${field('Check in', P(`hotels.${i}.checkIn`, h.checkIn, 'date'))}${field('Check out', P(`hotels.${i}.checkOut`, h.checkOut, 'date'))}</div>
  <div class="scroll" style="margin-top:6px"><table class="rooms"><thead><tr><th>Occupancy</th><th class="num">Rooms</th><th class="num">Rate per room per night (${esc(h.currency || '')})</th></tr></thead><tbody>${OCC.map(([k, l]) => `<tr><td>${l}</td><td class="num">${P(`hotels.${i}.rooms.${k}.n`, h.rooms?.[k]?.n ?? '', 'number', 'min="0" class="sm"')}</td><td class="num">${P(`hotels.${i}.rooms.${k}.rate`, h.rooms?.[k]?.rate ?? '', 'number', 'step="any" class="md"')}</td></tr>`).join('')}</tbody></table></div>
  <div class="note" style="margin-top:4px">${h.supplierId && h.supplierId !== '_other' ? (net ? `Rates filled from the contract for ${esc(h.checkIn)}. ` : 'No contract rate found for these dates – type the rates. ') : ''}Cost ${esc(fmt(net, h.currency || b.currency))}</div></div></td></tr>`;
}

/* a field on a booking hotel line changed: fill the contract rate on a new hotel line, and redraw when dates change */
export function bookingHotelHook(b, path) {
  const m = String(path || '').match(/^hotels\.(\d+)\.(supplierId|catSel|meal|checkIn|checkOut|category|name|rooms\.\w+\.(n|rate))$/); if (!m) return false;
  const h = b.hotels[+m[1]]; if (!h) return false; keepBase(b);
  if (h.swapOf != null && /^(supplierId|catSel|meal|checkIn)$/.test(m[2])) { if (m[2] === 'supplierId') { h.catSel = ''; h.category = h.supplierId === '_other' ? h.category : ''; if (h.supplierId !== '_other') h.name = ''; } autoRate(b, +m[1]); }
  return /^(supplierId|catSel|meal|checkIn|checkOut|rooms\.\w+\.(n|rate))$/.test(m[2]);
}

/* Save: apply the new price and say what to send; afterwards bring the linked company's copy (Curative) in line */
export function beforeBookingSave(b) {
  const base = b.priceBase; delete b.priceBase; if (!base) return null;
  if (num(b.manualTotal) > 0 && base.net) { const t = totals(b); b.manualTotal = Math.round((num(b.manualTotal) + (t.net - base.net) * (base.sell / base.net)) * 100) / 100; }
  const sell = totals(b).sell, diff = sell - base.sell; if (Math.abs(diff) < .5) return null;
  const paid = received(b) + credits(b); let msg;
  if (!paid) { b.invRev = num(b.invRev) + 1; const no = `${b.invoiceNo || b.no}/${b.invRev + 1}`; hist(b, `Hotel change: total ${fmt(base.sell, b.currency)} → ${fmt(sell, b.currency)}. Proforma ${no} issued.`); msg = `New total ${fmt(sell, b.currency)}. Proforma ${no} is ready – send it to the agent.`; }
  else if (sell > paid) { hist(b, `Hotel change: total ${fmt(base.sell, b.currency)} → ${fmt(sell, b.currency)}. Balance due ${fmt(sell - paid, b.currency)}.`); msg = `New total ${fmt(sell, b.currency)}. The agent has paid ${fmt(paid, b.currency)} – send the proforma for the balance of ${fmt(sell - paid, b.currency)}.`; }
  else { hist(b, `Hotel change: total ${fmt(base.sell, b.currency)} → ${fmt(sell, b.currency)}. Refund due ${fmt(paid - sell, b.currency)}.`); msg = `New total ${fmt(sell, b.currency)}. The agent has paid ${fmt(paid, b.currency)} – ${fmt(paid - sell, b.currency)} to refund or keep as credit.`; }
  return msg;
}
const STRIP = ['conf', 'confBy', 'confAt', 'bookedBy', 'pays', 'paid'];
export async function syncTwinHotels(b) {
  const tw = (S.bookings || []).find(y => y.id && y.id !== b.id && (y.id === b.linkedTo || y.id === b.linkedFrom)); if (!tw) return;
  const th = (b.hotels || []).map((h, i) => { const o = (tw.hotels || [])[i];
    if (o && h.swapOf == null && (o.supplierId || o.name) && (o.supplierId === h.supplierId || String(o.name || '').trim().toLowerCase() === String(h.name || '').trim().toLowerCase()))
      return { ...o, checkIn: h.checkIn, checkOut: h.checkOut, category: h.category || o.category, catSel: h.catSel ?? o.catSel, meal: h.meal || o.meal, cancelled: !!h.cancelled, cancelledAt: h.cancelledAt || '', cancelReason: h.cancelReason || '', rooms: Object.fromEntries(Object.entries(h.rooms || {}).map(([k, v]) => [k, { ...(o.rooms?.[k] || {}), n: v?.n ?? '' }])) };
    if (o && h.swapOf != null && (o.supplierId === h.supplierId && o.name === h.name)) return { ...o, checkIn: h.checkIn, checkOut: h.checkOut, meal: h.meal, category: h.category, rooms: clone(h.rooms || {}) };
    const x = clone(h); STRIP.forEach(k => delete x[k]); return x; });
  try { await save('bookings', { ...tw, hotels: th, history: [...(tw.history || []), { at: new Date().toISOString(), by: who(), text: `Hotels amended from ${b.no || 'the linked booking'}` }] }, { silent: true }); } catch (e) { toast('The linked booking could not be updated: ' + (e.code || e.message)); }
}

export const HA_A = {
  bkAmendAsk(i) { const b = rec(); const h = b?.hotels?.[+i]; if (!h) return; const n = nightsBetween(h.checkIn, h.checkOut);
    openModal('Amend ' + (h.name || 'hotel'), `<p class="note" style="margin-top:0">${esc(nice(h.checkIn))} → ${esc(nice(h.checkOut))} · ${n} night${n === 1 ? '' : 's'}${h.meal ? ' · ' + esc(h.meal) : ''}</p><div style="display:grid;gap:8px">
      <button class="btn" style="text-align:left" data-act="bkAmendSame" data-id="${+i}"><b>Same hotel</b><br><span class="note">Change dates or nights, room type, meal plan or rooms. The hotel gets an Amendment voucher.</span></button>
      <button class="btn" style="text-align:left" data-act="bkSwapAsk" data-id="${+i}"><b>Change to another hotel</b><br><span class="note">All nights or only some nights. The old hotel gets an Amendment (or Cancellation) voucher, the new hotel a booking voucher.</span></button>
      <button class="btn d" style="text-align:left" data-act="bkHCancelAsk" data-id="${+i}"><b>Cancel this hotel</b><br><span class="note">The hotel gets a Cancellation voucher. To cancel the whole trip use Cancel booking at the bottom.</span></button></div>`); },
  bkAmendSame(i) { closeModal(); const b = rec(); if (!b) return; keepBase(b); UI.bkAmend = -1; MORE_A_REF.bkAmendH(i); },
  bkSwapAsk(i) { const b = rec(); const h = b?.hotels?.[+i]; if (!h) return; const ns = nightsOf(h); if (!ns.length) { toast('Add the check-in and check-out dates first'); return; }
    openModal('Change ' + (h.name || 'hotel') + ' to another hotel', `<div style="display:grid;gap:10px"><label class="rdot"><input type="radio" name="swAll" value="all" ${ns.length === 1 ? 'checked' : ''} onchange="document.getElementById('swNights').style.opacity=.45"><span><b>Entire stay</b> – all ${ns.length} night${ns.length === 1 ? '' : 's'}; ${esc(h.name || 'the old hotel')} is cancelled</span></label>
      <label class="rdot"><input type="radio" name="swAll" value="some" ${ns.length > 1 ? 'checked' : ''} ${ns.length === 1 ? 'disabled' : ''} onchange="document.getElementById('swNights').style.opacity=1"><span><b>Specific nights</b> – tick the nights that move to the new hotel</span></label>
      <div id="swNights" style="display:grid;gap:4px;margin-left:26px;${ns.length === 1 ? 'opacity:.45' : ''}">${ns.map((d, k) => `<label class="inl" style="display:flex;gap:8px;align-items:center"><input type="checkbox" class="swN" value="${d}" style="width:auto" ${k === ns.length - 1 && ns.length > 1 ? 'checked' : ''}> Night ${k + 1} · ${esc(nice(d))} → ${esc(nice(addDays(d, 1)))}</label>`).join('')}</div>
      <p class="note" style="margin:0">The nights you move must follow each other, at the start or the end of the stay. The old hotel keeps the other nights.</p>
      <div class="row"><span class="sp"></span><button class="btn p" data-act="bkSwapApply" data-id="${+i}">Continue</button></div></div>`); },
  bkSwapApply(i) { const b = rec(); const h = b?.hotels?.[+i]; if (!h) return; const ns = nightsOf(h);
    const all = document.querySelector('input[name="swAll"]:checked')?.value !== 'some';
    const pick = all ? ns : [...document.querySelectorAll('.swN:checked')].map(x => x.value).sort();
    if (!pick.length) { toast('Tick at least one night'); return; }
    const a = ns.indexOf(pick[0]), z = ns.indexOf(pick[pick.length - 1]);
    if (z - a + 1 !== pick.length) { toast('The nights must follow each other'); return; }
    if (pick.length < ns.length && a !== 0 && z !== ns.length - 1) { toast('Pick nights at the start or the end of the stay'); return; }
    keepBase(b);
    const from = pick[0], to = addDays(pick[pick.length - 1], 1), whole = pick.length === ns.length;
    const nh = { dest: h.dest || '', area: h.area || '', meal: h.meal || 'BB', currency: h.currency || '', checkIn: from, checkOut: to, rooms: Object.fromEntries(Object.entries(h.rooms || {}).map(([k, v]) => [k, { n: v?.n ?? '' }])), swapOf: +i, swapAt: new Date().toISOString(), notes: h.notes || '' };
    const oldTxt = `${h.name || 'Hotel'} ${h.checkIn} → ${h.checkOut}`;
    if (whole) { h.cancelled = true; h.cancelledAt = new Date().toISOString(); h.cancelledBy = who(); h.cancelReason = 'Changed to another hotel'; }
    else if (a === 0) h.checkIn = to; else h.checkOut = from;
    b.hotels.push(nh); const ni = b.hotels.length - 1;
    hist(b, whole ? `${oldTxt}: changed to another hotel for the entire stay` : `${oldTxt}: ${pick.length} night${pick.length > 1 ? 's' : ''} (${from} → ${to}) moved to another hotel; now ${h.checkIn} → ${h.checkOut}`);
    UI.bkAmend = -1; UI.bkNewH = ni; closeModal(); dirty(); redraw();
    toast('Choose the new hotel below, then Save. Email each hotel: the old one gets the ' + (whole ? 'cancellation' : 'amendment') + ', the new one the booking.'); },
  bkHCancelAsk(i) { const b = rec(); const h = b?.hotels?.[+i]; if (!h) return;
    openModal('Cancel ' + (h.name || 'hotel'), `<p>${esc(h.name || 'This hotel')} · ${esc(nice(h.checkIn))} → ${esc(nice(h.checkOut))}. The line stays on the booking marked Cancelled, its cost is removed, and Email sends the Cancellation voucher.</p><label>Reason<input id="hcxReason" placeholder="e.g. Guest did not like the hotel"></label><div class="row" style="margin-top:10px"><span class="sp"></span><button class="btn d" data-act="bkHCancel" data-id="${+i}">Cancel this hotel</button></div>`); },
  bkHCancel(i) { const b = rec(); const h = b?.hotels?.[+i]; if (!h) return; keepBase(b);
    Object.assign(h, { cancelled: true, cancelledAt: new Date().toISOString(), cancelledBy: who(), cancelReason: ($('#hcxReason')?.value || '').trim() });
    hist(b, `${h.name || 'Hotel'} ${h.checkIn} → ${h.checkOut} cancelled${h.cancelReason ? ': ' + h.cancelReason : ''}`);
    closeModal(); dirty(); redraw(); toast('Hotel cancelled. Save, then Email sends the cancellation voucher.'); },
  bkHRestore(i) { const b = rec(); const h = b?.hotels?.[+i]; if (!h) return; keepBase(b); h.cancelled = false; h.cancelledAt = ''; h.cancelReason = '';
    hist(b, `${h.name || 'Hotel'} ${h.checkIn} → ${h.checkOut} restored`); dirty(); redraw(); },
  bkNewHToggle(i) { UI.bkNewH = UI.bkNewH === +i ? -1 : +i; redraw(); },
};
/* set by app.js so "Same hotel" opens the existing Change panel */
let MORE_A_REF = {}; export const setAmendHost = a => { MORE_A_REF = a; };
