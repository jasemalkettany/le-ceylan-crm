// Inbox: replies that arrive in reservation@leceylan.me and reservation@curativevacations.com.
// A Cloud Function (inboxCheck) reads the mailboxes every 5 minutes (read-only) and puts new emails in the "inbox" collection.
import { db, auth, collection, query, where, orderBy, limit, onSnapshot, doc, updateDoc, setDoc, sysSend } from './fb.js';
import { S, UI, $, esc, cfg, openModal, closeModal, toast, isAdmin } from './core.js';
import { V } from './staff.js';
const FN = 'https://us-central1-le-ceylan-crm.cloudfunctions.net/inboxCheck';
const BOX = { lc: 'reservation@leceylan.me', cv: 'reservation@curativevacations.com', ja: 'jasem@leceylan.ae', ra: 'rashid@leceylan.ae', ha: 'hamad@leceylan.ae' };
const BOXN = { lc: 'Le Ceylan', cv: 'Curative', ja: 'Jasem', ra: 'Rashid', ha: 'Hamad' };
const GB = ['ja', 'ra', 'ha']; // Google mailboxes: replies go out from that mailbox
let un = null, unAi = null;
// AI reader (functions/mail_ai.js): Claude files each new email and drafts replies that wait for approval here
const CAT = { agent_inquiry: ['Agent inquiry', 'acc'], booking_change: ['Booking change', 'warn'], hotel_rates: ['Rates', 'ok'], stop_sale: ['Stop sale', 'bad'], hotel_reply: ['Hotel reply', ''], payment: ['Payment', 'ok'], supplier_invoice: ['Supplier bill', 'warn'], newsletter: ['Newsletter', 'gr'], spam: ['Spam', 'gr'], other: ['Other', 'gr'] };
const catTag = m => { const a = m.ai; if (!a || !a.category) return ''; const c = CAT[a.category] || [a.category, '']; return `<span class="tag ${c[1]}">${esc(c[0])}</span>${a.priority === 'urgent' ? ' <span class="tag bad">Urgent</span>' : a.priority === 'high' ? ' <span class="tag warn">High</span>' : ''}${m.draft && m.draft.status === 'pending_approval' ? ' <span class="tag acc">✋ Reply to approve</span>' : ''}`; };
function listen() { if (!unAi) unAi = onSnapshot(doc(db, 'mailAi', 'settings'), d => { UI.mailAi = d.exists() ? d.data() : {}; if (/^#\/inbox/.test(location.hash)) window.LC?.render?.(); }, () => { UI.mailAi = {}; });
  if (un) return; UI.inbox = UI.inbox || null;
  // the team only reads the two reservation mailboxes (database rules enforce it); the boss sees everything
  const qy = S.me?.role === 'admin' ? query(collection(db, 'inbox'), orderBy('date', 'desc'), limit(300)) : query(collection(db, 'inbox'), where('box', 'in', ['lc', 'cv']), limit(400));
  un = onSnapshot(qy, s => { UI.inbox = s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => String(b.date || '').localeCompare(String(a.date || ''))).slice(0, 300); UI.inboxErr = ''; if (/^#\/inbox/.test(location.hash)) window.LC?.render?.(); updBadge(); },
    e => { UI.inbox = []; UI.inboxErr = e.code === 'permission-denied' ? 'The Inbox is not switched on yet (the email service setup in Google Cloud has to run once).' : (e.code || e.message); window.LC?.render?.(); }); }
const updBadge = () => { const n = (UI.inbox || []).filter(m => !m.read).length; document.querySelectorAll('a[href="#/inbox"]').forEach(a => { let b = a.querySelector('.ib-n'); if (!b) { b = document.createElement('em'); b.className = 'ib-n'; a.appendChild(b); } b.textContent = n ? String(n) : ''; }); };
const when = d => { if (!d) return ''; const x = new Date(d); const t = new Date(); return x.toDateString() === t.toDateString() ? x.toTimeString().slice(0, 5) : x.toISOString().slice(0, 10); };
async function check(quiet) {
  try { const tok = await auth.currentUser?.getIdToken(); const r = await fetch(FN, { method: 'POST', headers: { Authorization: 'Bearer ' + tok } }); const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'The Inbox service is not installed yet');
    const n = (j.boxes || []).reduce((s, b) => s + (b.added || 0), 0), bad = (j.boxes || []).filter(b => b.error);
    if (!quiet) toast(bad.length ? 'Could not read: ' + bad.map(b => BOX[b.box] + ' (' + b.error + ')').join(', ') : n ? `${n} new email${n === 1 ? '' : 's'}` : 'No new emails');
  } catch (e) { if (!quiet) toast(e.message || 'Could not check the mailboxes'); } }
V.inbox = { title: 'Inbox', render() {
  listen(); if (!UI.inboxChecked) { UI.inboxChecked = 1; check(true); }
  const f = UI.ibBox || 'all', q = (UI.ibq || '').toLowerCase();
  const list = (UI.inbox || []).filter(m => (f === 'all' ? !(m.ai && ['newsletter', 'spam'].includes(m.ai.category)) : f === 'unread' ? !m.read : f === 'approve' ? m.draft && m.draft.status === 'pending_approval' : f === 'news' ? m.ai && ['newsletter', 'spam'].includes(m.ai.category) : m.box === f) && (!q || [m.from, m.fromName, m.subject, m.text, m.ref, (m.ai || {}).summary].join(' ').toLowerCase().includes(q)));
  const nAp = (UI.inbox || []).filter(m => m.draft && m.draft.status === 'pending_approval').length, ai = UI.mailAi || {};
  const tab = (k, l) => `<button class="${f === k ? 'on' : ''}" data-act="ibTab" data-id="${k}">${l}</button>`;
  return `<div class="pagehead"><div><h1>Inbox</h1><p class="lead">Booking emails only: reservation@leceylan.me (Le Ceylan) and reservation@curativevacations.com (Curative), kept separate. Personal mailboxes stay in Gmail / Outlook. Checked every 5 minutes; emails also stay in the mailbox.</p></div><div class="row">${isAdmin() ? `<button class="btn s" data-act="ibAi">${ai.on ? '🟢 AI reader on' : '⚪ AI reader off'}</button>` : ai.on ? '<span class="tag ok">AI reader on</span>' : ''}<button class="btn" data-act="ibCheck">Check now</button></div></div>
  <div class="tabs">${tab('all', 'All')}${tab('approve', 'To approve' + (nAp ? ' (' + nAp + ')' : ''))}${tab('unread', 'Unread')}${tab('lc', 'Le Ceylan')}${tab('cv', 'Curative')}${tab('news', 'Newsletters')}</div>
  <div class="card"><input placeholder="Search sender, subject, booking ref" value="${esc(UI.ibq || '')}" data-ibq="1" style="margin-bottom:10px">
  ${UI.inboxErr ? `<p class="warn">${esc(UI.inboxErr)}</p>` : ''}
  ${UI.inbox === null || UI.inbox === undefined ? '<div class="empty">Loading…</div>' : list.length ? `<div class="scroll"><table class="stack"><thead><tr><th></th><th>From</th><th>Subject</th><th>Booking</th><th>Mailbox</th><th>Received</th></tr></thead><tbody>${list.map(m => `<tr class="click" data-act="ibOpen" data-id="${esc(m.id)}" style="${m.read ? '' : 'font-weight:700'}"><td>${m.read ? '' : '<span class="tag b">New</span>'}${(m.files || []).length ? ' 📎' : ''}</td><td>${esc(m.fromName || m.from)}<div class="note">${esc(m.fromName ? m.from : '')}</div></td><td>${esc(m.subject)}<div class="note">${catTag(m)} ${esc(m.ai && m.ai.summary ? m.ai.summary : (m.text || '').replace(/\s+/g, ' ').slice(0, 110))}</div></td><td>${m.ref ? `<span class="tag">${esc(m.ref)}</span>` : ''}</td><td class="note">${esc(BOXN[m.box] || m.box)}</td><td class="note">${esc(when(m.date))}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">No emails here.</div>'}</div>`;
} };
document.addEventListener('input', e => { if (e.target?.dataset?.ibq) { UI.ibq = e.target.value; clearTimeout(UI.ibT); UI.ibT = setTimeout(() => { window.LC?.render?.(); const i = document.querySelector('[data-ibq]'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 300); } });
setInterval(() => { if (auth.currentUser && UI.inbox) check(true); }, 5 * 60e3);
const coFor = box => (cfg().companies || []).find(c => box === 'cv' ? /curative/i.test(c.name || '') : !/curative/i.test(c.name || '')) || {};
const aiBox = (m, id) => { const a = m.ai; if (!a) return ''; if (a.error || a.skipped) return `<div class="note">🤖 ${esc(a.error || a.skipped)}</div>`;
  const d = m.draft; return `<div style="border:1px solid var(--line);border-radius:8px;padding:10px;background:#F6F9FC;display:grid;gap:6px"><div>🤖 ${catTag(m)} <b>${esc(a.summary)}</b></div>${a.action ? `<div class="note">Next: ${esc(a.action)}</div>` : ''}<div class="note">${[a.ref && 'Ref ' + a.ref, a.hotel, a.dates].filter(Boolean).map(esc).join(' · ')}${m.inquiryId ? ' · <a href="#/enquiries">Inquiry created</a>' : ''}</div>
  ${d ? (d.status === 'pending_approval' ? `<label>Suggested reply (sent from ${esc(BOX[m.box] || '')}, in the same thread)<textarea id="ibDraft" style="min-height:160px" dir="auto">${esc(d.text)}</textarea></label><div class="row"><button class="btn p" data-act="ibApprove" data-id="${esc(id)}">Approve &amp; send</button><button class="btn" data-act="ibReject" data-id="${esc(id)}">Reject</button></div>` : `<div class="note">Suggested reply: ${d.status === 'sent' ? '✓ sent' + (d.by ? ' by ' + esc(d.by) : '') : '✗ rejected'}</div>`) : ''}</div>`; };
export const IB_A = {
  async ibAi() { if (!isAdmin()) return; const on = !(UI.mailAi || {}).on; try { await setDoc(doc(db, 'mailAi', 'settings'), { on, by: S.me?.name || '', at: new Date().toISOString() }, { merge: true }); toast(on ? 'AI reader on: new emails will be filed and replies drafted for approval' : 'AI reader off'); } catch (e) { toast(e.message); } },
  async ibApprove(id, btn) { const m = (UI.inbox || []).find(x => x.id === id); if (!m || !m.draft) return; let text = ($('#ibDraft') || {}).value || m.draft.text; if (!text.trim()) return toast('The reply is empty');
    if (m.box === 'ja' && S.me?.signature) text = text.trimEnd() + '\n\n' + S.me.signature; // Jasem's own signature on mail from his mailbox
    const subj = /^re:/i.test(m.subject || '') ? m.subject : 'Re: ' + (m.subject || ''); const quote = `\n\n\nOn ${(m.date || '').slice(0, 16).replace('T', ' ')}, ${m.fromName || m.from} wrote:\n` + (m.text || '').split('\n').slice(0, 60).map(l => '> ' + l).join('\n');
    btn.disabled = true; btn.textContent = 'Sending…';
    try { await sysSend({ co: coFor(m.box).id || '', box: GB.includes(m.box) ? m.box : '', to: m.from, cc: '', subject: subj, text: text + quote, html: esc(text + quote).replace(/\n/g, '<br>'), inReplyTo: m.messageId || '', references: [m.references, m.messageId].filter(Boolean).join(' ') });
      await updateDoc(doc(db, 'inbox', id), { draft: { ...m.draft, text, status: 'sent', by: S.me?.name || '', sentAt: new Date().toISOString() }, read: true }); closeModal(); toast('Sent'); }
    catch (e) { toast(e.message || 'Could not send'); btn.disabled = false; btn.textContent = 'Approve & send'; } },
  async ibReject(id) { const m = (UI.inbox || []).find(x => x.id === id); if (!m || !m.draft) return; await updateDoc(doc(db, 'inbox', id), { draft: { ...m.draft, status: 'rejected', by: S.me?.name || '' } }).catch(e => toast(e.message)); closeModal(); toast('Suggested reply rejected'); },
  ibTab(k) { UI.ibBox = k; window.LC?.render?.(); },
  ibCheck() { toast('Checking the mailboxes…'); check(false); },
  ibOpen(id) { const m = (UI.inbox || []).find(x => x.id === id); if (!m) return;
    if (!m.read) updateDoc(doc(db, 'inbox', id), { read: true, readBy: S.me?.name || '' }).catch(() => {});
    const body = m.html ? `<iframe sandbox="" style="width:100%;height:55vh;border:1px solid var(--line);border-radius:8px;background:#fff" srcdoc="${esc(m.html)}"></iframe>` : `<div style="border:1px solid var(--line);border-radius:8px;padding:12px;max-height:55vh;overflow:auto;background:#fff;white-space:pre-wrap">${esc(m.text || '')}</div>`;
    openModal(m.subject || 'Email', `<div style="display:grid;gap:8px"><div class="note"><b>${esc(m.fromName || '')}</b> &lt;${esc(m.from)}&gt; · to ${esc(m.to || BOX[m.box])}${m.cc ? ' · copy ' + esc(m.cc) : ''} · ${esc((m.date || '').slice(0, 16).replace('T', ' '))}${m.ref ? ' · <span class="tag">' + esc(m.ref) + '</span>' : ''}</div>
      ${aiBox(m, id)}${body}${(m.files || []).length ? `<div class="note">Attachments (open them in the mailbox): ${esc(m.files.map(f => f.name).join(', '))}</div>` : ''}
      <div class="row"><button class="btn p" data-act="ibReply" data-id="${esc(id)}">Reply</button>${m.read ? `<button class="btn" data-act="ibUnread" data-id="${esc(id)}">Mark unread</button>` : ''}</div></div>`); },
  ibUnread(id) { updateDoc(doc(db, 'inbox', id), { read: false }).catch(() => {}); closeModal(); },
  ibReply(id) { const m = (UI.inbox || []).find(x => x.id === id); if (!m) return; const subj = /^re:/i.test(m.subject || '') ? m.subject : 'Re: ' + (m.subject || '');
    const quote = `\n\n\nOn ${(m.date || '').slice(0, 16).replace('T', ' ')}, ${m.fromName || m.from} wrote:\n` + (m.text || '').split('\n').slice(0, 60).map(l => '> ' + l).join('\n');
    openModal('Reply from ' + BOX[m.box], `<div style="display:grid;gap:8px"><label>To<input id="ibTo" value="${esc(m.from)}"></label><label>Copy<input id="ibCc" value=""></label><label>Subject<input id="ibSubj" value="${esc(subj)}"></label><label>Message<textarea id="ibTxt" style="min-height:240px">${esc(quote)}</textarea></label><div class="row"><button class="btn p" data-act="ibSend" data-id="${esc(id)}">Send</button></div></div>`);
    setTimeout(() => { const t = $('#ibTxt'); if (t) { t.focus(); t.setSelectionRange(0, 0); } }, 50); },
  async ibSend(id, btn) { const m = (UI.inbox || []).find(x => x.id === id); if (!m) return; const to = $('#ibTo').value.trim(); if (!to) { toast('Who is it to?'); return; }
    const text = $('#ibTxt').value; btn.disabled = true; btn.textContent = 'Sending…';
    try { await sysSend({ co: coFor(m.box).id || '', box: GB.includes(m.box) ? m.box : '', to, cc: $('#ibCc').value.trim(), subject: $('#ibSubj').value.trim(), text, html: esc(text).replace(/\n/g, '<br>'), inReplyTo: m.messageId || '', references: [m.references, m.messageId].filter(Boolean).join(' ') }); closeModal(); toast('Sent'); }
    catch (e) { toast(e.message || 'Could not send'); btn.disabled = false; btn.textContent = 'Send'; } },
};

/* the dashboard and the pop-up use this: new emails from hotels and suppliers */
let lastN = -1;
export function inboxNew() { listen(); const l = (UI.inbox || []).filter(m => !m.read); if (lastN >= 0 && l.length > lastN) { const m = l[0]; toast(`📧 New email: ${m.fromName || m.from || ''} – ${m.subject || ''}`); } lastN = l.length; return l; }
