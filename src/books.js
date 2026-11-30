// Books: double-entry accounting for each company, the way QuickBooks works.
// Chart of accounts, every transaction as balanced lines, registers, and the standard reports.
import { db, doc, setDoc, collection, getDocs, query, where, writeBatch, deleteDoc } from './fb.js';
import { S, UI, $, esc, num, fmt, today, cfg, coById, curCo, toast, table, isAdmin, download, csv, confirmBtn, nextNo, openModal, closeModal } from './core.js';
import { V } from './staff.js';
import { redraw } from './more.js';

/* ---------- account types, as in QuickBooks ---------- */
export const ATYPES = [
  ['BANK', 'Bank', 'asset'], ['ACCOUNTS_RECEIVABLE', 'Accounts receivable (A/R)', 'asset'], ['OTHER_CURRENT_ASSET', 'Other current assets', 'asset'], ['FIXED_ASSET', 'Fixed assets', 'asset'], ['OTHER_ASSET', 'Other assets', 'asset'],
  ['ACCOUNTS_PAYABLE', 'Accounts payable (A/P)', 'liab'], ['CREDIT_CARD', 'Credit card', 'liab'], ['OTHER_CURRENT_LIABILITY', 'Other current liabilities', 'liab'], ['LONG_TERM_LIABILITY', 'Long-term liabilities', 'liab'],
  ['EQUITY', 'Equity', 'equity'], ['INCOME', 'Income', 'income'], ['OTHER_INCOME', 'Other income', 'income'], ['COST_OF_GOODS_SOLD', 'Cost of sales', 'cogs'], ['EXPENSE', 'Expenses', 'expense'], ['OTHER_EXPENSE', 'Other expenses', 'expense'],
];
const TINFO = Object.fromEntries(ATYPES.map(([k, l, g]) => [k, { label: l, group: g }]));
const grpOf = t => (TINFO[t] || {}).group || 'asset';
const debitNormal = t => ['asset', 'expense', 'cogs'].includes(grpOf(t));
export const TX_TYPES = ['Invoice', 'Payment', 'Credit note', 'Bill', 'Bill payment', 'Expense', 'Deposit', 'Transfer', 'Journal'];
// a starting chart of accounts for a travel DMC (used when a company has none yet)
const DMC_COA = [
  ['Cash on hand', 'BANK'], ['Bank - main', 'BANK'], ['Accounts Receivable (A/R)', 'ACCOUNTS_RECEIVABLE'], ['Due from group companies', 'OTHER_CURRENT_ASSET'], ['Supplier deposits & advances', 'OTHER_CURRENT_ASSET'], ['Undeposited funds', 'OTHER_CURRENT_ASSET'],
  ['Accounts Payable (A/P)', 'ACCOUNTS_PAYABLE'], ['Due to group companies', 'OTHER_CURRENT_LIABILITY'], ['Agent deposits & wallets', 'OTHER_CURRENT_LIABILITY'], ['VAT / tax payable', 'OTHER_CURRENT_LIABILITY'], ['Owner\'s equity', 'EQUITY'], ['Retained earnings', 'EQUITY'],
  ['Tour packages income', 'INCOME'], ['Hotel income', 'INCOME'], ['Transport & tours income', 'INCOME'], ['Visa services income', 'INCOME'], ['Commission income', 'OTHER_INCOME'], ['Exchange gain or loss', 'OTHER_INCOME'],
  ['Hotel costs', 'COST_OF_GOODS_SOLD'], ['Transport costs', 'COST_OF_GOODS_SOLD'], ['Guides & entrance fees', 'COST_OF_GOODS_SOLD'], ['Activities & meals', 'COST_OF_GOODS_SOLD'], ['Visa costs', 'COST_OF_GOODS_SOLD'], ['Group company charges', 'COST_OF_GOODS_SOLD'],
  ['Salaries & wages', 'EXPENSE'], ['Rent', 'EXPENSE'], ['Telephone & internet', 'EXPENSE'], ['Marketing & advertising', 'EXPENSE'], ['Software & subscriptions', 'EXPENSE'], ['Bank charges', 'EXPENSE'], ['Travel & transport (staff)', 'EXPENSE'], ['Licences & government fees', 'EXPENSE'], ['Office expenses', 'EXPENSE'], ['Professional fees', 'EXPENSE'],
];

/* ---------- data: accounts are live, the ledger loads per company when Books opens ---------- */
const co = () => curCo() || '';
const accts = () => (S.accounts || []).filter(a => a.company === co());
const acctById = id => (S.accounts || []).find(a => a.id === id) || {};
const cur = () => coById(co()).currency || 'AED';
const m = v => fmt(Math.round(num(v) * 100) / 100, cur());
const nice = d => d ? new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '';
export async function loadLedger(force) {
  const c = co(); if (!c) return [];
  if (!force && UI.ledgerCo === c && S.ledger) return S.ledger;
  UI.ledgerLoading = true; redraw();
  try { const s = await getDocs(query(collection(db, 'ledger'), where('company', '==', c))); S.ledger = s.docs.map(d => ({ id: d.id, ...d.data() })); UI.ledgerCo = c; }
  catch (e) { toast('Could not load the books: ' + (e.code || e.message)); S.ledger = []; }
  UI.ledgerLoading = false; redraw(); return S.ledger;
}
const L = () => (UI.ledgerCo === co() ? S.ledger || [] : []);
// every line with its transaction, filtered by date
const lines = (from, to) => L().filter(t => (!from || t.date >= from) && (!to || t.date <= to)).flatMap(t => (t.lines || []).map(l => ({ ...l, t })));
function balances(from, to) { const b = {}; for (const l of lines(from, to)) { b[l.acct] = (b[l.acct] || 0) + num(l.dr) - num(l.cr); } return b; }
const signed = (a, raw) => debitNormal(a.type) ? raw : -raw;

