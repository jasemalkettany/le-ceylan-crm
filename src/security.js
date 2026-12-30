// Login security: a sign-in link by email every 30 days, a new password every 45 days,
// and saving the login in Google Password Manager (Chrome) after a successful sign-in.
import { auth, db, doc, updateDoc, signOut, sendSignInLinkToEmail, isSignInWithEmailLink, signInWithEmailLink, updatePassword, reauthenticateWithCredential, EmailAuthProvider } from './fb.js';
import { esc } from './core.js';

export const VERIFY_DAYS = 30, PW_DAYS = 45;
const DAY = 864e5;
const age = iso => iso ? (Date.now() - new Date(iso).getTime()) / DAY : Infinity;
const ls = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { } }, del: k => { try { localStorage.removeItem(k); } catch (e) { } } };
const box = (title, lead, body) => `<div class="login"><div class="login-l"><div class="brand"><img src="logo.png" alt="Le Ceylan Destinations" class="lclogo"></div><div class="secbox"><h1>${title}</h1><p class="lead">${lead}</p>${body}</div></div><div class="login-r"><h2>Your account,<br><span>kept safe.</span></h2><p>Every 30 days we confirm it is you with a link to your email, and every 45 days you choose a new password.</p></div></div>`;

// Ask Chrome / Google Password Manager to save (or update) the login.
export async function savePassword(email, password, name) {
  try { if (window.PasswordCredential && navigator.credentials?.store) await navigator.credentials.store(new PasswordCredential({ id: email, password, name: name || email })); } catch (e) { }
}

// Opening the link from the email: finish the sign-in and remember that this login was confirmed.
export async function finishEmailLink() {
  if (!isSignInWithEmailLink(auth, location.href)) return false;
  let email = ls.get('lc_verify_email');
  if (!email) email = (prompt('Confirm your email address to finish signing in') || '').trim();
  if (!email) return false;
  try {
    await signInWithEmailLink(auth, email, location.href);
    ls.set('lc_link_ok', String(Date.now())); ls.del('lc_verify_email'); ls.del('lc_verify_sent');
  } catch (e) { alert('This sign-in link has expired or was already used. Sign in again to get a new one.'); }
  history.replaceState(null, '', location.pathname);
  return true;
}

async function sendLink(email, force) {
  const last = +ls.get('lc_verify_sent') || 0;
  if (!force && Date.now() - last < 10 * 60e3 && ls.get('lc_verify_email') === email) return 'recent';
  await sendSignInLinkToEmail(auth, email, { url: location.origin + '/?lcverify=1', handleCodeInApp: true });
  ls.set('lc_verify_email', email); ls.set('lc_verify_sent', String(Date.now())); return 'sent';
}

// Runs after the login's profile loads. Returns true to open the workspace, false when a security step is showing.
// the owner's and Rashid's (AI) logins stay signed in: no 30-day email check and no 45-day password change
const NO_CHECKS = ['jasem@leceylan.ae', 'rashid@leceylan.ae'];
export async function securityGate(user, me, root, done) {
  if (NO_CHECKS.includes(String(user.email || '').toLowerCase())) return true;
  const ref = doc(db, 'users', user.uid); const now = new Date().toISOString();
  // a sign-in through the email link counts as this month's confirmation
  const linkOk = +ls.get('lc_link_ok') || 0;
  if (linkOk && Date.now() - linkOk < 15 * 60e3) { ls.del('lc_link_ok'); me.emailVerifiedAt = now; try { await updateDoc(ref, { emailVerifiedAt: now }); } catch (e) { console.warn(e); } }
  // setting the password from our emailed link proves the email, so it counts as this month's confirmation
  if (!me.emailVerifiedAt && me.pwChangedAt && age(me.pwChangedAt) < VERIFY_DAYS) { me.emailVerifiedAt = me.pwChangedAt; try { await updateDoc(ref, { emailVerifiedAt: me.pwChangedAt }); } catch (e) { console.warn(e); } }
  if (!me.pwChangedAt) { me.pwChangedAt = now; try { await updateDoc(ref, { pwChangedAt: now }); } catch (e) { } } // the 45 days start now
  if (age(me.emailVerifiedAt) > VERIFY_DAYS && !(await verifyScreen(user, root))) return false;
  if (age(me.pwChangedAt) > PW_DAYS) { pwScreen(user, me, root, ref, done); return false; }
  return true;
}

