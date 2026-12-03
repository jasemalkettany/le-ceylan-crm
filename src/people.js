// Passengers, drivers and documents: profiles with passport / ID / licence details and unlimited file uploads.
import { db, doc, getDoc, setDoc, collection } from './fb.js';
import { S, UI, esc, field, inp, sel, area, table, toast, TITLES, splitName, openModal, closeModal } from './core.js';
import { V, EDIT } from './staff.js';

const go = h => `href="#/${h}"`;
const kb = n => n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
const DOC_KINDS = ['Passport', 'ID card', 'Driving licence', 'Visa', 'Ticket', 'Photo', 'Contract', 'Rate sheet', 'Insurance', 'Vehicle papers', 'Other'];
const soon = (d, ref) => d && d < (ref || new Date(Date.now() + 182 * 864e5).toISOString().slice(0, 10));

/* files are kept whole (no photo compression), split into parts that fit the free database */
const PART = 900000;
async function uploadDoc(file) {
  if (file.size > 25 * 1024 * 1024) throw new Error(`${file.name} is over 25 MB`);
  const data = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(file); });
  const ref = doc(collection(db, 'files')); const n = Math.ceil(data.length / PART);
  for (let i = 0; i < n; i++) await setDoc(doc(db, 'files', ref.id, 'parts', String(i)), { d: data.slice(i * PART, (i + 1) * PART) });
  await setDoc(ref, { name: file.name, type: file.type, size: file.size, parts: n, by: S.user.uid, at: new Date().toISOString() });
  const kind = /passport/i.test(file.name) ? 'Passport' : /licen/i.test(file.name) ? 'Driving licence' : /\bid\b|nic|emirates/i.test(file.name) ? 'ID card' : /visa/i.test(file.name) ? 'Visa' : /ticket|eticket/i.test(file.name) ? 'Ticket' : /contract|agreement/i.test(file.name) ? 'Contract' : /rate|tariff/i.test(file.name) ? 'Rate sheet' : /^image\//.test(file.type) ? 'Photo' : 'Other';
  return { id: ref.id, name: file.name, type: file.type, size: file.size, kind, at: new Date().toISOString().slice(0, 10), by: S.me?.name || '' };
}
async function fileData(id) { const f = await getDoc(doc(db, 'files', id)); if (!f.exists()) throw new Error('File not found'); const m = f.data(); let d = ''; for (let i = 0; i < m.parts; i++) { const p = await getDoc(doc(db, 'files', id, 'parts', String(i))); d += p.data().d; } return { ...m, data: d }; }

/* the documents card: + Add files, any number, any type */
export function docsCard(r, base = 'docs', title = 'Documents & files', hint = 'passports, IDs, licences, tickets, contracts… any file, as many as you need') {
  const list = (r[base] || []);
  return `<div class="card"><h2>${esc(title)} <span class="sub">${esc(hint)}</span><label class="btn s p" style="margin-left:auto;cursor:pointer">+ Add files<input type="file" multiple hidden data-docs="${esc(base)}"></label></h2>
  ${list.length ? `<div class="scroll"><table class="lines"><thead><tr><th>Type</th><th>File</th><th>Size</th><th>Added</th><th></th></tr></thead><tbody>${list.map((f, i) => `<tr><td><select data-path="${base}.${i}.kind">${DOC_KINDS.map(k => `<option ${k === f.kind ? 'selected' : ''}>${k}</option>`).join('')}</select></td><td>${esc(f.name)}</td><td class="note">${kb(f.size || 0)}</td><td class="note">${esc(f.at || '')}${f.by ? ' · ' + esc(f.by) : ''}</td><td style="white-space:nowrap"><button type="button" class="btn s" data-act="docOpen" data-id="${esc(f.id)}">Open</button> <button type="button" class="btn s" data-act="docDl" data-id="${esc(f.id)}">Download</button> <button type="button" class="icon" data-act="docRm" data-k="${esc(base)}" data-id="${i}" aria-label="Remove file">✕</button></td></tr>`).join('')}</tbody></table></div>` : `<div class="empty" style="padding:14px"><b>No files yet</b><br>Press + Add files. You can pick many at once.</div>`}
  <p class="note" id="docsBusy" style="margin:6px 0 0"></p></div>`;
}
document.addEventListener('change', async e => {
  const el = e.target; if (!el?.dataset?.docs || !el.files?.length || !UI.edit?.rec) return; const r = UI.edit.rec, base = el.dataset.docs; const files = [...el.files];
  const busy = document.getElementById('docsBusy'); let ok = 0;
  for (const f of files) { if (busy) busy.textContent = `Uploading ${f.name}… (${ok + 1} of ${files.length})`; try { const d = await uploadDoc(f); (r[base] = r[base] || []).push(d); ok++; } catch (err) { toast('Could not upload: ' + (err.message || err.code)); } }
  UI.edit.dirty = true;
  if (r.id && UI.edit.col) { try { await window.LC.save(UI.edit.col, r, { silent: true }); toast(`${ok} file${ok === 1 ? '' : 's'} saved`); } catch (err) { toast('Files uploaded – press Save'); } } else toast(`${ok} file${ok === 1 ? '' : 's'} added – press Save`);
  window.LC?.render?.();
});

