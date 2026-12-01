// Branded HTML emails to agents and clients: logo header, a heading, the message, a details box, an optional button,
// and the company's footer. Plain tables and inline styles so it looks the same in Gmail, Outlook and phones.
import { brand } from './docs.js';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const link = s => esc(s).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" style="color:inherit">$1</a>');

export function brandedMail({ co = {}, title = '', text = '', rows = [], button = null, note = '', sig = '' }) {
  const b = brand(co), C = b.color;
  const P = t => String(t || '').trim().split(/\n{2,}/).filter(Boolean).map(p => `<p style="margin:0 0 14px">${link(p).replace(/\n/g, '<br>')}</p>`).join('');
  const all = String(text || '').trim(), ci = all.search(/\n\s*(best|kind|warm)\s+regards|\n\s*regards,|\n\s*thank you,?\s*\n/i);
  const paras = P(ci > 0 ? all.slice(0, ci) : all), closing = ci > 0 ? P(all.slice(ci)) : '';
  const box = rows.filter(r => r && r[1] !== undefined && r[1] !== '').length ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;background:${b.soft};border-radius:8px;margin:6px 0 18px">${rows.filter(r => r && r[1] !== undefined && r[1] !== '').map(([k, v], i) => `<tr><td style="padding:9px 16px;font-size:13px;color:#6B7280;width:42%;${i ? 'border-top:1px solid #FFFFFF;' : ''}">${esc(k)}</td><td style="padding:9px 16px;font-size:14px;font-weight:600;color:#111827;${i ? 'border-top:1px solid #FFFFFF;' : ''}">${esc(v)}</td></tr>`).join('')}</table>` : '';
  const btn = button?.url ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:4px 0 18px"><tr><td style="background:${C};border-radius:8px"><a href="${esc(button.url)}" style="display:inline-block;padding:12px 26px;font-size:14px;font-weight:700;color:#FFFFFF;text-decoration:none">${esc(button.label || 'Open')}</a></td></tr></table>` : '';
  const foot = [co.legalName || co.name, co.address, [co.phone, co.resEmail || co.email].filter(Boolean).join(' · '), co.web].filter(Boolean).map(esc).join('<br>');
  return `<!doctype html><html><body style="margin:0;padding:0;background:#F3F4F6">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F3F4F6;padding:24px 10px"><tr><td align="center">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#FFFFFF;border-radius:12px;overflow:hidden;font-family:Arial,Helvetica,sans-serif;color:#1F2A37">
<tr><td style="padding:22px 28px;border-bottom:3px solid ${C}"><img src="${esc(b.logo)}" alt="${esc(co.name || '')}" height="52" style="height:52px;max-width:240px;display:block;border:0"></td></tr>
<tr><td style="padding:26px 28px 8px"><h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;color:${C}">${esc(title)}</h1>
<div style="font-size:14.5px;line-height:1.6">${paras}</div>${box}${btn}${note ? `<p style="margin:0 0 16px;font-size:12.5px;color:#6B7280">${link(note)}</p>` : ''}${closing ? `<div style="font-size:14.5px;line-height:1.6">${closing}</div>` : ''}${sig ? `<div style="margin-top:6px">${sig}</div>` : ''}<div style="margin-top:22px;border-top:1px solid #D0D5DD;padding-top:6px;font-size:10px;letter-spacing:.1em;color:#9AA3AF">SYSTEM GENERATED EMAIL</div></td></tr>
<tr><td style="padding:16px 28px 22px;background:#F9FAFB;border-top:1px solid #E5E7EB;font-size:11.5px;line-height:1.6;color:#6B7280">${foot}</td></tr>
</table></td></tr></table></body></html>`;
}
