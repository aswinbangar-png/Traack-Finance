/* Traack Finance — Firebase Cloud Messaging Service Worker */
/* Note: Firebase config is injected dynamically at registration or configured via Hosting /__/firebase/init.js */
self.addEventListener('push', function (event) {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch (_) {
    payload = { notification: { title: 'Traack Finance', body: event.data ? event.data.text() : 'New pool activity' } };
  }
  const n = payload.notification || payload.data || {};
  const title = n.title || 'Traack Finance';
  const options = {
    body: n.body || n.message || 'Tap to open Traack Finance',
    icon: '/icon.svg',
    badge: '/icon.svg',
    tag: n.id || 'traack-alert',
    data: { url: n.url || '/', tab: n.targetTab || 'dash' },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
      for (const client of list) {
        if ('focus' in client) return client.focus();
      }
      if (self.clients.openWindow) return self.clients.openWindow(target);
    }),
  );
});