async function verifyScreen(user, root) {
  const email = user.email; let st = '';
  try { st = await sendLink(email); } catch (e) { st = 'err:' + (e.code || e.message); }
  // if the email could not be sent, don't lock the person out: let them in and try again next time
  if (st.startsWith('err')) { console.warn('verify link not sent', st); return true; }
  // the link signs in again in this browser, so this session can close
  await signOut(auth);
  const msg = st.startsWith('err') ? `<div class="err">Could not send the email: ${esc(st.slice(4))}</div>` : `<p>We sent a sign-in link to <b>${esc(email)}</b>${st === 'recent' ? ' a few minutes ago' : ''}. Open it on this device to continue. Check your junk folder if you don't see it.</p>`;
  root.innerHTML = box('Confirm it\'s you', 'Once every 30 days we check your login by email.', `${msg}<div class="row" style="gap:10px;margin-top:16px"><button class="btn p" id="secResend">Send the link again</button><button class="link" id="secBack">Back to sign in</button></div><div class="note" id="secNote"></div>`);
  root.querySelector('#secResend').onclick = async () => { try { await sendLink(email, true); root.querySelector('#secNote').textContent = 'A new link is on its way.'; } catch (e) { root.querySelector('#secNote').textContent = 'Could not send: ' + (e.code || e.message); } };
  root.querySelector('#secBack').onclick = () => { location.href = location.pathname; };
  return false;
}

function pwScreen(user, me, root, ref, done) {
  const first = String(me.pwChangedAt || '').startsWith('2000'); root.innerHTML = box(first ? 'Choose your own password' : 'Time for a new password', first ? 'Welcome. Please replace the first password you were given with your own.' : 'For your safety, passwords change every 45 days.', `<form id="pwForm" method="post" action="#" autocomplete="on">
    <input type="email" name="username" autocomplete="username" value="${esc(user.email)}" hidden readonly>
    <label>Current password<input name="current" type="password" autocomplete="current-password" required></label>
    <label>New password<input name="password" type="password" autocomplete="new-password" minlength="10" required></label>
    <label>New password again<input name="password2" type="password" autocomplete="new-password" minlength="10" required></label>
    <p class="note">At least 10 characters, with letters and numbers. Not the same as your current password.</p>
    <div class="err" id="pwErr"></div><button class="btn p big" type="submit">Save new password →</button><button class="link" type="button" id="pwOut">Sign out</button></form>`);
  root.querySelector('#pwOut').onclick = () => signOut(auth);
  root.querySelector('#pwForm').onsubmit = async e => {
    e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); const err = root.querySelector('#pwErr'); err.textContent = '';
    if (f.password !== f.password2) { err.textContent = 'The two new passwords are not the same.'; return; }
    if (f.password.length < 10 || !/[a-z]/i.test(f.password) || !/\d/.test(f.password)) { err.textContent = 'Use at least 10 characters with letters and numbers.'; return; }
    if (f.password === f.current) { err.textContent = 'Choose a password you have not used now.'; return; }
    const btn = e.target.querySelector('button[type=submit]'); btn.disabled = true;
    try {
      await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, f.current));
      await updatePassword(user, f.password);
      const now = new Date().toISOString(); me.pwChangedAt = now; await updateDoc(ref, { pwChangedAt: now });
      await savePassword(user.email, f.password, me.name);
      done();
    } catch (x) { btn.disabled = false; err.textContent = /wrong|invalid/.test(x.code || '') ? 'Your current password is not right.' : 'Could not change it: ' + (x.code || x.message); }
  };
}
