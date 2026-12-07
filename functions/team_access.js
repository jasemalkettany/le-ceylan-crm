// Sets the team's access (everyone active except agents and admins/managers):
// Sales & Operations: view & edit · Rates: view only (they change prices inside a quotation's costing, not the rate sheet)
// Finance, HR, Contracts, Admin: closed · No exports, no salaries, no credit notes or invoice approvals.
// Run in Cloud Shell:  T=$(gcloud auth print-access-token) node team_access.js
const P = 'le-ceylan-crm', T = process.env.T;
const FS = `https://firestore.googleapis.com/v1/projects/${P}/databases/(default)/documents`;
const H = { Authorization: 'Bearer ' + T, 'Content-Type': 'application/json', 'x-goog-user-project': P };
const ACCESS = { sales: 'edit', operations: 'edit', rates: 'view', finance: 'none', hr: 'none', contracts: 'none', admin: 'none' };
const SECTIONS = ['sales', 'operations'];
const CAN = { cost: true, export: false, del: true, publish: false, invoice: false, payApprove: false, salaries: false, users: false };
const map = o => ({ mapValue: { fields: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'boolean' ? { booleanValue: v } : { stringValue: v }])) } });
(async () => {
  const list = await (await fetch(`${FS}/users?pageSize=300`, { headers: H })).json();
  for (const d of list.documents || []) {
    const f = d.fields || {}; const role = f.role?.stringValue || '', name = f.name?.stringValue || '(no name)';
    if (!role || ['agent', 'admin', 'manager'].includes(role) || f.active?.booleanValue === false) continue;
    const body = { fields: { access: map(ACCESS), sections: { arrayValue: { values: SECTIONS.map(s => ({ stringValue: s })) } }, can: map(CAN) } };
    const r = await fetch(`${d.name.replace(/^projects.*documents/, FS)}?updateMask.fieldPaths=access&updateMask.fieldPaths=sections&updateMask.fieldPaths=can`, { method: 'PATCH', headers: H, body: JSON.stringify(body) });
    console.log(name, '–', r.ok ? 'sales & operations edit, rates view only, finance/HR closed, no export' : 'ERROR ' + r.status);
  }
})();
