// Branded agent emails, sent by the CRM from reservation@leceylan.me (English + Arabic).
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const NAVY = '#14283C', BLUE = '#3C79A9', SAND = '#F4EFE6', GOLD = '#C8A25A', INK = '#1B2A3A', MUTE = '#5B6B7C';
const LOGO = 'https://www.leceylan.ae/logo.png';
export { shell as brandShell };

function shell({ pre, en, ar, button, foot }) {
  const btn = button ? `<tr><td align="center" style="padding:6px 32px 26px"><a href="${esc(button.url)}" style="background:${BLUE};color:#ffffff;text-decoration:none;font-weight:bold;font-size:16px;padding:15px 34px;border-radius:8px;display:inline-block;font-family:Arial,Helvetica,sans-serif">${esc(button.en)} &nbsp;·&nbsp; ${esc(button.ar)}</a>${button.note ? `<div style="font-size:12px;color:${MUTE};margin-top:12px;font-family:Arial,Helvetica,sans-serif">${button.note}</div>` : ''}</td></tr>` : '';
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head><body style="margin:0;background:${SAND}">
<div style="display:none;max-height:0;overflow:hidden">${esc(pre)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${SAND};padding:28px 12px"><tr><td align="center">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #E6DED0">
<tr><td style="height:4px;background:${NAVY};line-height:4px;font-size:0">&nbsp;</td></tr>
<tr><td style="height:4px;background:${GOLD};line-height:4px;font-size:0">&nbsp;</td></tr>
<tr><td style="padding:30px 32px 8px;font-family:Arial,Helvetica,sans-serif;color:${INK};font-size:15px;line-height:1.65">${en}</td></tr>
${btn}
<tr><td style="padding:0 32px"><div style="border-top:1px solid #ECE5D8"></div></td></tr>
<tr><td dir="rtl" style="padding:24px 32px 10px;font-family:Tahoma,Arial,sans-serif;color:${INK};font-size:15px;line-height:1.85;text-align:right">${ar}</td></tr>
<tr><td style="padding:18px 32px 26px;font-family:Arial,Helvetica,sans-serif;font-size:13px;color:${MUTE};line-height:1.6;background:#FAF8F4">${foot || ''}<img src="${LOGO}" alt="Le Ceylan Destinations" width="150" style="width:150px;max-width:50%;height:auto;display:block;margin:4px 0 12px"><b style="color:${INK}">Le Ceylan Destinations</b> · السيلان للوجهات<br>Sri Lanka · Maldives · Bali · Thailand · Malaysia<br>WhatsApp: +971 58 575 5815 · <a href="https://www.leceylan.ae" style="color:${BLUE}">www.leceylan.ae</a></td></tr>
</table></td></tr></table></body></html>`;
}

// 1) right after an agency registers
export const regAckMail = ({ name, agency }) => ({
  subject: 'We received your registration | استلمنا طلب تسجيلكم – Le Ceylan Destinations',
  html: shell({
    pre: 'Thank you for registering. Our team will get back to you within 48 hours.',
    en: `<p style="margin:0 0 14px">Dear ${esc(name || 'Partner')},</p>
<p style="margin:0 0 14px">Thank you for registering <b>${esc(agency || 'your agency')}</b> on the Le Ceylan Destinations Agent Portal.</p>
<p style="margin:0 0 14px">Our team is now reviewing your details and <b>will get back to you within 48 hours</b>. Once your account is approved, you will receive a welcome email with a link to set your password and log in.</p>
<p style="margin:0 0 6px">If we need anything else, such as a copy of your trade licence, we will contact you by email.</p>`,
    ar: `<p style="margin:0 0 14px">السادة الكرام ${esc(name || '')}،</p>
<p style="margin:0 0 14px">نشكركم على تسجيل <b>${esc(agency || 'وكالتكم')}</b> في بوابة الوكلاء لدى السيلان للوجهات.</p>
<p style="margin:0 0 14px">يقوم فريقنا حالياً بمراجعة بياناتكم، <b>وسنعود إليكم خلال 48 ساعة</b>. وبعد اعتماد حسابكم، ستصلكم رسالة ترحيب تتضمن رابطاً لتعيين كلمة المرور وتسجيل الدخول.</p>
<p style="margin:0 0 6px">وفي حال احتجنا إلى أي مستندات إضافية، مثل نسخة من الرخصة التجارية، سنتواصل معكم عبر البريد الإلكتروني.</p>`,
  }),
});

// 2) when we approve: welcome + set password
export const welcomeMail = ({ name, agency, link, login }) => ({
  subject: 'Welcome to Le Ceylan Destinations – your agent account is ready | أهلاً بكم',
  html: shell({
    pre: 'Your agent account is approved. Set your password to log in.',
    en: `<p style="margin:0 0 14px">Dear ${esc(name || 'Partner')},</p>
<p style="margin:0 0 14px"><b>Welcome to Le Ceylan Destinations!</b> The agent account for <b>${esc(agency || 'your agency')}</b> is now approved and ready.</p>
<p style="margin:0 0 10px">With your account you can:</p>
<ul style="margin:0 0 14px;padding-left:20px"><li>Get instant net rates and quotations for Sri Lanka, Maldives, Bali, Thailand and Malaysia</li><li>Add your margin and send quotes under your own logo</li><li>Manage bookings, vouchers, invoices and statements in one place</li></ul>
<p style="margin:0 0 4px">To start, set your password with the button below. Your login email is <b>${esc(login || '')}</b>.</p>`,
    ar: `<p style="margin:0 0 14px">السادة الكرام ${esc(name || '')}،</p>
<p style="margin:0 0 14px"><b>أهلاً بكم في السيلان للوجهات!</b> تم اعتماد حساب الوكيل الخاص بـ <b>${esc(agency || 'وكالتكم')}</b> وهو جاهز للاستخدام.</p>
<p style="margin:0 0 10px">من خلال حسابكم يمكنكم:</p>
<ul style="margin:0 0 14px;padding-right:20px;padding-left:0"><li>الحصول على أسعار صافية وعروض فورية لسريلانكا والمالديف وبالي وتايلاند وماليزيا</li><li>إضافة أرباحكم وإرسال العروض بشعاركم الخاص</li><li>إدارة الحجوزات والقسائم والفواتير وكشوف الحساب في مكان واحد</li></ul>
<p style="margin:0 0 4px">للبدء، يرجى تعيين كلمة المرور عبر الزر أعلاه. الرابط يعمل مرة واحدة فقط.</p>`,
    button: { url: link, en: 'Set my password', ar: 'تعيين كلمة المرور', note: 'The link works once. After that, log in with your email and the password you chose.' },
    foot: 'Agent portal: <a href="https://agents.leceylan.ae" style="color:#3C79A9">agents.leceylan.ae</a><br><br>',
  }),
});

// 3) password reset (agent forgot, or the team sends one)
export const resetMail = ({ name, link, login }) => ({
  subject: 'Set your Le Ceylan password | تعيين كلمة المرور',
  html: shell({
    pre: 'Use this link within 24 hours to set a new password.',
    en: `<p style="margin:0 0 14px">Dear ${esc(name || 'Partner')},</p>
<p style="margin:0 0 14px">We received a request to set a new password for your Le Ceylan login <b>${esc(login || '')}</b>.</p>
<p style="margin:0 0 4px">Click the button below to choose your new password.</p>`,
    ar: `<p style="margin:0 0 14px">السادة الكرام ${esc(name || '')}،</p>
<p style="margin:0 0 14px">وصلنا طلب لتعيين كلمة مرور جديدة لحسابكم لدى السيلان للوجهات.</p>
<p style="margin:0 0 4px">يرجى الضغط على الزر أعلاه لاختيار كلمة المرور الجديدة. الرابط صالح لمدة 24 ساعة. إذا لم تطلبوا ذلك، يمكنكم تجاهل هذه الرسالة.</p>`,
    button: { url: link, en: 'Set new password', ar: 'تعيين كلمة المرور', note: 'This link is valid for 24 hours and can be used once. If you did not ask for this, you can ignore this email.' },
  }),
});
