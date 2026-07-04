import { api } from './api.js';
import { toast } from './toast.js';

function pence(p) { return `£${((p || 0) / 100).toFixed(2)}`; }
function escape(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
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

function renderUserOrderCard(o) {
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
  return `
    <div class="order-card">
      <div class="order-head">
        <div>
          <div class="order-ref">${escape(o.reference)}</div>
          <div class="order-meta">${new Date(o.created_at + 'Z').toLocaleString()} · ${escape(o.service_type)}</div>
        </div>
        <div class="order-status ${o.status}">${escape(o.status.replace('_', ' '))}</div>
      </div>
      ${address ? `<div class="order-meta">${escape(address)}</div>` : ''}
      <div class="order-items">${items}</div>
      <div class="order-totals">${pence(o.total_pence)} · ${escape(o.payment_method)} (${escape(o.payment_status)})</div>
    </div>
  `;
}

async function showUserDetail(userId, host) {
  host.innerHTML = '<p style="color:var(--muted)">Loading…</p>';
  try {
    const u = await api.user(userId);
    const totalSpend = u.orders.reduce((s, o) => s + (o.total_pence || 0), 0);
    host.innerHTML = `
      <button class="btn btn-ghost btn-sm" id="usersBackBtn" style="margin-bottom:12px">&#8592; All users</button>
      <div class="card" style="margin-bottom:16px">
        <h3 style="margin:0 0 8px;color:var(--navy)">${escape(u.name || '—')}</h3>
        <div style="font-size:14px;color:var(--muted)">${escape(u.email)}</div>
        ${u.phone ? `<div style="font-size:14px;color:var(--muted)">${escape(u.phone)}</div>` : ''}
        <div style="font-size:13px;color:var(--muted);margin-top:8px">
          Registered ${new Date(u.created_at + 'Z').toLocaleDateString('en-GB')} ·
          ${u.orders.length} order${u.orders.length === 1 ? '' : 's'} ·
          Total spend: ${pence(totalSpend)}
        </div>
      </div>
      <h3 style="color:var(--navy);margin:0 0 12px">Order history</h3>
      <div class="orders-grid" id="userOrdersGrid">
        ${u.orders.length ? u.orders.map(renderUserOrderCard).join('') : '<p style="color:var(--muted)">No orders yet.</p>'}
      </div>
    `;
    document.getElementById('usersBackBtn')?.addEventListener('click', () => initUsers());
  } catch (err) {
    host.innerHTML = `<p style="color:var(--bad)">Could not load user: ${escape(err.message)}</p>`;
  }
}

export async function initUsers() {
  const host = document.getElementById('panel-users');
  if (!host) return;
  host.innerHTML = '<p style="color:var(--muted)">Loading…</p>';
  try {
    const users = await api.users();
    const toolbar = document.createElement('div');
    toolbar.className = 'orders-toolbar';
    toolbar.innerHTML = `<strong>${users.length} user${users.length === 1 ? '' : 's'}</strong>`;

    const tableWrap = document.createElement('div');
    tableWrap.style.overflowX = 'auto';
    tableWrap.innerHTML = `
      <table class="users-table">
        <thead>
          <tr>
            <th>Email</th>
            <th>Name</th>
            <th>Phone</th>
            <th>Orders</th>
            <th>Total spend</th>
            <th>Registered</th>
          </tr>
        </thead>
        <tbody>
          ${users.length ? users.map((u) => `
            <tr class="user-row" data-id="${u.id}" style="cursor:pointer">
              <td>${escape(u.email)}</td>
              <td>${escape(u.name || '—')}</td>
              <td>${escape(u.phone || '—')}</td>
              <td>${u.order_count || 0}</td>
              <td>${pence(u.total_spend_pence)}</td>
              <td>${new Date(u.created_at + 'Z').toLocaleDateString('en-GB')}</td>
            </tr>
          `).join('') : '<tr><td colspan="6" style="color:var(--muted);text-align:center;padding:20px">No users yet.</td></tr>'}
        </tbody>
      </table>
    `;

    host.innerHTML = '';
    host.appendChild(toolbar);
    host.appendChild(tableWrap);

    host.querySelectorAll('.user-row').forEach((row) => {
      row.onclick = () => showUserDetail(row.dataset.id, host);
    });
  } catch (err) {
    host.innerHTML = `<p style="color:var(--bad)">Could not load users: ${escape(err.message)}</p>`;
    console.error(err);
  }
}
