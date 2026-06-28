import Stripe from 'stripe';

let _stripe = null;
function client() {
  if (!_stripe) {
    const key = process.env.STRIPE_SECRET_KEY;
    if (!key) throw Object.assign(new Error('stripe_not_configured'), { status: 500 });
    _stripe = new Stripe(key);
  }
  return _stripe;
}

export async function createCheckoutSession(order) {
  const base = process.env.PUBLIC_BASE_URL || 'http://localhost:3000';
  const line_items = order.items.map((i) => ({
    price_data: {
      currency: 'gbp',
      product_data: { name: `${i.qty}x ${i.name_snapshot}` },
      unit_amount: i.price_snapshot_pence
    },
    quantity: i.qty
  }));
  if (order.delivery_fee_pence > 0) {
    line_items.push({
      price_data: {
        currency: 'gbp',
        product_data: { name: 'Delivery' },
        unit_amount: order.delivery_fee_pence
      },
      quantity: 1
    });
  }
  const session = await client().checkout.sessions.create({
    mode: 'payment',
    line_items,
    metadata: { order_id: String(order.id), reference: order.reference },
    success_url: `${base}/order/${order.reference}?status=success`,
    cancel_url: `${base}/order/${order.reference}?status=cancel`
  });
  return session;
}

export function verifyAndConstructEvent(rawBody, signature) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) throw Object.assign(new Error('webhook_secret_missing'), { status: 500 });
  return client().webhooks.constructEvent(rawBody, signature, secret);
}
