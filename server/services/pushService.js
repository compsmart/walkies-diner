import webpush from 'web-push';
import { getConfig } from '../config.js';
import { db } from '../db.js';

let initialised = false;

function init() {
  if (initialised) return;
  if (!process.env.VAPID_PUBLIC_KEY || !process.env.VAPID_PRIVATE_KEY) return;
  webpush.setVapidDetails(
    process.env.VAPID_MAILTO || 'mailto:admin@example.com',
    process.env.VAPID_PUBLIC_KEY,
    process.env.VAPID_PRIVATE_KEY
  );
  initialised = true;
}

export async function notifyOrderStatus(orderRef, status, serviceType) {
  init();
  if (!initialised) return;

  const cfg = getConfig();
  const messages = cfg.notifications?.pushMessages ?? {};
  const msg = messages[`${status}_${serviceType}`] ?? messages[status];
  if (!msg) return;

  const subs = db.prepare('SELECT * FROM push_subscriptions WHERE order_ref = ?').all(orderRef);
  if (!subs.length) return;

  const payload = JSON.stringify({ title: cfg.shop?.name || 'Walkies Diner', body: msg, ref: orderRef });

  await Promise.allSettled(subs.map((s) =>
    webpush.sendNotification(
      { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
      payload
    ).catch((err) => {
      if (err.statusCode === 410 || err.statusCode === 404) {
        db.prepare('DELETE FROM push_subscriptions WHERE id = ?').run(s.id);
      }
    })
  ));
}
