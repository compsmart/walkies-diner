import { api } from '../api.js';
import { getState, set, update } from '../state.js';
import { toast } from './toast.js';
import { prefillDetailsFromUser } from './details.js';

// Callback set by main.js so auth UI can trigger screen changes
let _showScreen = null;
let _postSignupCallback = null;

export function initAuthUI(showScreenFn) {
  _showScreen = showScreenFn;
  renderAuthHeader();
  bindLoginScreen();
  bindSignupScreen();
  bindAccountScreen();
  bindChangePasswordModal();
  handleResetPasswordUrl();
}

export function setPostSignupCallback(fn) {
  _postSignupCallback = fn;
}

// ── Header ─────────────────────────────────────────────────────────────────

export function renderAuthHeader() {
  const host = document.getElementById('headerAuth');
  if (!host) return;
  const { user } = getState();
  if (user) {
    const initial = (user.name || user.email || '?')[0].toUpperCase();
    host.innerHTML = `
      <button class="user-icon-btn" id="btnUser" type="button" aria-haspopup="true" aria-expanded="false">
        <span class="user-avatar">${escHtml(initial)}</span>
        <span class="user-display-name">${escHtml((user.name || user.email).split(' ')[0])}</span>
        <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true"><path d="M2 4l4 4 4-4"/></svg>
      </button>
      <div class="user-dropdown" id="userDropdown" hidden>
        <button class="dropdown-item" data-action="my-orders">My orders</button>
        <button class="dropdown-item" data-action="change-password">Change password</button>
        <button class="dropdown-item dropdown-item-danger" data-action="logout">Log out</button>
      </div>
    `;
    document.getElementById('btnUser').onclick = (e) => {
      e.stopPropagation();
      const dd = document.getElementById('userDropdown');
      const open = !dd.hidden;
      dd.hidden = open;
      document.getElementById('btnUser').setAttribute('aria-expanded', String(!open));
    };
    document.addEventListener('click', () => {
      const dd = document.getElementById('userDropdown');
      if (dd) dd.hidden = true;
    }, { once: false, capture: false });
    document.getElementById('userDropdown').addEventListener('click', (e) => e.stopPropagation());
    host.querySelectorAll('[data-action]').forEach((btn) => {
      btn.onclick = async () => {
        const action = btn.dataset.action;
        if (action === 'logout') {
          await api.logout().catch(() => {});
          localStorage.removeItem('wdUser');
          set({ user: null });
          renderAuthHeader();
          prefillDetailsFromUser();
          const ac = document.getElementById('accountChoice');
          if (ac) ac.hidden = false;
        } else if (action === 'my-orders') {
          loadMyOrders();
          _showScreen('account');
        } else if (action === 'change-password') {
          openChangePasswordModal();
        }
      };
    });
  } else {
    host.innerHTML = `<button class="btn header-login-btn" id="btnLogin" type="button">Login</button>`;
    document.getElementById('btnLogin').onclick = () => _showScreen('login');
  }
}

// ── Login screen ───────────────────────────────────────────────────────────

function bindLoginScreen() {
  const form = document.getElementById('loginForm');
  const forgotLink = document.getElementById('forgotLink');
  const backToLogin = document.getElementById('backToLogin');
  const forgotForm = document.getElementById('forgotForm');
  const loginView = document.getElementById('loginView');
  const forgotView = document.getElementById('forgotView');
  const loginErr = document.getElementById('loginError');
  const forgotMsg = document.getElementById('forgotMsg');

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    loginErr.hidden = true;
    const email = document.getElementById('lgEmail').value.trim();
    const password = document.getElementById('lgPassword').value;
    try {
      const r = await api.login({ email, password });
      localStorage.setItem('wdUser', '1');
      set({ user: r.user });
      renderAuthHeader();
      prefillDetailsFromUser();
      const ac = document.getElementById('accountChoice');
      if (ac) ac.hidden = true;
      _showScreen(getState().step === 'login' ? 'menu' : getState().step);
      toast('Welcome back!', 'ok');
    } catch (err) {
      loginErr.textContent = err.detail?.error === 'invalid_credentials'
        ? 'Incorrect email or password.'
        : 'Login failed — please try again.';
      loginErr.hidden = false;
    }
  });

  forgotLink?.addEventListener('click', (e) => {
    e.preventDefault();
    loginView.hidden = true;
    forgotView.hidden = false;
    forgotMsg.hidden = true;
  });

  backToLogin?.addEventListener('click', () => {
    forgotView.hidden = true;
    loginView.hidden = false;
    forgotMsg.hidden = true;
  });

  forgotForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('fgEmail').value.trim();
    await api.forgotPassword(email).catch(() => {});
    forgotMsg.hidden = false;
    forgotMsg.textContent = 'If that email is registered, a reset link has been sent.';
  });

  document.getElementById('loginSignupLink')?.addEventListener('click', (e) => {
    e.preventDefault();
    _showScreen('signup');
  });
}

// ── Signup screen ──────────────────────────────────────────────────────────

