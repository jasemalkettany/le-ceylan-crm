// Hotels report: every hotel by country (one tab each) and by area, with what is missing. Always live from the CRM,
// and downloads as an Excel file with one sheet per country.
import { S, UI, esc, today, table } from './core.js';
import { V } from './staff.js';

const norm = c => /bali|indonesia/i.test(c || '') ? 'Indonesia' : (c || '(no country)');
const fmtD = d => d ? new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '';
export function hotelRows() {
  const t = today(), end = String(new Date().getFullYear()) + '-12-31';
  const rates = S.rates || [], byS = {}; rates.forEach(r => { if (r.supplierId) (byS[r.supplierId] = byS[r.supplierId] || []).push(r); });
  return (S.suppliers || []).filter(s => s.type === 'Hotel').map(h => { const rs = byS[h.id] || []; const until = rs.reduce((m, r) => (r.validTo || '') > m ? r.validTo : m, '');
    const miss = [!h.destination && 'country', !h.city && 'area', !rs.length && 'rates', rs.length && until && until < t && 'rates expired', rs.length && until && until >= t && until <= end && 'new rates (end ' + fmtD(until) + ')', !h.address && 'address', !h.phone && 'phone'].filter(Boolean);
    return { country: norm(h.destination), area: h.city || '(area not set)', name: h.name || '', id: h.id, lines: rs.length, until, address: h.address || '', phone: h.phone || '', missing: miss.join(', ') }; })
    .sort((a, b) => a.country.localeCompare(b.country) || a.area.localeCompare(b.area) || a.name.localeCompare(b.name));
}
V.hotelReport = { title: 'Hotels report', render() {
  const rows = hotelRows(); const cs = [...new Set(rows.map(r => r.country))]; const c = UI.hrC && cs.includes(UI.hrC) ? UI.hrC : cs.includes('Sri Lanka') ? 'Sri Lanka' : cs[0];
  const mine = rows.filter(r => r.country === c); const areas = [...new Set(mine.map(r => r.area))];
  const n = k => mine.filter(r => r.missing.includes(k)).length;
  return `<div class="pagehead"><div><h1>Hotels report</h1><p class="lead">Every hotel by country and area, with what is missing. Always up to date.</p></div><button class="btn p" data-act="hrXlsx">⬇ Download Excel</button></div>
  <div class="segm" style="margin-bottom:10px;flex-wrap:wrap">${cs.map(x => `<button class="${x === c ? 'on' : ''}" data-act="hrCountry" data-id="${esc(x)}">${esc(x)} (${rows.filter(r => r.country === x).length})</button>`).join('')}</div>
  <div class="strip"><div><span>Hotels</span><b>${mine.length}</b></div><div><span>Areas</span><b>${areas.length}</b></div><div><span>No rates</span><b>${mine.filter(r => !r.lines).length}</b></div><div><span>New rates needed</span><b>${n('new rates') + n('expired')}</b></div><div><span>No address</span><b>${n('address')}</b></div></div>
  ${areas.map(a => `<div class="card"><h2>${esc(a)} <span class="sub">${mine.filter(r => r.area === a).length} hotels</span></h2>${table(['Hotel', "What's missing", 'Rate lines', 'Rates valid until'], mine.filter(r => r.area === a).map(r => `<tr class="click" data-go="supplier/${esc(r.id)}"><td><b>${esc(r.name)}</b></td><td>${r.missing ? `<span class="note" style="color:#B45309">${esc(r.missing)}</span>` : '<span class="note">complete</span>'}</td><td class="num">${r.lines}</td><td>${esc(fmtD(r.until))}</td></tr>`))}</div>`).join('')}`;
} };
export const HRPT_A = {
  hrCountry(c) { UI.hrC = c; window.LC?.render?.(); },
  async hrXlsx() { const XLSX = await import('xlsx'); const rows = hotelRows(); const wb = XLSX.utils.book_new();
    for (const c of [...new Set(rows.map(r => r.country))]) { const ws = XLSX.utils.aoa_to_sheet([['Area', 'Hotel', "What's missing", 'Rate lines', 'Rates valid until', 'Address', 'Phone'], ...rows.filter(r => r.country === c).map(r => [r.area, r.name, r.missing, r.lines, r.until, r.address, r.phone])]); ws['!cols'] = [{ wch: 22 }, { wch: 38 }, { wch: 40 }, { wch: 10 }, { wch: 14 }, { wch: 40 }, { wch: 18 }]; XLSX.utils.book_append_sheet(wb, ws, c.slice(0, 31).replace(/[\\/?*[\]:]/g, '')); }
    XLSX.writeFile(wb, `Hotels report ${today()}.xlsx`); },
};
