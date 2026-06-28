import { getState, update } from '../state.js';

export function renderPayment() {
  const state = getState();
  const cfg = state.menu?.config?.payments || {};
  const container = document.getElementById('payOptions');
  container.innerHTML = '';

  const options = [];
  if (cfg.stripeEnabled) options.push({ val: 'card', title: 'Pay by card', sub: 'Apple Pay, Google Pay or card via Stripe' });
  if (cfg.cashEnabled) options.push({ val: 'cash', title: 'Pay cash', sub: 'Pay on collection or delivery' });

  if (!options.length) {
    container.innerHTML = '<p style="color:var(--muted)">No payment methods available right now.</p>';
    return;
  }

  for (const opt of options) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pay-opt';
    btn.dataset.val = opt.val;
    btn.innerHTML = `
      <div class="pay-opt-title">${opt.title}</div>
      <div class="pay-opt-sub">${opt.sub}</div>
    `;
    btn.onclick = () => {
      container.querySelectorAll('.pay-opt').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      update((s) => { s.customer.paymentMethod = opt.val; });
    };
    container.appendChild(btn);
  }

  const def = state.customer.paymentMethod && container.querySelector(`[data-val="${state.customer.paymentMethod}"]`);
  (def || container.querySelector('.pay-opt'))?.click();
}