const paxNorm = n => String(n || '').toLowerCase().replace(/\b(mr|mrs|ms|miss|mstr|master|dr|prof)\b\.?/g, '').replace(/[^a-z\u0600-\u06ff]/g, '');
/* link passengers and save the booking straight away, so nothing is lost on refresh */
async function paxLinkSave(ids, msg) { const e = UI.edit, b = e?.rec; if (!b) return; b.paxIds = [...new Set([...(b.paxIds || []), ...ids])]; closeModal(); window.LC?.render?.();
  if (b.id) { const ok = await window.LC.save(e.col || 'bookings', b, { silent: true }); if (ok) { e.dirty = false; toast(msg + ' · saved'); } else toast(msg + ' · press Save'); } else { e.dirty = true; toast(msg + ' · press Save'); } }
export const PEOPLE_A = {
  async docDl(id) { try { toast('Preparing the file…'); const f = await fileData(id); const a = document.createElement('a'); a.href = f.data; a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); } catch (e) { toast(e.message); } },
  async docOpen(id) { const w = window.open('', '_blank'); try { const f = await fileData(id); const blob = await (await fetch(f.data)).blob(); const u = URL.createObjectURL(blob); if (w) w.location = u; else location.href = u; } catch (e) { if (w) w.close(); toast(e.message); } },
  async docRm(i, el) { const base = el.dataset.k; const r = UI.edit?.rec; if (!r?.[base]) return; if (!el.dataset.sure) { el.dataset.sure = '1'; el.textContent = 'Sure?'; setTimeout(() => { el.dataset.sure = ''; el.textContent = '✕'; }, 2500); return; } r[base].splice(+el.dataset.id, 1); UI.edit.dirty = true; if (r.id) await window.LC.save(UI.edit.col, r, { silent: true }); window.LC?.render?.(); },
  async paxSave() { const r = UI.edit.rec; r.name = [r.title, r.first, r.middle, r.last].map(x => String(x || '').trim()).filter(Boolean).join(' '); if (!r.first && !r.last) { toast('First or last name is needed'); return; }
    const id = await window.LC.save('passengers', r); if (id) { const back = UI.paxBack; UI.paxBack = ''; location.hash = back || '#/passengers'; } },
  newDriver() { UI.nextSupType = 'Driver'; location.hash = '#/supplier/new'; },
  /* booking: link guests to passenger profiles */
  paxPick() { const b = UI.edit?.rec; if (!b) return; const linked = new Set(b.paxIds || []); const names = [b.lead, ...(b.guests || []).map(g => g.name), ...String(b.rooming || '').split('\n')].map(x => String(x || '').trim()).filter(Boolean);
    const free = [...new Set(names)].filter(n => !(S.passengers || []).some(p => linked.has(p.id) && paxNorm(p.name) === paxNorm(n)));
    openModal('Passengers on this booking', `<div style="display:grid;gap:12px"><label>Find a saved passenger<input id="paxFind" list="paxDL" placeholder="Type a name or passport number"><datalist id="paxDL">${(S.passengers || []).map(p => `<option value="${esc(p.name)}${p.passportNo ? ' · ' + esc(p.passportNo) : ''}">`).join('')}</datalist></label><div class="row"><span class="note">Not saved yet? Type the full name and press Add: a new profile is created.</span><span class="sp"></span><button class="btn p" data-act="paxLinkFind">Add to booking</button></div>
      ${free.length ? `<div><div class="note" style="margin-bottom:6px">Guests on this booking without a profile yet</div>${free.map(n => `<div class="row" style="padding:4px 0;border-bottom:1px solid var(--line)"><span>${esc(n)}</span><span class="sp"></span><button class="btn s" data-act="paxCreate" data-id="${esc(n)}">+ Create profile</button></div>`).join('')}</div>` : ''}
      <div class="row"><span class="sp"></span><button class="btn" data-act="closeModal">Close</button></div></div>`); },
  paxLinkFind() { const v = (document.getElementById('paxFind')?.value || '').trim().toLowerCase(); const vn = paxNorm(v.split(' · ')[0]); const p = (S.passengers || []).find(x => v && ((vn && paxNorm(x.name) === vn) || v.startsWith(x.name.toLowerCase()) || (x.passportNo && v.includes(x.passportNo.toLowerCase())))); if (!p) { const nm = (document.getElementById('paxFind')?.value || '').trim(); if (!nm) { toast('Type the passenger name'); return; } return PAX_NEW(nm); } return paxLinkSave([p.id], `${p.name} added`); },
  async paxCreate(name) { const same = (S.passengers || []).find(x => paxNorm(x.name) && paxNorm(x.name) === paxNorm(name)); if (same) return paxLinkSave([same.id], `${same.name} added (existing profile)`); const d = splitName(name); const now = new Date().toISOString(); const r = { title: d.Title, first: d.First, middle: d.Middle, last: d.Last, name: name.trim(), createdAt: now, updatedAt: now, createdBy: S.user?.uid || '', docs: [] };
    try { const ref = doc(collection(db, 'passengers')); await setDoc(ref, r); (S.passengers = S.passengers || []).push({ ...r, id: ref.id }); await paxLinkSave([ref.id], 'Profile created – open it to add the passport'); }
    catch (e) { toast(e.code === 'permission-denied' ? 'Passenger profiles need the new database rules (see Admin). Ask Jasem to paste them.' : 'Could not save: ' + (e.code || e.message)); } },
  paxUnlink(id) { const b = UI.edit.rec; b.paxIds = (b.paxIds || []).filter(x => x !== id); UI.edit.dirty = true; window.LC?.render?.(); },
  paxOpen(id) { UI.paxBack = location.hash; location.hash = '#/passenger/' + id; },
  drvPick(_, el) { const b = UI.edit?.rec; if (!b) return; const d = (S.suppliers || []).find(x => x.id === el.value); if (!d) return; b.driverId = d.id; b.driverName = d.name; b.driverMobile = d.phone || d.whatsapp || b.driverMobile || ''; if (d.plate) b.vehicleNo = d.plate; if (d.vehicle) b.vehicleType = d.vehicle; UI.edit.dirty = true; window.LC?.render?.(); },
};

