import { Router } from 'express';
import { db } from '../db.js';

const router = Router();

router.get('/vapid-public-key', (_req, res) => {
  const key = process.env.VAPID_PUBLIC_KEY;
  if (!key) return res.status(503).json({ error: 'push_not_configured' });
  res.json({ key });
});

router.post('/subscribe', (req, res) => {
  const { ref, subscription } = req.body ?? {};
  if (!ref || !subscription?.endpoint || !subscription?.keys?.p256dh || !subscription?.keys?.auth) {
    return res.status(400).json({ error: 'invalid_subscription' });
  }
  db.prepare(`
    INSERT INTO push_subscriptions (order_ref, endpoint, p256dh, auth)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(order_ref, endpoint) DO NOTHING
  `).run(ref, subscription.endpoint, subscription.keys.p256dh, subscription.keys.auth);
  res.json({ ok: true });
});

export default router;
