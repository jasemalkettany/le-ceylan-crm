// Gives agencies a login and sends the welcome email (24-hour set-password link).
// Run in Cloud Shell:  T=$(gcloud auth print-access-token) node give_logins.js <staffUid> <agentId> [<agentId> ...]
// Emails are read from the database (each agent's record); nothing personal is kept in this file.
const P = 'le-ceylan-crm', T = process.env.T, BY = process.argv[2], IDS = process.argv.slice(3);
const FS = `https://firestore.googleapis.com/v1/projects/${P}/databases/(default)/documents`;
const H = { Authorization: 'Bearer ' + T, 'Content-Type': 'application/json', 'x-goog-user-project': P };
const enc = o => ({ fields: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'boolean' ? { booleanValue: v } : { stringValue: String(v) }])) });
const dec = d => Object.fromEntries(Object.entries((d && d.fields) || {}).map(([k, v]) => [k, Object.values(v)[0]]));
const j = async (u, o = {}) => { const r = await fetch(u, { headers: H, ...o }); const t = await r.text(); let x = {}; try { x = JSON.parse(t); } catch (e) { } if (!r.ok) x.__err = r.status + ' ' + t.slice(0, 200); return x; };
(async () => {
  for (const id of IDS) {
    const a = dec(await j(`${FS}/agents/${id}`)); if (!a.email) { console.log(id, 'no email on record – skipped'); continue; }
    const email = a.email.trim().toLowerCase(), name = a.contact || a.name || '', agency = a.name || '';
    const q = await j(`${FS}:runQuery`, { method: 'POST', body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'users' }], where: { fieldFilter: { field: { fieldPath: 'agentId' }, op: 'EQUAL', value: { stringValue: id } } }, limit: 1 } }) });
    if (Array.isArray(q) && q[0] && q[0].document) { console.log(agency, '– already has a login, sending the welcome email again'); }
    else {
      const pw = require('crypto').randomBytes(18).toString('base64url');
      let u = await j(`https://identitytoolkit.googleapis.com/v1/projects/${P}/accounts`, { method: 'POST', body: JSON.stringify({ email, password: pw, displayName: name }) });
      let uid = u.localId;
      if (!uid) { const l = await j(`https://identitytoolkit.googleapis.com/v1/projects/${P}/accounts:lookup`, { method: 'POST', body: JSON.stringify({ email: [email] }) }); uid = l.users && l.users[0] && l.users[0].localId; }
      if (!uid) { console.log(agency, '– could not create the login', u.__err || ''); continue; }
      const w = await j(`${FS}/users/${uid}`, { method: 'PATCH', body: JSON.stringify(enc({ email, name, role: 'agent', agentId: id, tier: 'A', active: true, agentAdmin: true, createdAt: new Date().toISOString(), createdBy: BY })) });
      if (w.__err) { console.log(agency, '– login made but profile not saved', w.__err); continue; }
      console.log(agency, '– login created');
    }
    const r = await j(`${FS}/authReq`, { method: 'POST', body: JSON.stringify(enc({ a: 'invite', by: BY, email, kind: 'welcome', name, agency, createdAt: new Date().toISOString() })) });
    const rid = (r.name || '').split('/').pop(); let st = '';
    for (let i = 0; i < 20 && rid; i++) { await new Promise(z => setTimeout(z, 1500)); const d = dec(await j(`${FS}/authReq/${rid}`)); if (d.status) { st = d.status; break; } }
    console.log(agency, st == 200 ? '– welcome email sent' : '– welcome email NOT sent (' + (st || 'no answer') + ')');
  }
})();
