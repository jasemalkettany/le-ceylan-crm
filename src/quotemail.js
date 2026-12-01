// Email a quotation from the CRM: a well-written draft, the PDFs to preview first, and both versions
// (with price & logo for the agent, without price & logo ready for their client) attached in one email.
import { S, UI, $, esc, fmt, num, coById, totals, openModal, closeModal, toast, save, nightsBetween } from './core.js';
import { sysSend } from './fb.js';
import { buildDoc } from './docs.js';
import { brandedMail } from './mailtpl.js';
import { sigText as sigText0, mySig as mySig0, signsAsTeam, teamSig } from './sig.js';
const mySig = co => signsAsTeam() ? null : mySig0(co);
const sigText = co => signsAsTeam() ? teamSig(co) : sigText0(co);

const KINDS = [['itinPrice', 'Itinerary with price & logo', 'for you'], ['itinPlain', 'Itinerary without price & logo', 'ready to forward to your client'], ['quotePrice', 'Short quotation with prices', 'one page']];
const nice = d => d ? new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '';
const paxOf = q => num(q.adults) + num(q.children);
const guests = q => `${num(q.adults)} adult${num(q.adults) === 1 ? '' : 's'}${num(q.children) ? ' and ' + num(q.children) + ' child' + (num(q.children) === 1 ? '' : 'ren') : ''}`;

function draft(q, co, dear) {
  const dest = (q.destinations || []).join(' & ') || q.destination || 'your trip'; const t = totals(q); const n = nightsBetween(q.arrival, q.departure);
  const hotels = q.hotelsIncluded === false ? [] : (q.hotels || []).filter(h => h.name).map(h => { const hn = nightsBetween(h.checkIn, h.checkOut); return `   • ${h.name}${h.area ? ', ' + h.area : ''}${hn ? ` – ${hn} night${hn === 1 ? '' : 's'}` : ''}${h.meal ? ` (${h.meal})` : ''}`; });
  const pp = paxOf(q) ? t.sell / paxOf(q) : 0; const brandName = /curative/i.test(co.name || '') ? 'Curative Vacations' : 'Le Ceylan Destinations';
  return [`Dear ${dear},`, '', `Greetings from ${brandName}!`, '',
    `Thank you for your enquiry. We are pleased to share our proposal for ${q.lead ? q.lead + "'s" : 'your'} holiday in ${dest}.`, '',
    'Your trip at a glance:',
    `   • Destination: ${dest}`,
    q.arrival ? `   • Travel dates: ${nice(q.arrival)} – ${nice(q.departure)}${n ? ` (${n} night${n === 1 ? '' : 's'})` : ''}` : '',
    `   • Guests: ${guests(q)}`,
    ...(hotels.length ? ['   • Hotels:', ...hotels.map(h => '   ' + h)] : []),
    t.sell ? `   • Package price: ${fmt(t.sell, q.currency)} in total${pp ? ` (${fmt(Math.ceil(pp), q.currency)} per person)` : ''}` : '', '',
    'Attached you will find:',
    '   1. The itinerary with prices and our logo, for your reference.',
    '   2. The same itinerary without prices and logo, ready to share with your clients.', '',
    'Rates are subject to availability at the time of booking. If you would like to change any hotel, room type or part of the program, just reply to this email and we will adjust it right away.', '',
    'We look forward to your confirmation.', '',
    mySig(co.id) ? 'Best regards,' : sigText(co.id) ? 'Best regards,\n' + sigText(co.id) : `Best regards,\n${co.name || ''}`].filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\n');
}

