import { api } from './api.js';
import { toast } from './toast.js';
import { initOrders, initHistory } from './orders.js';
import { initMenu } from './menu.js';
import { initConfig } from './config.js';
import { initPayments } from './payments.js';
import { initUsers } from './users.js';

const TABS = ['orders', 'history', 'menu', 'config', 'payments', 'users'];

function showScreen(name) {
  document.querySelectorAll('#app > section.screen').forEach((s) => s.classList.toggle('active', s.id === `screen-${name}`));
}

function tabFromUrl() {
  const m = location.pathname.match(/^\/admin\/([^/]+)/);
  return m && TABS.includes(m[1]) ? m[1] : 'orders';
}

function syncUrl(tab) {
  const target = `/admin/${tab}`;
  if (location.pathname !== target) {
    history.replaceState(null, '', target);
  }
}

function bindLogin() {
  const form = document.getElementById('loginForm');
  const errEl = document.getElementById('loginError');
  form.onsubmit = async (e) => {
    e.preventDefault();
    errEl.hidden = true;
    try {
      await api.login(document.getElementById('lgUser').value.trim(), document.getElementById('lgPass').value);
      enterDashboard();
    } catch (err) {
      errEl.textContent = err.detail?.error === 'too_many_attempts'
        ? 'Too many attempts — try again in a minute.'
        : 'Incorrect username or password.';
      errEl.hidden = false;
    }
  };
}

function bindDashChrome() {
  document.querySelectorAll('.admin-tabs .tab').forEach((t) => {
    t.onclick = () => activateTab(t.dataset.tab);
  });
  document.getElementById('btnLogout').onclick = async () => {
    await api.logout();
    location.href = '/admin';
  };
  document.getElementById('btnToggleShop').onclick = async () => {
    try {
      const r = await api.toggleStatus();
      toast(r.open ? 'Shop is now open' : 'Shop is now closed', 'ok');
      refreshShopPill();
    } catch (err) {
      toast(err.detail?.error || err.message, 'bad');
    }
  };
  refreshShopPill();
  setInterval(refreshShopPill, 30000);
}

async function refreshShopPill() {
  const pill = document.getElementById('adminShopPill');
  if (!pill) return;
  try {
    const r = await api.shopStatus();
    const label = pill.querySelector('.label');
    pill.classList.toggle('open', r.open);
    pill.classList.toggle('closed', !r.open);
    label.textContent = r.open ? 'Open' : 'Closed';
  } catch {}
}

function activateTab(name) {
  if (!TABS.includes(name)) name = 'orders';
  document.querySelectorAll('.admin-tabs .tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === name));
  document.querySelectorAll('.panel').forEach((p) => p.classList.toggle('active', p.id === `panel-${name}`));
  syncUrl(name);
  if (name === 'orders') initOrders();
  if (name === 'history') initHistory();
  if (name === 'menu') initMenu();
  if (name === 'config') initConfig();
  if (name === 'payments') initPayments();
  if (name === 'users') initUsers();
}

function enterDashboard() {
  showScreen('dash');
  bindDashChrome();
  activateTab(tabFromUrl());
}

window.addEventListener('popstate', () => {
  if (document.getElementById('screen-dash').classList.contains('active')) {
    activateTab(tabFromUrl());
  }
});

async function bootstrap() {
  bindLogin();
  try {
    await api.me();
    enterDashboard();
  } catch {
    showScreen('login');
  }
}

bootstrap();
