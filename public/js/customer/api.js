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
  order: (ref) => req(`/api/orders/${encodeURIComponent(ref)}`)
};
