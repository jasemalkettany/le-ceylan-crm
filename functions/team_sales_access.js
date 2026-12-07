// Gives every active team member (not agents, not admins) at least "View & edit" on Sales, Operations and Rates.
// Finance, HR, Admin and the managers' pages stay as they are.
// Run in Cloud Shell:  T=$(gcloud auth print-access-token) node team_sales_access.js
const P = 'le-ceylan-crm', T = process.env.T;
const FS = `https://firestore.googleapis.com/v1/projects/${P}/databases/(default)/documents`;
const H = { Authorization: 'Bearer ' + T, 'Content-Type': 'application/json', 'x-goog-user-project': P };
const RANK = { none: 0, view: 1, edit: 2, approve: 3 };
const j = async (u, o = {}) => { const r = await fetch(u, { headers: H, ...o }); const x = await r.json().catch(() => ({})); if (!r.ok) x.__err = r.status; return x; };
(async () => {
  const list = await j(`${FS}/users?pageSize=300`);
  for (const d of list.documents || []) {
    const f = d.fields || {}; const role = f.role?.stringValue || '', name = f.name?.stringValue || '(no name)';
    if (!role || role === 'agent' || role === 'admin' || f.active?.booleanValue === false) continue;
    const secs = (f.sections?.arrayValue?.values || []).map(v => v.stringValue);
    const acc = Object.fromEntries(Object.entries(f.access?.mapValue?.fields || {}).map(([k, v]) => [k, v.stringValue]));
    const before = `sales access: ${acc.sales || '(none set)'}, sections: ${secs.join('/') || '(default for ' + role + ')'}`;
    const preset = { staff: ['sales'], salesexec: ['sales'], salesmgr: ['sales', 'rates'], operations: ['operations', 'rates'], accountant: ['finance'], dataentry: ['rates'], manager: ['sales', 'operations', 'rates', 'finance', 'hr'] }[role] || ['sales'];
    const AREAS = ['sales', 'operations', 'rates'], CLOSED = ['finance'];
    const newSecs = [...new Set([...(secs.length ? secs : preset), ...AREAS])].filter(x => !CLOSED.includes(x));
    const mask = ['sections']; const fields = { sections: { arrayValue: { values: newSecs.map(s => ({ stringValue: s })) } } };
    if (Object.keys(acc).length) { for (const k of AREAS) if ((RANK[acc[k]] || 0) < 2) acc[k] = 'edit'; for (const k of CLOSED) acc[k] = 'none'; mask.push('access'); fields.access = { mapValue: { fields: Object.fromEntries(Object.entries(acc).map(([k, v]) => [k, { stringValue: v }])) } }; }
    const r = await j(`${d.name.replace(/^projects.*documents/, FS)}?${mask.map(m => 'updateMask.fieldPaths=' + m).join('&')}`, { method: 'PATCH', body: JSON.stringify({ fields }) });
    console.log(`${name} (${role}) – was ${before} → now sections: ${newSecs.join('/')}${r.__err ? '  ERROR ' + r.__err : ''}`);
  }
})();
