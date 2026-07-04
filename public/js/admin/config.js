import { api } from './api.js';
import { toast } from './toast.js';

const DAYS = [['mon', 'Mon'], ['tue', 'Tue'], ['wed', 'Wed'], ['thu', 'Thu'], ['fri', 'Fri'], ['sat', 'Sat'], ['sun', 'Sun']];

export async function initConfig() {
  const host = document.getElementById('panel-config');
  host.innerHTML = '<p style="color:var(--muted)">Loading…</p>';
  const cfg = await api.config();
  host.innerHTML = '';

  const form = document.createElement('div');
  form.className = 'config-form';
  form.innerHTML = `
    <div class="config-group">
      <h4>Shop status</h4>
      <div class="config-row full">
        <label>Manual override
          <select id="cfgOverride">
            <option value="">(use opening hours)</option>
            <option value="open">Force open</option>
            <option value="closed">Force closed</option>
          </select>
        </label>
      </div>
    </div>

    <div class="config-group">
      <h4>Opening hours (24h, blank = closed)</h4>
      ${DAYS.map(([k, label]) => {
        const r = cfg.status.openingHours?.[k]?.[0] || ['', ''];
        return `
          <div class="hour-row">
            <label>${label}</label>
            <input type="time" data-day="${k}" data-i="0" value="${r[0] || ''}" />
            <input type="time" data-day="${k}" data-i="1" value="${r[1] || ''}" />
            <span></span>
          </div>`;
      }).join('')}
    </div>

    <div class="config-group">
      <h4>Minimum order</h4>
      <label>Minimum order total (£) — applies to every order
        <input type="number" id="minOrderTotal" step="0.01" min="0" value="${((cfg.minOrderPence || 0) / 100).toFixed(2)}" />
      </label>
    </div>

    <div class="config-group">
      <h4>Payments</h4>
      <label class="toggle-row"><input type="checkbox" id="payStripe" ${cfg.payments.stripeEnabled ? 'checked' : ''} /> Enable card payments (Stripe)</label>
      <label class="toggle-row"><input type="checkbox" id="payCash" ${cfg.payments.cashEnabled ? 'checked' : ''} /> Enable cash payments</label>
    </div>

    <div class="config-group">
      <h4>Delivery</h4>
      <label class="toggle-row"><input type="checkbox" id="delEnabled" ${cfg.delivery.enabled ? 'checked' : ''} /> Enable delivery</label>
      <div class="config-row">
        <label>Min order (£) <input type="number" id="delMin" step="0.01" value="${(cfg.delivery.minOrderPence / 100).toFixed(2)}" /></label>
        <label>Delivery fee (£) <input type="number" id="delFee" step="0.01" value="${(cfg.delivery.feeFlatPence / 100).toFixed(2)}" /></label>
      </div>
      <div class="config-row">
        <label>Max distance (miles) <input type="number" id="delMaxMi" step="0.1" value="${cfg.delivery.maxDistanceMiles}" /></label>
        <label>Allowed postcode prefixes (comma)
          <input type="text" id="delPrefixes" value="${(cfg.delivery.allowedPostcodePrefixes || []).join(', ')}" />
        </label>
      </div>
    </div>

    <div class="config-group">
      <h4>Collection</h4>
      <label class="toggle-row"><input type="checkbox" id="colEnabled" ${cfg.collection.enabled ? 'checked' : ''} /> Enable collection</label>
      <label>Lead time (minutes) <input type="number" id="colLead" value="${cfg.collection.leadTimeMinutes}" /></label>
    </div>

    <div class="config-group">
      <h4>Notifications</h4>
      <div class="config-row">
        <label>Staff WhatsApp (E.164, no +) <input type="text" id="notWa" value="${cfg.notifications.whatsappStaffNumberE164 || ''}" /></label>
        <label>Email (optional) <input type="email" id="notEmail" value="${cfg.notifications.emailTo || ''}" /></label>
      </div>
    </div>

    <div class="config-group">
      <h4>Customer push notification messages</h4>
      <p style="font-size:13px;color:var(--muted);margin:0 0 10px">Sent to customers when their order status changes. Leave blank to send no notification for that status.</p>
      ${[
        ['confirmed',        'Order confirmed'],
        ['preparing',        'Order being prepared'],
        ['ready_collection', 'Ready for collection'],
        ['ready_delivery',   'Out for delivery'],
        ['completed',        'Order completed'],
        ['cancelled',        'Order cancelled'],
      ].map(([key, label]) => `
        <label style="display:block;margin-bottom:8px">${label}
          <input type="text" class="push-msg" data-key="${key}" value="${escape(cfg.notifications?.pushMessages?.[key] || '')}" />
        </label>`).join('')}
    </div>

    <div class="config-group">
      <h4>Shop info</h4>
      <div class="config-row">
        <label>Shop name <input type="text" id="shopName" value="${cfg.shop.name}" /></label>
        <label>Shop phone (E.164) <input type="text" id="shopPhone" value="${cfg.shop.phoneE164}" /></label>
      </div>
      <label>Base postcode <input type="text" id="shopPostcode" value="${cfg.shop.basePostcode}" /></label>
    </div>

    <button class="btn btn-primary btn-block" id="cfgSave">Save configuration</button>
  `;

  form.querySelector('#cfgOverride').value = cfg.status.manualOverride || '';

  form.querySelector('#cfgSave').onclick = async () => {
    const next = JSON.parse(JSON.stringify(cfg));
    next.status.manualOverride = form.querySelector('#cfgOverride').value || null;

    for (const [k] of DAYS) {
      const from = form.querySelector(`input[data-day="${k}"][data-i="0"]`).value;
      const to = form.querySelector(`input[data-day="${k}"][data-i="1"]`).value;
      next.status.openingHours[k] = (from && to) ? [[from, to]] : [];
    }

    next.minOrderPence = Math.round(Number(form.querySelector('#minOrderTotal').value) * 100);
    next.payments.stripeEnabled = form.querySelector('#payStripe').checked;
    next.payments.cashEnabled = form.querySelector('#payCash').checked;

    next.delivery.enabled = form.querySelector('#delEnabled').checked;
    next.delivery.minOrderPence = Math.round(Number(form.querySelector('#delMin').value) * 100);
    next.delivery.feeFlatPence = Math.round(Number(form.querySelector('#delFee').value) * 100);
    next.delivery.maxDistanceMiles = Number(form.querySelector('#delMaxMi').value);
    next.delivery.allowedPostcodePrefixes = form.querySelector('#delPrefixes').value
      .split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);

    next.collection.enabled = form.querySelector('#colEnabled').checked;
    next.collection.leadTimeMinutes = Number(form.querySelector('#colLead').value);

    next.notifications.whatsappStaffNumberE164 = form.querySelector('#notWa').value.trim();
    next.notifications.emailTo = form.querySelector('#notEmail').value.trim();

    next.notifications.pushMessages = {};
    form.querySelectorAll('.push-msg').forEach((el) => {
      const v = el.value.trim();
      if (v) next.notifications.pushMessages[el.dataset.key] = v;
    });

    next.shop.name = form.querySelector('#shopName').value.trim();
    next.shop.phoneE164 = form.querySelector('#shopPhone').value.trim();
    next.shop.basePostcode = form.querySelector('#shopPostcode').value.trim();

    try {
      await api.saveConfig(next);
      toast('Configuration saved', 'ok');
    } catch (err) {
      toast(err.detail?.error || err.message, 'bad');
    }
  };

  host.appendChild(form);
}
