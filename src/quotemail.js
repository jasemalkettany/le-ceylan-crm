// Email a quotation from the CRM: the itinerary with prices (or the short quotation) as a PDF, in the branded email.
import { S, UI, $, esc, fmt, num, coById, totals, openModal, closeModal, toast, save } from './core.js';
import { sysSend } from './fb.js';
import { buildDoc } from './docs.js';
import { brandedMail } from './mailtpl.js';
import { sigText } from './sig.js';

export const QM_A = {
  qEmail() { const q = UI.edit?.rec; if (!q) return; const co = coById(q.company) || {}; const ag = S.agents.find(a => a.id === q.agent) || {};
    const to = q.direct ? (q.clientEmail || '') : (ag.email || ag.resEmail || ag.accountsEmail || ''); const dear = q.direct ? (q.clientName || q.lead || 'guest') : (ag.contact || ag.name || 'partner');
    const dest = (q.destinations || []).join(' & ') || q.destination || ''; const t = totals(q);
    const su = `Quotation ${q.no || ''} – ${dest}${q.lead ? ' – ' + q.lead : ''}`.replace(/\s+–\s*$/, '');
    const body = [`Dear ${dear},`, '', `Thank you for your request. Please find attached our quotation ${q.no || ''} for ${dest || 'your trip'}${q.arrival ? ` (${q.arrival} to ${q.departure || ''})` : ''}, ${num(q.adults)} adult${num(q.adults) === 1 ? '' : 's'}${num(q.children) ? ' and ' + num(q.children) + ' child' + (num(q.children) === 1 ? '' : 'ren') : ''}.`, '', 'Rates are subject to availability at the time of booking. We are happy to adjust the hotels or the program.', '', sigText(co.id) ? 'Best regards,\n' + sigText(co.id) : `Best regards,\n${co.name || ''}`].join('\n');
    UI.qMail = { co: co.id, total: t.sell };
    openModal('Email the quotation', `<div style="display:grid;gap:10px"><label>To<input id="qmTo" type="email" value="${esc(to)}" placeholder="email@agency.com"></label><label>Copy to<input id="qmCc" value=""></label><label>Subject<input id="qmSubj" value="${esc(su)}"></label>
      <label>Attach<select id="qmKind"><option value="itinPrice">Itinerary with prices (full, with cover page)</option><option value="quotePrice">Short quotation with prices</option><option value="itinPlain">Itinerary without prices</option></select></label>
      <label>Message<textarea id="qmBody" style="min-height:200px">${esc(body)}</textarea></label><p class="note" style="margin:0">Goes from the ${esc(co.name || 'company')} reservations email, with your logo, as a PDF attachment.</p></div>`, `<button class="btn p" data-act="qEmailSend">Send</button>`); },
  async qEmailSend(_, btn) { const q = UI.edit?.rec, m = UI.qMail; if (!q || !m) return; const to = $('#qmTo').value.trim(); if (!/.+@.+\..+/.test(to)) return toast('Add the email address');
    btn.disabled = true; btn.textContent = 'Making the PDF…';
    try { const kind = $('#qmKind').value; const d = buildDoc(kind, q); const blob = await window.LC.docPdf(d);
      const b64 = await new Promise(res => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1]); fr.readAsDataURL(blob); });
      btn.textContent = 'Sending…'; const text = $('#qmBody').value; const co = coById(m.co) || {}; const dest = (q.destinations || []).join(' & ') || q.destination || '';
      const html = brandedMail({ co, title: 'Your quotation', text, rows: [['Quotation no.', q.no || ''], ['Destination', dest], ['Travel dates', q.arrival ? `${q.arrival} – ${q.departure || ''}` : ''], ['Guests', `${num(q.adults)} adult${num(q.adults) === 1 ? '' : 's'}${num(q.children) ? ', ' + num(q.children) + ' child' + (num(q.children) === 1 ? '' : 'ren') : ''}`], ...(kind !== 'itinPlain' && m.total ? [['Total price', fmt(m.total, q.currency)]] : [])], note: 'The quotation is attached as a PDF file.' });
      await sysSend({ co: m.co, to, cc: $('#qmCc').value.trim(), subject: $('#qmSubj').value.trim(), html, text: text + '\n\n-----\nSYSTEM GENERATED EMAIL', attachments: [{ name: (d.fn || 'Quotation') + '.pdf', type: 'application/pdf', b64 }] });
      q.emails = [...(q.emails || []), { at: new Date().toISOString(), to, subject: $('#qmSubj').value.trim(), by: S.me?.name || '', kind: 'quotation', file: (d.fn || kind) + '.pdf' }];
      if (!q.status || q.status === 'Draft') q.status = 'Sent';
      if (q.id) await save('quotes', q, { silent: true });
      closeModal(); toast('Quotation emailed to ' + to); window.LC?.render(); }
    catch (e) { console.error(e); toast('Not sent: ' + (e.message || e.code || e)); btn.disabled = false; btn.textContent = 'Send'; } },
};
