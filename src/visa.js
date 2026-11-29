// Visa applications: the agent fills the same fields the government e-visa forms ask for,
// staff copy each field into the official site and keep the status in the CRM.
import { S, UI, $, esc, toast, openModal, table, tagFor, num } from './core.js';

export const VISA_SITES = { 'Sri Lanka': 'https://www.eta.gov.lk', Indonesia: 'https://evisa.imigrasi.go.id/web/visa-selection', Bali: 'https://evisa.imigrasi.go.id/web/visa-selection' };
export const VISA_TYPES = {
  'Sri Lanka': ['Tourist ETA (30 days, double entry)', 'Business ETA', 'Transit ETA', 'Visa extension'],
  Indonesia: ['e-VOA, visa on arrival (30 days, extendable; eligible passports only)', 'C1 Tourist single-entry visit visa (60 days, extendable)', 'D1 Tourist multiple-entry visa (1 year)', 'D1 Tourist multiple-entry visa (2 years)', 'D1 Tourist multiple-entry visa (5 years)', 'Business, meeting and goods purchasing', 'Other (write in notes)'],
};
// the fields, grouped as on the official forms
export const VISA_FIELDS = [
  ['Traveller', [['title', 'Title', 'select', ['Mr', 'Mrs', 'Ms', 'Miss', 'Dr', 'Master']], ['surname', 'Surname / family name (as in passport)'], ['given', 'Given names (as in passport)'], ['gender', 'Gender', 'select', ['Male', 'Female']], ['dob', 'Date of birth', 'date'], ['birthCountry', 'Country of birth', 'country'], ['nationality', 'Nationality', 'country'], ['occupation', 'Occupation'], ['marital', 'Marital status', 'select', ['Single', 'Married', 'Divorced', 'Widowed']]]],
  ['Passport', [['passportNo', 'Passport number'], ['passportCountry', 'Issuing country', 'country'], ['issueDate', 'Date of issue', 'date'], ['expiryDate', 'Date of expiry', 'date']]],
  ['Contact', [['email', 'Email', 'email'], ['phone', 'Mobile number', 'tel'], ['homeAddress', 'Home address', 'textarea']]],
  ['Travel', [['visaType', 'Visa type', 'visatype'], ['purpose', 'Purpose of visit', 'select', ['Tourism', 'Business', 'Family visit', 'Transit', 'Medical treatment', 'Other']], ['arrival', 'Arrival date', 'date'], ['departure', 'Departure date', 'date'], ['port', 'Arrival airport / port'], ['flight', 'Flight number'], ['stayAddress', 'Hotel or address during the stay', 'textarea']]],
];
export const VISA_TIPS = {
  Indonesia: 'Passport: a sharp, landscape photo of the bio page, not cropped or covered. Photo: recent colour photo, JPG or PNG, at least 400×600 px, under 2 MB, head 50–60% of the height. For the C1 visa also send a personal bank statement for the last 3 months showing at least USD 2,000. A return or onward ticket is needed.',
  'Sri Lanka': 'Passport valid for at least 6 months after arrival. A clear photo of the passport bio page and a recent colour photo on a white background.',
};
const allKeys = () => VISA_FIELDS.flatMap(([, fs]) => fs);

/* the agent's form */
export function visaForm(country) {
  const types = VISA_TYPES[country] || VISA_TYPES[country === 'Bali' ? 'Indonesia' : ''] || [];
  const f = ([k, label, type, opts]) => {
    const id = 'vz_' + k;
    if (type === 'select') return `<label>${esc(label)}<select id="${id}"><option value=""></option>${opts.map(o => `<option>${esc(o)}</option>`).join('')}</select></label>`;
    if (type === 'visatype') return types.length ? `<label>${esc(label)}<select id="${id}">${types.map(o => `<option>${esc(o)}</option>`).join('')}</select></label>` : `<label>${esc(label)}<input id="${id}"></label>`;
    if (type === 'textarea') return `<label>${esc(label)}<textarea id="${id}" rows="2"></textarea></label>`;
    if (type === 'country') return `<label>${esc(label)}<input id="${id}" data-country autocomplete="off"></label>`;
    return `<label>${esc(label)}<input id="${id}" type="${type || 'text'}"></label>`;
  };
  return VISA_FIELDS.map(([g, fs]) => `<h3 class="vzh">${esc(g)}</h3><div class="grid">${fs.map(f).join('')}</div>`).join('') + `<h3 class="vzh">Notes</h3><textarea id="vz_notes" rows="2" placeholder="Anything we should know"></textarea>`;
}
export function readVisaForm() {
  const out = {}; for (const [k] of allKeys()) out[k] = ($('#vz_' + k)?.value || '').trim(); out.notes = ($('#vz_notes')?.value || '').trim();
  const miss = ['surname', 'given', 'dob', 'nationality', 'passportNo', 'expiryDate', 'arrival'].filter(k => !out[k]);
  if (out.expiryDate && out.arrival) { const six = new Date(out.arrival + 'T12:00:00'); six.setMonth(six.getMonth() + 6); if (new Date(out.expiryDate + 'T12:00:00') < six) out._warn = 'The passport must be valid for at least 6 months after arrival.'; }
  return { out, miss };
}

/* staff: every field with a copy button, and the official site */
export function visaDetails(x) {
  const d = x.form || {}; const site = VISA_SITES[x.country];
  const row = ([k, label]) => d[k] ? `<tr><td class="note">${esc(label)}</td><td><b>${esc(d[k])}</b></td><td class="num"><button class="btn s" data-act="vzCopy" data-v="${esc(d[k])}">Copy</button></td></tr>` : '';
  return `<p class="note">${esc(x.agentName || '')} · sent ${esc((x.createdAt || '').slice(0, 10))}${site ? ` · <a class="link" href="${esc(site)}" target="_blank" rel="noopener">Open the official ${esc(x.country)} site</a>` : ''}</p>
  ${x.form ? VISA_FIELDS.map(([g, fs]) => { const rows = fs.map(row).join(''); return rows ? `<h3 class="vzh">${esc(g)}</h3><table class="tbl">${rows}</table>` : ''; }).join('') : `<p>Traveller: <b>${esc(x.name || '')}</b>, ${esc(x.nationality || '')}, travel ${esc(x.travelDate || '')}</p>`}
  ${d.notes ? `<h3 class="vzh">Notes</h3><p style="white-space:pre-line">${esc(d.notes)}</p>` : ''}
  <div class="row" style="margin-top:12px"><button class="btn" data-act="visaFiles" data-id="${esc(x.id)}">Download the ${num(x.fileCount)} files</button><button class="btn" data-act="vzCopyAll" data-id="${esc(x.id)}">Copy all as text</button></div>`;
}
export const VISA_A = {
  vzDetails(id) { const x = (S.visaRequests || []).find(v => v.id === id); if (!x) return; openModal('Visa: ' + (x.name || ''), visaDetails(x)); },
  async vzCopy(_, el) { try { await navigator.clipboard.writeText(el.dataset.v); toast('Copied'); } catch (e) { toast('Copy did not work in this browser'); } },
  async vzCopyAll(id) { const x = (S.visaRequests || []).find(v => v.id === id); if (!x?.form) return; const t = allKeys().filter(([k]) => x.form[k]).map(([k, l]) => `${l}: ${x.form[k]}`).join('\n'); try { await navigator.clipboard.writeText(t); toast('Copied'); } catch (e) { toast('Copy did not work in this browser'); } },
};
