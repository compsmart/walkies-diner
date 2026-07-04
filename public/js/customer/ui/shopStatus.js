export function renderShopStatus(open) {
  const banner = document.getElementById('closedBanner');
  if (banner) banner.hidden = open;
}