/* ---------- passengers ---------- */
V.passengers = { title: 'Passengers', render() {
  const q = (UI.filter.q || '').toLowerCase(); const list = (S.passengers || []).filter(p => !q || [p.name, p.passportNo, p.nationality, p.phone, p.email].join(' ').toLowerCase().includes(q)).sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  return `<div class="pagehead"><div><h1>Passengers</h1><p class="lead">Every guest we have handled, with passport details and their files. Link them to bookings from the booking page.</p></div><a class="btn p" ${go('passenger/new')}>+ Add passenger</a></div>
  <div class="card">${table(['Name', 'Nationality', 'Passport', 'Expires', 'Phone', 'Files'], list.map(p => `<tr class="click" data-go="passenger/${esc(p.id)}"><td><b>${esc(p.name)}</b></td><td>${esc(p.nationality || '')}</td><td>${esc(p.passportNo || '')}</td><td ${soon(p.passportExpiry) ? 'style="color:#B42318;font-weight:600"' : ''}>${esc(p.passportExpiry || '')}</td><td>${esc(p.phone || '')}</td><td>${(p.docs || []).length || ''}</td></tr>`), S.loaded?.passengers && !(S.passengers || []).length ? 'No passengers yet. Add one, or create profiles from a booking.' : 'No passengers yet.')}</div>`; } };
