import { api } from './api.js';
import { toast } from './toast.js';

function escape(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export async function initMenu() {
  const host = document.getElementById('panel-menu');
  host.innerHTML = '<p style="color:var(--muted)">Loading…</p>';

  const [categories, items, extras] = await Promise.all([api.categories(), api.items(), api.extras()]);

  host.innerHTML = '';

  // CSV toolbar
  const toolbar = document.createElement('div');
  toolbar.className = 'csv-toolbar';
  toolbar.innerHTML = `
    <div class="csv-toolbar-group">
      <a class="btn btn-sm" href="/api/admin/menu/export-csv" download="walkies-menu.csv">Export CSV</a>
      <label class="btn btn-sm csv-import-label">
        Import CSV
        <input type="file" id="csvFileInput" accept=".csv,text/csv" style="display:none" />
      </label>
    </div>
    <div class="csv-result" id="csvResult" hidden></div>
  `;
  host.appendChild(toolbar);

  document.getElementById('csvFileInput').onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const resultEl = document.getElementById('csvResult');
    resultEl.hidden = true;
    try {
      const text = await file.text();
      const r = await api.importMenuCsv(text);
      const parts = [];
      if (r.created.items)      parts.push(`${r.created.items} item${r.created.items !== 1 ? 's' : ''} added`);
      if (r.updated.items)      parts.push(`${r.updated.items} item${r.updated.items !== 1 ? 's' : ''} updated`);
      if (r.created.extras)     parts.push(`${r.created.extras} extra${r.created.extras !== 1 ? 's' : ''} added`);
      if (r.updated.extras)     parts.push(`${r.updated.extras} extra${r.updated.extras !== 1 ? 's' : ''} updated`);
      if (r.created.categories) parts.push(`${r.created.categories} categor${r.created.categories !== 1 ? 'ies' : 'y'} created`);
      let msg = parts.length ? parts.join(', ') + '.' : 'No changes.';
      if (r.errors?.length) msg += ' Warnings: ' + r.errors.join('; ');
      resultEl.textContent = msg;
      resultEl.className = 'csv-result csv-result-ok';
      resultEl.hidden = false;
      initMenu();
    } catch (err) {
      resultEl.textContent = 'Import failed: ' + (err.detail?.error || err.message);
      resultEl.className = 'csv-result csv-result-err';
      resultEl.hidden = false;
    }
    e.target.value = '';
  };

  // Filter bar
  const filterBar = document.createElement('div');
  filterBar.className = 'menu-filter-bar';
  filterBar.innerHTML = `
    <input id="menuSearch" type="search" placeholder="Search items…" autocomplete="off" />
    <button class="btn btn-sm" id="menuSearchClear" hidden>Clear</button>
    <button class="btn btn-sm btn-primary" id="menuEnableAll" hidden>Enable all</button>
    <button class="btn btn-sm btn-ghost" id="menuDisableAll" hidden style="color:var(--bad)">Disable all</button>
  `;
  host.appendChild(filterBar);

  const wrap = document.createElement('div');
  wrap.className = 'menu-grid';

  const catCards = [];

  for (const cat of categories) {
    const catCard = document.createElement('div');
    catCard.className = 'menu-cat-card';
    catCards.push(catCard);

    catCard.innerHTML = `
      <div class="menu-cat-head">
        <h3>
          <input class="cat-name" value="${escape(cat.name)}" style="font-weight:900;font-size:16px;border:none;background:transparent;color:var(--navy)" />
        </h3>
        <div>
          <label style="font-size:12px;color:var(--muted);margin-right:8px"><input class="cat-active" type="checkbox" ${cat.active ? 'checked' : ''} style="width:auto" /> Active</label>
          <button class="btn btn-sm" data-act="save-cat">Save</button>
          <button class="btn btn-sm btn-ghost" data-act="del-cat" style="color:var(--bad)">Delete</button>
        </div>
      </div>
    `;

    const itemsInCat = items.filter((i) => i.category_id === cat.id);
    for (const it of itemsInCat) {
      const row = document.createElement('div');
      row.className = 'menu-items-row';
      row.innerHTML = `
        <input class="name-input" value="${escape(it.name)}" />
        <input type="number" class="price-input" value="${(it.price_pence / 100).toFixed(2)}" step="0.01" style="width:80px" />
        <select class="type-input">
          ${['butty', 'drink', 'snack', 'loaded', 'misc'].map((t) => `<option value="${t}" ${t === it.item_type ? 'selected' : ''}>${t}</option>`).join('')}
        </select>
        <div style="display:flex;gap:4px">
          <label style="font-size:12px;color:var(--muted)"><input type="checkbox" class="active-input" ${it.active ? 'checked' : ''} style="width:auto" /> On</label>
          <button class="btn btn-sm" data-act="save-item" data-id="${it.id}">Save</button>
          <button class="btn btn-sm btn-ghost" data-act="del-item" data-id="${it.id}" style="color:var(--bad)">×</button>
        </div>
      `;
      catCard.appendChild(row);
    }

    const addRow = document.createElement('div');
    addRow.className = 'add-row';
    addRow.innerHTML = `
      <input class="add-name" placeholder="New item name" />
      <input type="number" class="add-price" placeholder="0.00" step="0.01" style="width:80px" />
      <select class="add-type">
        ${['butty', 'drink', 'snack', 'loaded', 'misc'].map((t) => `<option value="${t}">${t}</option>`).join('')}
      </select>
      <button class="btn btn-primary btn-sm" data-act="add-item">Add</button>
    `;
    catCard.appendChild(addRow);

    catCard.addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-act]');
      if (!btn) return;
      const act = btn.dataset.act;
      try {
        if (act === 'save-cat') {
          await api.updateCategory(cat.id, {
            name: catCard.querySelector('.cat-name').value.trim(),
            active: catCard.querySelector('.cat-active').checked ? 1 : 0
          });
          toast('Saved', 'ok');
        } else if (act === 'del-cat') {
          if (!confirm('Delete category and its items?')) return;
          await api.deleteCategory(cat.id);
          initMenu();
        } else if (act === 'save-item') {
          const row = btn.closest('.menu-items-row');
          await api.updateItem(btn.dataset.id, {
            name: row.querySelector('.name-input').value.trim(),
            price_pence: Math.round(Number(row.querySelector('.price-input').value) * 100),
            item_type: row.querySelector('.type-input').value,
            active: row.querySelector('.active-input').checked ? 1 : 0
          });
          toast('Saved', 'ok');
        } else if (act === 'del-item') {
          if (!confirm('Delete item?')) return;
          await api.deleteItem(btn.dataset.id);
          initMenu();
        } else if (act === 'add-item') {
          const name = addRow.querySelector('.add-name').value.trim();
          const price = Math.round(Number(addRow.querySelector('.add-price').value) * 100);
          const type = addRow.querySelector('.add-type').value;
          if (!name || !price) return toast('Enter a name and price', 'bad');
          await api.createItem({ category_id: cat.id, name, price_pence: price, item_type: type });
          initMenu();
        }
      } catch (err) {
        toast(err.detail?.error || err.message, 'bad');
      }
    });

    wrap.appendChild(catCard);
  }

  // Add category card
  const addCat = document.createElement('div');
  addCat.className = 'menu-cat-card';
  addCat.innerHTML = `
    <div class="menu-cat-head">
      <input id="newCatName" placeholder="New category name" />
      <button class="btn btn-primary btn-sm" id="addCatBtn">Add category</button>
    </div>
  `;
  addCat.querySelector('#addCatBtn').onclick = async () => {
    const name = addCat.querySelector('#newCatName').value.trim();
    if (!name) return;
    await api.createCategory({ name, sort_order: categories.length });
    initMenu();
  };
  wrap.appendChild(addCat);

  // Extras card
  const extrasCard = document.createElement('div');
  extrasCard.className = 'menu-cat-card';
  extrasCard.innerHTML = `<div class="menu-cat-head"><h3>Extras</h3></div>`;
  const grid = document.createElement('div');
  grid.className = 'extras-grid';
  for (const e of extras) {
    const row = document.createElement('div');
    row.className = 'extra-row';
    row.innerHTML = `
      <input class="ex-name" value="${escape(e.name)}" />
      <input type="number" class="ex-price" value="${(e.price_pence / 100).toFixed(2)}" step="0.01" style="width:80px" />
      <select class="ex-applies">
        ${['butty', 'drink', 'snack', 'loaded', 'misc', 'any'].map((t) => `<option value="${t}" ${t === e.applies_to_item_type ? 'selected' : ''}>${t}</option>`).join('')}
      </select>
      <div style="display:flex;gap:4px">
        <label style="font-size:12px;color:var(--muted)"><input type="checkbox" class="ex-active" ${e.active ? 'checked' : ''} style="width:auto" /> On</label>
        <button class="btn btn-sm" data-act="save-ex" data-id="${e.id}">Save</button>
        <button class="btn btn-sm btn-ghost" data-act="del-ex" data-id="${e.id}" style="color:var(--bad)">×</button>
      </div>
    `;
    grid.appendChild(row);
  }
  const addEx = document.createElement('div');
  addEx.className = 'add-row';
  addEx.innerHTML = `
    <input id="newExName" placeholder="New extra" />
    <input type="number" id="newExPrice" placeholder="0.00" step="0.01" style="width:80px" />
    <select id="newExApplies">
      ${['butty', 'drink', 'snack', 'loaded', 'misc', 'any'].map((t) => `<option value="${t}">${t}</option>`).join('')}
    </select>
    <button class="btn btn-primary btn-sm" id="addExBtn">Add</button>
  `;
  grid.appendChild(addEx);
  extrasCard.appendChild(grid);

  extrasCard.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-act]');
    if (btn) {
      const act = btn.dataset.act;
      const id = btn.dataset.id;
      try {
        if (act === 'save-ex') {
          const row = btn.closest('.extra-row');
          await api.updateExtra(id, {
            name: row.querySelector('.ex-name').value.trim(),
            price_pence: Math.round(Number(row.querySelector('.ex-price').value) * 100),
            applies_to_item_type: row.querySelector('.ex-applies').value,
            active: row.querySelector('.ex-active').checked ? 1 : 0
          });
          toast('Saved', 'ok');
        } else if (act === 'del-ex') {
          if (!confirm('Delete extra?')) return;
          await api.deleteExtra(id);
          initMenu();
        }
      } catch (err) { toast(err.detail?.error || err.message, 'bad'); }
    }
    if (e.target.id === 'addExBtn') {
      const name = document.getElementById('newExName').value.trim();
      const price = Math.round(Number(document.getElementById('newExPrice').value) * 100);
      const applies = document.getElementById('newExApplies').value;
      if (!name || price < 0) return toast('Enter a name and price', 'bad');
      try { await api.createExtra({ name, price_pence: price, applies_to_item_type: applies }); initMenu(); }
      catch (err) { toast(err.detail?.error || err.message, 'bad'); }
    }
  });

  wrap.appendChild(extrasCard);
  host.appendChild(wrap);

  // Filter logic
  const searchInput = document.getElementById('menuSearch');
  const clearBtn    = document.getElementById('menuSearchClear');
  const enableBtn   = document.getElementById('menuEnableAll');
  const disableBtn  = document.getElementById('menuDisableAll');

  function applyFilter() {
    const q = searchInput.value.trim().toLowerCase();
    const active = q.length > 0;
    clearBtn.hidden   = !active;
    enableBtn.hidden  = !active;
    disableBtn.hidden = !active;

    for (const card of catCards) {
      const rows = card.querySelectorAll('.menu-items-row');
      let anyVisible = false;
      for (const row of rows) {
        const match = !active || row.querySelector('.name-input').value.toLowerCase().includes(q);
        row.hidden = !match;
        if (match) anyVisible = true;
      }
      card.hidden = active && !anyVisible;
    }

    // Filter extras rows too
    let anyExtraVisible = false;
    for (const row of extrasCard.querySelectorAll('.extra-row')) {
      const match = !active || row.querySelector('.ex-name').value.toLowerCase().includes(q);
      row.hidden = !match;
      if (match) anyExtraVisible = true;
    }
    extrasCard.hidden = active && !anyExtraVisible;
  }

  async function setAllVisible(activeVal) {
    const rows = [...wrap.querySelectorAll('.menu-items-row')].filter(r => !r.hidden);
    rows.forEach(r => { r.querySelector('.active-input').checked = activeVal; });
    try {
      await Promise.all(rows.map(row => {
        const id = row.querySelector('[data-act="save-item"]').dataset.id;
        return api.updateItem(id, {
          name:        row.querySelector('.name-input').value.trim(),
          price_pence: Math.round(Number(row.querySelector('.price-input').value) * 100),
          item_type:   row.querySelector('.type-input').value,
          active:      activeVal ? 1 : 0,
        });
      }));
      toast(`${activeVal ? 'Enabled' : 'Disabled'} ${rows.length} item${rows.length !== 1 ? 's' : ''}`, 'ok');
    } catch (err) {
      toast(err.detail?.error || err.message, 'bad');
    }
  }

  searchInput.addEventListener('input', applyFilter);
  clearBtn.addEventListener('click', () => { searchInput.value = ''; applyFilter(); searchInput.focus(); });
  enableBtn.addEventListener('click',  () => setAllVisible(true));
  disableBtn.addEventListener('click', () => setAllVisible(false));
}