/* ---------- reports ---------- */
const yStart = () => today().slice(0, 4) + '-01-01';
function pl(from, to) {
  const b = balances(from, to); const rows = { income: [], cogs: [], expense: [] };
  for (const a of accts()) { const g = grpOf(a.type); if (!rows[g]) continue; const v = signed(a, b[a.id] || 0); if (Math.abs(v) > 0.004) rows[g].push([a, v]); }
  const sum = arr => arr.reduce((s, [, v]) => s + v, 0);
  const inc = sum(rows.income), cogs = sum(rows.cogs), exp = sum(rows.expense);
  return { rows, inc, cogs, gross: inc - cogs, exp, net: inc - cogs - exp };
}
function bs(asOf) {
  const b = balances('', asOf); const out = { asset: [], liab: [], equity: [] };
  for (const a of accts()) { const g = grpOf(a.type); if (!out[g]) continue; const v = signed(a, b[a.id] || 0); if (Math.abs(v) > 0.004) out[g].push([a, v]); }
  const earn = pl('', asOf).net; const sum = arr => arr.reduce((s, [, v]) => s + v, 0);
  return { ...out, earn, ta: sum(out.asset), tl: sum(out.liab), te: sum(out.equity) + earn };
}
function aging(kind) { // kind: 'ar' or 'ap'
  const t0 = today(); const rows = {};
  for (const t of L()) { if (kind === 'ar' ? t.type !== 'Invoice' : t.type !== 'Bill') continue; const open = num(t.open); if (open <= 0.004) continue;
    const days = Math.floor((new Date(t0) - new Date(t.due || t.date)) / 864e5); const k = days <= 0 ? 0 : days <= 30 ? 1 : days <= 60 ? 2 : days <= 90 ? 3 : 4;
    const r = rows[t.party || '—'] = rows[t.party || '—'] || [0, 0, 0, 0, 0, 0]; r[k] += open; r[5] += open; }
  return Object.entries(rows).sort((a, b) => b[1][5] - a[1][5]);
}

/* ---------- pages ---------- */
const TABS = [['home', 'Overview'], ['tx', 'Transactions'], ['coa', 'Chart of accounts'], ['reports', 'Reports'], ['import', 'Import']];
const head = (id, extra = '') => `<div class="pagehead"><div><h1>Books${co() ? ' · ' + esc(coById(co()).name) : ''}</h1><p class="lead">Double-entry accounting for each company, the QuickBooks way.</p></div><div class="row">${extra}<button class="btn s" data-act="bkReload">Reload</button></div></div>
  <div class="tabs">${TABS.filter(([k]) => k !== 'import' || isAdmin()).map(([k, l]) => `<a class="${k === id ? 'on' : ''}" href="#/books/${k}">${l}</a>`).join('')}</div>`;
const needCo = () => `<div class="empty">Choose one company in the box at the top to open its books.</div>`;
V.books = { title: 'Books', render(id = 'home') {
  if (!co()) return head(id) + needCo();
  if (UI.ledgerCo !== co() && !UI.ledgerLoading) { loadLedger(); }
  if (UI.ledgerLoading || UI.ledgerCo !== co()) return head(id) + '<div class="empty">Opening the books…</div>';
  if (!accts().length && id !== 'import') return head(id) + `<div class="card"><h2>No chart of accounts yet</h2><p>Start with a ready chart of accounts for a travel DMC (bank, receivables, payables, tour income, hotel and transport costs, salaries and more). You can rename or add accounts after.</p><button class="btn p" data-act="bkSeedCoa">Create the DMC chart of accounts</button>${isAdmin() ? ` <a class="btn" href="#/books/import">Or import from QuickBooks</a>` : ''}</div>`;
  return head(id, `<div class="bknew"><button class="btn p s" data-act="bkNewMenu">+ New</button>${UI.bkMenu ? `<div class="bkmenu">${['Invoice', 'Payment', 'Bill', 'Bill payment', 'Expense', 'Deposit', 'Transfer', 'Journal'].map(t => `<button data-act="bkNew" data-id="${t}">${t === 'Payment' ? 'Receive payment' : t === 'Bill payment' ? 'Pay bill' : t === 'Journal' ? 'Journal entry' : t}</button>`).join('')}</div>` : ''}</div>`) + (PAGES[id] || PAGES.home)();
} };

