// Makes a team login with the team's access (Sales & Operations: view & edit · Rates: view only · Finance, HR, Contracts, Admin closed · no exports)
// and sends the 24-hour set-password email. Cloud Shell:  T=$(gcloud auth print-access-token) node staff_login.js <adminUid> <email> "<name>"
const P = 'le-ceylan-crm', T = process.env.T, [BY, EMAIL0, NAME = ''] = process.argv.slice(2), EMAIL = String(EMAIL0 || '').trim().toLowerCase();
const FS = `https://firestore.googleapis.com/v1/projects/${P}/databases/(default)/documents`;
const H = { Authorization: 'Bearer ' + T, 'Content-Type': 'application/json', 'x-goog-user-project': P };
const val = v => Array.isArray(v) ? { arrayValue: { values: v.map(val) } } : typeof v === 'boolean' ? { booleanValue: v } : typeof v === 'object' ? { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, val(x)])) } } : { stringValue: String(v) };
const j = async (u, o = {}) => { const r = await fetch(u, { headers: H, ...o }); const x = await r.json().catch(() => ({})); if (!r.ok) x.__err = r.status + ' ' + JSON.stringify(x).slice(0, 200); return x; };
(async () => {
  if (!/.+@.+\..+/.test(EMAIL)) return console.log('Give an email');
  let u = await j(`https://identitytoolkit.googleapis.com/v1/projects/${P}/accounts`, { method: 'POST', body: JSON.stringify({ email: EMAIL, password: require('crypto').randomBytes(18).toString('base64url'), displayName: NAME }) });
  let uid = u.localId; if (!uid) { const l = await j(`https://identitytoolkit.googleapis.com/v1/projects/${P}/accounts:lookup`, { method: 'POST', body: JSON.stringify({ email: [EMAIL] }) }); uid = l.users && l.users[0] && l.users[0].localId; if (uid) console.log('Login already existed – updating it'); }
  if (!uid) return console.log('Could not create the login', u.__err || '');
  const prof = { email: EMAIL, name: NAME, role: 'staff', active: true, companies: [], sections: ['sales', 'operations'],
    access: { sales: 'edit', operations: 'edit', rates: 'view', finance: 'none', hr: 'none', contracts: 'none', admin: 'none' },
    can: { cost: true, export: false, del: true, publish: false, invoice: false, payApprove: false, salaries: false, users: false }, createdAt: new Date().toISOString(), createdBy: BY };
  const w = await j(`${FS}/users/${uid}`, { method: 'PATCH', body: JSON.stringify({ fields: Object.fromEntries(Object.entries(prof).map(([k, v]) => [k, val(v)])) }) });
  if (w.__err) return console.log('Profile not saved', w.__err);
  console.log(NAME || EMAIL, '– login ready (team access: sales & operations, rates view only, no finance/HR/admin)');
  const r = await j(`${FS}/authReq`, { method: 'POST', body: JSON.stringify({ fields: { a: val('invite'), by: val(BY), email: val(EMAIL), kind: val('reset'), name: val(NAME), createdAt: val(new Date().toISOString()) } }) });
  const rid = (r.name || '').split('/').pop(); let st = '', err = '';
  for (let i = 0; i < 20 && rid; i++) { await new Promise(z => setTimeout(z, 1500)); const d = await j(`${FS}/authReq/${rid}`); if (d.fields && d.fields.status) { st = Object.values(d.fields.status)[0]; err = JSON.stringify(d.fields.res || ''); break; } }
  console.log(st == 200 ? 'Set-password email sent (link valid 24 hours)' : 'Set-password email NOT sent (' + (st || 'no answer') + ') – the mailbox may still be suspended');
})();
