/* Rashid – AI Tours & Operations Manager on WhatsApp.
 * Official Meta WhatsApp Cloud API + OpenAI API, no third party.
 *   waHook  – public webhook (Cloud Run with the invoker check off): Meta's verification, signed events in,
 *             messages / media / receipts / echoes of messages sent from the phone app (coexistence).
 *   waOut   – sends queued messages (text, files, templates) and records receipts and costs.
 *   waBrain – Rashid reads each new message and answers, asks for approval or escalates, by the mode set in the CRM.
 * Keys: typed once by the admin in the CRM (write-only, see sec()), or Secret Manager: WA_TOKEN, WA_APP_SECRET, WA_VERIFY, OPENAI_KEY.
 * Settings and the knowledge base are edited in the CRM (wa/settings, waKnow). */
const admin = require('firebase-admin');
const crypto = require('crypto');

const GRAPH = 'https://graph.facebook.com/v23.0';
const PART = 900000;
const TZ = 'Asia/Dubai';
const now = () => new Date().toISOString();
const dayKey = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
const monthKey = (d = new Date()) => dayKey(d).slice(0, 7);
const digits = s => String(s || '').replace(/\D/g, '');
const sleep = ms => new Promise(r => setTimeout(r, ms));

// default settings: everything can be changed in the CRM (Admin → Rashid (AI))
const DEF = {
  aiOn: false, emergencyStop: false, mode: 'manual', name: 'Rashid', title: 'AI Tours & Operations Manager', department: 'Tours & Operations',
  persona: 'Warm, professional and concise. Polite Gulf hospitality. Short WhatsApp-style messages, no long paragraphs.',
  instructions: '', languages: ['English', 'Arabic'], maxChars: 700,
  model: 'gpt-6.1-terra', modelComplex: 'gpt-6.2-sol', complexChars: 500,
  prices: { 'gpt-6.1-terra': [1, 5], 'gpt-6.2-sol': [2, 10], 'gpt-6-luna': [0.1, 0.5], 'gpt-5.4-mini': [0.75, 4.5], 'gpt-4.1-mini': [0.4, 1.6] },
  monthlyBudgetUsd: 50, dailyMaxReplies: 300, delaySec: 8,
  hoursOn: false, hoursFrom: '09:00', hoursTo: '19:00', hoursDays: [0, 1, 2, 3, 4, 5, 6], afterHours: 'reply',
  holdingText: 'Thank you for your message. Our team will get back to you during working hours (9 am – 7 pm UAE time).',
  waServiceAed: 0.0576, waUtilityAed: 0.0576, waMarketingAed: 0.1832, freeServicePerMonth: 1000,
  phoneNumberId: '', wabaId: '', opsAssignee: '', notifyUids: [],
};
async function settings(db) { const s = await db.doc('wa/settings').get(); return { ...DEF, ...(s.exists ? s.data() : {}) }; }

/* ---------- usage and costs (one doc per day, one per month) ---------- */
async function usage(db, inc) {
  const F = admin.firestore.FieldValue; const up = {}; for (const [k, v] of Object.entries(inc)) up[k] = F.increment(v);
  up.updatedAt = now();
  await Promise.all([db.doc('waUsage/d_' + dayKey()).set({ day: dayKey(), ...up }, { merge: true }), db.doc('waUsage/m_' + monthKey()).set({ month: monthKey(), ...up }, { merge: true })]);
}
async function logErr(db, where, e, extra = {}) {
  const msg = String(e && (e.message || e) || e).slice(0, 500); console.error(where, msg);
  try { await db.collection('waErrors').add({ where, msg, at: now(), ...extra }); await usage(db, { errors: 1 }); } catch (x) { }
}


/* keys: entered by the admin in the CRM (Rashid → Keys). Stored in waSecrets/main, which no browser can read back
 * (database rules: write-only for the admin); only these server functions read it. Secret Manager values win if set. */
let SEC = null, SEC_AT = 0;
async function sec(name) {
  const env = { OPENAI_KEY: 'openaiKey', WA_TOKEN: 'waToken', WA_APP_SECRET: 'waAppSecret', WA_VERIFY: 'waVerify' };
  if (process.env[name]) return process.env[name];
  if (!SEC || Date.now() - SEC_AT > 60e3) { const d = await admin.firestore().doc('waSecrets/main').get(); SEC = d.exists ? d.data() : {}; SEC_AT = Date.now(); }
  return SEC[env[name]] || '';
}

