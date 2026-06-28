export function renderMenuSkeletons(host) {
  host.innerHTML = '';
  for (let i = 0; i < 5; i++) {
    const s = document.createElement('div');
    s.className = 'skeleton skel-card';
    host.appendChild(s);
  }
}