function bindSignupScreen() {
  const form = document.getElementById('signupForm');
  const errEl = document.getElementById('signupError');
  if (!form) return;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errEl.hidden = true;
    const email = document.getElementById('suEmail').value.trim();
    const password = document.getElementById('suPassword').value;
    const confirm = document.getElementById('suConfirm').value;
    if (password !== confirm) {
      errEl.textContent = 'Passwords do not match.';
      errEl.hidden = false;
      return;
    }
    if (password.length < 8) {
      errEl.textContent = 'Password must be at least 8 characters.';
      errEl.hidden = false;
      return;
    }
    const name = document.getElementById('suName')?.value.trim() || getState().customer.name || null;
    const phone = document.getElementById('suPhone')?.value.trim() || getState().customer.phone || null;
    try {
      const r = await api.register({ email, password, name, phone });
      localStorage.setItem('wdUser', '1');
      set({ user: r.user });
      renderAuthHeader();
      prefillDetailsFromUser();
      const ac = document.getElementById('accountChoice');
      if (ac) ac.hidden = true;
      toast(_postSignupCallback ? 'Account created! Continuing your order…' : 'Account created!', 'ok');
      if (_postSignupCallback) {
        _postSignupCallback();
        _postSignupCallback = null;
      } else {
        _showScreen('menu');
      }
    } catch (err) {
      errEl.textContent = err.detail?.error === 'email_taken'
        ? 'That email is already registered. Please log in.'
        : 'Sign up failed — please try again.';
      errEl.hidden = false;
    }
  });

  document.getElementById('signupLoginLink')?.addEventListener('click', (e) => {
    e.preventDefault();
    _showScreen('login');
  });
}

// ── Account / order history screen ────────────────────────────────────────

async function loadMyOrders() {
  const host = document.getElementById('accountOrders');
  if (!host) return;
  host.innerHTML = '<p style="color:var(--muted)">Loading…</p>';
  try {
    const orders = await api.myOrders();
    if (!orders.length) {
      host.innerHTML = `
        <p style="color:var(--muted);margin-bottom:12px">You haven't made any orders yet.</p>
        <button class="btn btn-primary" id="btnOrderNow" type="button">Browse the menu</button>
      `;
      document.getElementById('btnOrderNow')?.addEventListener('click', () => _showScreen('menu'));
      return;
    }
    host.innerHTML = orders.map((o) => {
      const items = (o.items || []).map((i) => `${i.qty}× ${escHtml(i.name_snapshot)}`).join(', ');
      const total = `£${((o.total_pence || 0) / 100).toFixed(2)}`;
      const date = new Date(o.created_at + 'Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
      return `
        <div class="account-order-card">
          <div class="account-order-head">
            <span class="account-order-ref">${escHtml(o.reference)}</span>
            <span class="order-status ${o.status}">${escHtml(o.status.replace('_', ' '))}</span>
          </div>
          <div class="account-order-meta">${date} · ${escHtml(o.service_type)}</div>
          <div class="account-order-items">${items}</div>
          <div class="account-order-total">${total}</div>
        </div>
      `;
    }).join('');
  } catch {
    host.innerHTML = '<p style="color:var(--bad)">Could not load orders.</p>';
  }
}

function bindAccountScreen() {
  document.getElementById('btnAccountBack')?.addEventListener('click', () => {
    _showScreen('menu');
  });
}

// ── Change password modal ──────────────────────────────────────────────────

function openChangePasswordModal() {
  const modal = document.getElementById('changePwModal');
  if (!modal) return;
  modal.hidden = false;
  document.getElementById('cpError').hidden = true;
  document.getElementById('changePwForm').reset();
}

function bindChangePasswordModal() {
  document.getElementById('changePwClose')?.addEventListener('click', () => {
    document.getElementById('changePwModal').hidden = true;
  });

  document.getElementById('changePwForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = document.getElementById('cpError');
    errEl.hidden = true;
    const oldPassword = document.getElementById('cpOld').value;
    const newPassword = document.getElementById('cpNew').value;
    const confirmPw = document.getElementById('cpConfirm').value;
    if (newPassword !== confirmPw) {
      errEl.textContent = 'Passwords do not match.';
      errEl.hidden = false;
      return;
    }
    if (newPassword.length < 8) {
      errEl.textContent = 'New password must be at least 8 characters.';
      errEl.hidden = false;
      return;
    }
    try {
      await api.changePassword({ oldPassword, newPassword });
      document.getElementById('changePwModal').hidden = true;
      toast('Password changed successfully.', 'ok');
    } catch (err) {
      errEl.textContent = err.detail?.error === 'wrong_password'
        ? 'Current password is incorrect.'
        : 'Failed to change password.';
      errEl.hidden = false;
    }
  });

  // Close on backdrop click
  document.getElementById('changePwModal')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) e.currentTarget.hidden = true;
  });
}

// ── Password reset (URL-driven) ────────────────────────────────────────────

export function handleResetPasswordUrl() {
  const m = window.location.pathname.match(/^\/reset-password\/([^/]+)/);
  if (!m) return;
  const token = m[1];
  _showScreen('login');
  // Show the reset-password sub-view
  const loginView = document.getElementById('loginView');
  const forgotView = document.getElementById('forgotView');
  const resetView = document.getElementById('resetView');
  if (loginView) loginView.hidden = true;
  if (forgotView) forgotView.hidden = true;
  if (resetView) {
    resetView.hidden = false;
    const form = document.getElementById('resetForm');
    const errEl = document.getElementById('resetError');
    form?.addEventListener('submit', async (e) => {
      e.preventDefault();
      errEl.hidden = true;
      const password = document.getElementById('rpNew').value;
      const confirm = document.getElementById('rpConfirm').value;
      if (password !== confirm) { errEl.textContent = 'Passwords do not match.'; errEl.hidden = false; return; }
      if (password.length < 8) { errEl.textContent = 'Password must be at least 8 characters.'; errEl.hidden = false; return; }
      try {
        await api.resetPassword({ token, password });
        resetView.hidden = true;
        loginView.hidden = false;
        document.getElementById('loginSuccessMsg').hidden = false;
        document.getElementById('loginSuccessMsg').textContent = 'Password reset! Please log in.';
        history.replaceState(null, '', '/');
      } catch (err) {
        errEl.textContent = err.detail?.error === 'token_expired'
          ? 'This reset link has expired. Please request a new one.'
          : 'Invalid or used reset link.';
        errEl.hidden = false;
      }
    });
  }
}

function escHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
