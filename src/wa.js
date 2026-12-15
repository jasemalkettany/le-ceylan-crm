/* WhatsApp inside the CRM, answered by Rashid (AI Tours & Operations Manager) and the team.
 *   #/wa        inbox: conversations, filters, statuses, assignment, notes, approvals, AI pause / take over
 *   #/rashid    admin: dashboard, settings, knowledge base, keys & connection, try Rashid, leads
 * The server side is functions/whatsapp.js (Meta WhatsApp Cloud API + Claude API, no third party). */
import { db, doc, getDoc, setDoc, collection, onSnapshot, query, orderBy, limit, getDocs, where } from './fb.js';
import { S, UI, $, esc, toast, isAdmin, userName, openModal, closeModal, photoTag, hydratePhotos } from './core.js';
import { V } from './staff.js';
import { uploadFile, downloadFile } from './chat.js';

const W = { convs: new Map(), msgs: [], open: '', unsub: [], msgUnsub: null, set: null, started: false, usage: {}, know: [], leads: [], errors: [], since: new Date().toISOString() };
const isBoss = () => S.me?.role === 'admin' && S.me?.active !== false;
const cfgW = () => ({ mode: 'manual', aiOn: false, name: 'Rashid', title: 'AI Tours & Operations Manager', ...(W.set || {}), model: MODELS.includes((W.set || {}).model) ? W.set.model : 'claude-haiku-5-5', modelComplex: MODELS.includes((W.set || {}).modelComplex) ? W.set.modelComplex : 'claude-sonnet-5-5' });
const canApprove = () => isAdmin() || (cfgW().approvers || []).includes(S.user?.uid);
const seePhone = () => isAdmin();
const t2 = a => a ? new Date(a).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '';
const ago = a => { if (!a) return ''; const m = Math.round((Date.now() - Date.parse(a)) / 60000); return m < 1 ? 'now' : m < 60 ? m + 'm' : m < 1440 ? Math.round(m / 60) + 'h' : new Date(a).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }); };
const inWindow = c => c?.lastInAt && Date.now() - Date.parse(c.lastInAt) < 24 * 3600e3;
const who = c => c.agentName || c.leadAgency || c.profileName || (seePhone() ? c.phone : 'WhatsApp contact');
const STATUS = [['pending', 'Pending'], ['open', 'Open'], ['escalated', 'Escalated'], ['resolved', 'Resolved']];
const SCOL = { pending: '#B54708', open: '#175CD3', escalated: '#B42318', resolved: '#067647' };
const redrawSoon = (() => { let t = null; return () => { clearTimeout(t); t = setTimeout(redraw, 120); }; })();

/* ---------- live data ---------- */
export function waStart() {
  if (W.started || !S.user) return; W.started = true;
  W.unsub.push(onSnapshot(query(collection(db, 'waConvs'), orderBy('lastAt', 'desc'), limit(400)), s => {
    s.docChanges().forEach(ch => { const c = { id: ch.doc.id, ...ch.doc.data() }; if (ch.type === 'removed') W.convs.delete(c.id); else { const old = W.convs.get(c.id); W.convs.set(c.id, c); if (ch.type !== 'added' || old) alertNew(c, old); else if (c.lastDir === 'in' && c.lastAt > W.since) alertNew(c, null); } });
    badge(); redrawSoon(); }, e => console.warn('waConvs', e.code)));
  W.unsub.push(onSnapshot(doc(db, 'wa', 'settings'), s => { W.set = s.exists() ? s.data() : {}; redrawSoon(); }, () => { }));
}
export function waStop() { W.unsub.forEach(u => { try { u(); } catch (e) { } }); W.unsub = []; W.msgUnsub?.(); W.msgUnsub = null; W.convs.clear(); W.started = false; W.open = ''; }
export const waUnread = () => [...W.convs.values()].reduce((n, c) => n + (c.unread || 0), 0);
function badge() { const n = waUnread(), u = [...W.convs.values()].some(c => c.urgent && c.status === 'escalated'); document.querySelectorAll('a[href="#/wa"]').forEach(a => { let e = a.querySelector('.wab'); if (!n) { e?.remove(); return; } if (!e) { e = document.createElement('em'); e.className = 'wab'; a.appendChild(e); } e.textContent = n; e.style.background = u ? '#D92D20' : ''; }); }
let ac = null;
function alertNew(c, old) {
  if (c.lastDir !== 'in' || !c.lastAt || (old && old.lastAt === c.lastAt) || c.lastAt <= W.since) return;
  if (W.open === c.id && !document.hidden) return;
  const mine = c.assignee === S.user?.uid || (c.assignee === 'ai' && (c.status === 'escalated' || isAdmin()));
  if (!mine && !c.urgent) return;
  try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = c.urgent ? 1046 : 880; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + 0.32); } catch (e) { }
  if ('Notification' in window && Notification.permission === 'granted') { try { const n = new Notification((c.urgent ? '🚨 ' : '') + 'WhatsApp · ' + who(c), { body: c.lastText || '', tag: 'wa-' + c.id, icon: 'logo.png' }); n.onclick = () => { window.focus(); location.hash = '#/wa/' + c.id; n.close(); }; } catch (e) { } }
}
function openConv(id) {
  if (W.open === id) return; W.msgUnsub?.(); W.msgs = []; W.open = id; if (!id) return;
  W.msgUnsub = onSnapshot(query(collection(db, 'waConvs', id, 'msgs'), orderBy('at', 'desc'), limit(300)), s => { W.msgs = s.docs.map(d => ({ id: d.id, ...d.data() })).reverse(); drawMsgs(); markRead(id); }, e => toast('Could not load the chat: ' + e.code));
}
function markRead(id) { const c = W.convs.get(id); if (c && c.unread && !document.hidden) setDoc(doc(db, 'waConvs', id), { unread: 0, readBy: S.user.uid, readAt: new Date().toISOString() }, { merge: true }).catch(() => { }); }

