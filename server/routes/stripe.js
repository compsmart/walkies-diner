import { Router } from 'express';
import { verifyAndConstructEvent } from '../services/stripeService.js';
import { db } from '../db.js';

const router = Router();

// Mounted in index.js BEFORE express.json with raw body parser.
export function rawWebhookHandler(req, res) {
  const signature = req.headers['stripe-signature'];
  let event;
  try {
    event = verifyAndConstructEvent(req.body, signature);
  } catch (err) {
    console.error('Stripe webhook signature failure', err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  if (event.type === 'checkout.session.completed') {
    const session = event.data.object;
    const orderId = Number(session.metadata?.order_id);
    if (orderId) {
      const order = db.prepare('SELECT id, total_pence FROM orders WHERE id = ?').get(orderId);
      if (order) {
        const tx = db.transaction(() => {
          db.prepare(`UPDATE orders SET payment_status = 'paid', status = 'placed' WHERE id = ?`).run(orderId);
          db.prepare(`
            INSERT INTO payments (order_id, provider, provider_ref, amount_pence, status, raw_json)
            VALUES (?, 'stripe', ?, ?, 'succeeded', ?)
          `).run(orderId, session.id, order.total_pence, JSON.stringify(session));
        });
        tx();
      }
    }
  } else if (event.type === 'checkout.session.expired') {
    const session = event.data.object;
    const orderId = Number(session.metadata?.order_id);
    if (orderId) {
      db.prepare(`UPDATE orders SET status = 'cancelled' WHERE id = ? AND status = 'pending_payment'`).run(orderId);
    }
  }

  res.json({ received: true });
}

export default router;