/* ---------- Graph API ---------- */
async function graph(path, { method = 'GET', body, form } = {}) {
  const r = await fetch(path.startsWith('http') ? path : GRAPH + path, { method, headers: { Authorization: 'Bearer ' + await sec('WA_TOKEN'), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : form });
  const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch (e) { }
  if (!r.ok) { const er = new Error((j && j.error && (j.error.error_user_msg || j.error.message)) || ('HTTP ' + r.status)); er.code = j && j.error && j.error.code; throw er; }
  return j;
}
/* save media from WhatsApp in the CRM: photos in "photos" (shown inline), anything else in "files" (in parts) */
async function saveMedia(db, mediaId, mime, name) {
  const meta = await graph('/' + mediaId);
  const r = await fetch(meta.url, { headers: { Authorization: 'Bearer ' + await sec('WA_TOKEN') } });
  if (!r.ok) throw new Error('media download ' + r.status);
  const buf = Buffer.from(await r.arrayBuffer()); const type = mime || meta.mime_type || 'application/octet-stream';
  const data = `data:${type};base64,${buf.toString('base64')}`;
  if (/^image\//.test(type) && data.length < PART) { const ref = db.collection('photos').doc(); await ref.set({ data, name: name || 'photo', createdAt: now(), createdBy: 'whatsapp' }); return { kind: 'photo', id: ref.id, name: name || 'Photo', size: buf.length, mime: type }; }
  const ref = db.collection('files').doc(); const n = Math.ceil(data.length / PART);
  for (let i = 0; i < n; i++) await ref.collection('parts').doc(String(i)).set({ d: data.slice(i * PART, (i + 1) * PART) });
  await ref.set({ name: name || ('file.' + (type.split('/')[1] || 'bin').split(';')[0]), type, size: buf.length, parts: n, by: 'whatsapp', at: now() });
  return { kind: 'file', id: ref.id, name: name || 'File', size: buf.length, mime: type };
}
/* a CRM file or photo → WhatsApp media id */
async function uploadMedia(db, att, phoneId) {
  let data = '', name = att.name || 'file', type = att.mime || '';
  if (att.kind === 'photo') { const s = await db.doc('photos/' + att.id).get(); data = (s.data() || {}).data || ''; }
  else { const f = await db.doc('files/' + att.id).get(); const m = f.data() || {}; name = m.name || name; type = m.type || type; for (let i = 0; i < (m.parts || 0); i++) data += ((await db.doc(`files/${att.id}/parts/${i}`).get()).data() || {}).d || ''; }
  const mm = data.match(/^data:([^;]+);base64,(.*)$/s); if (!mm) throw new Error('File not found in the CRM');
  type = type || mm[1]; const form = new FormData();
  form.append('messaging_product', 'whatsapp'); form.append('type', type); form.append('file', new Blob([Buffer.from(mm[2], 'base64')], { type }), name);
  const j = await graph(`/${phoneId}/media`, { method: 'POST', form }); return { id: j.id, type, name };
}

/* ---------- who is writing: a registered travel agent, or a new lead ---------- */
async function matchAgent(db, phone) {
  const p = digits(phone).slice(-9); if (p.length < 7) return null;
  const snap = await db.collection('agents').get();
  for (const d of snap.docs) { const a = d.data();
    for (const [k, v] of Object.entries(a)) { if (!/phone|mobile|whats|tel|landline/i.test(k) || typeof v !== 'string') continue; if (digits(v).slice(-9) === p) return { agentId: d.id, agentName: a.name || a.legal || '', contactName: a.contact || a.contactPerson || '' }; }
    for (const c of (a.contacts || [])) { for (const v of Object.values(c || {})) if (typeof v === 'string' && digits(v).slice(-9) === p) return { agentId: d.id, agentName: a.name || '', contactName: c.name || '' }; } }
  return null;
}
const URGENT = /\b(urgent|emergency|asap|immediately|stuck|stranded|missed (my|the|our) flight|accident|hospital|police|lost (passport|luggage)|no (driver|pick ?up)|not arrived|waiting at the airport)\b|طارئ|عاجل|ضروري|مستعجل|حادث|مستشفى|الشرطة|ضاع|ضايع|ما وصل|ماوصل/i;

/* ---------- WEBHOOK ---------- */
async function hook(req, res) {
  const db = admin.firestore();
  if (req.method === 'GET') {
    const q = req.query || {};
    const vt = await sec('WA_VERIFY');
    if (q['hub.mode'] === 'subscribe' && vt && q['hub.verify_token'] === vt) return res.status(200).send(String(q['hub.challenge'] || ''));
    return res.status(403).send('Forbidden');
  }
  if (req.method !== 'POST') return res.status(405).send('');
  const raw = req.rawBody || Buffer.from(JSON.stringify(req.body || {}));
  const sig = String(req.get('x-hub-signature-256') || '');
  const appSecret = await sec('WA_APP_SECRET');
  const want = 'sha256=' + crypto.createHmac('sha256', appSecret || 'x').update(raw).digest('hex');
  if (!appSecret || sig.length !== want.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(want))) { await logErr(db, 'hook', 'Bad signature'); return res.status(401).send('Bad signature'); }
  const body = req.body || {};
  try {
    for (const e of body.entry || []) for (const ch of e.changes || []) {
      const v = ch.value || {};
      if (ch.field === 'messages') {
        const names = Object.fromEntries((v.contacts || []).map(c => [c.wa_id, c.profile && c.profile.name || '']));
        for (const m of v.messages || []) await inbound(db, m, names[m.from] || '', v.metadata || {});
        for (const s of v.statuses || []) await receipt(db, s);
      } else if (ch.field === 'smb_message_echoes') {
        for (const m of v.message_echoes || []) await echo(db, m);
      }
    }
  } catch (e) { await logErr(db, 'hook', e); }
  res.status(200).send('OK');
}

function parse(m) {
  const t = m.type; const o = { type: t, text: '' };
  if (t === 'text') o.text = m.text && m.text.body || '';
  else if (['image', 'video', 'audio', 'document', 'sticker'].includes(t)) { const x = m[t] || {}; o.media = { id: x.id, mime: x.mime_type, name: x.filename || '', voice: !!x.voice }; o.text = x.caption || ''; }
  else if (t === 'location') { const l = m.location || {}; o.text = `📍 ${l.name || 'Location'} ${l.address || ''} https://maps.google.com/?q=${l.latitude},${l.longitude}`.trim(); }
  else if (t === 'contacts') o.text = '👤 ' + (m.contacts || []).map(c => (c.name && c.name.formatted_name || '') + ' ' + ((c.phones || [])[0] || {}).phone).join(', ');
  else if (t === 'interactive') { const i = m.interactive || {}; o.text = (i.button_reply || i.list_reply || {}).title || ''; }
  else if (t === 'button') o.text = m.button && m.button.text || '';
  else if (t === 'reaction') { o.reaction = m.reaction || {}; }
  else o.text = '[' + t + ' message]';
  return o;
}

async function inbound(db, m, profile, meta) {
  const s = await settings(db);
  if (s.phoneNumberId && meta.phone_number_id && meta.phone_number_id !== s.phoneNumberId) return; // another number on the same app
  const waId = m.from; const cref = db.doc('waConvs/' + waId); const p = parse(m);
  if (p.type === 'reaction') { const idx = await db.doc('waIdx/' + (p.reaction.message_id || 'x')).get(); if (idx.exists) await db.doc(idx.data().path).set({ reaction: p.reaction.emoji || '' }, { merge: true }); return; }
  const mref = cref.collection('msgs').doc(m.id);
  if ((await mref.get()).exists) return; // Meta may send the same event twice
  let att = null; if (p.media && p.media.id) { try { att = await saveMedia(db, p.media.id, p.media.mime, p.media.name); if (p.media.voice) att.voice = true; } catch (e) { await logErr(db, 'media', e, { waId }); att = { kind: 'missing', name: p.media.name || p.type }; } }
  const at = m.timestamp ? new Date(Number(m.timestamp) * 1000).toISOString() : now();
  const cs = await cref.get(); const c = cs.exists ? cs.data() : null;
  const urgent = URGENT.test(p.text || '');
  const ctx = m.context && m.context.id ? { replyTo: m.context.id } : {};
  await mref.set({ dir: 'in', by: 'customer', type: p.type, text: p.text || '', atts: att ? [att] : [], at, waMsgId: m.id, urgent, ...ctx });
  const F = admin.firestore.FieldValue;
  const up = { phone: '+' + waId, profileName: profile || (c && c.profileName) || '', lastText: (p.text || (att ? '📎 ' + att.name : '')).slice(0, 200), lastAt: at, lastInAt: at, lastDir: 'in', unread: F.increment(1), updatedAt: now() };
  if (!c) {
    const ag = await matchAgent(db, waId).catch(() => null);
    Object.assign(up, { createdAt: at, status: 'pending', assignee: 'ai', aiPaused: false, inq: {}, ...(ag || { agentId: '', agentName: '', contactName: '' }), lead: !ag });
  } else if (c.status === 'resolved') up.status = 'open';
  if (urgent) { up.urgent = true; if (!c || c.status !== 'escalated') up.status = 'escalated'; up.escalation = 'Urgent words in the message'; }
  await cref.set(up, { merge: true });
  await usage(db, { waIn: 1 });
  if (urgent) await notify(db, s, `🚨 Urgent WhatsApp from ${profile || '+' + waId}`, p.text || '', waId);
}

/* a message sent from the WhatsApp Business app on the phone (coexistence): keep it in the CRM thread too */
async function echo(db, m) {
  const waId = m.to; const cref = db.doc('waConvs/' + waId); const mref = cref.collection('msgs').doc(m.id);
  if ((await mref.get()).exists) return; const p = parse(m); const at = m.timestamp ? new Date(Number(m.timestamp) * 1000).toISOString() : now();
  let att = null; if (p.media && p.media.id) { try { att = await saveMedia(db, p.media.id, p.media.mime, p.media.name); } catch (e) { att = { kind: 'missing', name: p.type }; } }
  await mref.set({ dir: 'out', by: 'phone', type: p.type, text: p.text || '', atts: att ? [att] : [], at, status: 'sent', waMsgId: m.id });
  await db.doc('waIdx/' + m.id).set({ path: mref.path });
  await cref.set({ phone: '+' + waId, lastText: (p.text || '').slice(0, 200), lastAt: at, lastOutAt: at, lastDir: 'out', updatedAt: now() }, { merge: true });
}

const RANK = { queued: 0, sending: 1, sent: 2, delivered: 3, read: 4, failed: 5 };
async function receipt(db, s) {
  const idx = await db.doc('waIdx/' + s.id).get(); if (!idx.exists) return;
  const ref = db.doc(idx.data().path); const cur = (await ref.get()).data() || {};
  const st = s.status; const up = {};
  if (st === 'failed') { up.status = 'failed'; up.error = ((s.errors || [])[0] || {}).title || ((s.errors || [])[0] || {}).message || 'Failed'; await usage(db, { waFailed: 1 }); }
  else if ((RANK[st] || 0) > (RANK[cur.status] || 0) && cur.status !== 'failed') up.status = st;
  if (st === 'delivered' && !cur.billed && s.pricing) { up.billed = true; up.category = s.pricing.category || ''; up.billable = !!s.pricing.billable;
    const cat = String(s.pricing.category || 'service'); const inc = { waDelivered: 1 }; inc['wa_' + cat] = 1; if (s.pricing.billable) inc['waBill_' + cat] = 1; await usage(db, inc); }
  if (Object.keys(up).length) await ref.set({ ...up, ['at_' + st]: s.timestamp ? new Date(Number(s.timestamp) * 1000).toISOString() : now() }, { merge: true });
}

/* ---------- SENDING ---------- */
async function out(ce) {
  const db = admin.firestore(); const path = docPath(ce); if (!/^waConvs\/[^/]+\/msgs\/[^/]+$/.test(path)) return;
  const ref = db.doc(path);
  const ok = await db.runTransaction(async t => { const d = (await t.get(ref)).data(); if (!d || d.dir !== 'out' || d.status !== 'queued') return false; t.update(ref, { status: 'sending', sendingAt: now() }); return true; });
  if (!ok) return;
  const m = (await ref.get()).data(); const cref = ref.parent.parent; const c = (await cref.get()).data() || {}; const s = await settings(db);
  const fail = async (e) => { await ref.set({ status: 'failed', error: String(e.message || e).slice(0, 300) }, { merge: true }); await logErr(db, 'send', e, { conv: cref.id }); };
  if (!s.phoneNumberId) return fail('WhatsApp is not connected yet (no phone number ID in Rashid settings)');
  if (s.emergencyStop && m.by === 'ai') return fail('Emergency stop is on');
  const to = cref.id;
  const inWindow = c.lastInAt && (Date.now() - Date.parse(c.lastInAt)) < 24 * 3600 * 1000;
  if (m.type !== 'template' && !inWindow) return fail('More than 24 hours since the customer last wrote: WhatsApp only allows an approved template now.');
  try {
    const sent = [];
    const send = async body => { const j = await graph(`/${s.phoneNumberId}/messages`, { method: 'POST', body: { messaging_product: 'whatsapp', recipient_type: 'individual', to, ...body } }); sent.push(((j.messages || [])[0] || {}).id); };
    const reply = m.replyTo ? { context: { message_id: m.replyTo } } : {};
    if (m.type === 'template') await send({ type: 'template', template: { name: m.template, language: { code: m.lang || 'en' }, ...(m.params && m.params.length ? { components: [{ type: 'body', parameters: m.params.map(x => ({ type: 'text', text: String(x) })) }] } : {}) } });
    else {
      const atts = m.atts || [];
      for (let i = 0; i < atts.length; i++) {
        const u = await uploadMedia(db, atts[i], s.phoneNumberId); const kind = /^image\//.test(u.type) ? 'image' : /^audio\//.test(u.type) ? 'audio' : /^video\//.test(u.type) ? 'video' : 'document';
        const cap = i === atts.length - 1 && m.text && kind !== 'audio' ? m.text : '';
        await send({ type: kind, [kind]: { id: u.id, ...(kind === 'document' ? { filename: u.name } : {}), ...(cap ? { caption: cap } : {}) }, ...reply });
      }
      const capUsed = atts.length && m.text && !/^audio\//.test((atts[atts.length - 1] || {}).mime || '');
      if (m.text && !capUsed) await send({ type: 'text', text: { body: m.text, preview_url: true }, ...reply });
    }
    const at = now(); const resp = c.lastInAt && (!c.lastOutAt || c.lastOutAt < c.lastInAt) ? Math.round((Date.parse(at) - Date.parse(c.lastInAt)) / 1000) : null;
    await ref.set({ status: 'sent', waMsgId: sent[sent.length - 1] || '', waMsgIds: sent, sentAt: at, ...(resp != null ? { respSec: resp } : {}) }, { merge: true });
    for (const id of sent) if (id) await db.doc('waIdx/' + id).set({ path: ref.path });
    const human = m.by !== 'ai' && m.by !== 'system';
    await cref.set({ lastText: (m.text || (m.atts || []).map(a => '📎 ' + a.name).join(', ') || ('Template: ' + (m.template || ''))).slice(0, 200), lastAt: at, lastOutAt: at, lastDir: 'out', updatedAt: at,
      ...(c.status === 'pending' ? { status: 'open' } : {}),
      // a person on the team answering takes the conversation over: Rashid stops until AI is switched back on
      ...(human && m.by && !m.approvedDraft ? { assignee: m.by, aiPaused: true } : {}) }, { merge: true });
    const inc = { waOut: sent.length }; inc[m.by === 'ai' ? 'outAi' : 'outHuman'] = sent.length; if (resp != null) { inc.respSum = resp; inc.respN = 1; } if (m.type === 'template') inc.waTemplates = 1;
    await usage(db, inc);
  } catch (e) { await fail(e); }
}

/* ---------- RASHID ---------- */
const ALWAYS_APPROVE = /refund|discount|special (rate|price|offer)|cheaper|reduce the price|cancell?ation (fee|charge|polic)|cancel (the|my|our) (booking|reservation)|confirm(ed)? (the |your )?(booking|reservation)|booking (is |has been )?confirmed|payment|pay (by|before|now)|bank|invoice|amend|change (the|my|our) (booking|reservation|dates)|complain|lawyer|legal|court|dispute|compensation|استرداد|خصم|تخفيض|الغاء|إلغاء|رسوم|تأكيد الحجز|الحجز مؤكد|دفع|الدفع|فاتورة|تعديل|شكوى|محامي|قضية|تعويض/i;
const MONEY = /(\b(usd|aed|lkr|idr|eur|dhs?|dirhams?|rupees?|dollars?)\b|\$|€|د\.إ|درهم|دولار)\s*\d|\d[\d,.]*\s*(\b(usd|aed|lkr|idr|eur|dhs?|dirhams?|dollars?)\b|\$|د\.إ|درهم|دولار)/i;

const TOOLS = [
  { type: 'function', name: 'save_inquiry_details', description: 'Save travel details the agent has given so far, so you never ask for them again. Only include fields that were actually provided.', parameters: { type: 'object', properties: {
    agency: { type: 'string' }, contact: { type: 'string' }, destination: { type: 'string' }, arrival: { type: 'string', description: 'YYYY-MM-DD if known' }, departure: { type: 'string' }, nights: { type: 'number' }, adults: { type: 'number' }, children: { type: 'number' }, childAges: { type: 'string' }, rooms: { type: 'string' }, hotelCategory: { type: 'string' }, mealPlan: { type: 'string' }, transport: { type: 'string' }, tours: { type: 'string' }, nationality: { type: 'string' }, budget: { type: 'string' }, special: { type: 'string' }, email: { type: 'string' }, country: { type: 'string' } }, additionalProperties: false } },
  { type: 'function', name: 'create_inquiry', description: 'Create the travel inquiry in the CRM and hand it to the operations team. Call once enough details are collected (at least destination, dates or month, and number of travellers).', parameters: { type: 'object', properties: { summary: { type: 'string', description: 'One clear paragraph for the operations team' }, priority: { type: 'string', enum: ['normal', 'high'] } }, required: ['summary'], additionalProperties: false } },
  { type: 'function', name: 'check_status', description: 'Look up the status of a quotation or booking by its reference (e.g. PF-1062 or LCD/26/002621). Only works for this agent\'s own files.', parameters: { type: 'object', properties: { ref: { type: 'string' } }, required: ['ref'], additionalProperties: false } },
  { type: 'function', name: 'list_my_files', description: 'List this travel agent\'s recent quotations and bookings with their status.', parameters: { type: 'object', properties: {}, additionalProperties: false } },
  { type: 'function', name: 'escalate', description: 'Hand the conversation to a human now (urgent problem, anything you cannot answer from verified information, anything needing approval, or the customer asks for a person).', parameters: { type: 'object', properties: { reason: { type: 'string' }, urgent: { type: 'boolean' } }, required: ['reason', 'urgent'], additionalProperties: false } },
  { type: 'function', name: 'respond', description: 'Your final WhatsApp reply to the customer. Always call this last, exactly once.', parameters: { type: 'object', properties: {
    message: { type: 'string', description: 'The WhatsApp message, in the customer\'s language' },
    needs_approval: { type: 'boolean', description: 'true if the reply touches prices, quotations, discounts, refunds, payments, cancellations or charges, booking confirmations, changes to confirmed bookings, complaints or disputes, or anything not in the verified knowledge' },
    approval_reason: { type: 'string' }, category: { type: 'string', enum: ['greeting', 'inquiry', 'status', 'info', 'offer', 'sensitive', 'urgent', 'other'] } }, required: ['message', 'needs_approval', 'approval_reason', 'category'], additionalProperties: false } },
];

function systemPrompt(s, c, kb, files) {
  const conf = kb.filter(k => k.status !== 'verify'), ver = kb.filter(k => k.status === 'verify');
  const dt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, dateStyle: 'full', timeStyle: 'short' }).format(new Date());
  return [
    `You are ${s.name}, ${s.title} at Le Ceylan Destinations, a B2B destination management company (DMC) in the UAE with offices in Sri Lanka and Bali. You work in the ${s.department} department and answer travel agents and clients on WhatsApp.`,
    `Today is ${dt} (UAE time).`,
    `Style: ${s.persona} Reply in the customer's language: ${(s.languages || []).join(', ')}. You understand Emirati and Gulf Arabic; answer Arabic messages in clear, friendly Gulf-flavoured Arabic. Keep each reply under ${s.maxChars} characters.`,
    'RULES — never break these:',
    '- Never invent hotel rates, prices, availability, booking confirmations, cancellation policies, payment terms or supplier details. Use only the VERIFIED knowledge below. If something is not there, say the team will check and come back, and escalate if needed.',
    '- Knowledge marked NEEDS VERIFICATION may be mentioned only as "to be confirmed by our team".',
    '- Never confirm a booking, promise a discount, special rate, refund, payment arrangement or cancellation charge, or change a confirmed reservation. Collect the request, tell them the team will confirm, and set needs_approval.',
    '- Collect inquiry details naturally, a few at a time. Never ask again for anything already in KNOWN DETAILS or in the chat. Call save_inquiry_details whenever new details appear, and create_inquiry once you have enough.',
    '- Escalate urgent problems (guests stranded, no driver, medical, police, lost documents) immediately with urgent=true, and reassure the customer that a team member is taking over.',
    '- Share only approved packages and offers from the knowledge. Do not share other agents\' information.',
    '- Always finish by calling respond exactly once.',
    s.instructions ? 'EXTRA INSTRUCTIONS FROM MANAGEMENT:\n' + s.instructions : '',
    `CUSTOMER: ${c.agentId ? `Registered travel agent: ${c.agentName}${c.contactName ? ' (contact ' + c.contactName + ')' : ''}.` : 'Not a registered travel agent yet (new lead): find out their agency name, contact name, country and email politely.'} WhatsApp name: ${c.profileName || 'unknown'}.`,
    `KNOWN DETAILS: ${JSON.stringify(c.inq || {})}`,
    c.inquiryId ? `An inquiry was already created for this chat (${c.inquiryNo || c.inquiryId}). Add new details with save_inquiry_details; do not create a second one unless it is a different trip.` : '',
    files ? 'THIS AGENT\'S RECENT FILES:\n' + files : '',
    'VERIFIED KNOWLEDGE:\n' + (conf.map(k => `## ${k.title} [${k.category || 'general'}]\n${k.body}`).join('\n\n') || '(none yet)'),
    ver.length ? 'NEEDS VERIFICATION (say "to be confirmed"):\n' + ver.map(k => `## ${k.title}\n${k.body}`).join('\n\n') : '',
  ].filter(Boolean).join('\n\n');
}

