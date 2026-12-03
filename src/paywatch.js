// Payment reminders and auto-cancel for unpaid bookings.
// Runs by itself once a day in the browser of the admin, a manager or the accountant when they open the CRM:
//  - emails the agent's accounts email (or the direct client) a few days before the due date and on the due date
//  - after the due date (plus the grace days) an unpaid booking whose trip has not started is cancelled
// Only bookings whose due date is on or after the day this was switched on are cancelled automatically,
// so older overdue bookings are never cancelled by surprise; they are listed for the team instead.
import { db, doc, setDoc, sysSend } from './fb.js';
import { S, esc, num, fmt, today, cfg, coById, save, totals, received, payLinks, savePortalCopy, toast, table } from './core.js';
import { brandedMail } from './mailtpl.js';

const DAY = 864e5;
const addD = (d, n) => new Date(new Date(d + 'T00:00:00Z').getTime() + n * DAY).toISOString().slice(0, 10);
const daysTo = d => Math.round((new Date(d + 'T00:00:00Z') - new Date(today() + 'T00:00:00Z')) / DAY);
export const payCfg = () => ({ on: true, before: 3, cancelAfter: 1, autoCancel: true, since: '', ...(cfg().payWatch || {}) });
const LIVE = b => !['Cancelled', 'Cancellation requested', 'Completed'].includes(b.status || '') && !/cancel/i.test(b.status || '');
export const balOf = b => Math.round((totals(b).sell - received(b) - (b.credits || []).reduce((x, c) => x + num(c.amount), 0)) * 100) / 100;

/* every booking that still owes money, with what the watch will do next */
export function payList() { const c = payCfg(), t = today();
  return (S.bookings || []).filter(b => LIVE(b) && b.dueDate && balOf(b) > .5).map(b => { const dt = daysTo(b.dueDate); const auto = c.autoCancel && c.since && b.dueDate >= c.since && (b.arrival || '9') > t && !b.noAutoCancel;
    const next = dt > c.before ? `Reminder on ${addD(b.dueDate, -c.before)}` : dt >= 0 ? (dt === 0 ? 'Due today' : `Due in ${dt} day${dt > 1 ? 's' : ''}`) : auto ? (dt <= -c.cancelAfter ? 'Cancelling now' : `Cancels on ${addD(b.dueDate, c.cancelAfter)}`) : `Overdue ${-dt} day${dt < -1 ? 's' : ''}`;
    return { b, bal: balOf(b), dt, auto, next }; }).sort((x, y) => x.dt - y.dt); }

async function remind(b, kind) { const ag = (S.agents || []).find(a => a.id === b.agent) || {}; const co = coById(b.company) || {};
  const to = b.direct ? (b.clientEmail || '') : (ag.accountsEmail || ag.email || ''); if (!to) return false; const bal = balOf(b); const pl = payLinks(co, b, bal, b.currency) || [];
  const dear = b.direct ? (b.clientName || b.lead || 'guest') : (ag.contact || ag.name || 'partner'); const c = payCfg();
  const when = kind === 'due' ? 'today' : `on ${b.dueDate}`; const subject = `Payment ${kind === 'due' ? 'due today' : 'reminder'} – ${b.invoiceNo || b.no} – ${b.lead || ''}`;
  const text = [`Dear ${dear},`, '', `This is a friendly reminder that ${fmt(bal, b.currency)} for booking ${b.no}${b.lead ? ' (' + b.lead + ')' : ''}, travelling ${b.arrival || ''}, is due ${when}.`,
    c.autoCancel && c.since && b.dueDate >= c.since && (b.arrival || '9') > today() ? `If the payment is not received by ${addD(b.dueDate, Math.max(0, c.cancelAfter - 1))}, the booking will be cancelled automatically.` : '',
    pl.length ? '\nPay online:\n' + pl.map(x => `${x.label}: ${x.url}`).join('\n') : '', co.bankName ? `\nBank transfer: ${co.bankName}${co.accName ? ', ' + co.accName : ''}${co.iban ? ', IBAN ' + co.iban : co.accNo ? ', account ' + co.accNo : ''}${co.swift ? ', SWIFT ' + co.swift : ''}` : '',
    '', 'If you have already paid, please send us the payment slip and ignore this email.', '', `Best regards,\n${co.name || 'Le Ceylan'}`].filter(x => x !== '').join('\n');
  const html = brandedMail({ co, title: kind === 'due' ? 'Payment due today' : 'Payment reminder', text, rows: [['Booking no.', b.no || ''], ['Invoice', b.invoiceNo || ''], ['Lead guest', b.lead || ''], ['Travel dates', `${b.arrival || ''} – ${b.departure || ''}`], ['Amount due', fmt(bal, b.currency)], ['Due date', b.dueDate]], button: pl[0] ? { label: 'Pay now', url: pl[0].url } : null });
  await sysSend({ co: co.id, to, cc: cfg().payWatch?.cc || '', subject, html, text: text + '\n\n-----\nSYSTEM GENERATED EMAIL' });
  b.emails = [...(b.emails || []), { at: new Date().toISOString(), to, subject, by: 'System', via: 'system', sec: 'reminder' }]; return true; }

