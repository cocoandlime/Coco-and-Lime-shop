// Shows phone notifications for new website orders, Rewards sign-ups and customer photos, even when HQ is closed. The words are fixed,
// so nothing about a customer appears on a locked screen. It does nothing else: no caching.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => {
  const kind = e.data ? e.data.text() : '', [title, body, to] = { join: ['Someone joined Rewards', 'Open HQ to see who.', 'customers'], photo: ['A customer sent you a photo', 'Open HQ to check it.', 'extras'] }[kind] || ['New website order', 'Open HQ to see it.', 'orders'];
  e.waitUntil(self.registration.showNotification(title, { body, icon: 'icon-192.png', tag: to + '-' + Date.now(), data: to }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close(); const to = '/hq/#' + (['customers', 'extras'].includes(e.notification.data) ? e.notification.data : 'orders');
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(async all => {
    const open = all.find(c => new URL(c.url).pathname.startsWith('/hq'));
    if (open) { await open.focus(); return open.navigate(to).catch(() => {}); }
    return self.clients.openWindow(to);
  }));
});
