import { db } from '../db.js';
import { getConfig, isShopOpenNow } from '../config.js';

function pad(n, w = 2) {
  return String(n).padStart(w, '0');
}

export function makeReference(now = new Date()) {
  const yy = pad(now.getFullYear() % 100);
  const mm = pad(now.getMonth() + 1);
  const dd = pad(now.getDate());
  const HH = pad(now.getHours());
  const MM = pad(now.getMinutes());
  const SS = pad(now.getSeconds());
  return `WD-${yy}${mm}${dd}-${HH}${MM}${SS}`;
}

function fail(code) { throw Object.assign(new Error(code), { status: 400 }); }

function assertRequiredModifiers(item, line) {
  if (item.item_type === 'butty') {
    if (!line.sauce) fail('sauce_required');
  } else if (item.item_type === 'loaded') {
    if (!Array.isArray(line.loadedChoices) || line.loadedChoices.length !== 5) fail('loaded_fillings_required');
    if (!line.drinkChoice) fail('drink_choice_required');
    if (!line.sauce) fail('sauce_required');
  } else if (item.item_type === 'drink') {
    if (!line.milk) fail('milk_required');
    if (line.sugars == null) fail('sugars_required');
  }
}

// Recalculates totals from DB-authoritative menu prices. Client input is trusted
// for selection (which item, which extras) but never for pricing.
export function priceOrder(input) {
  const cfg = getConfig();
  const itemRows = db.prepare('SELECT id, name, price_pence, item_type, active FROM items').all();
  const extraRows = db.prepare('SELECT id, name, price_pence, applies_to_item_type, active FROM extras').all();
  const itemsById = new Map(itemRows.map((r) => [r.id, r]));
  const extrasById = new Map(extraRows.map((r) => [r.id, r]));

  const priced = [];
  let subtotal = 0;

  for (const line of input.items || []) {
    const item = itemsById.get(line.itemId);
    if (!item || !item.active) {
      throw Object.assign(new Error('item_unavailable'), { status: 400 });
    }
    assertRequiredModifiers(item, line);
    const qty = Math.max(1, Math.min(50, Number(line.qty) || 1));
    let unit = item.price_pence;
    const extras = [];
    for (const eid of line.extraIds || []) {
      const ex = extrasById.get(eid);
      if (!ex || !ex.active) continue;
      if (ex.applies_to_item_type && ex.applies_to_item_type !== item.item_type && ex.applies_to_item_type !== 'any') continue;
      unit += ex.price_pence;
      extras.push(ex.name);
    }
    const modifiers = {
      extras,
      sauce: line.sauce || null,
      milk: line.milk || null,
      sugars: line.sugars ?? null,
      loadedChoices: line.loadedChoices || null,
      drinkChoice: line.drinkChoice || null,
      note: line.note || null
    };
    priced.push({
      item_id: item.id,
      name_snapshot: item.name,
      price_snapshot_pence: unit,
      qty,
      modifiers_json: JSON.stringify(modifiers)
    });
    subtotal += unit * qty;
  }

  let deliveryFee = 0;
  if (input.serviceType === 'delivery') {
    if (!cfg.delivery?.enabled) throw Object.assign(new Error('delivery_disabled'), { status: 400 });
    deliveryFee = cfg.delivery.feeFlatPence || 0;
  }

  const effectiveMin = effectiveMinOrderPence(cfg, input.serviceType);
  if (subtotal < effectiveMin) {
    throw Object.assign(new Error('below_min_order'), { status: 400, minOrderPence: effectiveMin });
  }

  return { priced, subtotal, deliveryFee, total: subtotal + deliveryFee };
}

export function effectiveMinOrderPence(cfg, serviceType) {
  const general = cfg.minOrderPence || 0;
  const deliveryMin = serviceType === 'delivery' ? (cfg.delivery?.minOrderPence || 0) : 0;
  return Math.max(general, deliveryMin);
}

export function createOrder(input, priced, userId = null, customerEmail = null) {
  const cfg = getConfig();
  if (!isShopOpenNow(cfg)) throw Object.assign(new Error('shop_closed'), { status: 409 });

  const reference = makeReference();
  const paymentMethod = input.paymentMethod;
  if (paymentMethod === 'card' && !cfg.payments?.stripeEnabled) {
    throw Object.assign(new Error('card_disabled'), { status: 400 });
  }
  if (paymentMethod === 'cash' && !cfg.payments?.cashEnabled) {
    throw Object.assign(new Error('cash_disabled'), { status: 400 });
  }

  const status = paymentMethod === 'card' ? 'pending_payment' : 'placed';
  const paymentStatus = paymentMethod === 'card' ? 'unpaid' : 'cash_on_delivery';

  const insert = db.prepare(`
    INSERT INTO orders (
      reference, status, service_type, customer_name, phone, address_json, postcode,
      slot_time, notes, allergy_notes, subtotal_pence, delivery_fee_pence, total_pence,
      payment_method, payment_status, user_id, customer_email
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertItem = db.prepare(`
    INSERT INTO order_items (order_id, item_id, name_snapshot, price_snapshot_pence, qty, modifiers_json)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const tx = db.transaction(() => {
    const res = insert.run(
      reference,
      status,
      input.serviceType,
      input.customerName,
      input.phone,
      input.address ? JSON.stringify(input.address) : null,
      input.address?.postcode || null,
      input.slotTime || null,
      input.notes || null,
      input.allergyNotes || null,
      priced.subtotal,
      priced.deliveryFee,
      priced.total,
      paymentMethod,
      paymentStatus,
      userId,
      customerEmail
    );
    const id = res.lastInsertRowid;
    for (const it of priced.priced) {
      insertItem.run(id, it.item_id, it.name_snapshot, it.price_snapshot_pence, it.qty, it.modifiers_json);
    }
    return id;
  });

  const id = tx();
  return getOrderById(id);
}

export function getOrderById(id) {
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
  if (!order) return null;
  order.items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(id);
  return order;
}

export function getOrderByReference(reference) {
  const order = db.prepare('SELECT * FROM orders WHERE reference = ?').get(reference);
  if (!order) return null;
  order.items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(order.id);
  return order;
}

export function publicOrderView(order) {
  if (!order) return null;
  return {
    reference: order.reference,
    status: order.status,
    paymentStatus: order.payment_status,
    serviceType: order.service_type,
    slotTime: order.slot_time,
    firstName: (order.customer_name || '').split(' ')[0],
    total: order.total_pence,
    items: order.items.map((i) => ({ name: i.name_snapshot, qty: i.qty })),
    createdAt: order.created_at
  };
}
