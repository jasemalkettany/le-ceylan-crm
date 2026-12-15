import { initializeApp } from 'firebase/app';
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut, sendPasswordResetEmail, createUserWithEmailAndPassword, sendSignInLinkToEmail, isSignInWithEmailLink, signInWithEmailLink, updatePassword, reauthenticateWithCredential, EmailAuthProvider } from 'firebase/auth';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, memoryLocalCache, collection, doc, getDoc, setDoc, updateDoc, deleteDoc, onSnapshot, query, where, orderBy, limit, writeBatch, runTransaction, serverTimestamp, getDocs } from 'firebase/firestore';

// Public web config (not a secret). Access is controlled by Firestore security rules.
export const firebaseConfig = {
  apiKey: "AIzaSyAHhwFgyAj0-o7a-mqpM-EhQhpKdD3ivGI",
  authDomain: "le-ceylan-crm.firebaseapp.com",
  projectId: "le-ceylan-crm",
  storageBucket: "le-ceylan-crm.firebasestorage.app",
  messagingSenderId: "403182458196",
  appId: "1:403182458196:web:89de503ba90c30560364c1"
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
/* emails sent by the system itself: the CRM puts the email in mailQueue, a Cloud Function sends it from the company's mailbox and writes back the result */
const addrs = v => String(v || '').split(/[;,\s]+/).filter(x => /.+@.+\..+/.test(x)).join(', ');
export async function sysSend(payload) {
  const uid = auth.currentUser?.uid; if (!uid) throw new Error('Sign in first'); const now = new Date().toISOString(); const files = [];
  for (const a of payload.attachments || []) { const data = `data:${a.type || 'application/pdf'};base64,${a.b64}`; const ref = doc(collection(db, 'files')); const PART = 900000, n = Math.ceil(data.length / PART);
    for (let i = 0; i < n; i++) await setDoc(doc(db, 'files', ref.id, 'parts', String(i)), { d: data.slice(i * PART, (i + 1) * PART) });
    await setDoc(ref, { name: a.name, type: a.type || 'application/pdf', size: Math.round(a.b64.length * .75), parts: n, by: uid, at: now }); files.push({ id: ref.id, name: a.name }); }
  const q = doc(collection(db, 'mailQueue')); await setDoc(q, { by: uid, co: payload.co || '', to: addrs(payload.to), cc: addrs(globalThis.__teamCc ? globalThis.__teamCc(payload.co, payload.cc, payload.to) : payload.cc), bcc: addrs(payload.bcc), subject: payload.subject, html: payload.html || '', text: payload.text || '', files, status: 'queued', createdAt: now, ...(payload.box ? { box: payload.box } : {}), ...(payload.inReplyTo ? { inReplyTo: payload.inReplyTo, references: payload.references || payload.inReplyTo } : {}) });
  return await new Promise((res, rej) => { const t = setTimeout(() => { un(); rej(new Error('The email is queued but the mail server has not answered yet – check Sent in a minute')); }, 90000);
    const un = onSnapshot(q, s => { const d = s.data() || {}; if (d.status === 'sent') { clearTimeout(t); un(); res(d); } else if (d.status === 'error') { clearTimeout(t); un(); rej(new Error(d.error || 'The mail server refused')); } }, e => { clearTimeout(t); rej(e); }); });
}
// Local cache: reloads only fetch what changed, which keeps us inside the daily read allowance.
// phones (iPhone above all) often fail to open the browser's offline store, and then no data arrives at all: phones keep data in memory only,
// and switch to the slower but sure connection when the phone network blocks the fast one
const PHONE = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent || '');
export const db = initializeFirestore(app, PHONE ? { localCache: memoryLocalCache(), experimentalAutoDetectLongPolling: true } : { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });

// A second app instance lets an admin create a login without signing themselves out.
let second = null;
export async function createLogin(email, password) {
  if (!second) second = initializeApp(firebaseConfig, 'creator');
  const a2 = getAuth(second);
  const cred = await createUserWithEmailAndPassword(a2, email, password);
  const uid = cred.user.uid;
  await signOut(a2);
  return uid;
}

export { onAuthStateChanged, signInWithEmailAndPassword, signOut, sendPasswordResetEmail, sendSignInLinkToEmail, isSignInWithEmailLink, signInWithEmailLink, updatePassword, reauthenticateWithCredential, EmailAuthProvider,
  collection, doc, getDoc, setDoc, updateDoc, deleteDoc, onSnapshot, query, where, orderBy, limit, writeBatch, runTransaction, serverTimestamp, getDocs };