async function agentFiles(db, agentId) {
  if (!agentId) return '';
  const [q, b] = await Promise.all([db.collection('quotes').where('agent', '==', agentId).get(), db.collection('bookings').where('agent', '==', agentId).get()]);
  const L = [...q.docs.map(d => ({ k: 'Quotation', ...d.data() })), ...b.docs.map(d => ({ k: 'Booking', ...d.data() }))].sort((x, y) => String(y.updatedAt || y.createdAt || '').localeCompare(String(x.updatedAt || x.createdAt || ''))).slice(0, 12);
  return L.map(x => `${x.k} ${x.no || ''} · ${x.destination || (x.destinations || []).join(', ')} · arrival ${x.arrival || '?'} · status ${x.status || '?'}`).join('\n');
}

async function openai(model, instructions, input, maxTokens) {
  const r = await fetch('https://api.openai.com/v1/responses', { method: 'POST', headers: { Authorization: 'Bearer ' + await sec('OPENAI_KEY'), 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, instructions, input, tools: TOOLS, tool_choice: 'required', parallel_tool_calls: true, store: false, include: ['reasoning.encrypted_content'], max_output_tokens: maxTokens }) });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error('OpenAI: ' + ((j.error && j.error.message) || r.status)); return j;
}

async function brain(ce) {
  const db = admin.firestore(); const path = docPath(ce); if (!/^waConvs\/[^/]+\/msgs\/[^/]+$/.test(path)) return;
  const mref = db.doc(path); const m = (await mref.get()).data(); if (!m || m.dir !== 'in') return;
  const cref = mref.parent.parent; let s = await settings(db);
  const conv = async () => (await cref.get()).data() || {};
  let c = await conv();
  if (!s.aiOn || s.emergencyStop || c.assignee !== 'ai' || c.aiPaused) return;
  if (!(await sec('OPENAI_KEY'))) { await logErr(db, 'brain', 'No OpenAI API key saved yet (Rashid → Keys)'); return; }
  // working hours
  if (s.hoursOn) { const p = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false, weekday: 'short' }).formatToParts(new Date());
    const hm = p.find(x => x.type === 'hour').value + ':' + p.find(x => x.type === 'minute').value; const wd = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.find(x => x.type === 'weekday').value);
    const open = (s.hoursDays || []).includes(wd) && hm >= s.hoursFrom && hm < s.hoursTo;
    if (!open) { if (s.afterHours === 'none') return; if (s.afterHours === 'holding') { const last = c.holdingAt && Date.now() - Date.parse(c.holdingAt) < 12 * 3600e3; if (!last) { await cref.collection('msgs').add({ dir: 'out', by: 'ai', type: 'text', text: s.holdingText, status: 'queued', at: now(), auto: 'holding' }); await cref.set({ holdingAt: now() }, { merge: true }); } return; } } }
  // limits
  const [dU, mU] = await Promise.all([db.doc('waUsage/d_' + dayKey()).get(), db.doc('waUsage/m_' + monthKey()).get()]);
  if (((dU.data() || {}).aiReplies || 0) >= s.dailyMaxReplies) { await cref.set({ status: 'escalated', escalation: 'Daily AI reply limit reached', assignee: 'ai' }, { merge: true }); return; }
  if (((mU.data() || {}).aiCostUsd || 0) >= s.monthlyBudgetUsd) { await cref.set({ status: 'escalated', escalation: 'Monthly AI budget reached' }, { merge: true }); await logErr(db, 'budget', 'Monthly OpenAI budget reached – Rashid paused'); return; }
  // wait a moment: if more messages arrive, answer them together (only the newest message replies)
  await sleep(Math.min(Math.max(Number(s.delaySec) || 0, 0), 40) * 1000);
  const recent = (await cref.collection('msgs').orderBy('at', 'desc').limit(15).get()).docs.filter(d => d.data().dir === 'in');
  if (recent.length && recent[0].id !== mref.id) return;
  s = await settings(db); c = await conv(); if (!s.aiOn || s.emergencyStop || c.assignee !== 'ai' || c.aiPaused) return;
  const got = await db.runTransaction(async t => { const d = (await t.get(cref)).data() || {}; if (d.aiBusy && Date.now() - Date.parse(d.aiBusy) < 120e3) return false; t.set(cref, { aiBusy: now() }, { merge: true }); return true; });
  if (!got) return;
  try {
    const [hist, kbS, files] = await Promise.all([cref.collection('msgs').orderBy('at', 'desc').limit(30).get(), db.collection('waKnow').get(), agentFiles(db, c.agentId).catch(() => '')]);
    const msgs = hist.docs.map(d => d.data()).filter(x => !x.note && x.status !== 'pending_approval' && x.status !== 'rejected').reverse();
    const kb = kbS.docs.map(d => d.data()).filter(k => k.active !== false);
    const input = msgs.map(x => ({ role: x.dir === 'in' ? 'user' : 'assistant', content: (x.text || '') + ((x.atts || []).length ? ' [' + x.atts.map(a => (a.voice ? 'voice note' : a.kind) + ': ' + a.name).join(', ') + ']' : '') || '[empty]' }));
    const complex = String(m.text || '').length > s.complexChars || c.complex || (m.atts || []).length > 0;
    const model = complex ? s.modelComplex : s.model;
    const instr = systemPrompt(s, c, kb, files);
    let tokIn = 0, tokOut = 0, final = null, inquiryMade = null, escalated = null;
    for (let round = 0; round < 5 && !final; round++) {
      const r = await openai(model, instr, input, 4000);
      tokIn += (r.usage && r.usage.input_tokens) || 0; tokOut += (r.usage && r.usage.output_tokens) || 0;
      const calls = (r.output || []).filter(o => o.type === 'function_call'); if (!calls.length) break;
      for (const o of r.output || []) if (o.type === 'function_call' || o.type === 'reasoning') input.push(o);
      for (const call of calls) {
        let a = {}; try { a = JSON.parse(call.arguments || '{}'); } catch (e) { }
        let res = 'ok';
        if (call.name === 'respond') { final = a; res = 'sent for delivery'; }
        else if (call.name === 'save_inquiry_details') { const clean = Object.fromEntries(Object.entries(a).filter(([, v]) => v !== '' && v != null)); c.inq = { ...(c.inq || {}), ...clean }; await cref.set({ inq: c.inq, ...(clean.agency && !c.agentId ? { leadAgency: clean.agency } : {}) }, { merge: true }); res = 'saved: ' + JSON.stringify(c.inq); }
        else if (call.name === 'create_inquiry') { inquiryMade = await makeInquiry(db, s, cref, c, a); res = inquiryMade; }
        else if (call.name === 'check_status') res = await status(db, c, a.ref);
        else if (call.name === 'list_my_files') res = files || 'No files found for this customer.';
        else if (call.name === 'escalate') { escalated = a; await cref.set({ status: 'escalated', escalation: a.reason || '', urgent: !!a.urgent || !!c.urgent }, { merge: true }); await notify(db, s, `${a.urgent ? '🚨 ' : ''}Rashid needs a person: ${c.agentName || c.profileName || c.phone}`, a.reason || '', cref.id); res = 'The team has been alerted.'; }
        input.push({ type: 'function_call_output', call_id: call.call_id, output: String(res).slice(0, 4000) });
      }
    }
    const P = s.prices[model] || [1, 5]; const cost = (tokIn * P[0] + tokOut * P[1]) / 1e6;
    await usage(db, { aiCalls: 1, aiTokIn: tokIn, aiTokOut: tokOut, aiCostUsd: cost, aiReplies: final ? 1 : 0 });
    if (!final || !String(final.message || '').trim()) { await cref.set({ status: 'escalated', escalation: 'Rashid could not prepare a reply' }, { merge: true }); return; }
    const text = String(final.message).trim().slice(0, 4000);
    // approval: manual mode always; otherwise when Rashid flags it, when the topic always needs a person, or when the reply quotes money
    const lastInTxt = msgs.filter(x => x.dir === 'in').slice(-3).map(x => x.text || '').join(' ');
    const forced = ALWAYS_APPROVE.test(text) || MONEY.test(text) || (ALWAYS_APPROVE.test(lastInTxt) && final.category === 'sensitive');
    const needs = s.mode === 'manual' || forced || (s.mode === 'semi' && (final.needs_approval || ['sensitive', 'offer'].includes(final.category)));
    const reason = s.mode === 'manual' ? 'Manual mode' : forced ? 'Touches prices, payments, cancellations, confirmations or complaints' : final.approval_reason || 'Flagged by Rashid';
    await cref.collection('msgs').add({ dir: 'out', by: 'ai', type: 'text', text, status: needs ? 'pending_approval' : 'queued', at: now(), model, tokIn, tokOut, costUsd: cost, category: final.category || '', approvalReason: needs ? reason : '', replyTo: '' });
    await cref.set({ ...(needs ? { awaiting: admin.firestore.FieldValue.increment(1), status: c.status === 'escalated' ? 'escalated' : 'pending' } : {}), lastAiAt: now() }, { merge: true });
    if (needs) await notify(db, s, `✋ Rashid needs approval · ${c.agentName || c.profileName || c.phone}`, text.slice(0, 160), cref.id);
  } catch (e) { await logErr(db, 'brain', e, { conv: cref.id }); await cref.set({ status: 'escalated', escalation: 'AI error: ' + String(e.message || e).slice(0, 120) }, { merge: true }); }
  finally { await cref.set({ aiBusy: admin.firestore.FieldValue.delete() }, { merge: true }); }
}

