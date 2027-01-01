// Shows phone notifications for new website orders and Rewards sign-ups, even when HQ is closed. The words are fixed,
// so nothing about a customer appears on a locked screen. It does nothing else: no caching.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => {
  const join = !!e.data && e.data.text() === 'join';
  e.waitUntil(self.registration.showNotification(join ? 'Someone joined Rewards' : 'New website order', { body: join ? 'Open HQ to see who.' : 'Open HQ to see it.', icon: 'icon-192.png', tag: (join ? 'join-' : 'order-') + Date.now(), data: join ? 'customers' : 'orders' }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close(); const to = '/hq/#' + (e.notification.data === 'customers' ? 'customers' : 'orders');
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(async all => {
    const open = all.find(c => new URL(c.url).pathname.startsWith('/hq'));
    if (open) { await open.focus(); return open.navigate(to).catch(() => {}); }
    return self.clients.openWindow(to);
  }));
});
