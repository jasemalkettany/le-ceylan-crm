import { db, doc, getDoc, setDoc, collection, onSnapshot, query, where, orderBy, limit } from './fb.js';
import { increment } from 'firebase/firestore';
import { getMessaging, getToken, isSupported } from 'firebase/messaging';
import { app } from './fb.js';
import { S, UI, $, esc, userName, toast, uploadPhotos, photoTag, hydratePhotos, openModal, closeModal } from './core.js';

// Team chat on the free database: channels, direct messages and one thread per booking.
const C = { channels: new Map(), reads: {}, unsubs: [], msgUnsub: null, open: '', msgs: [] };
export const chatState = C;
let onChange = () => { };

export function startChat(cb) {
  stopChat(); onChange = cb; const uid = S.user.uid;
  const put = s => { s.docChanges().forEach(ch => { if (ch.type === 'modified') ping({ id: ch.doc.id, ...ch.doc.data() }); }); s.docs.forEach(d => C.channels.set(d.id, { id: d.id, ...d.data() })); s.docChanges().forEach(ch => { if (ch.type === 'removed') C.channels.delete(ch.doc.id); }); onChange(); tabTitle(); };
  C.since = new Date().toISOString(); setTimeout(() => pushOn(), 4000);
  C.unsubs.push(onSnapshot(query(collection(db, 'channels'), where('dm', '==', false)), put, e => console.error('channels', e)));
  C.unsubs.push(onSnapshot(query(collection(db, 'channels'), where('members', 'array-contains', uid)), put, e => console.error('dms', e)));
  C.unsubs.push(onSnapshot(doc(db, 'chatReads', uid), s => { C.reads = s.exists() ? s.data() : {}; onChange(); }, () => { }));
}
export function stopChat() { C.unsubs.forEach(u => { try { u(); } catch (e) { } }); C.unsubs = []; closeThread(); C.channels.clear(); }
/* ---------- notifications: a sound and a desktop / phone notification while the CRM is open (in any tab) ---------- */
const mentionsMe = c => (c.lastMentions || []).includes(S.user?.uid) || (c.lastMentions || []).includes('all');
const pinged = {};
function ping(c) { const me = S.user?.uid; if (!me || !c.lastAt || c.lastBy === me || c.lastAt <= C.since || pinged[c.id] >= c.lastAt) return; pinged[c.id] = c.lastAt;
  const watching = C.open === c.id && !document.hidden; if (watching) return;
  if (c.kind === 'booking' && !mentionsMe(c)) return; // booking threads only alert the people tagged
  const prefs = (() => { try { return JSON.parse(localStorage.getItem('lcChatPrefs') || '{}'); } catch (e) { return {}; } })();
  if (prefs.muted?.[c.id] && !mentionsMe(c)) return;
  if (prefs.sound !== false) beep(mentionsMe(c));
  if ('Notification' in window && Notification.permission === 'granted') { try {
    const n = new Notification(mentionsMe(c) ? `${userName(c.lastBy) || 'Someone'} mentioned you` : `${userName(c.lastBy) || 'New message'}${c.dm && c.kind !== 'group' ? '' : ' · ' + chName(c)}`, { body: c.lastText || '', tag: c.id, icon: 'logo.png', renotify: true });
    n.onclick = () => { window.focus(); location.hash = '#/chat/' + c.id; n.close(); }; } catch (e) { } } }
let ac = null;
function beep(strong) { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); const t = ac.currentTime; [0, strong ? 0.16 : null].filter(x => x != null).forEach((d, i) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.value = i ? 1046 : 784; g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(0.25, t + d + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.25); o.connect(g).connect(ac.destination); o.start(t + d); o.stop(t + d + 0.3); }); } catch (e) { } }
const unreadN = c => !isUnread(c) ? 0 : c.n != null && C.reads['n_' + c.id] != null ? Math.max(1, c.n - C.reads['n_' + c.id]) : 1;
function tabTitle() { const n = [...C.channels.values()].filter(c => c.kind !== 'booking' || mentionsMe(c)).reduce((s, c) => s + unreadN(c), 0); const base = document.title.replace(/^\(\d+\) /, ''); document.title = n ? `(${n}) ${base}` : base; }
/* alerts when the CRM is closed: this device's push address is kept in pushTokens, the server sends to it */
export async function pushOn() { try { if (!('Notification' in window) || Notification.permission !== 'granted' || !(await isSupported())) return false;
  const reg = await navigator.serviceWorker.ready; const token = await getToken(getMessaging(app), { serviceWorkerRegistration: reg }); if (!token) return false;
  if (localStorage.getItem('lcPushTok') === token + S.user.uid) return true;
  await setDoc(doc(db, 'pushTokens', token), { uid: S.user.uid, at: new Date().toISOString(), ua: navigator.userAgent.slice(0, 160) }); localStorage.setItem('lcPushTok', token + S.user.uid); return true; } catch (e) { console.warn('push', e); return false; } }
