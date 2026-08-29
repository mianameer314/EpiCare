// Firebase Cloud Messaging Service Worker for background push alerts.
// Delivers SOS + medication reminders reliably with aggressive alarm vibration.
// Uses a unified single-path push handler to eliminate duplicate notification risks.

const ICON = '/icon-192.png';
const BADGE = '/favicon.svg';
const DEFAULT_TAG = 'epicare-emergency';

function showEpicareNotification(title, body, data = {}) {
  // Aggressive alarm-style vibration pattern: long buzz, short pause, repeat
  const ALARM_VIBRATE = [
    500, 100, 500, 100, 500, 100,  // 3 long buzzes
    200, 100, 200, 100, 200, 100,  // 3 short buzzes
    500, 100, 500, 100, 500, 100,  // 3 long buzzes again
    200, 100, 200, 100, 200, 100,  // 3 short buzzes again
    800,                             // long final buzz
  ];

  const tag = data.tag || data.notification_id || DEFAULT_TAG;

  return self.registration.showNotification(title, {
    body,
    icon: ICON,
    badge: BADGE,
    vibrate: ALARM_VIBRATE,
    tag: tag,
    requireInteraction: true,
    renotify: true,
    silent: false,
    data,
  });
}

// ── Unified Push Event Handler ──
// Single deterministic path for all background / screen-off FCM & Web Push events.
self.addEventListener('push', (event) => {
  if (!event.data) return;

  event.waitUntil((async () => {
    let title = '🚨 EpiCare Emergency Alert';
    let body = 'Immediate attention requested.';
    let data = {};

    try {
      const payload = event.data.json();
      // Data-only messages (standard for FCM SOS & reminders)
      if (payload.data) {
        title = payload.data.title || title;
        body = payload.data.body || body;
        data = payload.data;
      }
      // Notification messages
      if (payload.notification) {
        title = payload.notification.title || title;
        body = payload.notification.body || body;
      }
      // Top-level payload fallback
      if (payload.title) title = payload.title;
      if (payload.body) body = payload.body;
    } catch {
      body = event.data.text() || body;
    }

    console.log('[firebase-messaging-sw.js] push event received:', title);
    return showEpicareNotification(title, body, data);
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/dashboard';

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (let client of windowClients) {
        if (client.url.includes(self.location.origin) && 'focus' in client) {
          client.navigate(targetUrl);
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    })
  );
});
