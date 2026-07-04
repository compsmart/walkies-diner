async function req(url, opts = {}) {
  const res = await fetch(url, {
    headers: { 'content-type': 'application/json', ...(opts.headers || {}) },
    credentials: 'same-origin',
    ...opts
  });
  if (!res.ok) {
    let detail = null;
    try { detail = await res.json(); } catch {}
    const err = new Error(detail?.error || `request_failed_${res.status}`);
    err.status = res.status;
    err.detail = detail;
    throw err;
  }
  return res.json();
}

export const api = {
  menu: () => req('/api/menu'),
  status: () => req('/api/status'),
  postcode: (pc) => req(`/api/postcode/${encodeURIComponent(pc)}`),
  placeOrder: (payload) => req('/api/orders', { method: 'POST', body: JSON.stringify(payload) }),
  order: (ref) => req(`/api/orders/${encodeURIComponent(ref)}`),

  // Customer auth
  register: (body) => req('/api/auth/register', { method: 'POST', body: JSON.stringify(body) }),
  login: (body) => req('/api/auth/login', { method: 'POST', body: JSON.stringify(body) }),
  logout: () => req('/api/auth/logout', { method: 'POST' }),
  me: () => req('/api/auth/me'),
  changePassword: (body) => req('/api/auth/change-password', { method: 'POST', body: JSON.stringify(body) }),
  forgotPassword: (email) => req('/api/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) }),
  resetPassword: (body) => req('/api/auth/reset-password', { method: 'POST', body: JSON.stringify(body) }),
  myOrders: () => req('/api/auth/my-orders'),

  // Push notifications
  vapidKey: () => req('/api/push/vapid-public-key'),
  pushSubscribe: (ref, sub) => req('/api/push/subscribe', { method: 'POST', body: JSON.stringify({ ref, subscription: sub }) }),
};
