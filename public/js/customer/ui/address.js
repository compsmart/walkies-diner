import { getState, set, update } from '../state.js';
import { api } from '../api.js';

let lookupTimer = null;

export function renderAddress() {
  document.getElementById('btnPcLookup').onclick = () => runLookup(true);
  document.getElementById('fPostcode').oninput = (e) => {
    update((s) => { s.postcode.value = e.target.value; });
    if (lookupTimer) clearTimeout(lookupTimer);
    const v = e.target.value.replace(/\s+/g, '');
    if (v.length >= 5) {
      lookupTimer = setTimeout(() => runLookup(false), 350);
    } else {
      setStatus('');
    }
  };

  document.getElementById('addressPicker').onchange = (e) => {
    const idx = Number(e.target.value);
    const s = getState();
    const addr = s.postcode.addresses[idx];
    if (!addr) return;
    document.getElementById('fLine1').value = addr.line1 || '';
    document.getElementById('fLine2').value = addr.line2 || '';
    document.getElementById('fCity').value = addr.city || '';
    commitAddress();
  };
  ['fLine1', 'fLine2', 'fCity'].forEach((id) => {
    document.getElementById(id).oninput = commitAddress;
  });
  refreshAddressVisibility();
}

function commitAddress() {
  const s = getState();
  set({ customer: { ...s.customer, address: {
    line1: document.getElementById('fLine1').value.trim(),
    line2: document.getElementById('fLine2').value.trim(),
    city: document.getElementById('fCity').value.trim(),
    postcode: s.postcode.value.trim().toUpperCase()
  } } });
}

async function runLookup(showMsgIfEmpty) {
  const pc = (document.getElementById('fPostcode').value || '').trim();
  if (!pc) {
    if (showMsgIfEmpty) setStatus('Enter a postcode', 'bad');
    return;
  }
  setStatus('Looking up…');
  try {
    const r = await api.postcode(pc);
    update((s) => {
      s.postcode.valid = !!r.valid;
      s.postcode.withinDeliveryZone = !!r.withinDeliveryZone;
      s.postcode.distanceMiles = r.distanceMiles ?? null;
      s.postcode.addresses = r.addresses || [];
    });
    if (!r.valid) {
      setStatus('Postcode not found', 'bad');
      return;
    }
    const picker = document.getElementById('addressPicker');
    picker.innerHTML = '<option value="">Pick your address…</option>';
    (r.addresses || []).forEach((a, i) => {
      const opt = document.createElement('option');
      opt.value = String(i);
      opt.textContent = [a.line1, a.line2, a.city].filter(Boolean).join(', ');
      picker.appendChild(opt);
    });
    picker.hidden = (r.addresses || []).length === 0;

    if (r.withinDeliveryZone) {
      const miles = r.distanceMiles != null ? ` — ${r.distanceMiles} miles` : '';
      setStatus(`We deliver here${miles}`, 'ok');
    } else if (r.deliveryEnabled) {
      setStatus('Sorry, outside our delivery area', 'bad');
    } else {
      setStatus('Delivery currently unavailable', 'bad');
    }
    commitAddress();
  } catch (e) {
    setStatus('Lookup failed — please enter address manually', 'bad');
  }
}

function setStatus(text, variant = '') {
  const el = document.getElementById('pcStatus');
  el.textContent = text;
  el.className = `postcode-status ${variant}`;
}

export function refreshAddressVisibility() {
  const s = getState();
  const block = document.getElementById('addressBlock');
  block.hidden = s.customer.serviceType !== 'delivery';
}