export const notifyState = () => !('Notification' in window) ? 'none' : Notification.permission;
export const unreadCount = () => [...C.channels.values()].filter(c => c.kind !== 'booking' || mentionsMe(c)).reduce((n, c) => n + unreadN(c), 0);
const isUnread = c => c &&  c.lastAt && c.lastBy !== S.user?.uid && (!C.reads[c.id] || C.reads[c.id] < c.lastAt);
export const chName = c => c.kind === 'group' ? '🔒 ' + (c.name || 'Private group') : c.dm ? (userName((c.members || []).find(m => m !== S.user.uid)) || 'Direct message') : (c.kind === 'booking' ? c.name : '# ' + (c.name || 'channel'));

export function closeThread() { if (C.msgUnsub) { C.msgUnsub(); C.msgUnsub = null; } C.open = ''; C.msgs = []; }
export async function openThread(cid, seed) {
  if (C.open === cid) return; closeThread(); C.open = cid;
  if (seed && !C.channels.has(cid)) { try { const s = await getDoc(doc(db, 'channels', cid)); if (!s.exists()) await setDoc(doc(db, 'channels', cid), { ...seed, createdAt: new Date().toISOString(), createdBy: S.user.uid }); } catch (e) { console.error(e); } }
  C.msgUnsub = onSnapshot(query(collection(db, 'channels', cid, 'messages'), orderBy('at'), limit(400)), s => { C.msgs = s.docs.map(d => ({ id: d.id, ...d.data() })); drawMessages(); markRead(cid); }, e => { console.error('messages', e); });
}
async function markRead(cid) { const now = new Date().toISOString(); if ((C.reads[cid] || '') >= (C.channels.get(cid)?.lastAt || '')) return; const c = C.channels.get(cid); try { await setDoc(doc(db, 'chatReads', S.user.uid), { [cid]: now, ...(c?.n != null ? { ['n_' + cid]: c.n } : {}) }, { merge: true }); } catch (e) { } }
/* files: photos are compressed; other files are split into parts so they fit the free database (8 MB each) */
const PART = 900000;
export async function uploadFile(file) {
  if (/^image\//.test(file.type)) { const ids = await uploadPhotos([file]); return { kind: 'photo', id: ids[0], name: file.name, size: file.size }; }
  if (file.size > 8 * 1024 * 1024) throw new Error('Files over 8 MB: share a Google Drive link instead');
  const data = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(file); });
  const ref = doc(collection(db, 'files')); const n = Math.ceil(data.length / PART);
  for (let i = 0; i < n; i++) await setDoc(doc(db, 'files', ref.id, 'parts', String(i)), { d: data.slice(i * PART, (i + 1) * PART) });
  await setDoc(ref, { name: file.name, type: file.type, size: file.size, parts: n, by: S.user.uid, at: new Date().toISOString() });
  return { kind: 'file', id: ref.id, name: file.name, size: file.size };
}
export async function downloadFile(id) {
  const f = await getDoc(doc(db, 'files', id)); if (!f.exists()) { toast('File not found'); return; } const meta = f.data(); let data = '';
  for (let i = 0; i < meta.parts; i++) { const p = await getDoc(doc(db, 'files', id, 'parts', String(i))); data += p.data().d; }
  const a = document.createElement('a'); a.href = data; a.download = meta.name; document.body.appendChild(a); a.click(); a.remove();
}
const kb = n => n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
const attHTML = a => a.kind === 'photo' ? `<a href="#" data-act="viewPhoto" data-id="${esc(a.id)}" class="att">${photoTag(a.id, 'max-width:240px;max-height:180px;border-radius:10px;display:block')}</a>` : a.kind === 'link' ? `<a class="att file" href="${esc(a.url)}" target="_blank" rel="noopener"><span class="fi">LINK</span>${esc(a.name || a.url)}</a>` : `<a href="#" class="att file" data-act="dlFile" data-id="${esc(a.id)}"><span class="fi">${esc((a.name.split('.').pop() || 'file').slice(0, 4).toUpperCase())}</span>${esc(a.name)} <span class="note">${kb(a.size || 0)}</span></a>`;

