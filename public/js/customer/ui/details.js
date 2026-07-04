import { getState, update, effectiveMinOrderPence, minOrderShortfallPence } from '../state.js';
import { renderAddress, refreshAddressVisibility } from './address.js';

const DAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

export function prefillDetailsFromUser() {
  const { user } = getState();
  if (!user) return;
  const nameEl = document.getElementById('fName');
  const phoneEl = document.getElementById('fPhone');
  const emailEl = document.getElementById('fEmail');
  if (nameEl && !nameEl.value && user.name) { nameEl.value = user.name; update((s) => { s.customer.name = user.name; }); }
  if (phoneEl && !phoneEl.value && user.phone) { phoneEl.value = user.phone; update((s) => { s.customer.phone = user.phone; }); }
  if (emailEl && !emailEl.value && user.email) { emailEl.value = user.email; update((s) => { s.customer.email = user.email; }); }
  // Hide account-choice chip group when already logged in
  const ac = document.getElementById('accountChoice');
  if (ac) ac.hidden = true;
}

export function bindDetails() {
  const set = (k) => (e) => update((s) => { s.customer[k] = e.target.value; });

  document.getElementById('fName').oninput = set('name');
  document.getElementById('fPhone').oninput = set('phone');
  document.getElementById('fEmail').oninput = set('email');
  document.getElementById('fNotes').oninput = set('notes');
  document.getElementById('fAllergy').oninput = set('allergyNotes');

  // Guest vs account choice
  document.querySelectorAll('#accountModeGroup .chip').forEach((chip) => {
    chip.onclick = () => {
      document.querySelectorAll('#accountModeGroup .chip').forEach((c) => {
        c.setAttribute('aria-checked', 'false');
        c.classList.remove('active');
      });
      chip.setAttribute('aria-checked', 'true');
      chip.classList.add('active');
      update((s) => { s.customer.accountMode = chip.dataset.val; });
    };
  });
  const acctDef = document.querySelector('#accountModeGroup .chip[data-val="guest"]');
  acctDef?.classList.add('active');
  acctDef?.setAttribute('aria-checked', 'true');

  document.querySelectorAll('#serviceGroup .chip').forEach((chip) => {
    chip.onclick = () => {
      document.querySelectorAll('#serviceGroup .chip').forEach((c) => {
        c.setAttribute('aria-checked', 'false');
        c.classList.remove('active');
      });
      chip.setAttribute('aria-checked', 'true');
      chip.classList.add('active');
      update((s) => { s.customer.serviceType = chip.dataset.val; });
      refreshSlotLabel();
      refreshAddressVisibility();
    };
  });
  const svcDef = document.querySelector('#serviceGroup .chip[data-val="collection"]');
  svcDef?.classList.add('active');
  svcDef?.setAttribute('aria-checked', 'true');

  // Slot mode (ASAP / pick a time)
  document.querySelectorAll('#slotModeGroup .chip').forEach((chip) => {
    chip.onclick = () => {
      document.querySelectorAll('#slotModeGroup .chip').forEach((c) => {
        c.setAttribute('aria-checked', 'false');
        c.classList.remove('active');
      });
      chip.setAttribute('aria-checked', 'true');
      chip.classList.add('active');
      const mode = chip.dataset.val;
      update((s) => { s.customer.slotMode = mode; });
      applySlotMode();
    };
  });
  const slotDef = document.querySelector('#slotModeGroup .chip[data-val="asap"]');
  slotDef?.classList.add('active');
  slotDef?.setAttribute('aria-checked', 'true');
  update((s) => { s.customer.slotMode = 'asap'; s.customer.slotTime = 'ASAP'; });

  document.getElementById('fSlot').oninput = (e) => {
    update((s) => { s.customer.slotTime = e.target.value; });
    refreshSlotStatus();
  };

  refreshSlotLabel();
  applySlotMode();
  renderAddress();
}

