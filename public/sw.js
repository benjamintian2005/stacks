/* Shows notifications while Stacks is closed. It does nothing else: pages always come from the site. */

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let message = {};
  try {
    message = event.data.json();
  } catch {
    // Something has to be shown for every push, or phones stop delivering them.
  }
  const { title = 'Something new on Stacks', body = '', url = '/activity', tag, news } = message;
  event.waitUntil(
    Promise.all([
      self.registration.showNotification(title, { body, tag, icon: '/icon-192.png', data: { url } }),
      typeof news === 'number' && self.navigator.setAppBadge ? self.navigator.setAppBadge(news).catch(() => {}) : null,
    ]),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url ?? '/activity', self.location.origin).href;
  event.waitUntil(
    (async () => {
      const [open] = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      if (open) {
        try {
          await open.focus();
          if (await open.navigate(url)) return;
        } catch {
          // Then in a new window.
        }
      }
      await self.clients.openWindow(url);
    })(),
  );
});