EDIT.passenger = r => { const bks = (S.bookings || []).filter(b => (b.paxIds || []).includes(r.id));
  return `<div class="pagehead"><div><h1>${esc(r.name || 'New passenger')}</h1><p class="lead">${esc([r.nationality, r.passportNo].filter(Boolean).join(' · '))}</p></div><a class="link" href="${esc(UI.paxBack || '#/passengers')}">← Back</a></div>
  <div class="card"><h2>Name</h2><div class="grid">${field('Title', sel('title', [['', '–'], ...TITLES], r.title))}${field('First name', inp('first', r.first))}${field('Middle name (optional)', inp('middle', r.middle))}${field('Last name', inp('last', r.last))}${field('Gender', sel('gender', ['', 'Male', 'Female'], r.gender))}${field('Date of birth', inp('dob', r.dob, 'date'))}${field('Nationality', inp('nationality', r.nationality))}</div></div>
  <div class="card"><h2>Passport</h2><div class="grid">${field('Passport no.', inp('passportNo', r.passportNo))}${field('Issued on', inp('passportIssue', r.passportIssue, 'date'))}${field('Expires on', inp('passportExpiry', r.passportExpiry, 'date', soon(r.passportExpiry) ? 'style="border-color:#D92D20"' : ''))}${field('Place of issue', inp('passportPlace', r.passportPlace))}${field('Visa no. (optional)', inp('visaNo', r.visaNo))}${field('Visa valid to', inp('visaExpiry', r.visaExpiry, 'date'))}</div>${soon(r.passportExpiry) ? '<p class="warn" style="margin-top:8px">Passport expires within 6 months – most countries refuse entry.</p>' : ''}</div>
  <div class="card"><h2>Contact</h2><div class="grid">${field('Mobile', inp('phone', r.phone, 'tel'))}${field('Email', inp('email', r.email, 'email'))}${field('Address', area('address', r.address))}${field('Emergency contact', inp('emergency', r.emergency, 'text', 'placeholder="Name and phone"'))}${field('Frequent flyer / loyalty no.', inp('loyalty', r.loyalty))}${field('Preferences', inp('prefs', r.prefs, 'text', 'placeholder="e.g. vegetarian, twin beds, ground floor"'))}</div><label style="margin-top:8px">Notes for the team${area('notes', r.notes)}</label></div>
  ${docsCard(r, 'docs', 'Documents & files', 'passport copy, visa, tickets, photos… any file, as many as you need')}
  ${r.id ? `<div class="card"><h2>Bookings</h2>${table(['Tour no.', 'Arrival', 'Status'], bks.map(b => `<tr class="click" data-go="booking/${esc(b.id)}"><td>${esc(b.no || '')}</td><td>${esc(b.arrival || '')}</td><td>${esc(b.status || '')}</td></tr>`), 'Not linked to a booking yet.')}</div>` : ''}
  <div class="row"><button class="btn p" data-act="paxSave">Save</button><span class="sp"></span>${r.id ? `<button class="btn d s" data-act="delRec" data-id="passengers">Delete</button>` : ''}</div>`; };

/* booking page card */
export function bookingPaxCard(b) { const ps = (b.paxIds || []).map(id => (S.passengers || []).find(p => p.id === id)).filter(Boolean); const dep = b.departure || '';
  const exp = p => p.passportExpiry && dep && p.passportExpiry < new Date(new Date(dep).getTime() + 182 * 864e5).toISOString().slice(0, 10);
  return `<div class="card"><h2>Passenger details <span class="sub">passports and files, saved for next time</span><button class="btn s p" style="margin-left:auto" data-act="paxPick">+ Add passenger</button></h2>
  ${ps.length ? table(['Name', 'Nationality', 'Passport', 'Expires', 'Files', ''], ps.map(p => `<tr><td><b>${esc(p.name)}</b></td><td>${esc(p.nationality || '')}</td><td>${esc(p.passportNo || '')}</td><td ${exp(p) ? 'style="color:#B42318;font-weight:600" title="Less than 6 months after departure"' : ''}>${esc(p.passportExpiry || '')}</td><td>${(p.docs || []).length || ''}</td><td style="white-space:nowrap"><button class="btn s" data-act="paxOpen" data-id="${esc(p.id)}">Open</button> <button class="icon" data-act="paxUnlink" data-id="${esc(p.id)}" aria-label="Remove from booking">✕</button></td></tr>`)) : '<p class="note" style="margin:0">No passengers linked yet. Press + Add passenger to pick a saved one or create profiles from the guest names.</p>'}</div>`; }