export async function send(text, atts = []) {
  const cid = C.open; text = (text || '').trim(); if (!cid || (!text && !atts.length)) return;
  const at = new Date().toISOString();
  const mentions = mentionIds(text);
  try { await setDoc(doc(collection(db, 'channels', cid, 'messages')), { text, by: S.user.uid, at, atts, mentions });
    await setDoc(doc(db, 'channels', cid), { lastAt: at, lastText: (text || (atts.length ? 'Shared ' + atts.map(a => a.name).join(', ') : '')).slice(0, 80), lastBy: S.user.uid, lastMentions: mentions, n: increment(1) }, { merge: true });
    const n = (C.channels.get(cid)?.n || 0) + 1; await setDoc(doc(db, 'chatReads', S.user.uid), { [cid]: at, ['n_' + cid]: n }, { merge: true }); }
  catch (e) { console.error(e); toast('Message not sent: ' + (e.code || '')); }
}
/* ---------- @mentions ---------- */
const team = () => (S.users || []).filter(u => u.role !== 'agent' && u.active !== false && (u.name || u.email));
export function mentionIds(text) { const t = String(text || ''); const ids = team().filter(u => u.id !== S.user?.uid && t.includes('@' + (u.name || u.email))).map(u => u.id); if (/@(all|everyone)\b/i.test(t)) ids.push('all'); return [...new Set(ids)]; }
const withMentions = txt => { let h = esc(txt); const names = team().map(u => u.name || u.email).sort((a, b) => b.length - a.length);
  for (const n of names) h = h.split('@' + esc(n)).join(`<span class="ment ${n === (S.me?.name || '') ? 'me' : ''}">@${esc(n)}</span>`); return h.replace(/@(all|everyone)\b/gi, '<span class="ment me">@$1</span>'); };
/* the picker that opens when you type @ in the message box */
export function mentionPick(ta) { const box = $('#mentBox'); if (!box) return; const pre = ta.value.slice(0, ta.selectionStart); const m = pre.match(/(^|\s)@([^@\n]{0,30})$/);
  if (!m) { box.hidden = true; return; } const q = m[2].toLowerCase(); const opts = [{ id: 'all', name: 'all', note: 'everyone in this chat' }, ...team().filter(u => u.id !== S.user.uid).map(u => ({ id: u.id, name: u.name || u.email }))].filter(o => o.name.toLowerCase().includes(q)).slice(0, 8);
  if (!opts.length) { box.hidden = true; return; } box.hidden = false; box.innerHTML = opts.map((o, i) => `<button type="button" class="${i ? '' : 'on'}" data-act="mentPut" data-id="${esc(o.name)}">@${esc(o.name)}${o.note ? ` <span class="note">${o.note}</span>` : ''}</button>`).join(''); }
export function mentionPut(name) { const ta = $('#chatForm textarea'); if (!ta) return; const pos = ta.selectionStart; const pre = ta.value.slice(0, pos).replace(/@([^@\n]{0,30})$/, '@' + name + ' '); ta.value = pre + ta.value.slice(pos); ta.focus(); ta.selectionStart = ta.selectionEnd = pre.length; const b = $('#mentBox'); if (b) b.hidden = true; }

export async function newChannel(name) { name = name.trim(); if (!name) return null; const id = 'ch_' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) + '-' + Date.now().toString(36).slice(-4); await setDoc(doc(db, 'channels', id), { name, dm: false, members: [], kind: 'channel', createdAt: new Date().toISOString(), createdBy: S.user.uid }); return id; }
export async function newDM(other) { const m = [S.user.uid, other].sort(); const id = 'dm_' + m.join('_'); if (!C.channels.has(id)) await setDoc(doc(db, 'channels', id), { dm: true, members: m, kind: 'dm', createdAt: new Date().toISOString(), createdBy: S.user.uid }, { merge: true }); return id; }