const PAGES = {
  home() { const p = pl(yStart(), today()); const b = balances('', today()); const banks = accts().filter(a => a.type === 'BANK');
    const ar = aging('ar'), ap = aging('ap'); const tot = x => x.reduce((s, [, r]) => s + r[5], 0), over = x => x.reduce((s, [, r]) => s + r[1] + r[2] + r[3] + r[4], 0);
    return `<div class="bkcards"><div class="card"><h3>Profit and loss · this year</h3><div class="bkbig ${p.net < 0 ? 'neg' : ''}">${m(p.net)}</div><div class="bkline"><span>Income</span><b>${m(p.inc)}</b></div><div class="bkline"><span>Cost of sales</span><b>${m(p.cogs)}</b></div><div class="bkline"><span>Expenses</span><b>${m(p.exp)}</b></div><a class="link" href="#/books/reports">Full report →</a></div>
    <div class="card"><h3>Money owed to you (A/R)</h3><div class="bkbig">${m(tot(ar))}</div><div class="bkline hot"><span>Overdue</span><b>${m(over(ar))}</b></div><div class="note">${ar.length} customers with open invoices</div><button class="link" data-act="bkRep" data-id="ar">Ageing report →</button></div>
    <div class="card"><h3>Money you owe (A/P)</h3><div class="bkbig">${m(tot(ap))}</div><div class="bkline ${over(ap) > 0 ? 'hot' : ''}"><span>Overdue</span><b>${m(over(ap))}</b></div><div class="note">${ap.length} suppliers with open bills</div><button class="link" data-act="bkRep" data-id="ap">Ageing report →</button></div></div>
    <div class="card"><h2>Bank accounts</h2>${table(['Account', 'Currency', 'Balance in books', ''], banks.map(a => `<tr><td><b>${esc(a.name)}</b></td><td>${esc(a.currency || cur())}</td><td class="num">${m(b[a.id] || 0)}</td><td class="num"><button class="btn s" data-act="bkReg" data-id="${esc(a.id)}">Register</button></td></tr>`), 'No bank accounts yet.')}</div>`; },

  tx() { const f = UI.bkf = UI.bkf || { type: '', q: '', from: '', to: '' };
    const list = L().filter(t => (!f.type || t.type === f.type) && (!f.from || t.date >= f.from) && (!f.to || t.date <= f.to) && (!f.q || `${t.no} ${t.party} ${t.memo}`.toLowerCase().includes(f.q.toLowerCase()))).sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.no || '').localeCompare(a.no || ''));
    const shown = list.slice(0, 300);
    return `<div class="card"><div class="row" style="flex-wrap:wrap;gap:8px"><select data-act-change="bkF" data-id="type" style="width:auto"><option value="">All types</option>${TX_TYPES.map(x => `<option ${x === f.type ? 'selected' : ''}>${x}</option>`).join('')}</select><input type="date" value="${esc(f.from)}" data-act-change="bkF" data-id="from" style="width:auto" aria-label="From"><input type="date" value="${esc(f.to)}" data-act-change="bkF" data-id="to" style="width:auto" aria-label="To"><input placeholder="Number, customer or supplier" value="${esc(f.q)}" data-act-change="bkF" data-id="q" style="max-width:280px"><span class="note">${list.length} transactions${list.length > 300 ? ' (showing the latest 300)' : ''}</span><span class="sp"></span><button class="btn s" data-act="bkExportTx">Export to Excel</button></div></div>
    <div class="card">${table(['Date', 'Type', 'No.', 'Customer / supplier', 'Memo', 'Amount', 'Open', ''], shown.map(t => `<tr class="click" data-act="bkOpen" data-id="${esc(t.id)}"><td class="note">${nice(t.date)}</td><td>${esc(t.type)}</td><td class="ref">${esc(t.no || '')}</td><td>${esc(t.party || '')}</td><td class="note">${esc((t.memo || '').slice(0, 60))}</td><td class="num">${m(t.total)}</td><td class="num">${['Invoice', 'Bill'].includes(t.type) ? (num(t.open) > 0.004 ? `<b class="${t.due && t.due < today() ? 'neg' : ''}">${m(t.open)}</b>` : '<span class="tag ok">Paid</span>') : ''}</td><td class="note">${t.source === 'quickbooks' ? 'QB' : ''}</td></tr>`), 'No transactions yet.')}</div>`; },

  coa() { const b = balances('', today());
    return `<div class="card"><div class="row"><span class="note">${accts().length} accounts</span><span class="sp"></span><button class="btn s p" data-act="bkAcct">+ New account</button></div>
    ${table(['Name', 'Type', 'Currency', 'Balance', ''], ATYPES.flatMap(([k]) => accts().filter(a => a.type === k).sort((x, y) => (x.name || '').localeCompare(y.name || '')).map(a => `<tr><td><b>${esc(a.name)}</b>${a.description ? `<div class="note">${esc(a.description)}</div>` : ''}</td><td>${esc(TINFO[a.type]?.label || a.type)}</td><td>${esc(a.currency || '')}</td><td class="num">${['asset', 'liab', 'equity'].includes(grpOf(a.type)) ? m(signed(a, b[a.id] || 0)) : ''}</td><td class="num"><button class="btn s" data-act="bkReg" data-id="${esc(a.id)}">${a.type === 'BANK' ? 'Register' : 'Ledger'}</button> <button class="btn s" data-act="bkAcct" data-id="${esc(a.id)}">Edit</button></td></tr>`)), 'No accounts.')}</div>`; },

  reports() { const r = UI.bkRep || 'pl'; const p = UI.bkp = UI.bkp || { from: yStart(), to: today() };
    const reps = [['pl', 'Profit and Loss'], ['plm', 'P&L by month'], ['bs', 'Balance Sheet'], ['tb', 'Trial balance'], ['ar', 'A/R ageing'], ['ap', 'A/P ageing'], ['gl', 'General ledger']];
    const body = REPORTS[r] ? REPORTS[r](p) : '';
    return `<div class="card"><div class="row" style="flex-wrap:wrap;gap:8px">${reps.map(([k, l]) => `<button class="btn s ${k === r ? 'p' : ''}" data-act="bkRep" data-id="${k}">${l}</button>`).join('')}</div>
    <div class="row" style="margin-top:10px;gap:8px">${r === 'bs' || r === 'tb' || r === 'ar' || r === 'ap' ? `<label class="inl">As of <input type="date" value="${esc(p.to)}" data-act-change="bkP" data-id="to"></label>` : `<label class="inl">From <input type="date" value="${esc(p.from)}" data-act-change="bkP" data-id="from"></label><label class="inl">To <input type="date" value="${esc(p.to)}" data-act-change="bkP" data-id="to"></label><button class="btn s" data-act="bkPeriod" data-id="ytd">This year</button><button class="btn s" data-act="bkPeriod" data-id="ly">Last year</button><button class="btn s" data-act="bkPeriod" data-id="all">All dates</button>`}<span class="sp"></span><button class="btn s" data-act="bkExportRep">Export to Excel</button><button class="btn s" data-act="bkPrint">Print / PDF</button></div></div>
    <div class="card bkrep" id="bkRepBody"><div class="bkrh"><b>${esc(coById(co()).name)}</b><h2>${esc((reps.find(x => x[0] === r) || [])[1] || '')}</h2><span class="note">${r === 'bs' || r === 'tb' || r === 'ar' || r === 'ap' ? 'As of ' + nice(p.to) : (p.from ? nice(p.from) : 'All dates') + ' – ' + nice(p.to)}</span></div>${body}</div>`; },

  import() { if (!isAdmin()) return '<div class="empty">Only the admin can import.</div>';
    return `<div class="card"><h2>Import from QuickBooks</h2><p>The QuickBooks history for this company is brought in by Claude from your QuickBooks account: chart of accounts, every transaction with its lines, invoices with open balances, customers and suppliers. Imported items are marked QB.</p><p class="note">${L().filter(t => t.source === 'quickbooks').length} QuickBooks transactions in these books.</p>${L().some(t => t.source === 'quickbooks') ? `<button class="btn d s" data-act="bkWipeQB">Remove the QuickBooks import from this company</button>` : ''}</div>`; },
};

