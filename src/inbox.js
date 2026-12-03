// Inbox: replies that arrive in reservation@leceylan.me and reservation@curativevacations.com.
// A Cloud Function (inboxCheck) reads the mailboxes every 5 minutes (read-only) and puts new emails in the "inbox" collection.
import { db, auth, collection, query, orderBy, limit, onSnapshot, doc, updateDoc, sysSend } from './fb.js';
import { S, UI, $, esc, cfg, openModal, closeModal, toast } from './core.js';
import { V } from './staff.js';
const FN = 'https://us-central1-le-ceylan-crm.cloudfunctions.net/inboxCheck';
const BOX = { lc: 'reservation@leceylan.me', cv: 'reservation@curativevacations.com' };
let un = null;
function listen() { if (un) return; UI.inbox = UI.inbox || null;
  un = onSnapshot(query(collection(db, 'inbox'), orderBy('date', 'desc'), limit(300)), s => { UI.inbox = s.docs.map(d => ({ id: d.id, ...d.data() })); UI.inboxErr = ''; if (/^#\/inbox/.test(location.hash)) window.LC?.render?.(); updBadge(); },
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
  const list = (UI.inbox || []).filter(m => (f === 'all' || m.box === f) && (f !== 'unread' || !m.read) && (!q || [m.from, m.fromName, m.subject, m.text, m.ref].join(' ').toLowerCase().includes(q)));
  const tab = (k, l) => `<button class="${f === k ? 'on' : ''}" data-act="ibTab" data-id="${k}">${l}</button>`;
  return `<div class="pagehead"><div><h1>Inbox</h1><p class="lead">Replies to reservation@leceylan.me and reservation@curativevacations.com. Checked every 5 minutes; emails also stay in the mailbox.</p></div><button class="btn" data-act="ibCheck">Check now</button></div>
  <div class="tabs">${tab('all', 'All')}${tab('unread', 'Unread')}${tab('lc', 'Le Ceylan')}${tab('cv', 'Curative')}</div>
  <div class="card"><input placeholder="Search sender, subject, booking ref" value="${esc(UI.ibq || '')}" data-ibq="1" style="margin-bottom:10px">
  ${UI.inboxErr ? `<p class="warn">${esc(UI.inboxErr)}</p>` : ''}
  ${UI.inbox === null || UI.inbox === undefined ? '<div class="empty">Loading…</div>' : list.length ? `<div class="scroll"><table class="stack"><thead><tr><th></th><th>From</th><th>Subject</th><th>Booking</th><th>Mailbox</th><th>Received</th></tr></thead><tbody>${list.map(m => `<tr class="click" data-act="ibOpen" data-id="${esc(m.id)}" style="${m.read ? '' : 'font-weight:700'}"><td>${m.read ? '' : '<span class="tag b">New</span>'}${(m.files || []).length ? ' 📎' : ''}</td><td>${esc(m.fromName || m.from)}<div class="note">${esc(m.fromName ? m.from : '')}</div></td><td>${esc(m.subject)}<div class="note">${esc((m.text || '').replace(/\s+/g, ' ').slice(0, 110))}</div></td><td>${m.ref ? `<span class="tag">${esc(m.ref)}</span>` : ''}</td><td class="note">${m.box === 'cv' ? 'Curative' : 'Le Ceylan'}</td><td class="note">${esc(when(m.date))}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">No emails here.</div>'}</div>`;
} };
document.addEventListener('input', e => { if (e.target?.dataset?.ibq) { UI.ibq = e.target.value; clearTimeout(UI.ibT); UI.ibT = setTimeout(() => { window.LC?.render?.(); const i = document.querySelector('[data-ibq]'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 300); } });
setInterval(() => { if (auth.currentUser && UI.inbox) check(true); }, 5 * 60e3);
const coFor = box => (cfg().companies || []).find(c => box === 'cv' ? /curative/i.test(c.name || '') : !/curative/i.test(c.name || '')) || {};
export const IB_A = {
  ibTab(k) { UI.ibBox = k; window.LC?.render?.(); },
  ibCheck() { toast('Checking the mailboxes…'); check(false); },
  ibOpen(id) { const m = (UI.inbox || []).find(x => x.id === id); if (!m) return;
    if (!m.read) updateDoc(doc(db, 'inbox', id), { read: true, readBy: S.me?.name || '' }).catch(() => {});
    const body = m.html ? `<iframe sandbox="" style="width:100%;height:55vh;border:1px solid var(--line);border-radius:8px;background:#fff" srcdoc="${esc(m.html)}"></iframe>` : `<div style="border:1px solid var(--line);border-radius:8px;padding:12px;max-height:55vh;overflow:auto;background:#fff;white-space:pre-wrap">${esc(m.text || '')}</div>`;
    openModal(m.subject || 'Email', `<div style="display:grid;gap:8px"><div class="note"><b>${esc(m.fromName || '')}</b> &lt;${esc(m.from)}&gt; · to ${esc(m.to || BOX[m.box])}${m.cc ? ' · copy ' + esc(m.cc) : ''} · ${esc((m.date || '').slice(0, 16).replace('T', ' '))}${m.ref ? ' · <span class="tag">' + esc(m.ref) + '</span>' : ''}</div>
      ${body}${(m.files || []).length ? `<div class="note">Attachments (open them in the mailbox): ${esc(m.files.map(f => f.name).join(', '))}</div>` : ''}
      <div class="row"><button class="btn p" data-act="ibReply" data-id="${esc(id)}">Reply</button>${m.read ? `<button class="btn" data-act="ibUnread" data-id="${esc(id)}">Mark unread</button>` : ''}</div></div>`); },
  ibUnread(id) { updateDoc(doc(db, 'inbox', id), { read: false }).catch(() => {}); closeModal(); },
  ibReply(id) { const m = (UI.inbox || []).find(x => x.id === id); if (!m) return; const subj = /^re:/i.test(m.subject || '') ? m.subject : 'Re: ' + (m.subject || '');
    const quote = `\n\n\nOn ${(m.date || '').slice(0, 16).replace('T', ' ')}, ${m.fromName || m.from} wrote:\n` + (m.text || '').split('\n').slice(0, 60).map(l => '> ' + l).join('\n');
    openModal('Reply from ' + BOX[m.box], `<div style="display:grid;gap:8px"><label>To<input id="ibTo" value="${esc(m.from)}"></label><label>Copy<input id="ibCc" value=""></label><label>Subject<input id="ibSubj" value="${esc(subj)}"></label><label>Message<textarea id="ibTxt" style="min-height:240px">${esc(quote)}</textarea></label><div class="row"><button class="btn p" data-act="ibSend" data-id="${esc(id)}">Send</button></div></div>`);
    setTimeout(() => { const t = $('#ibTxt'); if (t) { t.focus(); t.setSelectionRange(0, 0); } }, 50); },
  async ibSend(id, btn) { const m = (UI.inbox || []).find(x => x.id === id); if (!m) return; const to = $('#ibTo').value.trim(); if (!to) { toast('Who is it to?'); return; }
    const text = $('#ibTxt').value; btn.disabled = true; btn.textContent = 'Sending…';
    try { await sysSend({ co: coFor(m.box).id || '', to, cc: $('#ibCc').value.trim(), subject: $('#ibSubj').value.trim(), text, html: esc(text).replace(/\n/g, '<br>'), inReplyTo: m.messageId || '', references: [m.references, m.messageId].filter(Boolean).join(' ') }); closeModal(); toast('Sent'); }
    catch (e) { toast(e.message || 'Could not send'); btn.disabled = false; btn.textContent = 'Send'; } },
};

/* the dashboard and the pop-up use this: new emails from hotels and suppliers */
let lastN = -1;
export function inboxNew() { listen(); const l = (UI.inbox || []).filter(m => !m.read); if (lastN >= 0 && l.length > lastN) { const m = l[0]; toast(`📧 New email: ${m.fromName || m.from || ''} – ${m.subject || ''}`); } lastN = l.length; return l; }
