// Sent emails: every email the CRM sends is kept in the database (mailQueue) and listed here
import { db, collection, getDocs, query, orderBy, limit, getDoc, doc } from './fb.js';
import { S, UI, esc, cfg, coById, openModal, toast } from './core.js';
import { V } from './staff.js';
const fmtAt = x => (x || '').slice(0, 16).replace('T', ' ');
async function load() { try { const s = await getDocs(query(collection(db, 'mailQueue'), orderBy('createdAt', 'desc'), limit(300))); UI.mailLog = s.docs.map(d => ({ id: d.id, ...d.data() })); } catch (e) { UI.mailLog = []; UI.mailLogErr = e.code || e.message; } window.LC?.render?.(); }
V.maillog = { title: 'Sent emails', render() {
  if (!UI.mailLog) { load(); return '<div class="empty">Loading the sent emails…</div>'; }
  const q = (UI.mlq || '').toLowerCase(); const list = UI.mailLog.filter(m => !q || [m.to, m.cc, m.subject, m.text].join(' ').toLowerCase().includes(q));
  const who = id => (S.users || []).find(u => u.id === id)?.name || '';
  return `<div class="pagehead"><div><h1>Sent emails</h1><p class="lead">Every email sent by the CRM, with its attachments, kept in the database.</p></div><button class="btn" data-act="mlReload">Refresh</button></div>
  <div class="card"><input placeholder="Search by email, subject or text" value="${esc(UI.mlq || '')}" data-mlq="1" style="margin-bottom:10px">
  ${UI.mailLogErr ? `<p class="warn">${esc(UI.mailLogErr)}</p>` : ''}
  <div class="scroll"><table class="stack"><thead><tr><th>Sent</th><th>From</th><th>To</th><th>Subject</th><th>Files</th><th>By</th><th>Status</th></tr></thead><tbody>${list.map(m => `<tr class="click" data-act="mlOpen" data-id="${esc(m.id)}"><td>${esc(fmtAt(m.sentAt || m.createdAt))}</td><td>${esc((coById(m.co) || {}).emailFrom || '')}</td><td>${esc(m.to)}</td><td>${esc(m.subject)}</td><td>${(m.files || []).length || ''}</td><td>${esc(who(m.by))}</td><td><span class="tag ${m.status === 'sent' ? 'ok' : m.status === 'error' ? 'bad' : ''}">${esc(m.status === 'sent' ? 'Sent' : m.status === 'error' ? 'Not sent' : 'Sending')}</span></td></tr>`).join('') || '<tr><td colspan="7" class="note">No emails yet.</td></tr>'}</tbody></table></div></div>`; } };
document.addEventListener('input', e => { if (e.target?.dataset?.mlq) { UI.mlq = e.target.value; clearTimeout(UI.mlT); UI.mlT = setTimeout(() => { window.LC?.render?.(); const i = document.querySelector('[data-mlq]'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 300); } });
export const ML_A = {
  mlReload() { UI.mailLog = null; window.LC?.render?.(); },
  mlOpen(id) { const m = (UI.mailLog || []).find(x => x.id === id); if (!m) return;
    openModal(m.subject || 'Email', `<div style="display:grid;gap:8px"><div class="note">From ${esc((coById(m.co) || {}).emailFrom || '')} · to ${esc(m.to)}${m.cc ? ' · copy ' + esc(m.cc) : ''} · ${esc(fmtAt(m.sentAt || m.createdAt))}</div>${m.status === 'error' ? `<p class="warn">Not sent: ${esc(m.error || '')}</p>` : ''}
      <div style="border:1px solid var(--line);border-radius:8px;padding:12px;max-height:55vh;overflow:auto;background:#fff">${m.html || esc(m.text || '').replace(/\\n/g, '<br>')}</div>
      ${(m.files || []).length ? `<div class="row" style="flex-wrap:wrap;gap:6px">${m.files.map(f => `<button class="btn s" data-act="docOpen" data-id="${esc(f.id)}">📎 ${esc(f.name)}</button>`).join('')}</div>` : ''}</div>`); },
};