/* report bodies */
const repTable = (rows, total) => `<table class="tbl bkt">${rows.join('')}${total || ''}</table>`;
const sec = (title, items, totLabel, tot) => `<tr class="bksec"><td colspan="2">${esc(title)}</td></tr>${items.map(([a, v]) => `<tr><td class="ind"><button class="link" data-act="bkReg" data-id="${esc(a.id)}">${esc(a.name)}</button></td><td class="num">${m(v)}</td></tr>`).join('')}<tr class="bktot"><td>${esc(totLabel)}</td><td class="num">${m(tot)}</td></tr>`;
const REPORTS = {
  pl(p) { const r = pl(p.from, p.to); return repTable([sec('Income', r.rows.income, 'Total income', r.inc), sec('Cost of sales', r.rows.cogs, 'Total cost of sales', r.cogs), `<tr class="bkgrand"><td>Gross profit</td><td class="num">${m(r.gross)}</td></tr>`, sec('Expenses', r.rows.expense, 'Total expenses', r.exp)], `<tr class="bkgrand"><td>Net profit</td><td class="num ${r.net < 0 ? 'neg' : ''}">${m(r.net)}</td></tr>`); },
  plm(p) { const from = p.from || (L().map(t => t.date).sort()[0] || yStart()); const months = []; let d = new Date(from.slice(0, 7) + '-01T12:00:00'); const end = new Date(p.to + 'T12:00:00'); while (d <= end && months.length < 36) { months.push(d.toISOString().slice(0, 7)); d.setMonth(d.getMonth() + 1); }
    const cols = months.map(mo => { const last = new Date(mo + '-01T12:00:00'); last.setMonth(last.getMonth() + 1); last.setDate(0); return pl(mo + '-01', last.toISOString().slice(0, 10)); });
    const cell = v => `<td class="num">${Math.abs(v) > 0.004 ? m(v) : ''}</td>`;
    return `<div class="scroll"><table class="tbl bkt"><tr><th></th>${months.map(mo => `<th class="num">${mo}</th>`).join('')}</tr><tr><td>Income</td>${cols.map(c => cell(c.inc)).join('')}</tr><tr><td>Cost of sales</td>${cols.map(c => cell(c.cogs)).join('')}</tr><tr class="bktot"><td>Gross profit</td>${cols.map(c => cell(c.gross)).join('')}</tr><tr><td>Expenses</td>${cols.map(c => cell(c.exp)).join('')}</tr><tr class="bkgrand"><td>Net profit</td>${cols.map(c => cell(c.net)).join('')}</tr></table></div>`; },
  bs(p) { const r = bs(p.to); return repTable([sec('Assets', r.asset, 'Total assets', r.ta), sec('Liabilities', r.liab, 'Total liabilities', r.tl), sec('Equity', [...r.equity, [{ id: '', name: 'Profit for all periods (retained)' }, r.earn]], 'Total equity', r.te)], `<tr class="bkgrand"><td>Total liabilities and equity</td><td class="num">${m(r.tl + r.te)}</td></tr>${Math.abs(r.ta - r.tl - r.te) > 1 ? `<tr><td colspan="2" class="neg">Out of balance by ${m(r.ta - r.tl - r.te)}</td></tr>` : ''}`); },
  tb(p) { const b = balances('', p.to); let dr = 0, cr = 0; const rows = accts().map(a => { const v = b[a.id] || 0; if (Math.abs(v) < 0.005) return ''; if (v > 0) dr += v; else cr -= v; return `<tr><td>${esc(a.name)}</td><td class="num">${v > 0 ? m(v) : ''}</td><td class="num">${v < 0 ? m(-v) : ''}</td></tr>`; });
    return `<table class="tbl bkt"><tr><th></th><th class="num">Debit</th><th class="num">Credit</th></tr>${rows.join('')}<tr class="bkgrand"><td>Total</td><td class="num">${m(dr)}</td><td class="num">${m(cr)}</td></tr></table>`; },
  ar() { return ageTable(aging('ar'), 'Customer'); },
  ap() { return ageTable(aging('ap'), 'Supplier'); },
  gl(p) { const a = acctById(UI.bkGl) || accts()[0]; if (!a?.id) return ''; return `<div class="row" style="margin-bottom:10px"><select data-act-change="bkGl">${accts().map(x => `<option value="${esc(x.id)}" ${x.id === a.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div>` + register(a, p.from, p.to); },
};
function ageTable(rows, who) { const t = [0, 0, 0, 0, 0, 0]; rows.forEach(([, r]) => r.forEach((v, i) => t[i] += v));
  return `<table class="tbl bkt"><tr><th>${who}</th><th class="num">Current</th><th class="num">1–30</th><th class="num">31–60</th><th class="num">61–90</th><th class="num">Over 90</th><th class="num">Total</th></tr>${rows.map(([n, r]) => `<tr><td>${esc(n)}</td>${r.map((v, i) => `<td class="num ${i >= 3 && v > 0 ? 'neg' : ''}">${v > 0.004 ? m(v) : ''}</td>`).join('')}</tr>`).join('')}<tr class="bkgrand"><td>Total</td>${t.map(v => `<td class="num">${m(v)}</td>`).join('')}</tr></table>`; }
function register(a, from, to) {
  const all = lines('', to).filter(l => l.acct === a.id).sort((x, y) => (x.t.date || '').localeCompare(y.t.date || ''));
  let bal = 0; const rows = [];
  for (const l of all) { bal += signed(a, num(l.dr) - num(l.cr)); if (from && l.t.date < from) continue; rows.push(`<tr class="click" data-act="bkOpen" data-id="${esc(l.t.id)}"><td class="note">${nice(l.t.date)}</td><td>${esc(l.t.type)}</td><td class="ref">${esc(l.t.no || '')}</td><td>${esc(l.t.party || '')}</td><td class="note">${esc((l.desc || l.t.memo || '').slice(0, 50))}</td><td class="num">${num(l.dr) ? m(l.dr) : ''}</td><td class="num">${num(l.cr) ? m(l.cr) : ''}</td><td class="num">${m(bal)}</td></tr>`); }
  return `<h3 style="margin:0 0 8px">${esc(a.name)} <span class="sub">${esc(TINFO[a.type]?.label || '')}</span></h3><div class="scroll"><table class="tbl bkt"><tr><th>Date</th><th>Type</th><th>No.</th><th>Name</th><th>Memo</th><th class="num">Debit</th><th class="num">Credit</th><th class="num">Balance</th></tr>${rows.reverse().join('') || '<tr><td colspan="8" class="empty">No entries in this period.</td></tr>'}</table></div>`;
}

/* ---------- entering transactions ---------- */
// simple forms post balanced lines; the journal entry form takes any lines
const acctOpts = (sel, types) => accts().filter(a => !types || types.includes(a.type) || types.includes(grpOf(a.type))).sort((x, y) => (x.name || '').localeCompare(y.name || '')).map(a => `<option value="${esc(a.id)}" ${a.id === sel ? 'selected' : ''}>${esc(a.name)}</option>`).join('');
const firstOf = t => (accts().find(a => a.type === t) || {}).id || '';
function txForm(type, t = {}) {
  const ln = t.lines?.length ? t.lines : [{ acct: '', desc: '', dr: '', cr: '' }, { acct: '', desc: '', dr: '', cr: '' }];
  const partyList = type === 'Invoice' || type === 'Payment' || type === 'Credit note' ? (S.agents || []).map(a => a.name) : (S.suppliers || []).map(s => s.name);
  const base = `<div class="grid"><label>Date<input id="bt_date" type="date" value="${esc(t.date || today())}"></label><label>No.<input id="bt_no" value="${esc(t.no || '')}" placeholder="Automatic if empty"></label>${type !== 'Journal' && type !== 'Transfer' ? `<label>${type === 'Invoice' || type === 'Payment' || type === 'Credit note' ? 'Customer / agent' : 'Supplier / payee'}<input id="bt_party" list="bt_pl" value="${esc(t.party || '')}"><datalist id="bt_pl">${[...new Set(partyList)].slice(0, 3000).map(n => `<option value="${esc(n)}">`).join('')}</datalist></label>` : ''}${type === 'Invoice' || type === 'Bill' ? `<label>Due date<input id="bt_due" type="date" value="${esc(t.due || today())}"></label>` : ''}</div>`;
  let body = '';
  if (type === 'Journal') body = `<table class="tbl" id="bt_lines"><tr><th>Account</th><th>Description</th><th class="num">Debit</th><th class="num">Credit</th></tr>${ln.map((l, i) => `<tr><td><select class="bl_a"><option value=""></option>${acctOpts(l.acct)}</select></td><td><input class="bl_d" value="${esc(l.desc || '')}"></td><td><input class="bl_dr num" type="number" step="any" value="${esc(l.dr || '')}"></td><td><input class="bl_cr num" type="number" step="any" value="${esc(l.cr || '')}"></td></tr>`).join('')}</table><button class="btn s" data-act="bkAddLine">+ Line</button>`;
  else {
    const [aLab, aTypes, aDef, bLab, bTypes, bDef] = {
      Invoice: ['Income account', ['income'], firstOf('INCOME'), 'Receivable account', ['ACCOUNTS_RECEIVABLE'], firstOf('ACCOUNTS_RECEIVABLE')],
      'Credit note': ['Income account', ['income'], firstOf('INCOME'), 'Receivable account', ['ACCOUNTS_RECEIVABLE'], firstOf('ACCOUNTS_RECEIVABLE')],
      Payment: ['Deposit to', ['BANK', 'OTHER_CURRENT_ASSET'], firstOf('BANK'), 'From receivable account', ['ACCOUNTS_RECEIVABLE'], firstOf('ACCOUNTS_RECEIVABLE')],
      Bill: ['Cost or expense account', ['cogs', 'expense', 'asset'], firstOf('COST_OF_GOODS_SOLD'), 'Payable account', ['ACCOUNTS_PAYABLE'], firstOf('ACCOUNTS_PAYABLE')],
      'Bill payment': ['Payable account', ['ACCOUNTS_PAYABLE'], firstOf('ACCOUNTS_PAYABLE'), 'Paid from', ['BANK', 'CREDIT_CARD'], firstOf('BANK')],
      Expense: ['Expense account', ['cogs', 'expense'], firstOf('EXPENSE'), 'Paid from', ['BANK', 'CREDIT_CARD'], firstOf('BANK')],
      Deposit: ['Deposit to', ['BANK'], firstOf('BANK'), 'Received for (account)', null, firstOf('OTHER_INCOME')],
      Transfer: ['To account', ['BANK', 'CREDIT_CARD', 'OTHER_CURRENT_ASSET'], '', 'From account', ['BANK', 'CREDIT_CARD', 'OTHER_CURRENT_ASSET'], firstOf('BANK')],
    }[type];
    const open = type === 'Payment' || type === 'Bill payment' ? L().filter(x => x.type === (type === 'Payment' ? 'Invoice' : 'Bill') && num(x.open) > 0.004 && (!t.party || x.party === t.party)).sort((a, b) => (a.date || '').localeCompare(b.date || '')) : [];
    body = `<div class="grid"><label>${aLab}<select id="bt_a"><option value=""></option>${acctOpts(t._a || aDef, aTypes)}</select></label><label>${bLab}<select id="bt_b"><option value=""></option>${acctOpts(t._b || bDef, bTypes)}</select></label><label>Amount (${esc(cur())})<input id="bt_amt" type="number" step="any" value="${esc(t.total || '')}"></label></div><label style="display:block;margin-top:10px">Memo<input id="bt_memo" value="${esc(t.memo || '')}"></label>
    ${open.length ? `<h3 class="vzh">Apply to open ${type === 'Payment' ? 'invoices' : 'bills'}</h3><div class="scroll" style="max-height:220px"><table class="tbl">${open.slice(0, 200).map(x => `<tr><td><label class="rh-chk"><input type="checkbox" class="bt_apply" value="${esc(x.id)}" data-open="${num(x.open)}"> ${esc(x.no || '')}</label></td><td>${esc(x.party || '')}</td><td class="note">${nice(x.date)}</td><td class="num">${m(x.open)}</td></tr>`).join('')}</table></div><p class="note">Ticked items are paid in date order up to the amount.</p>` : (type === 'Payment' || type === 'Bill payment' ? '<p class="note">Type the name first to see its open items.</p>' : '')}`;
  }
  return base + body + `<div class="row" style="margin-top:14px"><span class="sp"></span><button class="btn" data-act="closeModal">Cancel</button><button class="btn p" data-act="bkSave" data-id="${esc(type)}">Save ${esc(type === 'Journal' ? 'journal entry' : type.toLowerCase())}</button></div>`;
}
const DRCR = { Invoice: ['b', 'a'], 'Credit note': ['a', 'b'], Payment: ['a', 'b'], Bill: ['a', 'b'], 'Bill payment': ['a', 'b'], Expense: ['a', 'b'], Deposit: ['a', 'b'], Transfer: ['a', 'b'] }; // which picked account is debited, which credited

/* transaction view */
function txView(t) {
  const dr = (t.lines || []).reduce((s, l) => s + num(l.dr), 0), cr = (t.lines || []).reduce((s, l) => s + num(l.cr), 0);
  return `<div class="kv">${[['Date', nice(t.date)], ['Type', t.type], ['No.', t.no], ['Name', t.party], ['Due', t.due ? nice(t.due) : ''], ['Open balance', ['Invoice', 'Bill'].includes(t.type) ? m(t.open) : ''], ['Memo', t.memo], ['Source', t.source === 'quickbooks' ? 'Imported from QuickBooks' : 'Entered in the CRM']].filter(x => x[1]).map(([k, v]) => `<div><span>${k}</span><b>${esc(v)}</b></div>`).join('')}</div>
  <table class="tbl bkt" style="margin-top:12px"><tr><th>Account</th><th>Description</th><th class="num">Debit</th><th class="num">Credit</th></tr>${(t.lines || []).map(l => `<tr><td>${esc(acctById(l.acct).name || l.name || '')}</td><td class="note">${esc(l.desc || '')}</td><td class="num">${num(l.dr) ? m(l.dr) : ''}</td><td class="num">${num(l.cr) ? m(l.cr) : ''}</td></tr>`).join('')}<tr class="bktot"><td colspan="2">Total</td><td class="num">${m(dr)}</td><td class="num">${m(cr)}</td></tr></table>
  ${isAdmin() ? `<div class="row" style="margin-top:12px"><span class="sp"></span><button class="btn d s" data-act="bkDel" data-id="${esc(t.id)}">Delete transaction</button></div>` : ''}`;
}

/* ---------- actions ---------- */
export const BOOKS_A = {
  bkReload() { loadLedger(true); },
  bkNewMenu() { UI.bkMenu = !UI.bkMenu; redraw(); },
  bkNew(type) { UI.bkMenu = false; UI.bkType = type; redraw(); openModal((type === 'Payment' ? 'Receive payment' : type === 'Bill payment' ? 'Pay bill' : type === 'Journal' ? 'Journal entry' : 'New ' + type.toLowerCase()), txForm(type)); },
  bkAddLine() { const tb = $('#bt_lines'); if (!tb) return; const r = tb.rows[1].cloneNode(true); r.querySelectorAll('input').forEach(i => i.value = ''); r.querySelector('select').value = ''; tb.appendChild(r); },
  async bkSave(type, btn) {
    const v = id => ($('#' + id)?.value || '').trim(); const date = v('bt_date'); if (!date) { toast('Add the date'); return; }
    let lines = [], total = 0;
    if (type === 'Journal') { lines = [...document.querySelectorAll('#bt_lines tr')].slice(1).map(r => ({ acct: r.querySelector('.bl_a').value, desc: r.querySelector('.bl_d').value.trim(), dr: num(r.querySelector('.bl_dr').value), cr: num(r.querySelector('.bl_cr').value) })).filter(l => l.acct && (l.dr || l.cr));
      const d = lines.reduce((s, l) => s + l.dr, 0), c = lines.reduce((s, l) => s + l.cr, 0); if (!lines.length || Math.abs(d - c) > 0.005) { toast('Debits and credits must be equal'); return; } total = d; }
    else { const a = v('bt_a'), b = v('bt_b'), amt = num(v('bt_amt')); if (!a || !b || amt <= 0) { toast('Choose both accounts and the amount'); return; } if (a === b) { toast('Choose two different accounts'); return; }
      const [d, c] = DRCR[type]; const acc = { a, b }; lines = [{ acct: acc[d], desc: v('bt_memo'), dr: amt, cr: 0 }, { acct: acc[c], desc: v('bt_memo'), dr: 0, cr: amt }]; total = amt; }
    const t = { company: co(), date, type, no: v('bt_no'), party: v('bt_party'), memo: v('bt_memo'), due: v('bt_due') || '', lines: lines.map(l => ({ ...l, name: acctById(l.acct).name || '' })), total, source: 'crm', createdBy: S.user?.uid || '', createdAt: new Date().toISOString() };
    if (type === 'Invoice' || type === 'Bill') t.open = total;
    if (!t.no) t.no = await nextNo('bk_' + co() + '_' + type.replace(/\W/g, ''), ({ Invoice: 'INV-', Bill: 'BILL-', Payment: 'RCPT-', 'Bill payment': 'PAY-', Expense: 'EXP-', Journal: 'JE-', Deposit: 'DEP-', Transfer: 'TRF-', 'Credit note': 'CN-' })[type] || 'TX-', 1000);
    btn.disabled = true;
    try { const ref = doc(collection(db, 'ledger')); const batch = writeBatch(db); batch.set(ref, t);
      if (type === 'Payment' || type === 'Bill payment') { let left = total; for (const c of document.querySelectorAll('.bt_apply:checked')) { if (left <= 0) break; const x = L().find(z => z.id === c.value); if (!x) continue; const pay = Math.min(left, num(x.open)); left -= pay; x.open = +(num(x.open) - pay).toFixed(2); batch.update(doc(db, 'ledger', x.id), { open: x.open }); } }
      await batch.commit(); S.ledger.push({ id: ref.id, ...t }); closeModal(); toast(type + ' saved'); redraw();
    } catch (e) { toast('Could not save: ' + (e.code || e.message)); btn.disabled = false; }
  },
  bkOpen(id) { const t = L().find(x => x.id === id); if (!t) return; openModal(`${t.type} ${t.no || ''}`, txView(t)); },
  async bkDel(id, btn) { if (!confirmBtn(btn, 'Click again to delete')) return; try { await deleteDoc(doc(db, 'ledger', id)); S.ledger = S.ledger.filter(x => x.id !== id); closeModal(); toast('Deleted'); redraw(); } catch (e) { toast('Could not delete: ' + (e.code || e.message)); } },
  bkF(k, el) { UI.bkf = { ...(UI.bkf || {}), [k]: el.value }; redraw(); },
  bkP(k, el) { UI.bkp = { ...(UI.bkp || {}), [k]: el.value }; redraw(); },
  bkPeriod(id) { const y = +today().slice(0, 4); UI.bkp = id === 'ytd' ? { from: y + '-01-01', to: today() } : id === 'ly' ? { from: (y - 1) + '-01-01', to: (y - 1) + '-12-31' } : { from: '', to: today() }; redraw(); },
  bkRep(id) { UI.bkRep = id; if (!location.hash.startsWith('#/books/reports')) location.hash = '#/books/reports'; else redraw(); },
  bkGl(_, el) { UI.bkGl = el.value; redraw(); },
  bkReg(id) { UI.bkGl = id; UI.bkRep = 'gl'; UI.bkp = { from: '', to: today() }; if (!location.hash.startsWith('#/books/reports')) location.hash = '#/books/reports'; else redraw(); },
  bkPrint() { const el = $('#bkRepBody'); if (!el) return; const w = window.open('', '_blank'); if (!w) { toast('Allow pop-ups to print'); return; } w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(document.title)}</title><style>body{font-family:Arial,sans-serif;font-size:10.5pt;color:#1d2b38}table{width:100%;border-collapse:collapse}td,th{padding:4px 8px;border-bottom:1px solid #e3e8ee;text-align:left}.num{text-align:right}.bksec td{font-weight:bold;padding-top:12px}.bktot td{font-weight:bold;border-top:1px solid #999}.bkgrand td{font-weight:bold;border-top:2px solid #3C79A9;font-size:11.5pt}.ind{padding-left:22px}.neg{color:#A83E3B}button{all:unset}.bkrh{text-align:center;margin-bottom:12px}.bkrh h2{margin:4px 0;color:#2C5C82}</style></head><body>${el.innerHTML}<script>onload=()=>print()<\/script></body></html>`); w.document.close(); },
  bkExportRep() { const el = $('#bkRepBody table'); if (!el) return; const rows = [...el.rows].map(r => [...r.cells].map(c => c.innerText.trim())); download(`${(coById(co()).short || 'books')}-${UI.bkRep || 'pl'}-${today()}.csv`, csv(rows)); },
  bkExportTx() { const f = UI.bkf || {}; const rows = [['Date', 'Type', 'No.', 'Name', 'Memo', 'Account', 'Description', 'Debit', 'Credit']];
    for (const t of L().filter(t => (!f.type || t.type === f.type) && (!f.from || t.date >= f.from) && (!f.to || t.date <= f.to)).sort((a, b) => (a.date || '').localeCompare(b.date || ''))) for (const l of t.lines || []) rows.push([t.date, t.type, t.no || '', t.party || '', t.memo || '', acctById(l.acct).name || l.name || '', l.desc || '', num(l.dr) || '', num(l.cr) || '']);
    download(`${(coById(co()).short || 'books')}-transactions-${today()}.csv`, csv(rows)); },
  bkAcct(id) { const a = id ? acctById(id) : { type: 'EXPENSE', currency: cur() };
    openModal(id ? 'Edit account' : 'New account', `<div class="grid"><label>Name<input id="ba_name" value="${esc(a.name || '')}"></label><label>Type<select id="ba_type">${ATYPES.map(([k, l]) => `<option value="${k}" ${k === a.type ? 'selected' : ''}>${l}</option>`).join('')}</select></label><label>Currency<input id="ba_cur" value="${esc(a.currency || cur())}"></label></div><label style="display:block;margin-top:10px">Description<input id="ba_desc" value="${esc(a.description || '')}"></label><div class="row" style="margin-top:14px"><span class="sp"></span><button class="btn" data-act="closeModal">Cancel</button><button class="btn p" data-act="bkAcctSave" data-id="${esc(id || '')}">Save account</button></div>`); },
  async bkAcctSave(id) { const name = $('#ba_name').value.trim(); if (!name) { toast('Add the account name'); return; } if (!id && accts().some(a => a.name.toLowerCase() === name.toLowerCase())) { toast('This account already exists'); return; }
    const rec = { ...(id ? acctById(id) : {}), company: co(), name, type: $('#ba_type').value, currency: $('#ba_cur').value.trim() || cur(), description: $('#ba_desc').value.trim(), updatedAt: new Date().toISOString() }; delete rec.id;
    try { const ref = id ? doc(db, 'accounts', id) : doc(collection(db, 'accounts')); await setDoc(ref, rec); closeModal(); toast('Account saved'); } catch (e) { toast('Could not save: ' + (e.code || e.message)); } },
  async bkSeedCoa(_, btn) { btn.disabled = true; try { const b = writeBatch(db); for (const [name, type] of DMC_COA) b.set(doc(collection(db, 'accounts')), { company: co(), name, type, currency: cur(), updatedAt: new Date().toISOString() }); await b.commit(); toast('Chart of accounts created'); } catch (e) { toast('Could not create: ' + (e.code || e.message)); btn.disabled = false; } },
  async bkWipeQB(_, btn) { if (!confirmBtn(btn, 'Click again to remove every QuickBooks transaction from this company')) return; btn.disabled = true;
    const ids = L().filter(t => t.source === 'quickbooks').map(t => t.id); for (let i = 0; i < ids.length; i += 400) { const b = writeBatch(db); ids.slice(i, i + 400).forEach(id => b.delete(doc(db, 'ledger', id))); await b.commit(); } toast('Removed'); loadLedger(true); },
};

