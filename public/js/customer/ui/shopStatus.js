export function renderShopStatus(open) {
  const pill = document.getElementById('shopPill');
  const label = pill.querySelector('.label');
  pill.classList.toggle('open', open);
  pill.classList.toggle('closed', !open);
  label.textContent = open ? 'Open now' : 'Closed';

  const banner = document.getElementById('closedBanner');
  banner.hidden = open;
}
