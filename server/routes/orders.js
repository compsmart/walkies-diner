import { Router } from 'express';
import { z } from 'zod';
import { priceOrder, createOrder, getOrderByReference, publicOrderView } from '../services/orderService.js';
import { createCheckoutSession } from '../services/stripeService.js';
import { db } from '../db.js';

const router = Router();

const orderSchema = z.object({
  serviceType: z.enum(['collection', 'delivery']),
  customerName: z.string().min(2).max(80),
  phone: z.string().min(10).max(20),
  slotTime: z.string().max(50).optional().nullable(),
  notes: z.string().max(500).optional().nullable(),
  allergyNotes: z.string().max(500).optional().nullable(),
  customerEmail: z.string().email().max(120).optional().nullable(),
  paymentMethod: z.enum(['card', 'cash']),
  address: z.object({
    line1: z.string().max(120),
    line2: z.string().max(120).optional().nullable(),
    city: z.string().max(80).optional().nullable(),
    postcode: z.string().max(12)
  }).optional().nullable(),
  items: z.array(z.object({
    itemId: z.number().int().positive(),
    qty: z.number().int().min(1).max(50),
    extraIds: z.array(z.number().int().positive()).optional(),
    sauce: z.string().max(40).optional().nullable(),
    milk: z.string().max(40).optional().nullable(),
    sugars: z.union([z.number().int(), z.string()]).optional().nullable(),
    loadedChoices: z.array(z.string()).optional().nullable(),
    drinkChoice: z.string().max(40).optional().nullable(),
    note: z.string().max(200).optional().nullable()
  })).min(1)
});

router.post('/', async (req, res, next) => {
  try {
    const input = orderSchema.parse(req.body);
    if (input.serviceType === 'delivery' && !input.address) {
      return res.status(400).json({ error: 'address_required' });
    }
    const userId = req.session?.userId || null;
    const customerEmail = userId
      ? db.prepare('SELECT email FROM users WHERE id = ?').get(userId)?.email
      : (input.customerEmail || null);
    const priced = priceOrder(input);
    const order = createOrder(input, priced, userId, customerEmail);

    if (input.paymentMethod === 'card') {
      const session = await createCheckoutSession(order);
      db.prepare('UPDATE orders SET stripe_session_id = ? WHERE id = ?').run(session.id, order.id);
      return res.json({ reference: order.reference, checkoutUrl: session.url });
    }
    return res.json({ reference: order.reference });
  } catch (err) {
    if (err?.issues) return res.status(400).json({ error: 'invalid_input', issues: err.issues });
    if (err?.message === 'below_min_order') {
      return res.status(400).json({ error: 'below_min_order', minOrderPence: err.minOrderPence });
    }
    next(err);
  }
});

router.get('/:reference', (req, res) => {
  const order = getOrderByReference(req.params.reference);
  if (!order) return res.status(404).json({ error: 'not_found' });
  res.json(publicOrderView(order));
});

export default router;
