import { getState, cartTotals, cartCount, update, effectiveMinOrderPence, minOrderShortfallPence } from '../state.js';

function pence(p) { return `£${(p / 100).toFixed(2)}`; }

function lineMods(li) {
  const bits = [];
  if (li.extras?.length) bits.push(li.extras.map((e) => e.name).join(', '));
  if (li.sauce) bits.push(li.sauce);
  if (li.milk) bits.push(li.milk);
  if (li.sugars != null) bits.push(`${li.sugars} sugar${li.sugars === 1 ? '' : 's'}`);
  if (li.loadedChoices?.length) bits.push(li.loadedChoices.join(' + '));
  if (li.drinkChoice) bits.push(li.drinkChoice);
  if (li.note) bits.push(`"${li.note}"`);
  return bits.join(' · ');
}

const NON_ORDER_SCREENS = ['login', 'signup', 'account', 'track'];

export function renderCartBar() {
  const bar = document.getElementById('cartBar');
  const count = cartCount();
  const step = getState().step;
  bar.hidden = count === 0 || NON_ORDER_SCREENS.includes(step);
  document.getElementById('cartCount').textContent = String(count);
  document.getElementById('cartTotal').textContent = pence(cartTotals().total);

  const shortfall = minOrderShortfallPence();
  const min = effectiveMinOrderPence();
  const nextBtn = document.getElementById('cartNext');
  const note = document.getElementById('cartMinNote');
  if (shortfall > 0) {
    bar.classList.add('below-min');
    nextBtn.disabled = true;
    if (note) {
      note.hidden = false;
      note.textContent = `Add ${pence(shortfall)} more — ${pence(min)} min order`;
    }
  } else {
    bar.classList.remove('below-min');
    nextBtn.disabled = false;
    if (note) note.hidden = true;
  }
}

export function renderDrawer() {
  const host = document.getElementById('drawerItems');
  const totals = document.getElementById('drawerTotals');
  const { cart } = getState();
  host.innerHTML = '';
  if (!cart.length) {
    host.innerHTML = '<p style="color:var(--muted);text-align:center;padding:20px 0">No items yet.</p>';
  }
  for (const li of cart) {
    const row = document.createElement('div');
    row.className = 'drawer-item';
    const ex = (li.extras || []).reduce((s, e) => s + e.price, 0);
    const lineTotal = (li.basePrice + ex) * li.qty;
    row.innerHTML = `
      <div><strong>${li.qty}×</strong></div>
      <div>
        <div class="name">${escape(li.name)}</div>
        ${lineMods(li) ? `<div class="mods">${escape(lineMods(li))}</div>` : ''}
      </div>
      <div style="text-align:right">
        <div class="price">${pence(lineTotal)}</div>
        <button class="rm" type="button" data-uid="${li.uid}">Remove</button>
      </div>
    `;
    row.querySelector('.rm').onclick = () => {
      update((s) => { s.cart = s.cart.filter((x) => x.uid !== li.uid); });
    };
    host.appendChild(row);
  }

  const { subtotal, delivery, total } = cartTotals();
  const shortfall = minOrderShortfallPence();
  const min = effectiveMinOrderPence();
  totals.innerHTML = `
    <div class="row"><span>Subtotal</span><span>${pence(subtotal)}</span></div>
    ${delivery ? `<div class="row"><span>Delivery</span><span>${pence(delivery)}</span></div>` : ''}
    <div class="row total"><span>Total</span><span>${pence(total)}</span></div>
    ${shortfall > 0 ? `<div class="min-warn">Minimum order is ${pence(min)} — add ${pence(shortfall)} more to continue.</div>` : ''}
  `;
  const drawerNext = document.getElementById('drawerNext');
  if (drawerNext) drawerNext.disabled = shortfall > 0;
}

function escape(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function bindCart() {
  document.getElementById('cartToggle').onclick = openDrawer;
  document.getElementById('drawerBackdrop').onclick = closeDrawer;
}

export function openDrawer() {
  renderDrawer();
  document.getElementById('drawerBackdrop').hidden = false;
  document.getElementById('cartDrawer').classList.add('open');
  document.getElementById('cartDrawer').setAttribute('aria-hidden', 'false');
}
export function closeDrawer() {
  document.getElementById('drawerBackdrop').hidden = true;
  document.getElementById('cartDrawer').classList.remove('open');
  document.getElementById('cartDrawer').setAttribute('aria-hidden', 'true');
}
