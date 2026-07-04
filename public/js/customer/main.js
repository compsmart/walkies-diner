import { api } from './api.js';
import { getState, set, update, subscribe, cartCount, effectiveMinOrderPence, minOrderShortfallPence } from './state.js';
import { renderShopStatus } from './ui/shopStatus.js';
import { renderMenu } from './ui/menu.js';
import { renderMenuSkeletons } from './ui/loader.js';
import { renderCartBar, renderDrawer, bindCart, openDrawer, closeDrawer } from './ui/cart.js';
import { bindDetails, validateDetails, prefillDetailsFromUser } from './ui/details.js';
import { renderPayment } from './ui/payment.js';
import { renderSummary } from './ui/summary.js';
import { toast } from './ui/toast.js';
import { initAuthUI, setPostSignupCallback } from './ui/authModal.js';

const SCREENS = ['menu', 'details', 'payment', 'summary', 'track', 'login', 'signup', 'account'];
const STEP_ORDER = ['menu', 'details', 'payment', 'summary'];

export function showScreen(name) {
  set({ step: name });
  for (const id of SCREENS) {
    const el = document.getElementById(`screen-${id}`);
    if (el) el.classList.toggle('active', id === name);
  }
  const { unlockedSteps } = getState();
  const cur = STEP_ORDER.indexOf(name);
  document.querySelectorAll('#steps .step').forEach((s) => {
    const k = s.dataset.step;
    const idx = STEP_ORDER.indexOf(k);
    const unlocked = unlockedSteps.includes(k);
    s.removeAttribute('aria-current');
    s.classList.remove('done');
    s.disabled = !unlocked;
    if (unlocked && idx < cur && cur !== -1) s.classList.add('done');
    if (k === name) s.setAttribute('aria-current', 'step');
  });
  const cartNext = document.getElementById('cartNext');
  if (cartNext) cartNext.style.display = (name === 'summary' || !STEP_ORDER.includes(name)) ? 'none' : '';
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function unlockStep(name) {
  const s = getState();
  if (!s.unlockedSteps.includes(name)) {
    update(st => { st.unlockedSteps = [...st.unlockedSteps, name]; });
  }
}

function bindSteps() {
  document.querySelectorAll('#steps .step').forEach((s) => {
    s.onclick = () => {
      const target = s.dataset.step;
      if (!getState().unlockedSteps.includes(target)) return;
      showScreen(target);
    };
  });
}

function bindCartButtons() {
  document.getElementById('cartNext').onclick = handleNext;
  document.getElementById('drawerNext').onclick = () => { closeDrawer(); handleNext(); };
  document.getElementById('btnPlace').onclick = placeOrder;
}

function pence(p) { return `£${(p / 100).toFixed(2)}`; }

async function handleNext() {
  const s = getState();
  if (s.step === 'menu') {
    if (!cartCount()) return toast('Add at least one item', 'bad');
    if (!s.menu?.open) return toast('We\'re closed — try again later', 'bad');
    const shortfall = minOrderShortfallPence();
    if (shortfall > 0) {
      return toast(`Minimum order is ${pence(effectiveMinOrderPence())} — add ${pence(shortfall)} more`, 'bad');
    }
    unlockStep('details');
    showScreen('details');
    return;
  }
  if (s.step === 'details') {
    const err = validateDetails();
    if (err) return toast(err, 'bad');
    // If customer chose to create an account and isn't logged in, go to signup first
    if (s.customer.accountMode === 'account' && !s.user) {
      const suEmail = document.getElementById('suEmail');
      if (suEmail) suEmail.value = s.customer.email || '';
      const suName = document.getElementById('suName');
      if (suName) suName.value = s.customer.name || '';
      const suPhone = document.getElementById('suPhone');
      if (suPhone) suPhone.value = s.customer.phone || '';
      setPostSignupCallback(() => {
        unlockStep('payment');
        renderPayment();
        showScreen('payment');
      });
      showScreen('signup');
      return;
    }
    unlockStep('payment');
    renderPayment();
    showScreen('payment');
    return;
  }
  if (s.step === 'payment') {
    if (!s.customer.paymentMethod) return toast('Pick a payment method', 'bad');
    unlockStep('summary');
    renderSummary();
    showScreen('summary');
    return;
  }
}

async function placeOrder() {
  const s = getState();
  const btn = document.getElementById('btnPlace');
  btn.disabled = true;
  btn.textContent = 'Placing order…';
  try {
    const payload = {
      serviceType: s.customer.serviceType,
      customerName: s.customer.name.trim(),
      phone: s.customer.phone.trim(),
      customerEmail: s.customer.email || null,
      slotTime: s.customer.slotTime,
      notes: s.customer.notes || null,
      allergyNotes: s.customer.allergyNotes || null,
      paymentMethod: s.customer.paymentMethod,
      address: s.customer.serviceType === 'delivery' ? s.customer.address : null,
      items: s.cart.map((li) => ({
        itemId: li.itemId,
        qty: li.qty,
        extraIds: (li.extras || []).map((e) => e.id),
        sauce: li.sauce,
        milk: li.milk,
        sugars: li.sugars,
        loadedChoices: li.loadedChoices?.length ? li.loadedChoices : null,
        drinkChoice: li.drinkChoice || null,
        note: li.note || null
      }))
    };
    const res = await api.placeOrder(payload);
    if (res.checkoutUrl) {
      window.location.href = res.checkoutUrl;
      return;
    }
    window.location.href = `/order/${encodeURIComponent(res.reference)}`;
  } catch (err) {
    toast(err.detail?.error || err.message || 'Could not place order', 'bad');
    btn.disabled = false;
    btn.textContent = 'Place order';
  }
}

async function loadMenu() {
  const list = document.getElementById('menuList');
  renderMenuSkeletons(list);
  const data = await api.menu(); // throws → caller shows toast
  set({ menu: data });
  try {
    renderShopStatus(data.open);
    renderMenu();
    applyBranding(data.config?.branding);
  } catch (e) {
    console.error('[menu render]', e);
  }
}

function applyBranding(b) {
  if (!b) return;
  const root = document.documentElement;
  if (b.primary) root.style.setProperty('--orange', b.primary);
  if (b.accent) root.style.setProperty('--navy', b.accent);
  if (b.accentDark) root.style.setProperty('--navy-2', b.accentDark);
  if (b.cream) root.style.setProperty('--cream', b.cream);
  if (b.paper) root.style.setProperty('--paper', b.paper);
}

function refreshDynamicUI() {
  renderCartBar();
  if (getState().step === 'menu') renderMenu();
  if (document.getElementById('cartDrawer').classList.contains('open')) renderDrawer();
}

function initTrackingIfNeeded() {
  const m = window.location.pathname.match(/^\/order\/([^/]+)/);
  if (!m) return;
  const ref = decodeURIComponent(m[1]);
  showScreen('track');
  document.getElementById('cartBar').hidden = true;
  document.getElementById('trackRef').textContent = ref;
  spawnConfetti();
  pollOrder(ref);
  subscribePush(ref);
}

async function subscribePush(ref) {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return;
  try {
    const reg = await navigator.serviceWorker.register('/sw.js');
    const existing = await reg.pushManager.getSubscription();
    if (existing) { postSubscription(ref, existing); return; }

    const { key } = await api.vapidKey();
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') return;

    const sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(key),
    });
    postSubscription(ref, sub);
  } catch {}
}

