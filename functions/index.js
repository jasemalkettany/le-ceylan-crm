// Sends CRM emails straight from each company's own Tasjeel mailbox (reservation@leceylan.me, reservation@curativevacations.com).
// The mailbox passwords live in Google Secret Manager (LC_SMTP_PASS, CV_SMTP_PASS); nobody sees them in the CRM.
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { onDocumentCreated } = require('firebase-functions/v2/firestore');
const { defineSecret } = require('firebase-functions/params');
const admin = require('firebase-admin');
const nodemailer = require('nodemailer');
admin.initializeApp();
const LC_PASS = defineSecret('LC_SMTP_PASS');
const CV_PASS = defineSecret('CV_SMTP_PASS');
const STAFF = ['admin', 'manager', 'salesmgr', 'salesexec', 'operations', 'accountant', 'dataentry', 'staff'];

/* Each queued email is sent ONCE. Before sending, a sender claims the email in one database transaction:
   - only an email still marked 'queued' can be claimed, so a second sender (or a repeated trigger) skips it;
   - the same email (same addresses, subject and text) queued again within 10 minutes is not sent again;
     it is marked sent, pointing at the first copy, so the CRM still shows it as sent;
   - at most MAIL_PER_HOUR emails leave each mailbox per hour (the mail host allows 100 an hour and every
     email to reservation@ is also forwarded to 5 people), so a fault can never get the mailbox suspended again. */
const MAIL_PER_HOUR = 60, DUP_MS = 10 * 60 * 1000;
const mailKey = d => require('crypto').createHash('sha256').update(JSON.stringify([d.box || '', d.co || '', d.to || '', d.cc || '', d.bcc || '', d.subject || '', d.html || '', d.text || '', (d.files || []).map(f => f.name || '')])).digest('hex');
async function claimMail(db, ref) {
  return db.runTransaction(async tx => {
    const snap = await tx.get(ref); const d = snap.data();
    if (!d || d.status !== 'queued') return false;
    const now = Date.now(), iso = new Date(now).toISOString();
    const dupRef = db.doc('mailDedupe/' + mailKey(d)); const hourRef = db.doc('mailStats/' + iso.slice(0, 13).replace(/[-T:]/g, '') + '_' + (d.box || d.co || 'lc'));
    const [dup, hour] = await Promise.all([tx.get(dupRef), tx.get(hourRef)]);
    const prev = dup.exists ? dup.data() : null;
    if (prev && now - Date.parse(prev.at || 0) < DUP_MS && prev.mail !== ref.id) {
      tx.update(ref, { status: 'sent', duplicateOf: prev.mail || '', sentAt: iso, note: 'Not sent again: the same email was sent a moment ago' }); return false; }
    const n = hour.exists ? (hour.data().n || 0) : 0;
    if (n >= MAIL_PER_HOUR) { tx.update(ref, { status: 'error', error: `Hourly safety limit reached (${MAIL_PER_HOUR} emails an hour). Please send it again in a little while.`, at2: iso }); return false; }
    tx.set(dupRef, { at: iso, mail: ref.id, subject: String(d.subject || '').slice(0, 200) });
    tx.set(hourRef, { n: n + 1, at: iso }, { merge: true });
    tx.update(ref, { status: 'sending', claimedAt: iso });
    return true;
  });
}

