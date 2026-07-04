// Tiny pub/sub store.
const subs = new Set();
const state = {
  menu: null,           // { categories, extras, config, open }
  cart: [],             // [{ uid, itemId, name, basePrice, qty, extras: [{id,name,price}], sauce, milk, sugars, loadedChoices, note }]
  step: 'menu',         // menu | details | payment | summary | track | login | signup | account
  unlockedSteps: ['menu'], // steps the user has explicitly reached via Next
  user: null,           // null = guest, or { id, email, name, phone }
  customer: {
    name: '', phone: '', email: '', serviceType: 'collection',
    slotMode: 'asap', slotTime: 'ASAP',
    notes: '', allergyNotes: '',
    address: null,
    paymentMethod: 'card',
    accountMode: 'guest' // 'guest' | 'account'
  },
  postcode: { value: '', valid: false, withinDeliveryZone: false, distanceMiles: null, addresses: [] }
};

export function getState() { return state; }
export function subscribe(fn) { subs.add(fn); return () => subs.delete(fn); }
export function set(partial) {
  Object.assign(state, partial);
  emit();
}
export function update(fn) {
  fn(state);
  emit();
}
function emit() { for (const s of subs) s(state); }

export function cartTotals() {
  let subtotal = 0;
  for (const li of state.cart) {
    const extras = (li.extras || []).reduce((s, e) => s + e.price, 0);
    subtotal += (li.basePrice + extras) * li.qty;
  }
  let delivery = 0;
  const cfg = state.menu?.config;
  if (state.customer.serviceType === 'delivery' && cfg?.delivery?.enabled) {
    delivery = cfg.delivery.feeFlatPence || 0;
  }
  return { subtotal, delivery, total: subtotal + delivery };
}

let uidCounter = 0;
export function nextUid() { return `u${Date.now()}_${++uidCounter}`; }

export function cartCount() {
  return state.cart.reduce((s, li) => s + li.qty, 0);
}

export function effectiveMinOrderPence() {
  const cfg = state.menu?.config;
  if (!cfg) return 0;
  const general = cfg.minOrderPence || 0;
  const deliveryMin = state.customer.serviceType === 'delivery' ? (cfg.delivery?.minOrderPence || 0) : 0;
  return Math.max(general, deliveryMin);
}

export function minOrderShortfallPence() {
  const min = effectiveMinOrderPence();
  if (min <= 0) return 0;
  const { subtotal } = cartTotals();
  return Math.max(0, min - subtotal);
}
