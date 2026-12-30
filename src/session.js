// Opening the workspace on a weak connection: try the login's profile a few times, and never sign out just because the network failed.
const CONN = ['unavailable', 'deadline-exceeded', 'resource-exhausted', 'internal', 'aborted', 'cancelled', 'unknown'];
export const isConnError = e => CONN.includes(String(e?.code || '').replace(/^firestore\//, '')) || /offline|network|failed to fetch/i.test(e?.message || '');
export async function readLogin(read, waits = [1000, 3000, 6000]) {
  for (let i = 0; ; i++) {
    try { return await read(); } catch (e) { if (!isConnError(e) || i >= waits.length) throw e; await new Promise(r => setTimeout(r, waits[i])); }
  }
}
export function offlineView(root, signOut) {
  root.innerHTML = `<div class="login"><div class="login-l"><div class="secbox"><h1>No connection</h1><p class="lead">You are still signed in, but the workspace could not be reached. Check your internet and try again.</p><div class="row" style="gap:10px;margin-top:16px"><button class="btn p" id="offRetry">Try again</button><button class="link" id="offOut">Sign out</button></div></div></div></div>`;
  root.querySelector('#offRetry').onclick = () => location.reload();
  root.querySelector('#offOut').onclick = signOut;
}
