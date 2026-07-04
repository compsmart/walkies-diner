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
  login: (username, password) => req('/api/admin/login', { method: 'POST', body: JSON.stringify({ username, password }) }),
  logout: () => req('/api/admin/logout', { method: 'POST' }),
  me: () => req('/api/admin/me'),

  config: () => req('/api/admin/config'),
  saveConfig: (cfg) => req('/api/admin/config', { method: 'PUT', body: JSON.stringify(cfg) }),
  toggleStatus: () => req('/api/admin/status/toggle', { method: 'POST' }),
  shopStatus: () => req('/api/status'),

  categories: () => req('/api/admin/categories'),
  createCategory: (body) => req('/api/admin/categories', { method: 'POST', body: JSON.stringify(body) }),
  updateCategory: (id, body) => req(`/api/admin/categories/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteCategory: (id) => req(`/api/admin/categories/${id}`, { method: 'DELETE' }),

  items: () => req('/api/admin/items'),
  createItem: (body) => req('/api/admin/items', { method: 'POST', body: JSON.stringify(body) }),
  updateItem: (id, body) => req(`/api/admin/items/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteItem: (id) => req(`/api/admin/items/${id}`, { method: 'DELETE' }),

  extras: () => req('/api/admin/extras'),
  createExtra: (body) => req('/api/admin/extras', { method: 'POST', body: JSON.stringify(body) }),
  updateExtra: (id, body) => req(`/api/admin/extras/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteExtra: (id) => req(`/api/admin/extras/${id}`, { method: 'DELETE' }),

  orders: (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return req(`/api/admin/orders${q ? '?' + q : ''}`);
  },
  setOrderStatus: (id, status) => req(`/api/admin/orders/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  whatsapp: (id) => req(`/api/admin/orders/${id}/whatsapp`),

  payments: () => req('/api/admin/payments'),

  users: () => req('/api/admin/users'),
  user: (id) => req(`/api/admin/users/${id}`),

  importMenuCsv: (csvText) => fetch('/api/admin/menu/import-csv', {
    method: 'POST',
    headers: { 'content-type': 'text/csv' },
    credentials: 'same-origin',
    body: csvText
  }).then(async r => {
    const j = await r.json();
    if (!r.ok) throw Object.assign(new Error(j.error || 'import_failed'), { detail: j });
    return j;
  })
};