export function driverPicker(b) { const ds = (S.suppliers || []).filter(s => s.type === 'Driver').sort((a, c) => (a.name || '').localeCompare(c.name || ''));
  return ds.length ? `<label>Saved chauffeur<select data-drv="1"><option value="">Choose a chauffeur…</option>${ds.map(d => `<option value="${esc(d.id)}" ${d.id === b.driverId ? 'selected' : ''}>${esc(d.name)}${d.plate ? ' · ' + esc(d.plate) : ''}</option>`).join('')}</select></label>` : `<label>Saved chauffeur<a class="btn s" href="#/drivers">+ Add chauffeurs</a></label>`; }

/* ---------- drivers (suppliers of type Driver) ---------- */
V.drivers = { title: 'Chauffeurs', render() {
  const list = (S.suppliers || []).filter(s => s.type === 'Driver').sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  return `<div class="pagehead"><div><h1>Chauffeurs</h1><p class="lead">Chauffeur guides with their ID, licence, vehicle and files.</p></div><button class="btn p" data-act="newDriver">+ Add chauffeur</button></div>
  <div class="card">${table(['Name', 'Mobile', 'Vehicle', 'Plate', 'Licence expires', 'Files'], list.map(d => `<tr class="click" data-go="supplier/${esc(d.id)}"><td><b>${esc(d.name)}</b></td><td>${esc(d.phone || d.whatsapp || '')}</td><td>${esc(d.vehicle || '')}</td><td>${esc(d.plate || '')}</td><td ${soon(d.licenceExpiry, new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10)) ? 'style="color:#B42318;font-weight:600"' : ''}>${esc(d.licenceExpiry || '')}</td><td>${(d.docs || []).length || ''}</td></tr>`), 'No chauffeurs yet.')}</div>`; } };
export const driverCard = r => !/driver|transport|guide/i.test(r.type || '') ? '' : `<div class="card"><h2>${r.type === 'Driver' ? 'Chauffeur' : 'Chauffeur / guide'} details</h2><div class="grid">
  ${field('Mobile', inp('phone', r.phone, 'tel'))}${field('WhatsApp', inp('whatsapp', r.whatsapp, 'tel'))}${field('Email', inp('email', r.email, 'email'))}${field('Date of birth', inp('dob', r.dob, 'date'))}
  ${field('ID / NIC no.', inp('idNo', r.idNo))}${field('ID expires', inp('idExpiry', r.idExpiry, 'date'))}${field('Driving licence no.', inp('licenceNo', r.licenceNo))}${field('Licence class', inp('licenceClass', r.licenceClass, 'text', 'placeholder="e.g. B, D1"'))}${field('Licence expires', inp('licenceExpiry', r.licenceExpiry, 'date'))}${field('Tourist board licence (optional)', inp('sltdaNo', r.sltdaNo))}
  ${field('Vehicle', inp('vehicle', r.vehicle, 'text', 'placeholder="e.g. Toyota KDH van, 9 seats"'))}${field('Plate no.', inp('plate', r.plate))}${field('Vehicle insurance expires', inp('insuranceExpiry', r.insuranceExpiry, 'date'))}${field('Languages', inp('languages', r.languages, 'text', 'placeholder="English, Arabic"'))}
  ${field('Address', area('address', r.address))}${field('Emergency contact', inp('emergency', r.emergency))}${field('Bank / payment details', area('bankInfo', r.bankInfo))}</div></div>`;

document.addEventListener('change', e => { if (e.target?.dataset?.drv) PEOPLE_A.drvPick(null, e.target); });
/* add the new cards to the supplier and booking pages */
{ const sup = EDIT.supplier; EDIT.supplier = r => { const h = sup(r); const add = driverCard(r) + docsCard(r, 'docs', 'Documents & files', r.type === 'Hotel' || !r.type ? 'contracts, rate sheets, fact sheets, photos… any file, as many as you need' : 'ID, licence, vehicle papers, insurance… any file, as many as you need'); const at = h.lastIndexOf('<div class="row"><button class="btn p" data-act="saveSimple"'); return at > 0 ? h.slice(0, at) + add + h.slice(at) : h + add; }; }
{ const bk = EDIT.booking; if (bk) EDIT.booking = r => { let h = bk(r); const k = '<div class="card"><h2>Chauffeur and vehicle'; h = h.includes(k) ? h.replace(k, bookingPaxCard(r) + k) : h + bookingPaxCard(r); return h.replace('<span class="sub">printed on the chauffeur log sheet</span></h2><div class="grid">', '<span class="sub">printed on the chauffeur log sheet</span></h2><div class="grid">' + driverPicker(r)); }; }

const PAX_NEW = nm => PEOPLE_A.paxCreate(nm);
