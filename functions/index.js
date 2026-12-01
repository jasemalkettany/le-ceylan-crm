// Sends CRM emails straight from each company's own Tasjeel mailbox (reservation@leceylan.me, reservation@curativevacations.com).
// The mailbox passwords live in Google Secret Manager (LC_SMTP_PASS, CV_SMTP_PASS); nobody sees them in the CRM.
const { onCall, HttpsError } = require('firebase-functions/v2/https');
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