async function makeInquiry(db, s, cref, c, a) {
  const i = c.inq || {};
  // duplicate check: one open inquiry per chat and trip
  if (c.inquiryId) { await db.doc('enquiries/' + c.inquiryId).set({ notes: a.summary, inq: i, updatedAt: now() }, { merge: true }); return 'Updated the existing inquiry ' + c.inquiryId; }
  const ref = db.collection('enquiries').doc();
  await ref.set({ source: 'WhatsApp', status: 'New', createdAt: now(), name: i.contact || c.contactName || c.profileName || '', company: i.agency || c.agentName || '', email: i.email || '', phone: c.phone || '',
    destination: i.destination || '', arrival: i.arrival || '', nights: i.nights || '', adults: i.adults || '', children: i.children || '', hotel: i.hotelCategory || '', meals: i.mealPlan || '', nationality: i.nationality || '', country: i.country || '',
    who: c.agentId ? 'Travel agent' : 'New lead', notes: a.summary, inq: i, agentId: c.agentId || '', waConv: cref.id, priority: a.priority || 'normal', by: 'rashid' });
  await cref.set({ inquiryId: ref.id, inquiryAt: now() }, { merge: true });
  // lead: an unknown number becomes a potential agency (skips names that are already agents)
  if (!c.agentId && (i.agency || c.leadAgency)) {
    const nm = String(i.agency || c.leadAgency).trim(); const ex = await db.collection('agents').where('name', '==', nm).limit(1).get();
    const dup = await db.collection('waLeads').where('phone', '==', c.phone).limit(1).get();
    if (ex.empty && dup.empty) await db.collection('waLeads').add({ agency: nm, contact: i.contact || c.profileName || '', phone: c.phone, email: i.email || '', country: i.country || '', createdAt: now(), waConv: cref.id, status: 'New' });
  }
  if (s.opsAssignee) await db.collection('tasks').add({ title: `WhatsApp inquiry: ${i.agency || c.agentName || c.profileName || c.phone} · ${i.destination || ''}`.trim(), note: a.summary, assignee: s.opsAssignee, by: 'rashid', status: 'Open', createdAt: now(), due: dayKey(), link: '#/wa/' + cref.id });
  await usage(db, { inquiries: 1 });
  return 'Inquiry created and sent to the operations team (' + ref.id + ').';
}