function postSubscription(ref, sub) {
  api.pushSubscribe(ref, sub.toJSON()).catch(() => {});
}

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - base64String.length % 4) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

function spawnConfetti() {
  const host = document.getElementById('trackConfetti');
  host.innerHTML = '';
  const colors = ['#F26A00', '#0E1E33', '#2cd273', '#ffd24d', '#0b5cad'];
  for (let i = 0; i < 32; i++) {
    const s = document.createElement('span');
    s.style.left = `${Math.random() * 100}%`;
    s.style.background = colors[i % colors.length];
    s.style.animationDelay = `${Math.random() * 0.6}s`;
    host.appendChild(s);
  }
  setTimeout(() => { host.innerHTML = ''; }, 4000);
}

async function pollOrder(ref) {
  const host = document.getElementById('trackSteps');
  const details = document.getElementById('trackDetails');
  const tick = async () => {
    try {
      const o = await api.order(ref);
      const order = ['placed', 'confirmed', 'preparing', 'ready'];
      const status = o.status;
      const curIdx = order.indexOf(status);
      host.querySelectorAll('li').forEach((li, i) => {
        li.classList.remove('done', 'current');
        if (i < curIdx) li.classList.add('done');
        if (i === curIdx) li.classList.add('current');
      });
      const summary = (o.items || []).map((i) => `${i.qty}× ${i.name}`).join(', ');
      const total = `£${((o.total || 0) / 100).toFixed(2)}`;
      details.innerHTML = `
        <div>${escapeHtml(summary)}</div>
        <div style="margin-top:6px"><strong>${total}</strong> · ${escapeHtml(o.serviceType)} ${o.slotTime ? '· ' + escapeHtml(o.slotTime) : ''}</div>
        <div style="margin-top:6px">${o.paymentStatus === 'paid' ? '✓ Paid' : (o.paymentStatus === 'cash_on_delivery' ? 'Pay on collection/delivery' : 'Awaiting payment')}</div>
      `;
      if (status === 'completed' || status === 'cancelled') return;
    } catch {}
    setTimeout(tick, 10000);
  };
  tick();
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

async function init() {
  bindSteps();
  bindCart();
  bindCartButtons();
  bindDetails();
  subscribe(refreshDynamicUI);
  showScreen('menu'); // initialises step button disabled states

  // Only check session if user was previously logged in (avoids 401 noise for guests)
  if (localStorage.getItem('wdUser')) {
    try {
      const user = await api.me();
      set({ user });
    } catch {
      localStorage.removeItem('wdUser'); // session expired or invalid
    }
  }

  initAuthUI(showScreen);
  prefillDetailsFromUser();

  if (window.location.pathname.startsWith('/order/')) {
    try { await loadMenu(); } catch {}
    initTrackingIfNeeded();
    return;
  }

  try {
    await loadMenu();
  } catch (err) {
    toast('Could not load menu — please refresh', 'bad');
    console.error(err);
  }

  setInterval(async () => {
    try {
      const r = await api.status();
      if (r.open !== getState().menu?.open) {
        set({ menu: { ...getState().menu, open: r.open } });
        const banner = document.getElementById('closedBanner');
        if (banner) banner.hidden = r.open;
      }
    } catch {}
  }, 30000);
}

init();