function applySlotMode() {
  const s = getState();
  const input = document.getElementById('fSlot');
  if (s.customer.slotMode === 'set') {
    input.hidden = false;
    if (!s.customer.slotTime || s.customer.slotTime === 'ASAP') {
      const now = new Date();
      const next = new Date(now.getTime() + (s.menu?.config?.collection?.leadTimeMinutes || 15) * 60000);
      const hhmm = `${String(next.getHours()).padStart(2, '0')}:${String(next.getMinutes()).padStart(2, '0')}`;
      input.value = hhmm;
      update((st) => { st.customer.slotTime = hhmm; });
    } else {
      input.value = s.customer.slotTime;
    }
  } else {
    input.hidden = true;
    update((st) => { st.customer.slotTime = 'ASAP'; });
  }
  refreshSlotStatus();
}

function refreshSlotLabel() {
  const s = getState();
  const label = document.getElementById('slotLabel');
  label.textContent = s.customer.serviceType === 'delivery' ? 'When would you like delivery?' : 'When would you like to collect?';
}

function refreshSlotStatus() {
  const s = getState();
  const status = document.getElementById('slotStatus');
  if (!status) return;
  if (s.customer.slotMode === 'asap') {
    status.textContent = "We'll start prepping right away and contact you when it's ready.";
    status.className = 'slot-status';
    return;
  }
  const check = checkTimeAgainstHours(s.customer.slotTime, s.menu?.config?.openingHours);
  if (!check.ok) {
    status.textContent = check.message;
    status.className = 'slot-status bad';
  } else {
    status.textContent = check.message;
    status.className = 'slot-status ok';
  }
}

function checkTimeAgainstHours(timeHHMM, openingHours, now = new Date()) {
  if (!timeHHMM) return { ok: false, message: 'Pick a time' };
  const dayKey = DAY_KEYS[now.getDay()];
  const ranges = openingHours?.[dayKey] || [];
  if (!ranges.length) {
    return { ok: false, message: "We're closed today — try ordering ASAP on the next open day." };
  }
  const within = ranges.some(([from, to]) => timeHHMM >= from && timeHHMM <= to);
  if (!within) {
    const summary = ranges.map(([a, b]) => `${a}–${b}`).join(', ');
    return { ok: false, message: `Outside today's hours (${summary}). Pick a time within those hours or choose ASAP.` };
  }
  const nowHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  if (timeHHMM < nowHHMM) {
    return { ok: false, message: "That time has already passed — pick a later time or choose ASAP." };
  }
  return { ok: true, message: `Booked for ${timeHHMM} — we'll contact you when it's ready.` };
}

function pence(p) { return `£${(p / 100).toFixed(2)}`; }

export function validateDetails() {
  const s = getState();
  if ((s.customer.name || '').trim().length < 2) return 'Please enter your name';
  if ((s.customer.phone || '').replace(/\D/g, '').length < 10) return 'Please enter a valid phone number';
  if (s.customer.accountMode === 'account' && !s.user) {
    if (!(s.customer.email || '').includes('@')) return 'Please enter a valid email address';
  }

  if (s.customer.slotMode === 'set') {
    const check = checkTimeAgainstHours(s.customer.slotTime, s.menu?.config?.openingHours);
    if (!check.ok) return check.message;
  } else if (!s.customer.slotTime) {
    return 'Please pick a time';
  }

  if (s.customer.serviceType === 'delivery') {
    const a = s.customer.address;
    if (!a || !a.line1 || !a.postcode) return 'Please enter your delivery address';
    if (!s.postcode.withinDeliveryZone) return 'Sorry, that postcode is outside our delivery area';
  }
  const shortfall = minOrderShortfallPence();
  if (shortfall > 0) {
    return `Minimum order for ${s.customer.serviceType} is ${pence(effectiveMinOrderPence())} — add ${pence(shortfall)} more`;
  }
  return null;
}
