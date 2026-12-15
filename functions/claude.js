/* Claude (Anthropic Messages API) for the CRM's server functions: one helper used by Rashid (WhatsApp) and the email reader.
 * The key is typed once by the admin in the CRM (Rashid → Keys, stored write-only in waSecrets/main) or set as ANTHROPIC_KEY.
 * Tools are given in a neutral form { name, description, parameters } and run by the caller's handler. */
const admin = require('firebase-admin');

const API = 'https://api.anthropic.com/v1/messages';
const MODELS = { 'claude-haiku-5-5': [0.10, 0.50], 'claude-sonnet-5-5': [2, 10], 'claude-opus-5-5': [4, 20] };
const DEFAULT_MODEL = 'claude-haiku-5-5', COMPLEX_MODEL = 'claude-sonnet-5-5';

let K = null, K_AT = 0;
async function key() {
  if (process.env.ANTHROPIC_KEY) return process.env.ANTHROPIC_KEY;
  if (!K || Date.now() - K_AT > 60e3) { const d = await admin.firestore().doc('waSecrets/main').get(); K = (d.exists && d.data().anthropicKey) || ''; K_AT = Date.now(); }
  return K;
}
const model = m => (MODELS[m] ? m : DEFAULT_MODEL);
const cost = (m, tin, tout) => { const p = MODELS[model(m)]; return (tin * p[0] + tout * p[1]) / 1e6; };

async function call(body) {
  const k = await key(); if (!k) throw new Error('No Claude API key saved yet (Rashid → Keys)');
  for (let attempt = 0; attempt < 3; attempt++) {
    const r = await fetch(API, { method: 'POST', headers: { 'x-api-key': k, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (r.ok) return j;
    if ((r.status === 429 || r.status === 529 || r.status >= 500) && attempt < 2) { await new Promise(x => setTimeout(x, 2000 * (attempt + 1))); continue; }
    throw new Error('Claude: ' + ((j.error && j.error.message) || r.status));
  }
}

/* history: [{ role: 'user'|'assistant', content: string }] in order. Claude needs it to start with the user and alternate. */
function tidy(history) {
  const out = [];
  for (const h of history) { const t = String(h.content || '').trim() || '[empty]';
    if (out.length && out[out.length - 1].role === h.role) out[out.length - 1].content += '\n' + t; else out.push({ role: h.role, content: t }); }
  while (out.length && out[0].role !== 'user') out.shift();
  if (!out.length) out.push({ role: 'user', content: '[empty]' });
  return out;
}

/* Runs the tool loop. onTool(name, input) returns the tool's result text; the loop stops when stopTool is called
 * (its input is returned as `final`) or after maxRounds. */
async function run({ model: m, system, history, tools, onTool, stopTool, maxTokens = 3000, maxRounds = 6 }) {
  const mdl = model(m); const messages = tidy(history); let tin = 0, tout = 0, final = null;
  const T = tools.map(t => ({ name: t.name, description: t.description, input_schema: t.parameters }));
  for (let round = 0; round < maxRounds && !final; round++) {
    const r = await call({ model: mdl, system, messages, tools: T, tool_choice: { type: 'any' }, max_tokens: maxTokens });
    tin += (r.usage && r.usage.input_tokens) || 0; tout += (r.usage && r.usage.output_tokens) || 0;
    const uses = (r.content || []).filter(b => b.type === 'tool_use'); if (!uses.length) break;
    messages.push({ role: 'assistant', content: r.content });
    const results = [];
    for (const u of uses) {
      let res = 'ok';
      if (u.name === stopTool) { final = u.input || {}; res = 'done'; }
      else { try { res = await onTool(u.name, u.input || {}); } catch (e) { res = 'error: ' + String(e.message || e).slice(0, 200); } }
      results.push({ type: 'tool_result', tool_use_id: u.id, content: String(res == null ? 'ok' : res).slice(0, 4000) });
    }
    messages.push({ role: 'user', content: results });
  }
  return { final, model: mdl, tokIn: tin, tokOut: tout, costUsd: cost(mdl, tin, tout) };
}

module.exports = { run, key, cost, model, MODELS, DEFAULT_MODEL, COMPLEX_MODEL };