/* ---------- inbox ---------- */
const F = () => UI.waF || (UI.waF = { st: 'active', q: '', who: 'all' });
function listRows() {
  const f = F(), q = f.q.toLowerCase().trim();
  let L = [...W.convs.values()];
  if (f.st === 'active') L = L.filter(c => c.status !== 'resolved'); else if (f.st === 'approval') L = L.filter(c => (c.awaiting || 0) > 0); else if (f.st === 'unread') L = L.filter(c => c.unread); else if (f.st === 'urgent') L = L.filter(c => c.urgent && c.status !== 'resolved'); else if (f.st !== 'all') L = L.filter(c => c.status === f.st);
  if (f.who === 'ai') L = L.filter(c => c.assignee === 'ai'); else if (f.who === 'me') L = L.filter(c => c.assignee === S.user.uid); else if (f.who === 'agents') L = L.filter(c => c.agentId); else if (f.who === 'leads') L = L.filter(c => !c.agentId);
  if (q) L = L.filter(c => [c.agentName, c.profileName, c.contactName, c.leadAgency, c.lastText, seePhone() ? c.phone : ''].join(' ').toLowerCase().includes(q));
  return L.map(c => `<a href="#/wa/${esc(c.id)}" class="chrow warow ${c.id === W.open ? 'on' : ''} ${c.unread ? 'unread' : ''}"><b>${c.urgent && c.status !== 'resolved' ? '🚨 ' : ''}${esc(who(c))}${c.unread ? `<em class="chn">${c.unread}</em>` : ''}<i style="float:right;font-style:normal;font-weight:400;font-size:11px;opacity:.75">${ago(c.lastAt)}</i></b>
    <span>${c.lastDir === 'out' ? '↩ ' : ''}${esc(c.lastText || '')}</span><span class="wameta"><i style="color:${c.id === W.open ? '#fff' : SCOL[c.status] || '#667085'}">● ${esc((STATUS.find(s => s[0] === c.status) || [, c.status || 'new'])[1])}</i> · ${c.assignee === 'ai' ? (c.aiPaused ? '⏸ AI paused' : '🤖 ' + esc(cfgW().name)) : '👤 ' + esc(userName(c.assignee) || 'Team')}${c.awaiting ? ` · <b style="color:${c.id === W.open ? '#fff' : '#B54708'}">✋ ${c.awaiting} to approve</b>` : ''}${c.agentId ? '' : ' · new lead'}</span></a>`).join('') || '<p class="note" style="padding:8px">No conversations here.</p>';
}
function headHTML(c) {
  if (!c) return '';
  const team = S.users.filter(u => u.role !== 'agent' && u.active !== false);
  return `<div class="wahead"><a class="chback" href="#/wa" aria-label="All conversations">‹</a><div style="min-width:0"><b style="font-size:15px">${esc(who(c))}</b>
    <div class="note">${c.agentId ? `<a class="link" href="#/agent/${esc(c.agentId)}">Travel agent</a>` : 'Not registered · lead'}${c.contactName ? ' · ' + esc(c.contactName) : ''}${c.profileName && c.profileName !== who(c) ? ' · WhatsApp name: ' + esc(c.profileName) : ''}${seePhone() ? ' · ' + esc(c.phone || '') : ''}${c.inquiryId ? ` · <a class="link" href="#/enquiries">Inquiry created</a>` : ''}</div>
    ${c.escalation && c.status === 'escalated' ? `<div class="note" style="color:#B42318">⚠ ${esc(c.escalation)}</div>` : ''}</div>
    <span class="sp"></span>
    <select data-wa="status" aria-label="Status">${STATUS.map(([k, l]) => `<option value="${k}" ${c.status === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
    <select data-wa="assignee" aria-label="Assigned to"><option value="ai" ${c.assignee === 'ai' ? 'selected' : ''}>🤖 ${esc(cfgW().name)} (AI)</option>${team.map(u => `<option value="${esc(u.id)}" ${c.assignee === u.id ? 'selected' : ''}>👤 ${esc(u.name || u.email)}</option>`).join('')}</select>
    ${c.assignee === 'ai' && !c.aiPaused ? `<button class="btn s" data-act="waPause" data-id="${esc(c.id)}" title="Rashid stops answering this chat">⏸ Pause AI</button><button class="btn s p" data-act="waTake" data-id="${esc(c.id)}">✋ Take over</button>` : `<button class="btn s" data-act="waAI" data-id="${esc(c.id)}" title="Give this chat back to Rashid">🤖 Hand back to AI</button>`}
    ${Object.keys(c.inq || {}).length ? `<button class="btn s" data-act="waInq" data-id="${esc(c.id)}">Trip details</button>` : ''}</div>`;
}
const TICK = { queued: '🕓', sending: '🕓', sent: '✓', delivered: '✓✓', read: '<b style="color:#1570EF">✓✓</b>', failed: '⚠' };
function attHTML(a) {
  if (a.kind === 'photo') return `<a href="#" data-act="viewPhoto" data-id="${esc(a.id)}" class="att">${photoTag(a.id, 'max-width:240px;max-height:200px;border-radius:10px;display:block')}</a>`;
  if (a.kind === 'missing') return `<span class="att file"><span class="fi">!</span>${esc(a.name || 'File')} (could not download)</span>`;
  if (/^audio\//.test(a.mime || '') || a.voice) return `<span class="att file"><span class="fi">${a.voice ? '🎤' : '♪'}</span><button type="button" class="link" data-act="waPlay" data-id="${esc(a.id)}">Play ${a.voice ? 'voice note' : esc(a.name || 'audio')}</button><audio id="au_${esc(a.id)}" controls hidden></audio></span>`;
  return `<a href="#" class="att file" data-act="dlFile" data-id="${esc(a.id)}"><span class="fi">${esc(((a.name || '').split('.').pop() || 'FILE').slice(0, 4).toUpperCase())}</span>${esc(a.name || 'File')}</a>`;
}
function msgHTML(m) {
  const day = (m.at || '').slice(0, 10);
  if (m.dir === 'note') return { day, h: `<div class="msg wanote"><div class="who">🔒 Internal note · ${esc(userName(m.by) || 'Team')} · ${t2(m.at)}</div><div class="txt">${esc(m.text || '')}</div></div>` };
  const mine = m.dir === 'out'; const by = m.by === 'ai' ? '🤖 ' + esc(cfgW().name) : m.by === 'phone' ? '📱 From the phone app' : m.by === 'customer' ? esc(who(W.convs.get(W.open) || {})) : '👤 ' + esc(userName(m.by) || 'Team');
  const pend = m.status === 'pending_approval';
  const tools = pend ? `<div class="wapprove"><div class="note">✋ Waiting for approval${m.approvalReason ? ': ' + esc(m.approvalReason) : ''}</div>${canApprove() ? `<div class="row" style="gap:6px;margin-top:6px"><button class="btn s p" data-act="waApprove" data-id="${esc(m.id)}">Approve & send</button><button class="btn s" data-act="waEditDraft" data-id="${esc(m.id)}">Edit</button><button class="btn s" data-act="waReject" data-id="${esc(m.id)}">Reject</button></div>` : '<div class="note">Only the people allowed to approve can send it.</div>'}</div>` : '';
  return { day, h: `<div class="msg ${mine ? 'me' : ''} ${pend ? 'wapend' : ''} ${m.status === 'rejected' ? 'warej' : ''}"><div class="who">${by} · ${t2(m.at)}${mine && !pend && m.status !== 'rejected' ? ' · ' + (TICK[m.status] || '') : ''}${m.status === 'rejected' ? ' · rejected' : ''}${m.urgent ? ' · 🚨' : ''}${m.reaction ? ' · ' + esc(m.reaction) : ''}</div>
    ${m.text ? `<div class="txt" dir="auto">${esc(m.text)}</div>` : ''}${(m.atts || []).length ? `<div class="atts">${m.atts.map(attHTML).join('')}</div>` : ''}${m.type === 'template' ? `<div class="note">Template: ${esc(m.template || '')}</div>` : ''}
    ${m.status === 'failed' ? `<div class="note" style="color:#B42318">⚠ Not sent: ${esc(m.error || '')}</div>` : ''}${tools}</div>` };
}
function drawMsgs() {
  const box = $('#waMsgs'); if (!box) return; const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 80; let last = '';
  box.innerHTML = W.msgs.map(m => { const r = msgHTML(m); const sep = r.day !== last ? `<div class="msgday">${esc(new Date(m.at).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }))}</div>` : ''; last = r.day; return sep + r.h; }).join('') || '<div class="empty">No messages yet.</div>';
  hydratePhotos(box); if (atBottom || box.dataset.first !== '1') { box.scrollTop = box.scrollHeight; box.dataset.first = '1'; }
  const c = W.convs.get(W.open), win = $('#waWin'); if (win) win.innerHTML = c && !inWindow(c) ? `⏰ More than 24 hours since they last wrote: WhatsApp only allows an approved template. <button type="button" class="link" data-act="waTpl" data-id="${esc(c.id)}">Send a template</button>` : '';
}
function redraw() {
  const r = location.hash.replace(/^#\/?/, '').split('/');
  if (r[0] === 'wa') { const l = $('#waList'); if (l) l.innerHTML = listRows(); const h = $('#waHead'); if (h) h.innerHTML = headHTML(W.convs.get(W.open)); drawMsgs(); badge(); bindWa(); }
  else if (r[0] === 'rashid' && !document.activeElement?.closest?.('#rsForm, #kbForm, #keyForm')) window.LC?.render?.();
}

V.wa = { title: 'WhatsApp', render(id) {
  waStart(); openConv(id || ''); document.body.classList.toggle('chatopen', !!id);
  const f = F(), c = W.convs.get(id), s = cfgW();
  const tabs = [['active', 'Active'], ['approval', '✋ To approve'], ['unread', 'Unread'], ['urgent', '🚨 Urgent'], ['pending', 'Pending'], ['open', 'Open'], ['escalated', 'Escalated'], ['resolved', 'Resolved'], ['all', 'All']];
  setTimeout(() => { drawMsgs(); bindWa(); hydratePhotos(document); }, 0);
  return `<div class="pagehead"><div><h1>WhatsApp</h1><p class="lead">${esc(s.name)} answers on +971 58 575 5815. ${s.emergencyStop ? '<b style="color:#B42318">⛔ Emergency stop is on: Rashid sends nothing.</b>' : s.aiOn ? `🤖 ${esc(s.name)} is <b>on</b> · ${{ manual: 'Manual mode: every reply waits for approval', semi: 'Semi-automatic: routine replies go out, sensitive ones wait for approval', auto: 'Fully automatic within the rules' }[s.mode] || ''}` : `🤖 ${esc(s.name)} is <b>off</b>: the team answers.`}</p></div>
    <div class="row">${isAdmin() ? `<a class="btn s" href="#/rashid">Rashid dashboard</a>` : ''}</div></div>
    <div class="row" style="gap:6px;flex-wrap:wrap;margin-bottom:10px">${tabs.map(([k, l]) => `<button class="btn s ${f.st === k ? 'p' : ''}" data-act="waFilter" data-id="${k}">${l}</button>`).join('')}
      <select id="waWho" style="width:auto"><option value="all">Everyone</option><option value="ai" ${f.who === 'ai' ? 'selected' : ''}>Handled by AI</option><option value="me" ${f.who === 'me' ? 'selected' : ''}>Assigned to me</option><option value="agents" ${f.who === 'agents' ? 'selected' : ''}>Travel agents</option><option value="leads" ${f.who === 'leads' ? 'selected' : ''}>New leads</option></select>
      <input id="waQ" placeholder="Search name, agency, message…" value="${esc(f.q)}" style="flex:1;min-width:180px"></div>
    <div class="chat wachat"><div class="chlist" id="waList">${listRows()}</div>
    <div class="chpane">${id ? `<div class="chtitle" id="waHead">${headHTML(c)}</div>
      <div id="waMsgs" class="msgs"><div class="empty">Loading…</div></div>
      <div id="waWin" class="note" style="padding:0 12px;color:#B54708"></div>
      <div id="waPend" class="pend">${(UI.waAtts || []).map((a, i) => `<span class="chip">${esc(a.name)} <button type="button" data-act="waRmAtt" data-id="${i}" aria-label="Remove">✕</button></span>`).join('')}</div>
      <div class="chatin" id="waComposer"><textarea id="waText" rows="2" dir="auto" placeholder="${UI.waNote ? 'Internal note: only the team sees it' : 'Write a WhatsApp reply… (Enter to send, Shift+Enter for a new line)'}" ${UI.waNote ? 'style="background:#FFFAEB"' : ''}>${esc(UI.waDraft?.[id] || '')}</textarea>
        <div class="chtools"><label class="btn s">Attach<input type="file" id="waFile" multiple hidden></label><label class="row" style="gap:4px;font-size:13px"><input type="checkbox" id="waNote" style="width:auto;margin:0" ${UI.waNote ? 'checked' : ''}> Internal note</label><span class="sp"></span>
        ${c && c.assignee === 'ai' && !c.aiPaused ? '<span class="note">Sending a reply yourself takes the chat over from the AI</span>' : ''}<button class="btn p" data-act="waSend" data-id="${esc(id)}">${UI.waNote ? 'Save note' : 'Send'}</button></div></div>`
      : '<div class="empty" style="margin:auto"><b>Pick a conversation</b><br>New WhatsApp messages appear here as they arrive.</div>'}</div></div>`;
} };

function bindWa() {
  const q = $('#waQ'); if (q && !q.dataset.b) { q.dataset.b = 1; q.oninput = () => { F().q = q.value; const l = $('#waList'); if (l) l.innerHTML = listRows(); }; }
  const w = $('#waWho'); if (w && !w.dataset.b) { w.dataset.b = 1; w.onchange = () => { F().who = w.value; const l = $('#waList'); if (l) l.innerHTML = listRows(); }; }
  const t = $('#waText'); if (t && !t.dataset.b) { t.dataset.b = 1; t.oninput = () => { (UI.waDraft = UI.waDraft || {})[W.open] = t.value; }; t.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); WA_A.waSend(W.open); } }; }
  const n = $('#waNote'); if (n && !n.dataset.b) { n.dataset.b = 1; n.onchange = () => { UI.waNote = n.checked; window.LC?.render?.(); }; }
  const fi = $('#waFile'); if (fi && !fi.dataset.b) { fi.dataset.b = 1; fi.onchange = async () => { for (const file of fi.files) { if (file.size > 16 * 1024 * 1024) { toast(file.name + ': over 16 MB, WhatsApp will not take it'); continue; } toast('Uploading ' + file.name + '…'); try { const a = await uploadFile(file); a.mime = file.type; (UI.waAtts = UI.waAtts || []).push(a); } catch (e) { toast(e.message || 'Upload failed'); } } fi.value = ''; const p = $('#waPend'); if (p) p.innerHTML = (UI.waAtts || []).map((a, i) => `<span class="chip">${esc(a.name)} <button type="button" data-act="waRmAtt" data-id="${i}" aria-label="Remove">✕</button></span>`).join(''); }; }
  document.querySelectorAll('#waHead select[data-wa]').forEach(sel => { if (sel.dataset.b) return; sel.dataset.b = 1; sel.onchange = async () => { const id = W.open, k = sel.dataset.wa, v = sel.value;
    const up = k === 'status' ? { status: v, ...(v === 'resolved' ? { urgent: false, resolvedAt: new Date().toISOString(), resolvedBy: S.user.uid } : {}) } : { assignee: v, aiPaused: v !== 'ai' ? true : false };
    try { await setDoc(doc(db, 'waConvs', id), up, { merge: true }); toast('Saved'); } catch (e) { toast('Could not save: ' + e.code); } }; });
}
const msgRef = id => doc(db, 'waConvs', W.open, 'msgs', id);
const newMsg = () => doc(collection(db, 'waConvs', W.open, 'msgs'));

export const WA_A = {
  waFilter(k) { F().st = k; window.LC?.render?.(); },
  waRmAtt(i) { (UI.waAtts || []).splice(+i, 1); window.LC?.render?.(); },
  async waSend(id) {
    const t = $('#waText'); const text = (t?.value || '').trim(); const atts = UI.waAtts || []; if (!text && !atts.length) return; const c = W.convs.get(id);
    if (UI.waNote) { await setDoc(newMsg(), { dir: 'note', by: S.user.uid, text, at: new Date().toISOString() }); }
    else { if (!inWindow(c)) return toast('More than 24 hours since they last wrote: send an approved template instead.');
      await setDoc(newMsg(), { dir: 'out', by: S.user.uid, type: atts.length ? 'media' : 'text', text, atts, status: 'queued', at: new Date().toISOString() }); }
    if (t) t.value = ''; UI.waAtts = []; if (UI.waDraft) delete UI.waDraft[id]; const p = $('#waPend'); if (p) p.innerHTML = '';
  },
  async waApprove(mid) { if (!canApprove()) return toast('Only approvers can send this.'); const m = W.msgs.find(x => x.id === mid); if (!m) return;
    if (!inWindow(W.convs.get(W.open))) return toast('More than 24 hours since they last wrote: this reply can no longer be sent. Use a template.');
    await setDoc(msgRef(mid), { status: 'queued', approvedBy: S.user.uid, approvedAt: new Date().toISOString(), approvedDraft: true }, { merge: true }); await awaiting(-1); toast('Approved: sending'); },
  async waReject(mid) { if (!canApprove()) return; await setDoc(msgRef(mid), { status: 'rejected', rejectedBy: S.user.uid, rejectedAt: new Date().toISOString() }, { merge: true }); await awaiting(-1); toast('Rejected: not sent'); },
  waEditDraft(mid) { const m = W.msgs.find(x => x.id === mid); if (!m) return;
    openModal('Edit before sending', `<textarea id="waEdit" rows="8" dir="auto" style="width:100%">${esc(m.text || '')}</textarea><p class="note">Check prices, dates and promises before you send.</p>`, `<button class="btn p" data-act="waEditSend" data-id="${esc(mid)}">Approve & send</button>`); },
  async waEditSend(mid) { const v = ($('#waEdit')?.value || '').trim(); if (!v) return; await setDoc(msgRef(mid), { text: v, edited: true, status: 'queued', approvedBy: S.user.uid, approvedAt: new Date().toISOString(), approvedDraft: true }, { merge: true }); await awaiting(-1); closeModal(); toast('Approved: sending'); },
  async waPause(id) { await setDoc(doc(db, 'waConvs', id), { aiPaused: true, pausedBy: S.user.uid, pausedAt: new Date().toISOString() }, { merge: true }); toast('AI paused for this chat'); },
  async waTake(id) { await setDoc(doc(db, 'waConvs', id), { assignee: S.user.uid, aiPaused: true, status: 'open' }, { merge: true }); toast('You have taken over: Rashid stays quiet here'); },
  async waAI(id) { await setDoc(doc(db, 'waConvs', id), { assignee: 'ai', aiPaused: false }, { merge: true }); toast('Handed back to ' + cfgW().name); },
  waInq(id) { const c = W.convs.get(id) || {}; const i = c.inq || {}; const L = { agency: 'Agency', contact: 'Contact', destination: 'Destination', arrival: 'Arrival', departure: 'Departure', nights: 'Nights', adults: 'Adults', children: 'Children', childAges: 'Children\'s ages', rooms: 'Rooms', hotelCategory: 'Hotel category', mealPlan: 'Meal plan', transport: 'Transport', tours: 'Tours & activities', nationality: 'Nationality', budget: 'Budget', special: 'Special requests', email: 'Email', country: 'Country' };
    openModal('Trip details collected', `<table class="tbl">${Object.entries(L).filter(([k]) => i[k] != null && i[k] !== '').map(([k, l]) => `<tr><td class="note">${l}</td><td><b>${esc(String(i[k]))}</b></td></tr>`).join('') || '<tr><td>Nothing yet</td></tr>'}</table>`); },
  async waPlay(id) { const au = document.getElementById('au_' + id); if (!au) return; if (au.src) { au.hidden = false; au.play(); return; }
    const f = await getDoc(doc(db, 'files', id)); if (!f.exists()) return toast('File not found'); const meta = f.data(); let d = ''; for (let i = 0; i < meta.parts; i++) d += (await getDoc(doc(db, 'files', id, 'parts', String(i)))).data().d; au.src = d; au.hidden = false; au.play(); },
  waTpl(id) { openModal('Send an approved template', `<p class="note">Outside the 24-hour window WhatsApp only allows templates approved by Meta (WhatsApp Manager → Message templates).</p><label>Template name<input id="tplName" placeholder="e.g. hello_world"></label><label>Language code<input id="tplLang" value="en"></label><label>Values for {{1}}, {{2}}… (one per line)<textarea id="tplParams" rows="3"></textarea></label>`, `<button class="btn p" data-act="waTplSend" data-id="${esc(id)}">Send template</button>`); },
  async waTplSend(id) { const name = ($('#tplName')?.value || '').trim(); if (!name) return toast('Template name?'); await setDoc(newMsg(), { dir: 'out', by: S.user.uid, type: 'template', template: name, lang: ($('#tplLang')?.value || 'en').trim(), params: ($('#tplParams')?.value || '').split('\n').map(x => x.trim()).filter(Boolean), text: '', status: 'queued', at: new Date().toISOString() }); closeModal(); toast('Template queued'); },
};
async function awaiting(n) { const c = W.convs.get(W.open); await setDoc(doc(db, 'waConvs', W.open), { awaiting: Math.max(0, (c?.awaiting || 0) + n) }, { merge: true }).catch(() => { }); }

/* ---------- Rashid: dashboard, settings, knowledge, keys, try, leads ---------- */
const RT = [['dash', 'Dashboard'], ['settings', 'Settings'], ['know', 'Knowledge base'], ['keys', 'Keys & connection'], ['try', 'Try Rashid'], ['leads', 'Leads']];
async function loadRashid() {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dubai' }).format(new Date());
  const [u, k, l, e] = await Promise.all([getDocs(query(collection(db, 'waUsage'), orderBy('updatedAt', 'desc'), limit(40))), getDocs(collection(db, 'waKnow')), getDocs(query(collection(db, 'waLeads'), orderBy('createdAt', 'desc'), limit(200))), getDocs(query(collection(db, 'waErrors'), orderBy('at', 'desc'), limit(30)))]);
  W.usage = Object.fromEntries(u.docs.map(d => [d.id, d.data()])); W.today = today; W.know = k.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (a.category || '').localeCompare(b.category || '') || (a.title || '').localeCompare(b.title || ''));
  W.leads = l.docs.map(d => ({ id: d.id, ...d.data() })); W.errors = e.docs.map(d => ({ id: d.id, ...d.data() })); W.rLoaded = Date.now(); window.LC?.render?.();
}
const usd = v => '$' + (Number(v) || 0).toFixed(2);
const aed = v => 'AED ' + (Number(v) || 0).toFixed(2);
function waCost(u, s) { return (u.waBill_service || 0) * (s.waServiceAed ?? 0.0576) + (u.waBill_utility || 0) * (s.waUtilityAed ?? 0.0576) + (u.waBill_marketing || 0) * (s.waMarketingAed ?? 0.1832) + (u.waBill_authentication || 0) * (s.waUtilityAed ?? 0.0576); }
function dash() {
  const s = cfgW(), d = W.usage['d_' + W.today] || {}, m = W.usage['m_' + (W.today || '').slice(0, 7)] || {}; const L = [...W.convs.values()];
  const today = L.filter(c => (c.lastAt || '').slice(0, 10) === W.today).length, pend = L.filter(c => c.status === 'pending').length, appr = L.reduce((n, c) => n + (c.awaiting || 0), 0), urg = L.filter(c => c.urgent && c.status !== 'resolved').length;
  const card = (v, l, warn) => `<div class="card" style="flex:1;min-width:150px;padding:14px"><div style="font-size:24px;font-weight:700;color:${warn ? '#B42318' : 'var(--indigo)'}">${v}</div><div class="note">${l}</div></div>`;
  const avg = d.respN ? Math.round(d.respSum / d.respN) : null;
  return `<div class="row" style="gap:10px;flex-wrap:wrap;margin-bottom:12px">
    ${card(s.emergencyStop ? '⛔ Stopped' : s.aiOn ? '🟢 Online' : '⚪ Offline', 'AI status')}${card({ manual: 'Manual', semi: 'Semi-automatic', auto: 'Fully automatic' }[s.mode] || s.mode, 'Operating mode')}
    ${card(d.waIn || 0, 'Messages in today')}${card(today, 'Conversations today')}${card(pend, 'Pending conversations')}${card(appr, 'Replies awaiting approval', appr > 0)}${card(urg, 'Urgent escalations', urg > 0)}
    ${card(avg == null ? '–' : avg < 90 ? avg + ' s' : Math.round(avg / 60) + ' min', 'Average response time today')}${card(d.inquiries || 0, 'Inquiries created today')}
    ${card(`${d.outAi || 0} / ${d.outHuman || 0}`, 'Sent today: AI / team')}</div>
  <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:12px">
    <div class="card"><h2>Claude API</h2><table class="tbl"><tr><td>Today</td><td><b>${usd(d.aiCostUsd)}</b> · ${d.aiCalls || 0} calls · ${((d.aiTokIn || 0) + (d.aiTokOut || 0)).toLocaleString()} tokens</td></tr><tr><td>This month</td><td><b>${usd(m.aiCostUsd)}</b> of ${usd(s.monthlyBudgetUsd ?? 50)} budget</td></tr><tr><td>Replies today</td><td>${d.aiReplies || 0} of ${s.dailyMaxReplies ?? 300} allowed</td></tr></table><p class="note">Estimated from the token counts and the prices in Settings.</p></div>
    <div class="card"><h2>WhatsApp</h2><table class="tbl"><tr><td>Delivered today</td><td>${d.waDelivered || 0} (billable ${['service', 'utility', 'marketing', 'authentication'].reduce((n, k) => n + (d['waBill_' + k] || 0), 0)})</td></tr><tr><td>Cost today</td><td><b>${aed(waCost(d, s))}</b></td></tr><tr><td>Cost this month</td><td><b>${aed(waCost(m, s))}</b></td></tr><tr><td>Failed this month</td><td>${m.waFailed || 0}</td></tr></table><p class="note">Since 1 Oct 2026 Meta charges replies too; the first 1,000 service messages a month per number are free. Meta marks each message billable or not.</p></div>
    <div class="card"><h2>Errors</h2>${W.errors.length ? `<table class="tbl">${W.errors.slice(0, 10).map(e => `<tr><td class="note">${esc((e.at || '').slice(5, 16).replace('T', ' '))}</td><td>${esc(e.where)}: ${esc(e.msg)}</td></tr>`).join('')}</table>` : '<p class="note">No errors.</p>'}</div></div>
  <div class="card"><h2>Last 14 days</h2><table class="tbl"><tr><th>Day</th><th>In</th><th>AI sent</th><th>Team sent</th><th>Inquiries</th><th>Claude</th><th>WhatsApp</th></tr>${Object.values(W.usage).filter(x => x.day).sort((a, b) => b.day.localeCompare(a.day)).slice(0, 14).map(x => `<tr><td>${esc(x.day)}</td><td>${x.waIn || 0}</td><td>${x.outAi || 0}</td><td>${x.outHuman || 0}</td><td>${x.inquiries || 0}</td><td>${usd(x.aiCostUsd)}</td><td>${aed(waCost(x, s))}</td></tr>`).join('')}</table></div>`;
}
const MODELS = ['claude-haiku-5-5', 'claude-sonnet-5-5', 'claude-opus-5-5'];
function settingsTab() {
  const s = cfgW(), team = S.users.filter(u => u.role !== 'agent' && u.active !== false);
  const sel = (n, v, opts) => `<select name="${n}">${opts.map(([k, l]) => `<option value="${esc(k)}" ${String(v) === String(k) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  const prices = { 'claude-haiku-5-5': [0.1, 0.5], 'claude-sonnet-5-5': [2, 10], 'claude-opus-5-5': [4, 20] };
  return `<form id="rsForm" class="card"><h2>Rashid on WhatsApp</h2>
    <div class="row" style="gap:10px;flex-wrap:wrap;margin-bottom:10px"><button type="button" class="btn ${s.aiOn ? '' : 'p'}" data-act="rsToggle">${s.aiOn ? '⏸ Switch Rashid off' : '▶ Switch Rashid on'}</button><button type="button" class="btn" style="${s.emergencyStop ? '' : 'background:#D92D20;color:#fff;border-color:#D92D20'}" data-act="rsStop">${s.emergencyStop ? '✅ Release emergency stop' : '⛔ Emergency stop (everything)'}</button></div>
    <div class="grid">
      <label>Operating mode${sel('mode', s.mode, [['manual', 'Manual: every reply waits for approval'], ['semi', 'Semi-automatic: routine replies go out, sensitive wait'], ['auto', 'Fully automatic within the rules']])}</label>
      <label>Name<input name="name" value="${esc(s.name)}"></label><label>Designation<input name="title" value="${esc(s.title)}"></label><label>Department<input name="department" value="${esc(s.department || 'Tours & Operations')}"></label>
      <label>Model for routine chats${sel('model', s.model, MODELS.map(m => [m, m + ' · $' + prices[m][0] + ' / $' + prices[m][1] + ' per 1M tokens']))}</label>
      <label>Model for complex chats${sel('modelComplex', s.modelComplex, MODELS.map(m => [m, m + ' · $' + prices[m][0] + ' / $' + prices[m][1]]))}</label>
      <label>Use the complex model above (characters)<input name="complexChars" type="number" value="${esc(s.complexChars ?? 500)}"></label>
      <label>Languages (comma separated)<input name="languages" value="${esc((s.languages || ['English', 'Arabic']).join(', '))}"></label>
      <label>Longest reply (characters)<input name="maxChars" type="number" value="${esc(s.maxChars ?? 700)}"></label>
      <label>Monthly Claude API budget (USD)<input name="monthlyBudgetUsd" type="number" step="1" value="${esc(s.monthlyBudgetUsd ?? 50)}"></label>
      <label>Most AI replies per day<input name="dailyMaxReplies" type="number" value="${esc(s.dailyMaxReplies ?? 300)}"></label>
      <label>Wait before replying (seconds)<input name="delaySec" type="number" value="${esc(s.delaySec ?? 8)}"></label>
      <label>Inquiries go to (task)${sel('opsAssignee', s.opsAssignee || '', [['', '— nobody —'], ...team.map(u => [u.id, u.name || u.email])])}</label>
    </div>
    <label>Personality and style<textarea name="persona" rows="2">${esc(s.persona || '')}</textarea></label>
    <label>System instructions (extra rules from management)<textarea name="instructions" rows="5">${esc(s.instructions || '')}</textarea></label>
    <h3>Working hours (UAE time)</h3><div class="grid"><label class="row" style="gap:6px"><input type="checkbox" name="hoursOn" style="width:auto;margin:0" ${s.hoursOn ? 'checked' : ''}> Use working hours</label><label>From<input name="hoursFrom" type="time" value="${esc(s.hoursFrom || '09:00')}"></label><label>To<input name="hoursTo" type="time" value="${esc(s.hoursTo || '19:00')}"></label>
      <label>Outside hours${sel('afterHours', s.afterHours || 'reply', [['reply', 'Rashid still answers (24/7)'], ['holding', 'Send one holding message'], ['none', 'Stay quiet']])}</label></div>
    <div class="row" style="gap:10px;flex-wrap:wrap">${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d, i) => `<label class="row" style="gap:4px"><input type="checkbox" name="day${i}" style="width:auto;margin:0" ${(s.hoursDays || [0, 1, 2, 3, 4, 5, 6]).includes(i) ? 'checked' : ''}>${d}</label>`).join('')}</div>
    <label>Holding message<textarea name="holdingText" rows="2">${esc(s.holdingText || '')}</textarea></label>
    <h3>Approvals and alerts</h3><p class="note">Admins can always approve. Tick other people who may approve Rashid's replies and get urgent alerts.</p>
    <div class="row" style="gap:12px;flex-wrap:wrap">${team.map(u => `<label class="row" style="gap:4px"><input type="checkbox" class="rsAppr" value="${esc(u.id)}" style="width:auto;margin:0" ${(s.approvers || []).includes(u.id) ? 'checked' : ''}> ${esc(u.name || u.email)}</label>`).join('')}</div>
    <h3>Prices for the cost estimate</h3><div class="grid"><label>WhatsApp service message (AED)<input name="waServiceAed" type="number" step="0.0001" value="${esc(s.waServiceAed ?? 0.0576)}"></label><label>Utility template (AED)<input name="waUtilityAed" type="number" step="0.0001" value="${esc(s.waUtilityAed ?? 0.0576)}"></label><label>Marketing template (AED)<input name="waMarketingAed" type="number" step="0.0001" value="${esc(s.waMarketingAed ?? 0.1832)}"></label></div>
    <p class="note">Whatever the mode, these always wait for a person: unverified quotations and prices, booking confirmations, discounts and special rates, refunds, payments, cancellation charges, complaints and disputes, and changes to confirmed bookings.</p>
    <button class="btn p" type="button" data-act="rsSave">Save settings</button></form>`;
}
const KCATS = ['Company', 'Offices & contacts', 'Destinations', 'Hotels & suppliers', 'Packages', 'Promotions', 'Booking procedure', 'Payment terms', 'Cancellation policy', 'Operations', 'FAQ', 'Communication guidelines', 'Departments'];
function knowTab() {
  return `<div class="card"><div class="row"><h2 style="margin:0">Knowledge base</h2><span class="sp"></span><button class="btn p s" data-act="kbNew">+ Add entry</button></div>
    <p class="note">Rashid answers only from here. <b>Confirmed</b> entries he may state; <b>Needs verification</b> he may only mention as "to be confirmed by our team". Switch an entry off to hide it from him.</p>
    <table class="tbl"><tr><th>Topic</th><th>Category</th><th>Status</th><th>Updated</th><th></th></tr>${W.know.map(k => `<tr style="${k.active === false ? 'opacity:.5' : ''}"><td><b>${esc(k.title)}</b><div class="note">${esc((k.body || '').slice(0, 120))}${(k.body || '').length > 120 ? '…' : ''}</div></td><td>${esc(k.category || '')}</td><td>${k.status === 'verify' ? '<span style="color:#B54708">Needs verification</span>' : '<span style="color:#067647">Confirmed</span>'}${k.active === false ? ' · off' : ''}</td><td class="note">${esc((k.updatedAt || '').slice(0, 10))}</td><td><button class="btn s" data-act="kbEdit" data-id="${esc(k.id)}">Edit</button></td></tr>`).join('') || '<tr><td colspan="5">Nothing yet. Add your company profile, offices, destinations, packages, payment and cancellation terms.</td></tr>'}</table></div>`;
}
function keysTab() {
  const s = cfgW(), k = s.keys || {}; const ok = v => v ? `<span style="color:#067647">✓ saved ${esc(v)}</span>` : '<span style="color:#B42318">not saved</span>';
  return `<form id="keyForm" class="card"><h2>Keys</h2><p class="note">Keys are stored on the server and can never be read back in the browser, not even by you: you only see that one is saved. To change a key, type a new one.</p>
    <div class="grid"><label>Claude API key (console.anthropic.com) ${ok(k.claude)}<input name="anthropicKey" type="password" autocomplete="off" placeholder="sk-ant-…"></label>
    <label>WhatsApp access token (system user) ${ok(k.waToken)}<input name="waToken" type="password" autocomplete="off"></label>
    <label>Meta App Secret ${ok(k.waAppSecret)}<input name="waAppSecret" type="password" autocomplete="off"></label>
    <label>Webhook verify token ${ok(k.waVerify)}<input name="waVerify" type="password" autocomplete="off" placeholder="any long random text"></label></div>
    <h3 style="margin:14px 0 4px">Email: Google app passwords</h3><p class="note">For the Inbox to read and answer these mailboxes. Create each one in that Google account: Security → 2-Step Verification (must be on) → App passwords → name it "Le Ceylan CRM" → copy the 16 letters here.</p>
    <div class="grid"><label>jasem@leceylan.ae ${ok(k.mailJasem)}<input name="mailJasem" type="password" autocomplete="off"></label><label>rashid@leceylan.ae ${ok(k.mailRashid)}<input name="mailRashid" type="password" autocomplete="off"></label><label>hamad@leceylan.ae ${ok(k.mailHamad)}<input name="mailHamad" type="password" autocomplete="off"></label></div>
    <button type="button" class="btn p" data-act="keySave">Save keys</button> <button type="button" class="btn" data-act="keyTest" data-id="claude">Test Claude</button></form>
  <form id="idForm" class="card"><h2>WhatsApp IDs</h2><div class="grid"><label>Meta Business Account ID<input name="businessId" value="${esc(s.businessId || '')}"></label><label>WhatsApp Business Account ID<input name="wabaId" value="${esc(s.wabaId || '')}"></label><label>Phone number ID<input name="phoneNumberId" value="${esc(s.phoneNumberId || '')}"></label><label>App ID<input name="appId" value="${esc(s.appId || '')}"></label></div>
    <p class="note">Webhook address for Meta: <b>${esc(s.webhookUrl || 'appears here once the server part is installed')}</b> · fields: messages${s.coexist ? ', smb_message_echoes' : ''}</p>
    <button type="button" class="btn p" data-act="idSave">Save IDs</button> <button type="button" class="btn" data-act="keyTest" data-id="whatsapp">Test WhatsApp</button> <button type="button" class="btn" data-act="keyTest" data-id="subscribe">Subscribe the app to the number</button></form>
  <div class="card" id="keyOut"></div>`;
}
function tryTab() {
  return `<div class="card"><h2>Try Rashid</h2><p class="note">Write a message as a travel agent would. Rashid drafts his answer with your current settings and knowledge base; nothing is sent on WhatsApp.</p>
    <textarea id="tryText" rows="3" dir="auto" placeholder="e.g. السلام عليكم، عندي عائلة 2 كبار و 2 اطفال يبون سريلانكا 7 ليالي في فبراير"></textarea>
    <div class="row" style="gap:8px;margin-top:8px"><select id="tryModel" style="width:auto">${MODELS.map(m => `<option ${m === cfgW().model ? 'selected' : ''}>${m}</option>`).join('')}</select><button class="btn p" data-act="tryGo">Ask Rashid</button></div><div id="tryOut" style="margin-top:12px"></div></div>`;
}
function leadsTab() {
  return `<div class="card"><h2>New leads from WhatsApp</h2><p class="note">Numbers that are not registered agents. Rashid collects their details; check for duplicates before inviting them to register.</p>
    <table class="tbl"><tr><th>Date</th><th>Agency</th><th>Contact</th>${seePhone() ? '<th>Phone</th><th>Email</th>' : ''}<th>Country</th><th>Status</th><th></th></tr>${W.leads.map(l => `<tr><td class="note">${esc((l.createdAt || '').slice(0, 10))}</td><td><b>${esc(l.agency)}</b></td><td>${esc(l.contact || '')}</td>${seePhone() ? `<td>${esc(l.phone || '')}</td><td>${esc(l.email || '')}</td>` : ''}<td>${esc(l.country || '')}</td><td>${esc(l.status || 'New')}</td><td><a class="btn s" href="#/wa/${esc(l.waConv || '')}">Chat</a></td></tr>`).join('') || '<tr><td colspan="8">None yet.</td></tr>'}</table></div>`;
}
V.rashid = { title: 'Rashid (AI)', render(tab) {
  if (!isAdmin()) return '<div class="pagehead"><div><h1>No access</h1><p class="lead">Only admins supervise Rashid.</p></div></div>';
  waStart(); if (!W.rLoaded || Date.now() - W.rLoaded > 60e3) { W.rLoaded = Date.now(); loadRashid().catch(e => toast('Could not load: ' + (e.code || e.message))); }
  tab = tab || 'dash'; const s = cfgW();
  return `<div class="pagehead"><div><h1>🤖 ${esc(s.name)} · ${esc(s.title)}</h1><p class="lead">AI employee on WhatsApp (Claude). ${s.emergencyStop ? '<b style="color:#B42318">⛔ Emergency stop is on.</b>' : s.aiOn ? '🟢 On' : '⚪ Off'}</p></div><div class="row"><a class="btn s" href="#/wa">Open WhatsApp inbox</a><button class="btn s" style="background:#D92D20;color:#fff;border-color:#D92D20" data-act="rsStop">${s.emergencyStop ? 'Release stop' : '⛔ Emergency stop'}</button></div></div>
    <div class="row" style="gap:6px;margin-bottom:12px;flex-wrap:wrap">${RT.map(([k, l]) => `<a class="btn s ${tab === k ? 'p' : ''}" href="#/rashid/${k}">${l}</a>`).join('')}</div>
    ${tab === 'settings' ? settingsTab() : tab === 'know' ? knowTab() : tab === 'keys' ? (isBoss() ? keysTab() : '<p class="note">Only the main admin can change keys.</p>') : tab === 'try' ? tryTab() : tab === 'leads' ? leadsTab() : dash()}`;
} };

const fd = id => Object.fromEntries(new FormData(document.getElementById(id)).entries());
async function saveSet(data, msg = 'Saved') { try { await setDoc(doc(db, 'wa', 'settings'), { ...data, updatedAt: new Date().toISOString(), updatedBy: S.user.uid }, { merge: true }); toast(msg); } catch (e) { toast('Could not save: ' + (e.code || e.message)); } }
async function runTest(kind, extra = {}) {
  const ref = doc(collection(db, 'waTests')); await setDoc(ref, { kind, by: S.user.uid, at: new Date().toISOString(), ...extra });
  return new Promise(res => { const t = setTimeout(() => { u(); res({ ok: false, error: 'No answer from the server in 60 s: is the server part installed?' }); }, 60000); const u = onSnapshot(ref, s => { const r = s.data()?.result; if (r) { clearTimeout(t); u(); res(r); } }); });
}
Object.assign(WA_A, {
  async rsToggle() { const s = cfgW(); if (!s.aiOn && !(s.keys || {}).claude) return toast('Save the Claude API key first (Keys & connection).'); await saveSet({ aiOn: !s.aiOn }, s.aiOn ? 'Rashid switched off' : 'Rashid switched on'); },
  async rsStop() { const s = cfgW(); if (!s.emergencyStop && !confirm('Stop Rashid everywhere now? Nothing he prepared will be sent until you release the stop.')) return; await saveSet({ emergencyStop: !s.emergencyStop }, s.emergencyStop ? 'Emergency stop released' : '⛔ Rashid stopped'); },
  async rsSave() { const f = document.getElementById('rsForm'); const d = fd('rsForm'); const num = k => d[k] === '' ? undefined : Number(d[k]);
    const data = { mode: d.mode, name: d.name.trim() || 'Rashid', title: d.title.trim(), department: d.department.trim(), model: d.model, modelComplex: d.modelComplex, complexChars: num('complexChars'), languages: d.languages.split(',').map(x => x.trim()).filter(Boolean), maxChars: num('maxChars'), monthlyBudgetUsd: num('monthlyBudgetUsd'), dailyMaxReplies: num('dailyMaxReplies'), delaySec: num('delaySec'), opsAssignee: d.opsAssignee, persona: d.persona, instructions: d.instructions,
      hoursOn: !!f.hoursOn.checked, hoursFrom: d.hoursFrom, hoursTo: d.hoursTo, afterHours: d.afterHours, hoursDays: [0, 1, 2, 3, 4, 5, 6].filter(i => f['day' + i].checked), holdingText: d.holdingText,
      approvers: [...document.querySelectorAll('.rsAppr:checked')].map(x => x.value), notifyUids: [S.user.uid, ...[...document.querySelectorAll('.rsAppr:checked')].map(x => x.value)], waServiceAed: num('waServiceAed'), waUtilityAed: num('waUtilityAed'), waMarketingAed: num('waMarketingAed') };
    Object.keys(data).forEach(k => data[k] === undefined && delete data[k]); await saveSet(data, 'Settings saved'); },
  kbNew() { WA_A.kbEdit(''); },
  kbEdit(id) { const k = W.know.find(x => x.id === id) || { status: 'confirmed', active: true, category: 'Company' };
    openModal(id ? 'Edit knowledge' : 'New knowledge entry', `<form id="kbForm"><label>Topic<input name="title" value="${esc(k.title || '')}" placeholder="e.g. Payment terms for travel agents"></label><label>Category<select name="category">${KCATS.map(c => `<option ${k.category === c ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
      <label>What Rashid should know<textarea name="body" rows="10" dir="auto">${esc(k.body || '')}</textarea></label><label>Status<select name="status"><option value="confirmed" ${k.status !== 'verify' ? 'selected' : ''}>Confirmed: Rashid may state it</option><option value="verify" ${k.status === 'verify' ? 'selected' : ''}>Needs verification: only "to be confirmed"</option></select></label>
      <label class="row" style="gap:6px"><input type="checkbox" name="active" style="width:auto;margin:0" ${k.active !== false ? 'checked' : ''}> Rashid can use it</label></form>`,
      `${id ? `<button class="btn" data-act="kbDel" data-id="${esc(id)}">Delete</button>` : ''}<button class="btn p" data-act="kbSave" data-id="${esc(id)}">Save</button>`); },
  async kbSave(id) { const f = document.getElementById('kbForm'), d = fd('kbForm'); if (!d.title.trim() || !d.body.trim()) return toast('Topic and text please');
    const ref = id ? doc(db, 'waKnow', id) : doc(collection(db, 'waKnow')); await setDoc(ref, { title: d.title.trim(), category: d.category, body: d.body.trim(), status: d.status, active: f.active.checked, updatedAt: new Date().toISOString(), updatedBy: S.user.uid }, { merge: true });
    closeModal(); toast('Saved'); W.rLoaded = 0; loadRashid(); },
  async kbDel(id) { if (!confirm('Delete this entry?')) return; const { deleteDoc } = await import('./fb.js'); await deleteDoc(doc(db, 'waKnow', id)); closeModal(); W.rLoaded = 0; loadRashid(); },
  async keySave() { if (!isBoss()) return; const d = fd('keyForm'); const keys = {}, marks = {}; const map = { anthropicKey: 'claude', waToken: 'waToken', waAppSecret: 'waAppSecret', waVerify: 'waVerify', mailJasem: 'mailJasem', mailRashid: 'mailRashid', mailHamad: 'mailHamad' };
    for (const [k, short] of Object.entries(map)) { const v = (d[k] || '').trim().replace(/^mail\w+$/, x => x); if (v) { keys[k] = v; marks[short] = '…' + v.slice(-4); } }
    if (!Object.keys(keys).length) return toast('Type at least one key');
    try { await setDoc(doc(db, 'waSecrets', 'main'), { ...keys, updatedAt: new Date().toISOString() }, { merge: true }); await saveSet({ keys: { ...(cfgW().keys || {}), ...marks } }, 'Keys saved'); document.getElementById('keyForm').reset(); }
    catch (e) { toast('Could not save: ' + (e.code || e.message)); } },
  async idSave() { const d = fd('idForm'); await saveSet({ businessId: d.businessId.trim(), wabaId: d.wabaId.trim(), phoneNumberId: d.phoneNumberId.trim(), appId: d.appId.trim() }, 'IDs saved'); },
  async keyTest(kind, btn) { const o = document.getElementById('keyOut'); if (btn) { btn.disabled = true; } if (o) o.innerHTML = '<p class="note">Testing…</p>';
    const r = await runTest(kind, kind === 'claude' ? { text: 'Hello, are you there?' } : {}); if (btn) btn.disabled = false;
    if (o) o.innerHTML = r.ok ? `<p style="color:#067647"><b>✓ Works.</b></p><pre style="white-space:pre-wrap;font-size:12px">${esc(r.reply || JSON.stringify(r.info || {}, null, 2))}</pre>` : `<p style="color:#B42318"><b>✗ ${esc(r.error || 'Failed')}</b></p>`; },
  async tryGo(_, btn) { const text = ($('#tryText')?.value || '').trim(); if (!text) return; const o = $('#tryOut'); btn.disabled = true; o.innerHTML = '<p class="note">Rashid is thinking…</p>';
    const r = await runTest('draft', { text, model: $('#tryModel').value }); btn.disabled = false;
    o.innerHTML = r.ok ? `<div class="msg me" style="max-width:100%"><div class="who">🤖 ${esc(cfgW().name)} · ${esc(r.model)} · ${esc(r.category || '')}${r.needsApproval ? ' · ✋ would wait for approval' : ''}</div><div class="txt" dir="auto">${esc(r.reply)}</div></div><p class="note">Cost of this answer: $${(r.costUsd || 0).toFixed(4)} (${r.tokIn} + ${r.tokOut} tokens)</p>` : `<p style="color:#B42318">✗ ${esc(r.error)}</p>`; },
});
