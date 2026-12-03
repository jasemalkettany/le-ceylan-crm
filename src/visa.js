// Visa applications: the agent fills the same fields the government e-visa forms ask for,
// staff copy each field into the official site and keep the status in the CRM.
import { S, UI, $, esc, toast, openModal, table, tagFor, num } from './core.js';

export const VISA_SITES = { 'Sri Lanka': 'https://www.eta.gov.lk', Indonesia: 'https://evisa.imigrasi.go.id/web/visa-selection', Bali: 'https://evisa.imigrasi.go.id/web/visa-selection', UAE: 'https://smartservices.icp.gov.ae' };
export const VISA_TYPES = {
  'Sri Lanka': ['Tourist ETA (30 days, double entry)', 'Business ETA', 'Transit ETA', 'Visa extension'],
  UAE: ['Tourist visa 30 days, single entry', 'Tourist visa 60 days, single entry', 'Tourist visa 30 days, multiple entry', 'Tourist visa 60 days, multiple entry', '5-year multiple-entry tourist visa', 'Transit visa 48 hours', 'Transit visa 96 hours', 'Visa extension (inside UAE)', 'Other (write in notes)'],
  Indonesia: ['e-VOA, visa on arrival (30 days, extendable; eligible passports only)', 'C1 Tourist single-entry visit visa (60 days, extendable)', 'D1 Tourist multiple-entry visa (1 year)', 'D1 Tourist multiple-entry visa (2 years)', 'D1 Tourist multiple-entry visa (5 years)', 'Business, meeting and goods purchasing', 'Other (write in notes)'],
};
// the fields, grouped as on the official forms
export const VISA_FIELDS = [
  ['Traveller', [['title', 'Title', 'select', ['Mr', 'Mrs', 'Ms', 'Miss', 'Dr', 'Master']], ['surname', 'Surname / family name (as in passport)'], ['given', 'Given names (as in passport)'], ['gender', 'Gender', 'select', ['Male', 'Female']], ['dob', 'Date of birth', 'date'], ['birthPlace', 'Place of birth (city, as in passport)'], ['birthCountry', 'Country of birth', 'country'], ['nationality', 'Nationality', 'country'], ['occupation', 'Occupation'], ['marital', 'Marital status', 'select', ['Single', 'Married', 'Divorced', 'Widowed']]]],
  ['Passport', [['passportNo', 'Passport number'], ['passportCountry', 'Issuing country', 'country'], ['issueDate', 'Date of issue', 'date'], ['expiryDate', 'Date of expiry', 'date']]],
  ['Contact', [['email', 'Email', 'email'], ['phone', 'Mobile number', 'tel'], ['homeAddress', 'Home address', 'textarea']]],
  ['Travel', [['visaType', 'Visa type', 'visatype'], ['purpose', 'Purpose of visit', 'select', ['Tourism', 'Business', 'Family visit', 'Transit', 'Medical treatment', 'Other']], ['arrival', 'Arrival date', 'date'], ['departure', 'Departure date', 'date'], ['port', 'Arrival airport / port'], ['flight', 'Flight number'], ['stayAddress', 'Hotel or address during the stay', 'textarea']]],
];
export const VISA_TIPS = {
  Indonesia: 'Passport: a sharp, landscape photo of the bio page, not cropped or covered. Photo: recent colour photo, JPG or PNG, at least 400×600 px, under 2 MB, head 50–60% of the height. For the C1 visa also send a personal bank statement for the last 3 months showing at least USD 2,000. A return or onward ticket is needed.',
  'Sri Lanka': 'Passport valid for at least 6 months after arrival. A clear photo of the passport bio page and a recent colour photo on a white background.',
  UAE: 'Passport valid for at least 6 months, clear colour scan of the bio page, recent colour photo on a white background, confirmed return ticket and hotel booking. Some nationalities also need a bank statement (last 3 months) and a previous visa copy.',
};
export const VISA_TIPS_AR = {
  Indonesia: 'جواز السفر: صورة واضحة وأفقية لصفحة البيانات، غير مقصوصة أو مغطاة. الصورة الشخصية: حديثة وملونة بصيغة JPG أو PNG، بحجم لا يقل عن 400×600 بكسل وأقل من 2 ميغابايت، ويشغل الرأس 50–60% من ارتفاع الصورة. لتأشيرة C1 يُرجى إرسال كشف حساب بنكي شخصي لآخر 3 أشهر برصيد لا يقل عن 2,000 دولار أمريكي. تذكرة عودة أو مغادرة مطلوبة.',
  'Sri Lanka': 'يجب أن يكون جواز السفر صالحاً لمدة 6 أشهر على الأقل بعد الوصول. صورة واضحة لصفحة بيانات الجواز وصورة شخصية حديثة ملونة بخلفية بيضاء.',
  UAE: 'جواز سفر صالح لمدة 6 أشهر على الأقل، صورة ملونة واضحة لصفحة البيانات، صورة شخصية حديثة بخلفية بيضاء، تذكرة عودة مؤكدة وحجز فندقي. بعض الجنسيات تحتاج أيضاً كشف حساب بنكي لآخر 3 أشهر ونسخة من تأشيرة سابقة.',
};
export const AR = {"Traveller": "المسافر", "Passport": "جواز السفر", "Contact": "بيانات التواصل", "Travel": "السفر", "Title": "اللقب", "Place of birth (city, as in passport)": "مكان الميلاد (المدينة كما في الجواز)", "Surname / family name (as in passport)": "اسم العائلة (كما في الجواز)", "Given names (as in passport)": "الاسم الأول والأسماء الأخرى (كما في الجواز)", "Gender": "الجنس", "Date of birth": "تاريخ الميلاد", "Country of birth": "بلد الميلاد", "Nationality": "الجنسية", "Occupation": "المهنة", "Marital status": "الحالة الاجتماعية", "Passport number": "رقم جواز السفر", "Issuing country": "بلد الإصدار", "Date of issue": "تاريخ الإصدار", "Date of expiry": "تاريخ الانتهاء", "Email": "البريد الإلكتروني", "Mobile number": "رقم الجوال", "Home address": "عنوان السكن", "Visa type": "نوع التأشيرة", "Purpose of visit": "الغرض من الزيارة", "Arrival date": "تاريخ الوصول", "Departure date": "تاريخ المغادرة", "Arrival airport / port": "مطار أو ميناء الوصول", "Flight number": "رقم الرحلة", "Hotel or address during the stay": "الفندق أو العنوان أثناء الإقامة", "Notes": "ملاحظات", "Documents": "المستندات", "Male": "ذكر", "Female": "أنثى", "Single": "أعزب", "Married": "متزوج", "Divorced": "مطلق", "Widowed": "أرمل", "Tourism": "سياحة", "Business": "أعمال", "Family visit": "زيارة عائلية", "Transit": "عبور", "Medical treatment": "علاج طبي", "Other": "أخرى", "Passport bio page": "صفحة بيانات جواز السفر", "Photo (white background)": "صورة شخصية (خلفية بيضاء)", "Return ticket": "تذكرة العودة", "Hotel booking": "حجز الفندق", "Bank statement (last 3 months, for C1)": "كشف حساب بنكي (آخر 3 أشهر، لتأشيرة C1)", "Photo": "صورة شخصية", "Passport copy": "نسخة جواز السفر"};
// English label with the Arabic underneath
export const bl = t => `${esc(t)}${AR[t] ? `<span class="ar" dir="rtl" lang="ar">${AR[t]}</span>` : ''}`;
const opt = o => `<option value="${esc(o)}">${esc(o)}${AR[o] ? ' / ' + AR[o] : ''}</option>`;
const allKeys = () => VISA_FIELDS.flatMap(([, fs]) => fs);