function drawMessages() {
  const box = $('#msgs'); if (!box) return; const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
  let last = '';
  box.innerHTML = C.msgs.map(m => { const day = (m.at || '').slice(0, 10); const sep = day !== last ? `<div class="msgday">${esc(new Date(m.at).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }))}</div>` : ''; last = day; const mine = m.by === S.user.uid;
    return sep + `<div class="msg ${mine ? 'me' : ''}"><div class="who">${mine ? 'You' : esc(userName(m.by) || 'Someone')} · ${esc(new Date(m.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }))}<button class="mtask" data-act="taskFromMsg" data-id="${esc(m.id)}" title="Make this a task">+ Task</button></div>${m.text ? `<div class="txt">${withMentions(m.text)}</div>` : ''}${(m.atts || []).length ? `<div class="atts">${m.atts.map(attHTML).join('')}</div>` : ''}</div>`; }).join('') || '<div class="empty">No messages yet. Say hello.</div>';
  hydratePhotos(box);
  if (atBottom || box.dataset.first !== '1') { box.scrollTop = box.scrollHeight; box.dataset.first = '1'; }
}

export function chatView(id) {
  const list = [...C.channels.values()].sort((a, b) => __cs(b.lastAt || b.createdAt).localeCompare(__cs(a.lastAt || a.createdAt)));
  const chans = list.filter(c => (!c.dm || c.kind === 'group') && c.kind !== 'booking'), dms = list.filter(c => c.dm && c.kind !== 'group'), files = list.filter(c => c.kind === 'booking').slice(0, 15);
  const cur = C.channels.get(id); const row = c => { const n = c.id !== id ? unreadN(c) : 0; return `<a href="#/chat/${esc(c.id)}" class="chrow ${c.id === id ? 'on' : ''} ${n ? 'unread' : ''}"><b>${esc(chName(c))}${n ? `<em class="chn ${mentionsMe(c) ? 'at' : ''}">${mentionsMe(c) ? '@ ' : ''}${n}</em>` : ''}</b><span>${esc(c.lastText || '')}</span></a>`; };
  return `<div class="pagehead"><div><h1>Team chat</h1><p class="lead">Channels, direct messages and a thread on every booking — free, inside your CRM.</p></div><div class="row">${notifyState() === 'default' ? '<button class="btn p" data-act="chNotify">🔔 Turn on notifications</button>' : notifyState() === 'denied' ? '<span class="note">🔕 Notifications are blocked in this browser: allow them in the site settings (padlock in the address bar).</span>' : ''}<button class="btn" data-act="chSound">${(() => { try { return JSON.parse(localStorage.getItem('lcChatPrefs') || '{}').sound === false ? '🔇 Sound off' : '🔊 Sound on'; } catch (e) { return '🔊 Sound on'; } })()}</button></div></div>
  <div class="chat"><div class="chlist">
    <div class="chhead">Channels</div>${chans.map(row).join('') || '<p class="note">No channels yet.</p>'}
    <form id="newChannel" class="row" style="margin:6px 0 14px"><input name="name" placeholder="New channel, e.g. Sri Lanka ops" style="flex:1"><button class="btn s">Add</button></form>
    <div class="chhead">Direct messages</div>${dms.map(row).join('') || '<p class="note">None yet.</p>'}
    <select id="dmPick" style="margin:6px 0 14px"><option value="">Message someone…</option>${S.users.filter(u => u.role !== 'agent' && u.id !== S.user.uid && u.active !== false).map(u => `<option value="${esc(u.id)}">${esc(u.name || u.email)}</option>`).join('')}</select>
    ${files.length ? `<div class="chhead">Booking threads</div>${files.map(row).join('')}` : ''}
  </div><div class="chpane">${id ? `<div class="chtitle"><a class="chback" href="#/chat" aria-label="All chats">‹</a>${esc(cur ? chName(cur) : 'Loading…')}${cur && (cur.kind === 'channel' || cur.kind === 'group') ? ` <button class="btn s" style="margin-left:8px" data-act="chMembers" data-id="${esc(cur.id)}">👥 Members${cur.kind === 'group' ? ' (' + (cur.members || []).length + ')' : ' · everyone'}</button>` : ''}${cur?.ref ? ` <a class="link" style="font-size:13px;margin-left:8px" href="#/${cur.kind === 'booking' ? (cur.refType || 'booking') : 'booking'}/${esc(cur.ref)}">Open file</a>` : ''}</div>
    <div id="msgs" class="msgs"><div class="empty">Loading…</div></div>
    <div id="pendAtts" class="pend">${(UI.atts || []).map((a, i) => `<span class="chip">${esc(a.name)} <button type="button" data-act="rmAtt" data-id="${i}" aria-label="Remove">✕</button></span>`).join('')}</div>
    <div id="mentBox" class="mentbox" hidden></div><form id="chatForm" class="chatin"><textarea name="text" placeholder="Write a message… type @ to tag someone (Enter to send, Shift+Enter for a new line)" rows="2"></textarea>
      <div class="chtools"><label class="btn s" title="Share photos or files">Attach<input type="file" id="chatFile" multiple hidden></label><button type="button" class="btn s" data-act="addLink">Drive link</button><button type="button" class="btn s" data-act="newTask">New task</button><span class="sp"></span><button class="btn p">Send</button></div></form>` : '<div class="empty" style="margin:auto"><b>Pick a channel or person</b><br>Or open the chat from any booking.</div>'}</div></div>`;
}
export { drawMessages };

