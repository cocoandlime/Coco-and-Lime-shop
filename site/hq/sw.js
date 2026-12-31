// Shows phone notifications for new website orders, even when HQ is closed. The words never change,
// so nothing about a customer appears on a locked screen. It does nothing else: no caching.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => e.waitUntil(self.registration.showNotification('New website order', { body: 'Open HQ to see it.', icon: 'icon-192.png', tag: 'order-' + Date.now(), data: 'orders' })));
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(async all => {
    const open = all.find(c => new URL(c.url).pathname.startsWith('/hq'));
    if (open) { await open.focus(); return open.navigate('/hq/#orders').catch(() => {}); }
    return self.clients.openWindow('/hq/#orders');
  }));
});