async function status(db, c, ref) {
  const r = String(ref || '').trim(); if (!r) return 'No reference given.';
  for (const col of ['quotes', 'bookings']) {
    const q = await db.collection(col).where('no', '==', r).limit(1).get(); if (q.empty) continue;
    const d = q.docs[0].data(); if (!c.agentId || d.agent !== c.agentId) return 'That reference is not linked to this customer, so you may not share its details.';
    return `${col === 'quotes' ? 'Quotation' : 'Booking'} ${r}: status ${d.status || 'unknown'}, ${d.destination || ''}, arrival ${d.arrival || '?'}, departure ${d.departure || '?'}.`;
  }
  return 'No quotation or booking found with that reference.';
}


/* ---------- tests from the CRM (Rashid → Keys / Try Rashid): writes waTests/{id}, gets the result back ---------- */
async function test(ce) {
  const db = admin.firestore(); const path = docPath(ce); if (!/^waTests\/[^/]+$/.test(path)) return;
  const ref = db.doc(path); const t = (await ref.get()).data() || {}; if (t.result) return; const s = await settings(db); const out = {};
  try {
    if (t.kind === 'openai' || t.kind === 'draft') {
      if (!(await sec('OPENAI_KEY'))) throw new Error('No OpenAI API key saved yet');
      const c = { agentId: '', profileName: 'Test', inq: {}, phone: '' };
      const kb = (await db.collection('waKnow').get()).docs.map(d => d.data()).filter(k => k.active !== false);
      const input = [{ role: 'user', content: t.text || 'Hello' }]; let final = null, tin = 0, tout = 0; const model = t.model || s.model;
      for (let i = 0; i < 4 && !final; i++) { const r = await openai(model, systemPrompt(s, c, kb, '') + '\n\nTHIS IS A TEST FROM THE CRM: do not create inquiries or escalate; just answer.', input, 3000);
        tin += (r.usage || {}).input_tokens || 0; tout += (r.usage || {}).output_tokens || 0; const calls = (r.output || []).filter(o => o.type === 'function_call'); if (!calls.length) break;
        for (const o of r.output || []) if (o.type === 'function_call' || o.type === 'reasoning') input.push(o);
        for (const call of calls) { let a = {}; try { a = JSON.parse(call.arguments || '{}'); } catch (e) { } if (call.name === 'respond') final = a; input.push({ type: 'function_call_output', call_id: call.call_id, output: call.name === 'respond' ? 'ok' : 'test mode: skipped' }); } }
      const P = s.prices[model] || [1, 5]; const cost = (tin * P[0] + tout * P[1]) / 1e6; await usage(db, { aiCalls: 1, aiTokIn: tin, aiTokOut: tout, aiCostUsd: cost });
      Object.assign(out, { ok: true, model, reply: final ? final.message : '(no reply)', needsApproval: final ? !!final.needs_approval : null, category: final ? final.category : '', costUsd: cost, tokIn: tin, tokOut: tout });
    } else if (t.kind === 'whatsapp') {
      if (!s.phoneNumberId) throw new Error('Phone number ID not saved yet');
      const j = await graph(`/${s.phoneNumberId}?fields=display_phone_number,verified_name,quality_rating,code_verification_status,platform_type,throughput`);
      Object.assign(out, { ok: true, info: j });
    } else if (t.kind === 'subscribe') {
      if (!s.wabaId) throw new Error('WhatsApp Business Account ID not saved yet');
      const j = await graph(`/${s.wabaId}/subscribed_apps`, { method: 'POST' }); Object.assign(out, { ok: true, info: j });
    }
  } catch (e) { Object.assign(out, { ok: false, error: String(e.message || e).slice(0, 400) }); }
  await ref.set({ result: out, doneAt: now() }, { merge: true });
}

let pushTo = null;
async function notify(db, s, title, body, waId) {
  try { const admins = (await db.collection('users').where('role', 'in', ['admin', 'manager']).get()).docs.map(d => d.id);
    const ids = [...new Set([...(s.notifyUids || []), ...((s.notifyUids || []).length ? [] : admins)])]; if (pushTo) await pushTo(db, ids, { title, body: String(body || '').slice(0, 180), link: 'https://crm.leceylan.ae/#/wa/' + waId, tag: 'wa-' + waId }); } catch (e) { console.error('notify', e); }
}
function docPath(ce) { const s = String(ce.subject || ''); const i = s.indexOf('documents/'); return i >= 0 ? s.slice(i + 10) : s; }

module.exports = (ff, push) => { pushTo = push; ff.http('waHook', hook); ff.cloudEvent('waOut', out); ff.cloudEvent('waBrain', brain); ff.cloudEvent('waTest', test); };