exports.sendMail = onCall({ secrets: [LC_PASS, CV_PASS], region: 'us-central1', timeoutSeconds: 60, memory: '256MiB' }, async req => {
  if (!req.auth) throw new HttpsError('unauthenticated', 'Sign in first');
  const me = (await admin.firestore().doc('users/' + req.auth.uid).get()).data() || {};
  if (!STAFF.includes(me.role) || me.active === false) throw new HttpsError('permission-denied', 'Only the team can send emails');
  const d = req.data || {};
  if (!d.to || !d.subject) throw new HttpsError('invalid-argument', 'To and subject are needed');
  const cos = ((await admin.firestore().doc('settings/main').get()).data() || {}).companies || [];
  const co = cos.find(c => c.id === d.co) || cos[0] || {};
  const cv = /curative/i.test(co.name || '');
  const host = co.smtpHost || (cv ? 'mail.curativevacations.com' : 'mail.leceylan.me');
  const port = +(co.smtpPort || 465);
  const user = co.smtpUser || co.emailFrom || (cv ? 'reservation@curativevacations.com' : 'reservation@leceylan.me');
  const pass = (cv ? CV_PASS : LC_PASS).value();
  if (!pass) throw new HttpsError('failed-precondition', 'The mailbox password is not set up yet');
  const t = nodemailer.createTransport({ host, port, secure: port === 465, auth: { user, pass } });
  const from = `"${(co.name || '').replace(/"/g, '')}" <${co.emailFrom || user}>`;
  const info = await t.sendMail({
    from, to: d.to, cc: d.cc || undefined, bcc: [d.bcc, co.emailBcc].filter(Boolean).join(',') || undefined, replyTo: d.replyTo || undefined,
    subject: d.subject, html: d.html, text: d.text,
    attachments: (d.attachments || []).slice(0, 10).map(a => ({ filename: a.name, content: Buffer.from(a.b64, 'base64'), contentType: a.type || 'application/octet-stream' })),
  }).catch(e => { throw new HttpsError('internal', 'The mail server refused: ' + (e.response || e.message)); });
  await admin.firestore().collection('mailLog').add({ at: new Date().toISOString(), by: req.auth.uid, byName: me.name || '', co: co.id || '', from, to: d.to, cc: d.cc || '', subject: d.subject, files: (d.attachments || []).map(a => a.name), messageId: info.messageId || '' });
  return { ok: true, messageId: info.messageId || '' };
});

/* the CRM drops an email in mailQueue; this sends it and writes back sent / error. No public web address is needed. */
exports.mailQueue = onDocumentCreated({ document: 'mailQueue/{id}', secrets: [LC_PASS, CV_PASS], region: 'us-central1', timeoutSeconds: 120, memory: '512MiB' }, async ev => {
  const snap = ev.data; if (!snap) return; const d = snap.data() || {}; const ref = snap.ref; const db = admin.firestore();
  if (!(await claimMail(db, ref))) return; // already sent, being sent, a repeat, or over the hourly limit
  try {
    const me = (await db.doc('users/' + d.by).get()).data() || {};
    if (!STAFF.includes(me.role) || me.active === false) throw new Error('Only the team can send emails');
    if (!d.to || !d.subject) throw new Error('To and subject are needed');
    const cos = ((await db.doc('settings/main').get()).data() || {}).companies || [];
    const co = cos.find(c => c.id === d.co) || cos[0] || {}; const cv = /curative/i.test(co.name || '');
    const host = co.smtpHost || (cv ? 'mail.curativevacations.com' : 'mail.leceylan.me'); const port = +(co.smtpPort || 465);
    const user = co.smtpUser || co.emailFrom || (cv ? 'reservation@curativevacations.com' : 'reservation@leceylan.me');
    const pass = (cv ? CV_PASS : LC_PASS).value();
    const atts = [];
    for (const f of (d.files || []).slice(0, 10)) { const m = (await db.doc('files/' + f.id).get()).data(); if (!m) continue; let data = ''; for (let i = 0; i < m.parts; i++) data += ((await db.doc(`files/${f.id}/parts/${i}`).get()).data() || {}).d || ''; atts.push({ filename: f.name || m.name, content: Buffer.from(data.split(',')[1] || '', 'base64'), contentType: m.type || 'application/pdf' }); }
    const t = nodemailer.createTransport({ host, port, secure: port === 465, auth: { user, pass } });
    const from = `"${(co.name || '').replace(/"/g, '')}" <${co.emailFrom || user}>`;
    const info = await t.sendMail({ from, to: d.to, cc: d.cc || undefined, bcc: [d.bcc, co.emailBcc].filter(Boolean).join(',') || undefined, subject: d.subject, html: d.html, text: d.text, attachments: atts });
    await ref.update({ status: 'sent', sentAt: new Date().toISOString(), from, messageId: info.messageId || '' });
  } catch (e) { await ref.update({ status: 'error', error: String(e.response || e.message || e).slice(0, 500), at2: new Date().toISOString() }); }
});

