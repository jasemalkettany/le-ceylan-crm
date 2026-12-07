// Our own password links: set-password page (?setpw=...), and helpers that ask the server to send
// the branded welcome / reset / registration emails. Until the server part is installed, the old
// Firebase reset email is used so nothing stops working.
import { auth, db, doc, collection, setDoc, onSnapshot, sendPasswordResetEmail } from './fb.js';

const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
/* the request goes in authReq/{random id}; the server answers in the same document */
function call(body) {
  return new Promise(async (ok, bad) => {
    const ref = doc(collection(db, 'authReq')); let un = null;
    const t = setTimeout(() => { un && un(); const e = new Error('No answer. Please try again.'); e.status = 504; bad(e); }, 45000);
    try {
      un = onSnapshot(ref, s => { const d = s.data(); if (!d || !d.status) return; clearTimeout(t); un(); if (d.status >= 400) { const e = new Error((d.res && d.res.error) || 'Error'); e.status = d.status; bad(e); } else ok(d.res || {}); }, e => { });
      await setDoc(ref, { ...body, createdAt: new Date().toISOString() });
    } catch (e) { clearTimeout(t); un && un(); e.status = e.status || 500; bad(e); }
  });
}

/* welcome (kind 'welcome') or reset email for a login, sent by the team or an agency's main login */
export async function pwMail(email, kind = 'reset', extra = {}) {
  const strict = extra.strict; delete extra.strict;
  try { await call({ a: 'invite', by: auth.currentUser.uid, email, kind, ...extra }); return 'new'; }
  catch (e) { if (strict) throw e; if (e.status === 403 || e.status === 401 || e.status === 404) throw e; await sendPasswordResetEmail(auth, email); return 'old'; }
}
/* "Forgot password?" on a login page */
export async function forgotMail(email) {
  try { await call({ a: 'forgot', email }); } catch (e) { try { await sendPasswordResetEmail(auth, email); } catch (x) { } }
}
/* thank-you email right after a sign-up */
export function regAck(id) { return call({ a: 'regAck', id }).catch(() => { }); }

/* the page the email link opens */
export function setPwToken() { return new URLSearchParams(location.search).get('setpw') || ''; }
export async function setPwPage(root) {
  const token = setPwToken();
  const box = inner => { root.innerHTML = `<div class="login"><div class="login-l"><div class="brand"><img src="logo.png" alt="Le Ceylan Destinations" class="lclogo"></div><div style="display:grid;gap:12px">${inner}</div></div>
  <div class="login-r"><h2>Your Le Ceylan<br><span>account.</span></h2><p>Choose a password you do not use anywhere else.</p><p dir="rtl" style="text-align:right">اختاروا كلمة مرور لا تستخدمونها في أي مكان آخر.</p></div></div>`; };
  const expired = () => box(`<h1>This link has expired</h1><p class="lead">Password links work for 24 hours and only once. Type your email to get a new one.</p><p class="lead" dir="rtl" style="text-align:right">انتهت صلاحية هذا الرابط. أدخلوا بريدكم الإلكتروني لاستلام رابط جديد.</p>
    <label>Email<input id="spEm" type="email" autocomplete="username"></label><div class="err" id="spErr"></div><button class="btn p big" id="spNew">Send me a new link</button>`);
  box('<p class="lead">Checking your link…</p>');
  let info; try { info = await call({ a: 'check', token }); } catch (e) { info = null; }
  if (!info) { expired(); const b = document.getElementById('spNew'); if (b) b.onclick = async () => { const em = document.getElementById('spEm').value.trim(); if (!/.+@.+\..+/.test(em)) { document.getElementById('spErr').textContent = 'Type your email.'; return; } b.disabled = true; await forgotMail(em); document.getElementById('spErr').textContent = 'If that email has a login, a new link is on its way.'; }; return; }
  box(`<h1>Set your password</h1><p class="lead">For <b>${esc(info.email)}</b></p>
    <form id="spForm" style="display:grid;gap:12px"><input type="email" autocomplete="username" value="${esc(info.email)}" hidden>
    <label>New password<input id="sp1" type="password" autocomplete="new-password" minlength="8" required></label>
    <label>Type it again<input id="sp2" type="password" autocomplete="new-password" minlength="8" required></label>
    <p class="note" style="margin:0">At least 8 characters. Mix letters and numbers. · ٨ أحرف على الأقل</p>
    <div class="err" id="spErr"></div><button class="btn p big" type="submit">Save password →</button></form>`);
  document.getElementById('spForm').onsubmit = async e => {
    e.preventDefault(); const a = document.getElementById('sp1').value, b = document.getElementById('sp2').value, err = document.getElementById('spErr');
    if (a.length < 8) { err.textContent = 'Use at least 8 characters.'; return; } if (a !== b) { err.textContent = 'The two passwords are not the same.'; return; }
    const btn = e.target.querySelector('button'); btn.disabled = true; btn.textContent = 'Saving…';
    try { const r = await call({ a: 'setpw', token, password: a });
      box(`<h1>Password saved</h1><p class="lead">You can now log in with <b>${esc(r.email)}</b> and your new password.</p><p class="lead" dir="rtl" style="text-align:right">تم حفظ كلمة المرور. يمكنكم الآن تسجيل الدخول.</p><a class="btn p big" href="${r.staff ? 'https://crm.leceylan.ae/' : 'https://www.leceylan.ae/?em=' + encodeURIComponent(r.email) + '&lm=' + encodeURIComponent('Password saved. Please sign in.') + '#s-login'}">Log in →</a>`);
    } catch (x) { if (x.status === 410) { expired(); return; } err.textContent = x.message || 'Could not save. Try again.'; btn.disabled = false; btn.textContent = 'Save password →'; }
  };
}
