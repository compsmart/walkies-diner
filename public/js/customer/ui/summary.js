import { getState, cartTotals } from '../state.js';

function pence(p) { return `£${(p / 100).toFixed(2)}`; }
function escape(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function renderSummary() {
  const s = getState();
  const host = document.getElementById('summaryCard');
  const { subtotal, delivery, total } = cartTotals();

  const c = s.customer;
  let address = '';
  if (c.serviceType === 'delivery' && c.address) {
    address = [c.address.line1, c.address.line2, c.address.city, c.address.postcode].filter(Boolean).join(', ');
  }

  const items = s.cart.map((li) => {
    const ex = (li.extras || []).reduce((sum, e) => sum + e.price, 0);
    const lineTotal = (li.basePrice + ex) * li.qty;
    const mods = [];
    if (li.extras?.length) mods.push(li.extras.map((e) => e.name).join(', '));
    if (li.sauce) mods.push(li.sauce);
    if (li.milk) mods.push(li.milk);
    if (li.sugars != null) mods.push(`${li.sugars} sugar${li.sugars === 1 ? '' : 's'}`);
    if (li.loadedChoices?.length) mods.push(li.loadedChoices.join(' + '));
    if (li.drinkChoice) mods.push(li.drinkChoice);
    if (li.note) mods.push(`"${li.note}"`);
    return `
      <div class="summary-line">
        <div>
          <div class="name">${li.qty}× ${escape(li.name)}</div>
          ${mods.length ? `<div class="mods">${escape(mods.join(' · '))}</div>` : ''}
        </div>
        <div><strong>${pence(lineTotal)}</strong></div>
      </div>
    `;
  }).join('');

  host.innerHTML = `
    <div style="margin-bottom:10px">
      <strong>${escape(c.name || 'Guest')}</strong><br>
      <span style="color:var(--muted)">${escape(c.phone)}</span><br>
      <span style="color:var(--muted)">${escape(c.serviceType)} · ${escape(c.slotTime || '')}</span>
      ${address ? `<br><span style="color:var(--muted)">${escape(address)}</span>` : ''}
    </div>
    ${items}
    <div class="summary-totals">
      <div class="row"><span>Subtotal</span><span>${pence(subtotal)}</span></div>
      ${delivery ? `<div class="row"><span>Delivery</span><span>${pence(delivery)}</span></div>` : ''}
      <div class="row total"><span>Total</span><span>${pence(total)}</span></div>
      <div class="row"><span>Payment</span><span>${escape(c.paymentMethod === 'card' ? 'Card (Stripe)' : 'Cash')}</span></div>
    </div>
    ${c.notes ? `<div style="margin-top:10px;color:var(--muted)"><strong>Notes:</strong> ${escape(c.notes)}</div>` : ''}
    ${c.allergyNotes ? `<div style="margin-top:6px;color:var(--bad)"><strong>Allergies:</strong> ${escape(c.allergyNotes)}</div>` : ''}
  `;
}