let running = false;
export async function payWatch(force) {
  const role = S.me?.role; if (running || !['admin', 'manager', 'accountant'].includes(role) || S.me?.active === false) return; const c = payCfg(); if (!c.on) return;
  const t = today(); if (!force && (c.lastRun === t)) return; running = true; let sent = 0, cancelled = 0;
  try {
    try { await setDoc(doc(db, 'settings', 'main'), { payWatch: { ...(cfg().payWatch || {}), lastRun: t, since: c.since || t } }, { merge: true }); } catch (e) { } if (!c.since) { if (role !== 'admin') return; c.since = t; }
    for (const { b, dt, auto } of payList()) { const r = { ...b, remind: { ...(b.remind || {}) } }; let changed = false;
      try {
        if (dt >= 0 && dt <= c.before && !r.remind.before) { if (await remind(r, 'before')) { r.remind.before = t; sent++; changed = true; } }
        if (dt === 0 && !r.remind.due) { if (await remind(r, 'due')) { r.remind.due = t; sent++; changed = true; } }
        if (auto && dt <= -c.cancelAfter && ['admin', 'manager'].includes(role)) { r.cancel = { reason: `Not paid by the due date ${b.dueDate} (cancelled automatically)`, by: 'system', at: new Date().toISOString(), prev: b.status || 'Under process', outcome: 'nocharge', auto: true }; r.status = 'Cancelled'; cancelled++; changed = true; }
      } catch (e) { console.warn('payWatch', b.no, e); }
      if (changed) { const id = await save('bookings', r, { silent: true }); if (id) { Object.assign(b, r); await savePortalCopy(r).catch(() => { }); } } }
    if (sent || cancelled) toast(`Payments: ${sent} reminder${sent === 1 ? '' : 's'} sent${cancelled ? `, ${cancelled} unpaid booking${cancelled === 1 ? '' : 's'} cancelled` : ''}`);
  } finally { running = false; }
}

/* the Finance → Payment reminders card */
export function payCard() { const c = payCfg(), rows = payList();
  return `<div class="card"><h2>Payment reminders & auto-cancel <span class="sub">runs by itself every day</span></h2>
  <div class="grid"><label class="inl"><input type="checkbox" data-pw="on" ${c.on ? 'checked' : ''} style="width:auto"> Send payment reminders</label><label>Reminder days before the due date<input type="number" min="0" data-pw="before" value="${c.before}"></label>
  <label class="inl"><input type="checkbox" data-pw="autoCancel" ${c.autoCancel ? 'checked' : ''} style="width:auto"> Cancel unpaid bookings automatically</label><label>Cancel days after the due date<input type="number" min="1" data-pw="cancelAfter" value="${c.cancelAfter}"></label>
  <label>Copy every reminder to (our accounts)<input type="email" data-pw="cc" value="${esc(c.cc || '')}" placeholder="accounts@leceylan.ae"></label></div>
  <p class="note">Reminders go to the agent's accounts email (or the direct client) ${c.before} day${c.before == 1 ? '' : 's'} before and on the due date, and show in the agent's notifications. A booking is cancelled only if the trip has not started and its due date is on or after ${esc(c.since || 'today')}, so older overdue bookings are never cancelled by surprise. Untick "auto-cancel" on a booking to keep it.</p>
  <div class="row"><button class="btn p" data-act="pwSave">Save</button><button class="btn" data-act="pwRun">Run now</button>${c.lastRun ? `<span class="note">Last run ${esc(c.lastRun)}</span>` : ''}</div>
  <h3 style="margin:14px 0 6px">Waiting for payment</h3>${table(['Booking', 'Agent / client', 'Travel', 'Due', 'Balance ', 'Next', ''], rows.map(({ b, bal, dt, auto, next }) => `<tr class="click" data-go="booking/${esc(b.id)}"><td><b>${esc(b.no || '')}</b><div class="note">${esc(b.lead || '')}</div></td><td>${esc(b.direct ? (b.clientName || 'Direct') : ((S.agents || []).find(a => a.id === b.agent)?.name || ''))}</td><td>${esc(b.arrival || '')}</td><td>${esc(b.dueDate)}</td><td class="num">${esc(fmt(bal, b.currency))}</td><td><span class="tag ${dt < 0 ? 'bad' : dt <= c.before ? 'warn' : ''}">${esc(next)}</span>${auto ? '' : dt < 0 ? ' <span class="note">not auto-cancelled</span>' : ''}</td><td>${Object.keys(b.remind || {}).length ? '<span class="note">reminded</span>' : ''}</td></tr>`), 'Nothing waiting for payment.')}</div>`; }

export const PAY_A = {
  async pwSave() { const o = { ...(cfg().payWatch || {}) }; document.querySelectorAll('[data-pw]').forEach(el => { const k = el.dataset.pw; o[k] = el.type === 'checkbox' ? el.checked : el.type === 'number' ? num(el.value) : el.value.trim(); }); if (o.on && !o.since) o.since = today();
    try { await setDoc(doc(db, 'settings', 'main'), { payWatch: o }, { merge: true }); S.settings = { ...(S.settings || {}), payWatch: o }; toast('Saved'); } catch (e) { toast('Could not save: ' + (e.code || e.message)); } },
  async pwRun(_, btn) { if (btn) btn.disabled = true; await payWatch(true); if (btn) btn.disabled = false; },
};
