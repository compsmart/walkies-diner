import { getConfig } from '../config.js';

function pence(p) {
  return `£${(p / 100).toFixed(2)}`;
}

export function buildOrderSummary(order, items) {
  const cfg = getConfig();
  const lines = [];
  lines.push(`*${cfg.shop.name} order ${order.reference}*`);
  lines.push(`Type: ${order.service_type}`);
  lines.push(`Name: ${order.customer_name}`);
  lines.push(`Phone: ${order.phone}`);
  if (order.slot_time) lines.push(`Time: ${order.slot_time}`);
  if (order.address_json) {
    try {
      const a = JSON.parse(order.address_json);
      const addr = [a.line1, a.line2, a.city, a.postcode].filter(Boolean).join(', ');
      if (addr) lines.push(`Address: ${addr}`);
    } catch {}
  }
  lines.push('');
  lines.push('Items:');
  for (const it of items) {
    let mods = '';
    try {
      const m = it.modifiers_json ? JSON.parse(it.modifiers_json) : null;
      if (m) {
        const bits = [];
        if (m.extras?.length) bits.push(`extras: ${m.extras.join(', ')}`);
        if (m.sauce) bits.push(`sauce: ${m.sauce}`);
        if (m.milk) bits.push(`milk: ${m.milk}`);
        if (m.sugars != null) bits.push(`sugars: ${m.sugars}`);
        if (m.loadedChoices?.length) bits.push(`fillings: ${m.loadedChoices.join(', ')}`);
        if (m.drinkChoice) bits.push(`drink: ${m.drinkChoice}`);
        if (m.note) bits.push(`note: ${m.note}`);
        if (bits.length) mods = ` (${bits.join('; ')})`;
      }
    } catch {}
    lines.push(`  ${it.qty} x ${it.name_snapshot}${mods} — ${pence(it.price_snapshot_pence * it.qty)}`);
  }
  lines.push('');
  lines.push(`Subtotal: ${pence(order.subtotal_pence)}`);
  if (order.delivery_fee_pence) lines.push(`Delivery: ${pence(order.delivery_fee_pence)}`);
  lines.push(`Total: ${pence(order.total_pence)}`);
  lines.push(`Payment: ${order.payment_method} (${order.payment_status})`);
  if (order.notes) lines.push(`Notes: ${order.notes}`);
  if (order.allergy_notes) lines.push(`Allergies: ${order.allergy_notes}`);
  return lines.join('\n');
}

export function whatsAppLink(summaryText) {
  const cfg = getConfig();
  const number = cfg.notifications?.whatsappStaffNumberE164 || cfg.shop?.phoneE164 || '';
  return `https://wa.me/${number}?text=${encodeURIComponent(summaryText)}`;
}
