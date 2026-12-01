// Email signatures: font, colour, bold, a photo and the company logo; used in emails sent from the CRM and copyable into Gmail / Mail / Outlook.
import { S, UI, esc, cfg, coById, toast } from './core.js';

export const SIG_FONTS = ['Arial', 'Helvetica', 'Verdana', 'Tahoma', 'Trebuchet MS', 'Georgia', 'Garamond', 'Times New Roman', 'Calibri', 'Century Gothic'];
const ABS = p => /^https?:|^data:|^cid:/.test(p || '') ? p : 'https://crm.leceylan.ae/' + String(p || '').replace(/^\//, '');
const logoOf = co => co?.logo ? ABS(co.logo) : /curative/i.test(co?.name || '') ? ABS('brand/cv-logo.png') : ABS('brand/lc-logo.png');

/* the signature as email HTML (tables and inline styles, so every mail program shows it the same) */
export function sigHtml(sg, opt = {}) {
  if (!sg) return ''; const co = coById(sg.co) || (cfg().companies || [])[0] || {}; const c = '#111827'; const f = `${sg.font || 'Arial'},Arial,sans-serif`;
  const photo = ''; // signatures are text only: no photo, no logo image
  const line = (k, v, href) => v ? `<div style="font-size:12px;color:#4B5563;line-height:1.6">${k}: ${href ? `<a href="${esc(href)}" style="color:#4B5563;text-decoration:none">${esc(v)}</a>` : esc(v)}</div>` : '';
  return `<table cellpadding="0" cellspacing="0" border="0" style="font-family:${f};border-collapse:collapse;margin-top:14px"><tr>
  ${photo ? `<td style="vertical-align:top;padding-right:16px"><img src="${esc(photo)}" width="${sg.round ? 86 : 90}" height="${sg.round ? 86 : 90}" alt="" style="display:block;width:${sg.round ? 86 : 90}px;height:${sg.round ? 86 : 90}px;object-fit:cover;${sg.round ? 'border-radius:50%;' : 'border-radius:6px;'}"></td>` : ''}
  <td style="vertical-align:top;${photo ? `border-left:3px solid ${c};padding-left:16px` : ''}">
    <div style="font-size:${sg.big ? 19 : 16}px;color:#111827;${sg.bold !== false ? 'font-weight:700;' : ''}${sg.italic ? 'font-style:italic;' : ''}">${esc(sg.name || '')}</div>
    ${sg.title ? `<div style="font-size:12.5px;color:#374151;${sg.titleBold ? 'font-weight:700;' : ''}margin:1px 0 6px">${esc(sg.title)}</div>` : ''}
    ${line('Mobile', sg.mobile, sg.mobile ? 'tel:' + sg.mobile.replace(/\s/g, '') : '')}${line('Tel', sg.phone, sg.phone ? 'tel:' + sg.phone.replace(/\s/g, '') : '')}${line('Email', sg.email, sg.email ? 'mailto:' + sg.email : '')}${line('Web', sg.web, sg.web ? 'https://' + sg.web.replace(/^https?:\/\//, '') : '')}${sg.address ? `<div style="font-size:11.5px;color:#6B7280;line-height:1.5">${esc(sg.address)}</div>` : ''}
    ${co.name ? `<div style="font-size:12.5px;color:#111827;font-weight:700;margin-top:6px">${esc(co.legalName && !/curative/i.test(co.name) ? co.name : co.name)}</div>` : ''}
  </td></tr>${sg.note ? `<tr><td colspan="2" style="padding-top:10px;font-size:10.5px;color:#9AA3AF;font-family:${f}">${esc(sg.note)}</td></tr>` : ''}</table>`;
}
const defSig = (u, coId) => { const co = coById(coId) || (cfg().companies || []).find(c => /llc/i.test(c.name)) || (cfg().companies || [])[0] || {}; return { on: true, name: u.name || '', title: u.title || '', mobile: u.phone || '', phone: co.phone || '', email: /curative/i.test(co.name || '') ? (/curative/i.test(u.email || '') ? u.email : (co.resEmail || co.emailFrom || co.email || u.email || '')) : 'reservation@leceylan.me', web: co.web || (/curative/i.test(co.name || '') ? 'www.curativevacations.com' : 'www.leceylan.me'), co: co.id, font: 'Arial', color: '#3F7BAB', bold: true, logo: true, round: true }; };

/* the editor, inside "Email & signature" */
const cosOf = u => { const all = cfg().companies || []; const mine = (u.companies || []).length ? all.filter(c => u.companies.includes(c.id)) : all; return mine.length ? mine : all; };
const sigFor = (u, co) => (u.sigs || {})[co] || (u.sig?.co === co ? u.sig : null);
export function sigEditor(u, coId) { UI.sigUser = u; UI.sigDrafts = UI.sigDrafts && UI.sigDrafts._u === u.id ? UI.sigDrafts : { _u: u.id };
  const cos = cosOf(u); const co = coId || UI.sigCo && cos.some(c => c.id === UI.sigCo) && UI.sigCo || (cos.find(c => sigFor(u, c.id)) || cos[0] || {}).id; UI.sigCo = co;
  const sg = UI.sigDraft = UI.sigDrafts[co] = UI.sigDrafts[co] || { ...defSig(u, co), ...(sigFor(u, co) || {}), co };
  const ch = (k, l) => `<label class="inl" style="display:flex;gap:6px;align-items:center"><input type="checkbox" data-sig="${k}" ${sg[k] !== false && sg[k] ? 'checked' : ''} style="width:auto"> ${l}</label>`;
  const tx = (k, l, ph = '') => `<label>${l}<input data-sig="${k}" value="${esc(sg[k] || '')}" placeholder="${esc(ph)}"></label>`;
  return `<div id="sigEd" class="card" style="margin:0;padding:14px"><h2 style="margin-top:0">Signature design ${ch('on', 'Use it')}</h2>
  ${cos.length > 1 ? `<div class="segm" style="margin-bottom:10px;flex-wrap:wrap">${cos.map(c => `<button type="button" class="${c.id === co ? 'on' : ''}" data-act="sigCo" data-id="${esc(c.id)}">${esc(c.name)}${sigFor(u, c.id) || UI.sigDrafts[c.id] ? ' ✓' : ''}</button>`).join('')}</div><p class="note" style="margin:-4px 0 10px">One signature per company. Emails for a ${esc(cos.map(c => c.name.split(' ')[0]).filter((x, i, a) => a.indexOf(x) === i).join(' / '))} booking use that company's signature.</p>` : ''}
  <div class="grid">${tx('name', 'Name')}${tx('title', 'Job title', 'Reservations Manager')}${tx('mobile', 'Mobile', '+971 …')}${tx('phone', 'Office phone')}${tx('email', 'Email')}${tx('web', 'Website', 'www.leceylan.me')}${tx('address', 'Address (optional)')}
   <label>Company<select data-sig="co">${(cfg().companies || []).map(c => `<option value="${esc(c.id)}" ${c.id === sg.co ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
   <label>Font<select data-sig="font">${SIG_FONTS.map(f => `<option ${f === sg.font ? 'selected' : ''} style="font-family:${f}">${f}</option>`).join('')}</select></label>
</div>
  <div class="row" style="flex-wrap:wrap;gap:14px;margin:8px 0">${ch('bold', 'Name in bold')}${ch('big', 'Bigger name')}${ch('italic', 'Name in italic')}${ch('titleBold', 'Job title in bold')}</div>
  ${tx('note', 'Small line under the signature (optional)', 'e.g. Please consider the environment before printing')}
  <div class="note" style="margin:10px 0 4px">Preview</div><div id="sigPrev" style="background:#fff;border:1px solid var(--line);border-radius:8px;padding:10px 14px">${sigHtml(sg)}</div>
  <div class="row" style="margin-top:8px"><button type="button" class="btn s" data-act="sigCopy">Copy signature</button><span class="note">then paste it in Gmail → Settings → Signature, or in Mail / Outlook.</span></div></div>`; }
const redraw = () => { const p = document.getElementById('sigPrev'); if (p) p.innerHTML = sigHtml(UI.sigDraft); };
document.addEventListener('input', e => { const k = e.target?.dataset?.sig; if (!k || !UI.sigDraft) return; UI.sigDraft[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.value; redraw(); });
document.addEventListener('change', async e => { const el = e.target; if (el?.dataset?.sig && UI.sigDraft) { UI.sigDraft[el.dataset.sig] = el.type === 'checkbox' ? el.checked : el.value; redraw(); }
  if (el?.dataset?.sigphoto && el.files?.[0] && UI.sigDraft) { const bmp = await createImageBitmap(el.files[0]); const s = Math.min(bmp.width, bmp.height); const cv = document.createElement('canvas'); cv.width = cv.height = 180; cv.getContext('2d').drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, 180, 180); UI.sigDraft.photo = cv.toDataURL('image/jpeg', .85); redraw(); toast('Photo added – press Save'); } });
export const SIG_A = {
  sigCo(id) { const ed = document.getElementById('sigEd'); if (!ed || !UI.sigUser) return; ed.outerHTML = sigEditor(UI.sigUser, id); },
  sigNoPhoto() { if (UI.sigDraft) { UI.sigDraft.photo = ''; redraw(); } },
  async sigCopy() { const h = sigHtml(UI.sigDraft); try { await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([h], { type: 'text/html' }), 'text/plain': new Blob([document.getElementById('sigPrev')?.innerText || ''], { type: 'text/plain' }) })]); toast('Signature copied – paste it in your email settings'); } catch (e) { toast('Copy did not work in this browser'); } },
};
/* for sending: the signature of the person sending, with the photo as an inline attachment */
/* the same signature as plain text, for emails that open in Gmail or the mail app */
export const sigsToSave = u => { const d = { ...(UI.sigDrafts || {}) }; delete d._u; return { sigs: { ...(u.sigs || {}), ...d } }; };
const pick = co => { const m = S.me || {}; return (co && (m.sigs || {})[co]) || (co && m.sig?.co === co ? m.sig : null) || Object.values(m.sigs || {})[0] || m.sig || null; };
export function sigText(co) { const sg = pick(co); if (!sg?.on) return S.me?.signature || ''; const cc = coById(sg.co) || {};
  return [sg.name, sg.title, cc.name, sg.mobile ? 'Mobile: ' + sg.mobile : '', sg.phone ? 'Tel: ' + sg.phone : '', sg.email ? 'Email: ' + sg.email : '', sg.web ? 'Web: ' + sg.web : '', sg.address].filter(Boolean).join('\n'); }
export function mySig(co) { const sg = pick(co); if (!sg?.on) return null; return { html: sigHtml(sg), photo: '' }; }

/* The CEO's emails go out signed by the company team, not with his personal details */
export const signsAsTeam = () => /jasem|jean kettany/i.test(S.me?.name || '');
export const teamSig = co => { const c = coById(co) || {}; return `Reservations Team\n${/curative/i.test(c.name || '') ? 'Curative Vacations' : 'Le Ceylan Destinations'}`; };