/* the same sender as a plain CloudEvent handler: reads the queued email by its id (no event decoding needed) */
const ff = require('@google-cloud/functions-framework');
ff.cloudEvent('mailQueueRaw', async ce => {
  const id = String(ce.subject || '').split('/').pop(); if (!id) return; const db = admin.firestore(); const ref = db.doc('mailQueue/' + id);
  if (!(await claimMail(db, ref))) return; // already sent, being sent, a repeat, or over the hourly limit
  const d = (await ref.get()).data(); if (!d) return;
  try {
    const me = (await db.doc('users/' + d.by).get()).data() || {};
    if (!STAFF.includes(me.role) || me.active === false) throw new Error('Only the team can send emails');
    const cos = ((await db.doc('settings/main').get()).data() || {}).companies || [];
    let co = cos.find(c => c.id === d.co) || cos[0] || {}; const cv = /curative/i.test(co.name || '');
    let host = co.smtpHost || (cv ? 'mail.curativevacations.com' : 'mail.leceylan.me'); let port = +(co.smtpPort || 465);
    let user = co.smtpUser || co.emailFrom || (cv ? 'reservation@curativevacations.com' : 'reservation@leceylan.me');
    let pass = (cv ? process.env.CV_SMTP_PASS : process.env.LC_SMTP_PASS) || '';
    const g = d.box && GBOX[d.box];
    if (g) { // replies from jasem@ / rashid@ / hamad@ go out from that Google mailbox; only managers may send from them
      if (!['admin', 'manager'].includes(me.role)) throw new Error('Only managers can send from ' + g.user);
      pass = await mailSecret(g.sec); if (!pass) throw new Error('The app password of ' + g.user + ' is not saved yet');
      host = 'smtp.gmail.com'; port = 465; user = g.user; co = { name: g.name, emailFrom: g.user }; }
    const atts = [];
    for (const f of (d.files || []).slice(0, 10)) { const m = (await db.doc('files/' + f.id).get()).data(); if (!m) continue; let data = ''; for (let i = 0; i < m.parts; i++) data += ((await db.doc(`files/${f.id}/parts/${i}`).get()).data() || {}).d || ''; atts.push({ filename: f.name || m.name, content: Buffer.from(data.split(',')[1] || '', 'base64'), contentType: m.type || 'application/pdf' }); }
    const t = nodemailer.createTransport({ host, port, secure: port === 465, auth: { user, pass }, connectionTimeout: 20000 });
    const from = `"${(co.name || '').replace(/"/g, '')}" <${co.emailFrom || user}>`;
    const info = await t.sendMail({ from, to: d.to, cc: d.cc || undefined, bcc: [d.bcc, co.emailBcc].filter(Boolean).join(',') || undefined, subject: d.subject, html: d.html, text: d.text, attachments: atts, inReplyTo: d.inReplyTo || undefined, references: d.references || undefined });
    await ref.update({ status: 'sent', sentAt: new Date().toISOString(), from, messageId: info.messageId || '' });
    // the PDFs are not kept once sent: the booking's history keeps what was sent and what changed
    for (const f of (d.files || [])) { try { const fr = db.doc('files/' + f.id); const ps = await fr.collection('parts').listDocuments(); for (const p of ps) await p.delete(); await fr.delete(); } catch (x) { console.error('cleanup', x); } }
  } catch (e) { console.error('mail error', e); await ref.update({ status: 'error', error: String(e.response || e.message || e).slice(0, 500), at2: new Date().toISOString() }); }
});


