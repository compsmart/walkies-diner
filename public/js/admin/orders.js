import { api } from './api.js';
import { toast } from './toast.js';

function pence(p) { return `£${((p || 0) / 100).toFixed(2)}`; }
function escape(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const STATUS_FLOW = ['placed', 'confirmed', 'preparing', 'ready', 'completed'];
let lastSeenMaxId = 0;
let pollHandle = null;
let mode = 'live'; // live | history

function modsFor(item) {
  try {
    const m = item.modifiers_json ? JSON.parse(item.modifiers_json) : null;
    if (!m) return '';
    const bits = [];
    if (m.extras?.length) bits.push(m.extras.join(', '));
    if (m.sauce) bits.push(m.sauce);
    if (m.milk) bits.push(m.milk);
    if (m.sugars != null) bits.push(`${m.sugars} sugar${m.sugars === 1 ? '' : 's'}`);
    if (m.loadedChoices?.length) bits.push(m.loadedChoices.join(' + '));
    if (m.drinkChoice) bits.push(m.drinkChoice);
    if (m.note) bits.push(`"${m.note}"`);
    return bits.join(' · ');
  } catch { return ''; }
}

function renderOrderCard(o, isNew) {
  const card = document.createElement('div');
  card.className = `order-card ${isNew ? 'unseen' : ''}`;
  card.dataset.id = o.id;

  let address = '';
  if (o.address_json) {
    try {
      const a = JSON.parse(o.address_json);
      address = [a.line1, a.line2, a.city, a.postcode].filter(Boolean).join(', ');
    } catch {}
  }

  const items = (o.items || []).map((i) => `
    <div class="li">
      <div><strong>${i.qty}×</strong> ${escape(i.name_snapshot)} — ${pence(i.price_snapshot_pence * i.qty)}</div>
      ${modsFor(i) ? `<div class="mods">${escape(modsFor(i))}</div>` : ''}
    </div>
  `).join('');

  const nextStatus = STATUS_FLOW[STATUS_FLOW.indexOf(o.status) + 1];

  card.innerHTML = `
    <div class="order-head">
      <div>
        <div class="order-ref">${escape(o.reference)}</div>
        <div class="order-meta">${new Date(o.created_at + 'Z').toLocaleString()} · ${escape(o.service_type)} ${o.slot_time ? '· ' + escape(o.slot_time) : ''}</div>
      </div>
      <div class="order-status ${o.status}">${escape(o.status.replace('_', ' '))}</div>
    </div>
    <div class="order-meta">
      <strong>${escape(o.customer_name)}</strong> · ${escape(o.phone)}
      ${o.user_email ? ` · <span style="color:var(--blue);font-size:13px">${escape(o.user_email)}</span>` : ''}
      ${address ? '<br>' + escape(address) : ''}
    </div>
    <div class="order-items">${items}</div>
    <div class="order-totals">${pence(o.total_pence)} · ${escape(o.payment_method)} (${escape(o.payment_status)})</div>
    ${o.notes ? `<div class="order-meta">Notes: ${escape(o.notes)}</div>` : ''}
    ${o.allergy_notes ? `<div class="order-meta" style="color:var(--bad)"><strong>Allergies:</strong> ${escape(o.allergy_notes)}</div>` : ''}
    <div class="order-actions">
      ${nextStatus ? `<button class="btn btn-primary" data-action="advance" data-next="${nextStatus}">Mark ${escape(nextStatus)}</button>` : ''}
      <button class="btn" data-action="whatsapp">WhatsApp staff</button>
      <button class="btn btn-ghost" data-action="cancel">Cancel</button>
    </div>
  `;

  card.querySelectorAll('[data-action]').forEach((btn) => {
    btn.onclick = async () => {
      const action = btn.dataset.action;
      try {
        if (action === 'advance') {
          await api.setOrderStatus(o.id, btn.dataset.next);
          toast(`Marked ${btn.dataset.next}`, 'ok');
        } else if (action === 'cancel') {
          if (!confirm('Cancel this order?')) return;
          await api.setOrderStatus(o.id, 'cancelled');
          toast('Order cancelled');
        } else if (action === 'whatsapp') {
          const r = await api.whatsapp(o.id);
          window.open(r.url, '_blank');
        }
        refresh();
      } catch (err) {
        toast(err.detail?.error || err.message, 'bad');
      }
    };
  });

  return card;
}

async function refresh() {
  const host = document.getElementById('panel-orders');
  if (!host.classList.contains('active') && mode === 'live') return;
  try {
    const params = mode === 'live'
      ? {}
      : {};
    const orders = await api.orders(params);
    const list = mode === 'live'
      ? orders.filter((o) => !['completed', 'cancelled'].includes(o.status))
      : orders;

    let maxId = lastSeenMaxId;
    const fresh = [];
    for (const o of list) {
      if (o.id > lastSeenMaxId && o.status === 'placed' && lastSeenMaxId > 0) fresh.push(o);
      if (o.id > maxId) maxId = o.id;
    }
    if (fresh.length && lastSeenMaxId > 0) {
      try { document.getElementById('dingAudio')?.play().catch(() => {}); } catch {}
      toast(`${fresh.length} new order${fresh.length === 1 ? '' : 's'}!`, 'ok');
    }
    lastSeenMaxId = maxId;

    const target = mode === 'live' ? document.getElementById('panel-orders') : document.getElementById('panel-history');
    const grid = document.createElement('div');
    grid.className = 'orders-grid';
    for (const o of list) grid.appendChild(renderOrderCard(o, fresh.some((f) => f.id === o.id)));

    target.innerHTML = '';
    const toolbar = document.createElement('div');
    toolbar.className = 'orders-toolbar';
    toolbar.innerHTML = `<strong>${list.length} order${list.length === 1 ? '' : 's'}</strong>`;
    target.appendChild(toolbar);
    if (list.length === 0) {
      const empty = document.createElement('p');
      empty.style.color = 'var(--muted)';
      empty.textContent = mode === 'live' ? 'No active orders.' : 'No orders yet.';
      target.appendChild(empty);
    } else {
      target.appendChild(grid);
    }
  } catch (err) {
    console.error(err);
  }
}

export function initOrders() {
  refresh();
  if (pollHandle) clearInterval(pollHandle);
  pollHandle = setInterval(refresh, 5000);
}

export function initHistory() {
  const prev = mode;
  mode = 'history';
  refresh().finally(() => { mode = prev; });
}
