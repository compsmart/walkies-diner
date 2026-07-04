self.addEventListener('push', (e) => {
  const { title, body, ref } = e.data.json();
  e.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: '/images/logo.png',
      badge: '/images/logo.png',
      data: { ref },
      vibrate: [200, 100, 200],
    })
  );
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      const url = `/order/${e.notification.data.ref}`;
      const existing = list.find((c) => c.url.includes(e.notification.data.ref));
      if (existing) return existing.focus();
      return clients.openWindow(url);
    })
  );
});
