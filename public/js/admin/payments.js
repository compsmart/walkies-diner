import { api } from './api.js';

function pence(p) { return `£${((p || 0) / 100).toFixed(2)}`; }

export async function initPayments() {
  const host = document.getElementById('panel-payments');
  host.innerHTML = '<p style="color:var(--muted)">Loading…</p>';
  const list = await api.payments();
  host.innerHTML = '';

  if (!list.length) {
    host.innerHTML = '<p style="color:var(--muted)">No payments yet.</p>';
    return;
  }

  const wrap = document.createElement('div');
  wrap.className = 'orders-grid';
  for (const p of list) {
    const card = document.createElement('div');
    card.className = 'order-card';
    card.innerHTML = `
      <div class="order-head">
        <div>
          <div class="order-ref">${p.provider} · ${p.provider_ref || ''}</div>
          <div class="order-meta">${new Date(p.created_at + 'Z').toLocaleString()}</div>
        </div>
        <div class="order-status placed">${p.status}</div>
      </div>
      <div class="order-totals">${pence(p.amount_pence)} · order #${p.order_id}</div>
    `;
    wrap.appendChild(card);
  }
  host.appendChild(wrap);
}
