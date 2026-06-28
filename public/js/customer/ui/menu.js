import { getState } from '../state.js';
import { openItemSheet } from './itemCustomiser.js';

function pence(p) { return `£${(p / 100).toFixed(2)}`; }

export function renderMenu() {
  const { menu, cart } = getState();
  if (!menu) return;

  const tabs = document.getElementById('categoryTabs');
  const list = document.getElementById('menuList');
  tabs.innerHTML = '';
  list.innerHTML = '';

  menu.categories.forEach((cat, idx) => {
    const tab = document.createElement('button');
    tab.className = 'cat-tab' + (idx === 0 ? ' active' : '');
    tab.textContent = cat.name;
    tab.onclick = () => {
      document.querySelectorAll('.cat-tab').forEach((t) => t.classList.remove('active'));
      tab.classList.add('active');
      document.getElementById(`cat-${cat.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    tabs.appendChild(tab);

    const block = document.createElement('div');
    block.className = 'menu-category';
    block.id = `cat-${cat.id}`;
    const h = document.createElement('h2');
    h.textContent = cat.name;
    block.appendChild(h);

    for (const item of cat.items) {
      const inCartQty = cart.filter((c) => c.itemId === item.id).reduce((s, c) => s + c.qty, 0);

      const row = document.createElement('div');
      row.className = 'item' + (inCartQty > 0 ? ' in-cart' : '');

      const body = document.createElement('div');
      body.className = 'item-body';
      const name = document.createElement('div');
      name.className = 'item-name';
      if (inCartQty > 0) {
        const badge = document.createElement('span');
        badge.className = 'item-qty-badge';
        badge.textContent = inCartQty;
        name.appendChild(badge);
      }
      name.appendChild(document.createTextNode(item.name));
      body.appendChild(name);

      if (item.description) {
        const desc = document.createElement('div');
        desc.className = 'item-desc';
        desc.textContent = item.description;
        body.appendChild(desc);
      }
      const price = document.createElement('div');
      price.className = 'item-price';
      price.textContent = pence(item.price_pence);
      body.appendChild(price);

      const cta = document.createElement('button');
      cta.className = 'item-cta';
      cta.type = 'button';
      cta.textContent = inCartQty > 0 ? 'Add another' : 'Add';
      cta.onclick = () => openItemSheet(item);

      row.appendChild(body);
      row.appendChild(cta);
      block.appendChild(row);
    }
    list.appendChild(block);
  });
}