/* the agent's form */
export function visaForm(country) {
  const types = VISA_TYPES[country] || VISA_TYPES[country === 'Bali' ? 'Indonesia' : ''] || [];
  const f = ([k, label, type, opts]) => {
    const id = 'vz_' + k;
    if (type === 'select') return `<label>${bl(label)}<select id="${id}"><option value=""></option>${opts.map(opt).join('')}</select></label>`;
    if (type === 'visatype') return types.length ? `<label>${bl(label)}<select id="${id}">${types.map(o => `<option>${esc(o)}</option>`).join('')}</select></label>` : `<label>${bl(label)}<input id="${id}"></label>`;
    if (type === 'textarea') return `<label>${bl(label)}<textarea id="${id}" rows="2"></textarea></label>`;
    if (type === 'country') return `<label>${bl(label)}<input id="${id}" data-country autocomplete="off"></label>`;
    return `<label>${bl(label)}<input id="${id}" type="${type || 'text'}"></label>`;
  };
  return VISA_FIELDS.map(([g, fs]) => `<h3 class="vzh">${bl(g)}</h3><div class="grid">${fs.map(f).join('')}</div>`).join('') + `<h3 class="vzh">${bl('Notes')}</h3><textarea id="vz_notes" rows="2" placeholder="Anything we should know / أي معلومات إضافية"></textarea>`;
}
export function readVisaForm() {
  const out = {}; for (const [k] of allKeys()) out[k] = ($('#vz_' + k)?.value || '').trim(); out.notes = ($('#vz_notes')?.value || '').trim();
  const miss = ['surname', 'given', 'dob', 'birthPlace', 'nationality', 'passportNo', 'expiryDate', 'arrival'].filter(k => !out[k]);
  if (out.expiryDate && out.arrival) { const six = new Date(out.arrival + 'T12:00:00'); six.setMonth(six.getMonth() + 6); if (new Date(out.expiryDate + 'T12:00:00') < six) out._warn = 'The passport must be valid for at least 6 months after arrival. / يجب أن يكون جواز السفر صالحاً لمدة 6 أشهر على الأقل بعد الوصول.'; }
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
