// network first: always the newest version online, last copy when offline
const C = 'lc-v3';
self.addEventListener('install', e => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // pages are fetched past the browser cache, so a new version shows straight away
  const nav = e.request.mode === 'navigate' || u.pathname.endsWith('/') || u.pathname.endsWith('.html');
  const net = nav ? fetch(u.href, { cache: 'no-store', credentials: 'same-origin' }) : fetch(e.request);
  e.respondWith(net.then(r => { const c = r.clone(); caches.open(C).then(x => x.put(e.request, c)); return r; }).catch(() => caches.match(e.request)));
});

// phone / desktop alerts from the CRM, also when it is closed (chat messages, @mentions, new tasks)
self.addEventListener('push', e => {
  let d = {}; try { const j = e.data ? e.data.json() : {}; d = j.data || j || {}; } catch (x) { d = { title: 'Le Ceylan CRM', body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Le Ceylan CRM', { body: d.body || '', tag: d.tag || undefined, renotify: !!d.tag, icon: 'app-crm-192.png', badge: 'app-crm-192.png', data: { link: d.link || './' } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close(); const link = (e.notification.data && e.notification.data.link) || './';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(ws => { for (const w of ws) if (w.url.startsWith(self.registration.scope)) { w.focus(); w.navigate ? w.navigate(link) : w.postMessage({ open: link }); return; } return self.clients.openWindow(link); }));
});