/* ---------- Finance tabs: company expenses and payroll (registered on V so staff.js needs no import) ---------- */
const monthName = ym => new Date(ym + '-15T12:00:00').toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
const isExp = a => grpOf(a.type) === 'expense';
const staffOf = c => (S.employees || []).filter(e => (e.status || 'Active') !== 'Left' && (e.company || '') === c);
const payOf = e => num(e.salary) + num(e.allowances);
const inCoCur = (v, c) => { if (!c || c === cur()) return v; const r = cfg().fx || {}; const a = num(r[c]), b = num(r[cur()]); return a && b ? v * a / b : NaN; };
V.finExtra = {
  expenses() {
    if (!co()) return needCo();
    if (UI.ledgerCo !== co() && !UI.ledgerLoading) loadLedger();
    if (UI.ledgerLoading || UI.ledgerCo !== co()) return '<div class="empty">Opening the books…</div>';
    if (!accts().length) return `<p>This company has no chart of accounts yet.</p><a class="btn p" href="#/books/home">Set up the books</a>`;
    const ym = today().slice(0, 7), yr = today().slice(0, 4);
    const rows = L().flatMap(t => (t.lines || []).filter(l => num(l.dr) > 0 && isExp(acctById(l.acct))).map(l => ({ t, l, a: acctById(l.acct) }))).sort((x, y) => (y.t.date || '').localeCompare(x.t.date || ''));
    const by = {}; rows.filter(x => (x.t.date || '').startsWith(yr)).forEach(x => { const k = x.a.name || '—'; by[k] = by[k] || [0, 0]; by[k][1] += num(x.l.dr); if ((x.t.date || '').startsWith(ym)) by[k][0] += num(x.l.dr); });
    const list = Object.entries(by).sort((a, b) => b[1][1] - a[1][1]); const tm = list.reduce((s, [, v]) => s + v[0], 0), ty = list.reduce((s, [, v]) => s + v[1], 0);
    return `<div class="qbbar"><div class="qbseg"><div class="qbv">${m(tm)}</div><div class="note">Expenses in ${esc(monthName(ym))}</div><div class="qbline bad" style="width:${ty ? Math.max(4, tm / ty * 100) : 4}%"></div></div><div class="qbseg"><div class="qbv">${m(ty)}</div><div class="note">Expenses in ${yr}</div><div class="qbline gr" style="width:100%"></div></div></div>
    <div class="row" style="margin:14px 0 8px"><span class="note">Salaries, rent, utilities, visas, marketing, software and other running costs of ${esc(coById(co()).name || '')}</span><span class="sp"></span><button class="btn p" data-act="bkNew" data-id="Expense">+ Add expense</button><button class="btn" data-act="bkNew" data-id="Bill">+ Add bill</button></div>
    <div class="g2"><div>${table(['Category', 'This month ', yr + ' '], list.map(([n, v]) => `<tr><td><b>${esc(n)}</b></td><td class="num">${v[0] ? m(v[0]) : ''}</td><td class="num"><b>${m(v[1])}</b></td></tr>`), 'No expenses recorded yet.')}</div>
    <div>${table(['Date', 'Payee', 'Category', 'Amount '], rows.slice(0, 60).map(x => `<tr class="click" data-act="bkOpen" data-id="${esc(x.t.id)}"><td class="note">${nice(x.t.date)}</td><td>${esc(x.t.party || x.t.memo || x.t.type)}</td><td>${esc(x.a.name || '')}</td><td class="num"><b>${m(x.l.dr)}</b></td></tr>`), 'No expenses recorded yet.')}</div></div>`;
  },
  payroll() {
    if (!co()) return needCo();
    if (!UI.canHR) return '<p class="note">Payroll needs access to HR. Ask the admin to add the HR section to your user.</p>';
    if (UI.ledgerCo !== co() && !UI.ledgerLoading) loadLedger();
    const ym = UI.payMonth || today().slice(0, 7); const team = staffOf(co()).sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    const tot = team.reduce((s, e) => s + inCoCur(payOf(e), e.salaryCur || cur()), 0); const done = L().find(t => t.payroll === ym);
    return `<div class="row" style="margin-bottom:10px"><label class="inl">Month <input type="month" value="${esc(ym)}" data-act-change="payMonth"></label><span class="sp"></span>${done ? `<span class="qbst ok">Salaries for ${esc(monthName(ym))} recorded · ${esc(done.no || '')}</span>` : `<button class="btn p" data-act="payRecord" ${team.length ? '' : 'disabled'}>Record ${esc(monthName(ym))} salaries · ${m(tot)}</button>`}</div>
    ${table(['Employee', 'Position', 'Basic salary', 'Allowances', 'Total', `In ${cur()}`], team.map(e => `<tr class="click" data-go="employee/${esc(e.id)}"><td><b>${esc(e.name || '')}</b></td><td>${esc(e.position || '')}</td><td class="num">${esc(fmt(num(e.salary), e.salaryCur || cur()))}</td><td class="num">${num(e.allowances) ? esc(fmt(num(e.allowances), e.salaryCur || cur())) : ''}</td><td class="num"><b>${esc(fmt(payOf(e), e.salaryCur || cur()))}</b></td><td class="num">${m(inCoCur(payOf(e), e.salaryCur || cur()))}</td></tr>`).concat(team.length ? [`<tr style="font-weight:700;border-top:2px solid #333"><td colspan="5">Total payroll per month</td><td class="num">${m(tot)}</td></tr>`] : []), 'No staff on this company. Set the employer company on each employee in HR.')}
    <p class="note">Salaries come from each employee's HR file. Recording a month posts one expense to Salaries & wages, paid from the bank, at today's exchange rate.</p>`;
  }
};
Object.assign(BOOKS_A, {
  payMonth(_, el) { UI.payMonth = el?.value || ''; redraw(); },
  async payRecord(_, btn) {
    const ym = UI.payMonth || today().slice(0, 7); const team = staffOf(co()); if (!team.length) return;
    const sal = (accts().find(a => /salar|wage/i.test(a.name || '') && isExp(a)) || {}).id, bank = firstOf('BANK');
    if (!sal || !bank) { toast('Add a "Salaries & wages" expense account and a bank account in Books first'); return; }
    const lines = team.map(e => ({ acct: sal, name: acctById(sal).name, desc: `${e.name} – ${monthName(ym)}`, dr: Math.round(inCoCur(payOf(e), e.salaryCur || cur()) * 100) / 100, cr: 0 })).filter(l => l.dr > 0);
    if (lines.some(l => isNaN(l.dr))) { toast('An exchange rate is missing for a salary currency'); return; }
    const total = Math.round(lines.reduce((s, l) => s + l.dr, 0) * 100) / 100; lines.push({ acct: bank, name: acctById(bank).name, desc: 'Salaries ' + monthName(ym), dr: 0, cr: total });
    btn.disabled = true;
    try { const no = await nextNo('bk_' + co() + '_Expense', 'EXP-', 1000); const t = { company: co(), date: ym === today().slice(0, 7) ? today() : ym + '-28', type: 'Expense', no, party: 'Staff salaries', memo: 'Salaries ' + monthName(ym), lines, total, payroll: ym, source: 'crm', createdBy: S.user?.uid || '', createdAt: new Date().toISOString() };
      const ref = doc(collection(db, 'ledger')); await setDoc(ref, t); (S.ledger = S.ledger || []).push({ id: ref.id, ...t }); toast('Salaries recorded'); redraw(); }
    catch (e) { btn.disabled = false; toast('Could not save: ' + (e.code || e.message)); }
  }
});
