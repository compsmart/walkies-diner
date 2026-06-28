const root = () => document.getElementById('toasts');

export function toast(message, variant = '') {
  const el = document.createElement('div');
  el.className = `toast ${variant}`;
  el.textContent = message;
  root().appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity .2s';
    setTimeout(() => el.remove(), 250);
  }, 2200);
}
