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
  const d = (await ref.get()).data(); if (!d || d.status !== 'queued') return;
  await ref.update({ status: 'sending' });
  try {
    const me = (await db.doc('users/' + d.by).get()).data() || {};
    if (!STAFF.includes(me.role) || me.active === false) throw new Error('Only the team can send emails');
    const cos = ((await db.doc('settings/main').get()).data() || {}).companies || [];
    const co = cos.find(c => c.id === d.co) || cos[0] || {}; const cv = /curative/i.test(co.name || '');
    const host = co.smtpHost || (cv ? 'mail.curativevacations.com' : 'mail.leceylan.me'); const port = +(co.smtpPort || 465);
    const user = co.smtpUser || co.emailFrom || (cv ? 'reservation@curativevacations.com' : 'reservation@leceylan.me');
    const pass = (cv ? process.env.CV_SMTP_PASS : process.env.LC_SMTP_PASS) || '';
    const atts = [];
    for (const f of (d.files || []).slice(0, 10)) { const m = (await db.doc('files/' + f.id).get()).data(); if (!m) continue; let data = ''; for (let i = 0; i < m.parts; i++) data += ((await db.doc(`files/${f.id}/parts/${i}`).get()).data() || {}).d || ''; atts.push({ filename: f.name || m.name, content: Buffer.from(data.split(',')[1] || '', 'base64'), contentType: m.type || 'application/pdf' }); }
    const t = nodemailer.createTransport({ host, port, secure: port === 465, auth: { user, pass }, connectionTimeout: 20000 });
    const from = `"${(co.name || '').replace(/"/g, '')}" <${co.emailFrom || user}>`;
    const info = await t.sendMail({ from, to: d.to, cc: d.cc || undefined, bcc: [d.bcc, co.emailBcc].filter(Boolean).join(',') || undefined, subject: d.subject, html: d.html, text: d.text, attachments: atts });
    await ref.update({ status: 'sent', sentAt: new Date().toISOString(), from, messageId: info.messageId || '' });
    // the PDFs are not kept once sent: the booking's history keeps what was sent and what changed
    for (const f of (d.files || [])) { try { const fr = db.doc('files/' + f.id); const ps = await fr.collection('parts').listDocuments(); for (const p of ps) await p.delete(); await fr.delete(); } catch (x) { console.error('cleanup', x); } }
  } catch (e) { console.error('mail error', e); await ref.update({ status: 'error', error: String(e.response || e.message || e).slice(0, 500), at2: new Date().toISOString() }); }
});