/* ---------- Inbox: reads replies from the Tasjeel mailboxes (IMAP, read-only, messages stay unread in the mailbox) ---------- */
const { ImapFlow } = require('imapflow');
const { simpleParser } = require('mailparser');
const BOXES = [
  { key: 'lc', user: 'reservation@leceylan.me', host: 'd3629.lon1.stableserver.net', env: 'LC_SMTP_PASS' }, // leceylan.me mail server (MX); mail.leceylan.me does not exist
  { key: 'cv', user: 'reservation@curativevacations.com', host: 'mail.curativevacations.com', env: 'CV_SMTP_PASS' },
];
// Google Workspace mailboxes (Gmail IMAP / SMTP with a Google "app password" typed by the admin in the CRM: Rashid (AI) → Keys)
const GBOX = {
  ja: { user: 'jasem@leceylan.ae', sec: 'mailJasem', name: 'Jasem Alkettany' },
  ra: { user: 'rashid@leceylan.ae', sec: 'mailRashid', name: 'Rashid | Le Ceylan Destinations' },
  ha: { user: 'hamad@leceylan.ae', sec: 'mailHamad', name: 'Hamad | Le Ceylan Destinations' },
};
// personal mailboxes (jasem@, rashid@, hamad@) stay in Gmail / Outlook: the CRM Inbox only reads the two reservation mailboxes
let MSEC = null, MSEC_AT = 0;
async function mailSecret(name) { if (!MSEC || Date.now() - MSEC_AT > 60e3) { const d = await admin.firestore().doc('waSecrets/main').get(); MSEC = d.exists ? d.data() : {}; MSEC_AT = Date.now(); } return MSEC[name] || ''; }
const refOf = s => (String(s || '').match(/\b(?:LCD|LCB|LCL|CV)[\/-]?\d{2}[\/-]?\d{3,6}\b|\bPF-\d{3,6}\b|\bCV\d{2}-\d{4,6}\b/i) || [''])[0].toUpperCase();
async function pullBox(b, db) {
  const pass = b.env ? process.env[b.env] : await mailSecret(b.sec); if (!pass) return b.env ? { box: b.key, error: 'no password' } : { box: b.key, skipped: 'app password not saved yet' };
  const st = db.doc('inboxState/' + b.key); const s0 = (await st.get()).data() || {};
  // same server the CRM sends from (Settings → companies → SMTP host), else the default above
  const cos = ((await db.doc('settings/main').get()).data() || {}).companies || [];
  const co = cos.find(x => b.key === 'cv' ? /curative/i.test(x.name || '') : !/curative/i.test(x.name || '')) || {};
  const host = b.key === 'cv' ? (co.smtpHost || b.host) : b.host; // leceylan.me: the MX server (mail.leceylan.me does not resolve)
  const c = new ImapFlow({ host, port: 993, secure: true, auth: { user: b.user, pass }, logger: false, socketTimeout: 40000 });
  let added = 0, last = s0.lastUid || 0, uv = s0.uidValidity || 0;
  await c.connect();
  try {
    const mb = await c.mailboxOpen('INBOX', { readOnly: true });
    const v = Number(mb.uidValidity); if (v !== uv) { last = 0; uv = v; }
    let range;
    if (!last) { const n = mb.exists; if (!n) { await st.set({ lastUid: 0, uidValidity: uv, at: new Date().toISOString() }); return { box: b.key, added: 0 }; } range = { seq: `${Math.max(1, n - 60)}:*` }; }
    const q = range ? range.seq : `${last + 1}:*`;
    for await (const m of c.fetch(q, { uid: true, source: true, size: true }, { uid: !range })) {
      if (m.uid <= last) continue;
      if (m.size > 8e6) { last = Math.max(last, m.uid); continue; }
      const p = await simpleParser(m.source);
      const from = (p.from && p.from.value && p.from.value[0]) || {};
      const text = (p.text || '').slice(0, 30000);
      const html = (p.html || '').replace(/<script[\s\S]*?<\/script>/gi, '').slice(0, 200000);
      await db.doc(`inbox/${b.key}_${uv}_${m.uid}`).set({
        box: b.key, mailbox: b.user, uid: m.uid, from: from.address || '', fromName: from.name || '', to: p.to ? p.to.text : '', cc: p.cc ? p.cc.text : '',
        subject: p.subject || '(no subject)', date: (p.date || new Date()).toISOString(), text, html, messageId: p.messageId || '', inReplyTo: p.inReplyTo || '',
        references: Array.isArray(p.references) ? p.references.join(' ') : (p.references || ''), files: (p.attachments || []).map(a => ({ name: a.filename || 'file', size: a.size || 0 })),
        ref: refOf(p.subject) || refOf(text.slice(0, 3000)), read: false, at: new Date().toISOString(),
      });
      added++; last = Math.max(last, m.uid);
    }
    await st.set({ lastUid: last, uidValidity: uv, at: new Date().toISOString() });
  } finally { await c.logout().catch(() => {}); }
  return { box: b.key, added };
}
ff.http('inboxCheck', async (req, res) => {
  res.set('Access-Control-Allow-Origin', '*'); res.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  if (req.method === 'OPTIONS') { res.status(204).send(''); return; }
  try {
    const tok = String(req.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    const key = req.get('X-Inbox-Key') || '';
    if (!(process.env.INBOX_KEY && key === process.env.INBOX_KEY)) {
      const u = await admin.auth().verifyIdToken(tok); const me = (await admin.firestore().doc('users/' + u.uid).get()).data() || {};
      if (!STAFF.includes(me.role) || me.active === false) { res.status(403).json({ error: 'Only the team' }); return; }
    }
    const db = admin.firestore(); const out = [];
    for (const b of BOXES) { try { out.push(await pullBox(b, db)); } catch (e) { console.error(b.key, e); out.push({ box: b.key, error: String(e.responseText || e.message || e).slice(0, 200) }); } }
    res.json({ ok: true, boxes: out });
  } catch (e) { res.status(401).json({ error: 'Sign in first' }); }
});

/* ---------- Agent sign-up and password emails (our own design, links valid 24 hours) ----------
   One public endpoint, called by the website and the CRM:
   regAck  {id}                 thank-you email right after a sign-up (once per sign-up)
   invite  {idToken,email,kind} team (or an agency's main login) sends the welcome / set-password email
   forgot  {email}              "Forgot password?" on the login page
   check   {token}              is this link still valid?
   setpw   {token,password}     sets the new password, the link then stops working */
const crypto = require('crypto');
const MAIL = require('./emails.js');
const DAY = 24 * 3600 * 1000;
const sha = t => crypto.createHash('sha256').update(String(t)).digest('hex');
async function lcSend(db, to, m) {
  const cos = ((await db.doc('settings/main').get()).data() || {}).companies || [];
  const co = cos.find(c => !/curative/i.test(c.name || '') && !/sri lanka|bali/i.test(c.name || '')) || cos.find(c => !/curative/i.test(c.name || '')) || {};
  const host = co.smtpHost || 'mail.leceylan.me', port = +(co.smtpPort || 465), user = co.smtpUser || co.emailFrom || 'reservation@leceylan.me';
  const t = nodemailer.createTransport({ host, port, secure: port === 465, auth: { user, pass: process.env.LC_SMTP_PASS || '' }, connectionTimeout: 20000 });
  const from = `"Le Ceylan Destinations" <${co.emailFrom || user}>`;
  const info = await t.sendMail({ from, to, subject: m.subject, html: m.html, bcc: co.emailBcc || undefined });
  await db.collection('mailQueue').add({ by: 'system', co: co.id || '', to: [to], subject: m.subject, html: '', status: 'sent', system: true, from, createdAt: new Date().toISOString(), sentAt: new Date().toISOString(), messageId: info.messageId || '' });
}
async function makeLink(db, u, kind) {
  const token = crypto.randomBytes(24).toString('base64url');
  const prof = (await db.doc('users/' + u.uid).get()).data() || {};
  const staff = STAFF.includes(prof.role);
  await db.doc('pwTokens/' + sha(token)).set({ uid: u.uid, email: u.email, kind, staff, createdAt: new Date().toISOString(), expiresAt: Date.now() + DAY });
  return { link: (staff ? 'https://crm.leceylan.ae/' : 'https://www.leceylan.ae/') + '?setpw=' + token, prof };
}
async function authHandle(b) {
  const db = admin.firestore(); const out = (c, o) => [c, o];
  try {
    if (b.a === 'regAck') {
      const ref = db.doc('registrations/' + String(b.id || '').replace(/\//g, '')); const r = (await ref.get()).data();
      if (!r || r.ackSentAt || r.ackAt || Date.now() - Date.parse(r.createdAt || 0) > 3600e3 || !/.+@.+\..+/.test(r.email || '')) return out(200, { ok: true });
      await ref.update({ ackSentAt: new Date().toISOString(), ackAt: new Date().toISOString() });
      await lcSend(db, r.email, MAIL.regAck(r)); return out(200, { ok: true });
    }
    if (b.a === 'invite') {
      const caller = b.by ? { uid: b.by } : null; if (!caller) return out(401, { error: 'Sign in again' });
      const me = (await db.doc('users/' + caller.uid).get()).data() || {}; if (me.active === false) return out(403, { error: 'Not allowed' });
      const u = await admin.auth().getUserByEmail(String(b.email || '').trim().toLowerCase()).catch(() => null); if (!u) return out(404, { error: 'No login for this email' });
      const p0 = (await db.doc('users/' + u.uid).get()).data() || {};
      const ok = STAFF.includes(me.role) || caller.uid === u.uid || (me.role === 'agent' && me.agentAdmin && p0.agentId && p0.agentId === me.agentId);
      if (!ok) return out(403, { error: 'Not allowed' });
      const { link, prof } = await makeLink(db, u, b.kind === 'welcome' ? 'welcome' : 'reset');
      let agency = b.agency || '';
      if (!agency && prof.agentId) agency = ((await db.doc('agents/' + prof.agentId).get()).data() || {}).name || '';
      const d = { name: b.name || prof.name || '', agency, link, login: u.email };
      await lcSend(db, u.email, b.kind === 'welcome' ? MAIL.welcome(d) : MAIL.reset(d)); return out(200, { ok: true });
    }
    if (b.a === 'forgot') {
      const email = String(b.email || '').trim().toLowerCase(); const u = await admin.auth().getUserByEmail(email).catch(() => null);
      if (u && !u.disabled) {
        const recent = await db.collection('pwTokens').where('email', '==', u.email).get();
        if (!recent.docs.some(x => Date.parse(x.data().createdAt || 0) > Date.now() - 120e3)) {
          const { link, prof } = await makeLink(db, u, 'reset');
          if (prof.active !== false) await lcSend(db, u.email, MAIL.reset({ name: prof.name || '', link, login: u.email }));
        }
      }
      return out(200, { ok: true }); // same answer whether or not the email has a login
    }
    if (b.a === 'check' || b.a === 'setpw') {
      const ref = db.doc('pwTokens/' + sha(b.token || '')); const t = (await ref.get()).data();
      if (!t || t.usedAt || t.expiresAt < Date.now()) return out(410, { error: 'expired' });
      if (b.a === 'check') return out(200, { ok: true, email: t.email, staff: !!t.staff });
      const pw = String(b.password || ''); if (pw.length < 8) return out(400, { error: 'Use at least 8 characters' });
      await admin.auth().updateUser(t.uid, { password: pw, emailVerified: true });
      await ref.update({ usedAt: new Date().toISOString() });
      await db.doc('users/' + t.uid).set({ pwChangedAt: new Date().toISOString() }, { merge: true }).catch(() => { });
      return out(200, { ok: true, email: t.email, staff: !!t.staff });
    }
    return out(400, { error: 'Unknown action' });
  } catch (e) { console.error('agentAuth', e); return out(500, { error: 'Something went wrong. Please try again.' }); }
}

/* the website and CRM drop a request in authReq/{random id}; this answers it in the same document.
   (No public web address: the company's Google rules do not allow one.) */
ff.cloudEvent('agentAuthQ', async ce => {
  const id = String(ce.subject || '').split('/').pop(); if (!id) return; const db = admin.firestore(); const ref = db.doc('authReq/' + id);
  const d = (await ref.get()).data(); if (!d || d.status) return;
  const [code, res] = await authHandle(d);
  await ref.set({ a: d.a, status: code, res, doneAt: new Date().toISOString() }); // the password and token are not kept
});

/* ---------- phone / desktop alerts (web push), also when the CRM is closed ----------
   chatPush: a new chat message → the people in that chat (booking threads: only the people tagged)
   taskPush: a new task → the person it is given to */
async function pushTo(db, uids, data) {
  uids = [...new Set(uids)].filter(Boolean); if (!uids.length) return;
  const toks = [];
  for (let i = 0; i < uids.length; i += 30) { const s = await db.collection('pushTokens').where('uid', 'in', uids.slice(i, i + 30)).get(); s.forEach(d => toks.push(d.id)); }
  if (!toks.length) return;
  for (let i = 0; i < toks.length; i += 500) {
    const part = toks.slice(i, i + 500);
    const r = await admin.messaging().sendEachForMulticast({ tokens: part, data: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, String(v || '')])), webpush: { headers: { Urgency: 'high', TTL: '86400' } } });
    r.responses.forEach((x, j) => { const c = x.error && x.error.code; if (c && /not-registered|invalid-registration|invalid-argument/.test(c)) db.doc('pushTokens/' + part[j]).delete().catch(() => { }); });
  }
}
const CRM = 'https://crm.leceylan.ae/';
ff.cloudEvent('chatPush', async ce => {
  const parts = String(ce.subject || '').split('/'); const mi = parts.indexOf('messages'); const cid = parts[mi - 1], mid = parts[mi + 1]; if (!cid || !mid) return;
  const db = admin.firestore(); const [cs, ms] = await Promise.all([db.doc('channels/' + cid).get(), db.doc(`channels/${cid}/messages/${mid}`).get()]);
  const c = cs.data() || {}, m = ms.data() || {}; if (!m.by) return;
  const users = (await db.collection('users').get()).docs.map(d => ({ id: d.id, ...d.data() })).filter(u => u.role !== 'agent' && u.active !== false);
  const name = id => (users.find(u => u.id === id) || {}).name || 'Someone';
  const inChat = c.dm ? (c.members || []) : users.map(u => u.id);
  let tagged = (m.mentions || []).includes('all') ? inChat : (m.mentions || []).filter(id => inChat.includes(id));
  const everyone = c.kind === 'booking' ? [] : inChat;
  const text = m.text || ((m.atts || []).length ? 'Shared ' + m.atts.map(a => a.name).join(', ') : '');
  const where = c.dm && c.kind !== 'group' ? '' : ' · ' + (c.kind === 'booking' ? (c.name || 'booking') : (c.kind === 'group' ? '' : '#') + (c.name || 'chat'));
  const link = CRM + '#/chat/' + cid;
  tagged = tagged.filter(id => id !== m.by);
  await pushTo(db, tagged, { title: `${name(m.by)} mentioned you${where}`, body: text.slice(0, 180), link, tag: cid });
  await pushTo(db, everyone.filter(id => id !== m.by && !tagged.includes(id)), { title: name(m.by) + where, body: text.slice(0, 180), link, tag: cid });
});
ff.cloudEvent('taskPush', async ce => {
  const id = String(ce.subject || '').split('/').pop(); const db = admin.firestore(); const t = (await db.doc('tasks/' + id).get()).data() || {};
  if (!t.assignee || t.assignee === t.by) return;
  const by = ((await db.doc('users/' + (t.by || 'x')).get()).data() || {}).name || 'The management';
  await pushTo(db, [t.assignee], { title: `New task from ${by}`, body: (t.title || '') + (t.due ? ' · due ' + t.due : ''), link: CRM + '#/tasks', tag: 'task-' + id });
});

// Rashid: WhatsApp Cloud API + OpenAI (whatsapp.js)
require('./whatsapp.js')(ff, pushTo);
require('./mail_ai.js')(ff, pushTo);