async function pdfOf(q, kind) { UI.qMail.pdf = UI.qMail.pdf || {}; if (UI.qMail.pdf[kind]) return UI.qMail.pdf[kind];
  const d = buildDoc(kind, q); const blob = await window.LC.docPdf(d); const name = (d.fn || kind).replace(/[\\/:*?"<>|]+/g, '-') + (kind === 'itinPlain' ? ' (without price)' : kind === 'itinPrice' ? ' (with price)' : '') + '.pdf';
  return (UI.qMail.pdf[kind] = { blob, name }); }

export const QM_A = {
  qEmail() { const q = UI.edit?.rec; if (!q) return; const co = coById(q.company) || {}; const ag = S.agents.find(a => a.id === q.agent) || {};
    const to = q.direct ? (q.clientEmail || '') : (ag.email || ag.resEmail || ag.accountsEmail || ''); const dear = q.direct ? (q.clientName || q.lead || 'Sir/Madam') : (ag.contact || ag.name || 'Partner');
    const dest = (q.destinations || []).join(' & ') || q.destination || '';
    const su = [`Quotation ${q.no || ''}`.trim(), dest, q.lead, q.arrival ? nice(q.arrival) : ''].filter(Boolean).join(' – ');
    UI.qMail = { co: co.id, total: totals(q).sell, pdf: {} };
    openModal('Email the quotation', `<div style="display:grid;gap:10px"><div class="grid"><label>To<input id="qmTo" type="email" value="${esc(to)}" placeholder="email@agency.com"></label><label>Copy to<input id="qmCc" value="" placeholder="optional"></label></div><label>Subject<input id="qmSubj" value="${esc(su)}"></label>
      <div><b style="font-size:13px">Attach</b><div style="display:grid;gap:6px;margin-top:6px">${KINDS.map(([k, l, sub]) => `<div style="display:flex;align-items:center;gap:8px;border:1px solid #E5E7EB;border-radius:8px;padding:8px 10px"><input type="checkbox" class="qmK" value="${k}" style="width:auto;margin:0" ${k !== 'quotePrice' ? 'checked' : ''}><span style="flex:1"><b>${l}</b> <span class="note">– ${sub}</span></span><button type="button" class="btn s" data-act="qmPreview" data-id="${k}">👁 Preview PDF</button></div>`).join('')}</div></div>
      <label>Message<textarea id="qmBody" style="min-height:330px;font-family:inherit;line-height:1.5">${esc(draft(q, co, dear))}</textarea></label>
      <p class="note" style="margin:0">Sent from the ${esc(co.name || 'company')} reservations email in your branded design, ${mySig(co.id) ? 'with your email signature' : 'with your name'} and “SYSTEM GENERATED EMAIL” under it, and the PDFs attached. Preview each PDF first to check it.</p></div>`, `<button class="btn p" data-act="qEmailSend">✉ Send</button>`); },
  async qmPreview(kind, btn) { const q = UI.edit?.rec; if (!q) return; const w = window.open('', '_blank'); const old = btn.textContent; btn.disabled = true; btn.textContent = 'Making…';
    try { const { blob } = await pdfOf(q, kind); const url = URL.createObjectURL(blob); if (w) w.location.href = url; else window.open(url, '_blank'); }
    catch (e) { if (w) w.close(); toast('Could not make the PDF: ' + (e.message || e)); } btn.disabled = false; btn.textContent = old; },
  async qEmailSend(_, btn) { const q = UI.edit?.rec, m = UI.qMail; if (!q || !m) return; const to = $('#qmTo').value.trim(); if (!/.+@.+\..+/.test(to)) return toast('Add the email address');
    const kinds = [...document.querySelectorAll('.qmK:checked')].map(x => x.value); if (!kinds.length) return toast('Tick at least one PDF to attach');
    const subject = $('#qmSubj').value.trim(), cc = $('#qmCc').value.trim(), text = $('#qmBody').value; btn.disabled = true; btn.textContent = 'Making the PDFs…';
    try { const atts = []; for (const k of kinds) { const { blob, name } = await pdfOf(q, k); const b64 = await new Promise(res => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1]); fr.readAsDataURL(blob); }); atts.push({ name, type: 'application/pdf', b64 }); }
      btn.textContent = 'Sending…'; const co = coById(m.co) || {}; const dest = (q.destinations || []).join(' & ') || q.destination || ''; const n = nightsBetween(q.arrival, q.departure);
      const html = brandedMail({ co, title: 'Your holiday proposal', text, rows: [['Quotation no.', q.no || ''], ['Destination', dest], ['Travel dates', q.arrival ? `${nice(q.arrival)} – ${nice(q.departure)}${n ? ` · ${n} nights` : ''}` : ''], ['Guests', guests(q)], ...(m.total ? [['Package price', fmt(m.total, q.currency)]] : [])], note: `Attached: ${atts.map(a => a.name).join(', ')}`, sig: mySig(co.id)?.html || '' });
      await sysSend({ co: m.co, to, cc, subject, html, text: text + '\n\n-----\nSYSTEM GENERATED EMAIL', attachments: atts });
      q.emails = [...(q.emails || []), { at: new Date().toISOString(), to, subject, by: S.me?.name || '', kind: 'quotation', files: atts.map(a => a.name) }];
      if (!q.status || q.status === 'Draft') q.status = 'Sent';
      if (q.id) await save('quotes', q, { silent: true });
      closeModal(); toast('Quotation emailed to ' + to); window.LC?.render(); }
    catch (e) { console.error(e); toast('Not sent: ' + (e.message || e.code || e)); btn.disabled = false; btn.textContent = '✉ Send'; } },
};