/* Members of a channel: everyone on the team, or only the people picked (a private group, hidden from the rest). */
export const CHAT_A = {
  async chNotify() { if (!('Notification' in window)) return toast('This browser has no notifications.'); const r = await Notification.requestPermission(); if (r !== 'granted') { toast('Notifications not allowed.'); return; } beep(false); const ok = await pushOn(); toast(ok ? 'Notifications on, also when the CRM is closed.' : 'Notifications on while the CRM is open.'); onChange(); },
  chSound() { let p = {}; try { p = JSON.parse(localStorage.getItem('lcChatPrefs') || '{}'); } catch (e) { } p.sound = p.sound === false; try { localStorage.setItem('lcChatPrefs', JSON.stringify(p)); } catch (e) { } if (p.sound) beep(false); toast(p.sound ? 'Sound on' : 'Sound off'); onChange(); },
  mentPut(name) { mentionPut(name); },
  chMembers(id) { const c = C.channels.get(id); if (!c) return; const me = S.user.uid; const mem = new Set(c.kind === 'group' ? c.members || [] : []);
    const staff = S.users.filter(u => u.role !== 'agent' && u.active !== false && u.id !== me).sort((a, b) => (a.name || a.email || '').localeCompare(b.name || b.email || ''));
    openModal('Members of ' + (c.name || 'channel'), `<label style="display:flex;gap:8px;align-items:center;font-weight:600"><input type="radio" name="chMode" value="all" style="width:auto;margin:0" ${c.kind !== 'group' ? 'checked' : ''}> Everyone on the team</label>
      <label style="display:flex;gap:8px;align-items:center;font-weight:600;margin-top:6px"><input type="radio" name="chMode" value="some" style="width:auto;margin:0" ${c.kind === 'group' ? 'checked' : ''}> Only these people (private) 🔒</label>
      <div style="display:grid;gap:6px;margin:10px 0 0 24px;max-height:45vh;overflow:auto">${staff.map(u => `<label style="display:flex;gap:8px;align-items:center"><input type="checkbox" class="chMem" value="${esc(u.id)}" style="width:auto;margin:0" ${mem.has(u.id) ? 'checked' : ''}> ${esc(u.name || u.email)}</label>`).join('')}</div>
      <p class="note" style="margin-top:10px">Private: only you and the people ticked see the channel and its messages.</p>`, `<button class="btn p" data-act="chMembersSave" data-id="${esc(id)}">Save</button>`); },
  async chMembersSave(id) { const c = C.channels.get(id); if (!c) return; const some = document.querySelector('input[name="chMode"]:checked')?.value === 'some';
    const picked = [...document.querySelectorAll('.chMem:checked')].map(x => x.value); if (some && !picked.length) return toast('Tick at least one person.');
    const data = some ? { dm: true, kind: 'group', members: [...new Set([S.user.uid, ...picked])] } : { dm: false, kind: 'channel', members: [] };
    try { await setDoc(doc(db, 'channels', id), data, { merge: true }); Object.assign(c, data); closeModal(); toast(some ? 'Private – only the people ticked can see it' : 'Open to everyone on the team'); onChange(); }
    catch (e) { toast('Could not save: ' + (e.code || e.message)); } },
};
