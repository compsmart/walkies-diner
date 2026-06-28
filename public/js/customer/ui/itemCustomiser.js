import { getState, update, nextUid } from '../state.js';
import { toast } from './toast.js';

const LOADED_OPTIONS = ['Bacon', 'Sausage', 'Egg', 'Spam', 'Cheese', 'Onions', 'Mushrooms'];
const SAUCES = ['No sauce', 'Red sauce', 'Brown sauce', 'Mayo', 'BBQ', 'Garlic mayo', 'Sweet chilli'];
const MILKS = ['Normal milk', 'A little milk', 'No milk', 'Oat milk'];
const SUGARS = [0, 1, 2, 3, 4];

function pence(p) { return `£${(p / 100).toFixed(2)}`; }

function close() {
  document.getElementById('itemSheet').classList.remove('open');
  document.getElementById('sheetBackdrop').hidden = true;
}

export function openItemSheet(item) {
  const state = getState();
  const allExtras = state.menu?.extras || [];
  const applicable = allExtras.filter((e) => !e.applies_to_item_type || e.applies_to_item_type === item.item_type);

  const draft = {
    uid: nextUid(),
    itemId: item.id,
    name: item.name,
    basePrice: item.price_pence,
    qty: 1,
    extras: [],
    sauce: null,
    milk: null,
    sugars: null,
    loadedChoices: [],
    drinkChoice: null,
    note: ''
  };

  const requiredSauce = item.item_type === 'butty' || item.item_type === 'loaded';
  const requiredMilk = item.item_type === 'drink';
  const requiredSugars = item.item_type === 'drink';
  const requiredLoadedFillings = item.item_type === 'loaded';
  const requiredDrinkChoice = item.item_type === 'loaded';

  const inner = document.getElementById('itemSheetInner');
  inner.innerHTML = '';

  const title = document.createElement('h3');
  title.textContent = item.name;
  inner.appendChild(title);
  if (item.description) {
    const lead = document.createElement('p');
    lead.className = 'lead';
    lead.textContent = item.description;
    inner.appendChild(lead);
  }

  // Qty row
  const qtyRow = document.createElement('div');
  qtyRow.className = 'qty-row';
  qtyRow.innerHTML = `
    <div><strong>Quantity</strong></div>
    <div class="qty-controls">
      <button class="qty-btn" data-d="-1" type="button">−</button>
      <span class="qty-val">1</span>
      <button class="qty-btn" data-d="1" type="button">+</button>
    </div>
  `;
  const qtyVal = qtyRow.querySelector('.qty-val');
  qtyRow.querySelectorAll('.qty-btn').forEach((b) => {
    b.onclick = () => {
      const d = Number(b.dataset.d);
      draft.qty = Math.max(1, Math.min(50, draft.qty + d));
      qtyVal.textContent = draft.qty;
      qtyVal.style.animation = 'bounce var(--dur-3) var(--ease)';
      setTimeout(() => (qtyVal.style.animation = ''), 360);
      refreshTotal();
    };
  });
  inner.appendChild(qtyRow);

  // Loaded muffin: pick 5 (required) + drink choice (required)
  let loadedSection = null;
  if (item.item_type === 'loaded') {
    loadedSection = section('Pick 5 fillings', { required: true, name: 'fillings' });
    const chipWrap = chipGroup(LOADED_OPTIONS, draft.loadedChoices, (val, on) => {
      if (on && draft.loadedChoices.length >= 5) { toast('Pick only 5', 'bad'); return false; }
      if (on) draft.loadedChoices.push(val);
      else draft.loadedChoices = draft.loadedChoices.filter((x) => x !== val);
      markSatisfied(loadedSection, draft.loadedChoices.length === 5);
      return true;
    }, { multi: true });
    loadedSection.appendChild(chipWrap);
    inner.appendChild(loadedSection);

    const drink = section('Tea or coffee', { required: true, name: 'drink' });
    drink.appendChild(chipGroup(['Tea', 'Coffee'], [], (val) => {
      draft.drinkChoice = val;
      markSatisfied(drink, true);
    }));
    inner.appendChild(drink);
  }

  // Extras (always optional)
  if (applicable.length) {
    const g = section('Extras');
    const items = applicable.map((e) => ({ key: String(e.id), label: `${e.name} (+${pence(e.price_pence)})`, raw: e }));
    const wrap = document.createElement('div');
    wrap.className = 'chip-group';
    for (const it of items) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'chip';
      chip.setAttribute('aria-checked', 'false');
      chip.textContent = it.label;
      chip.onclick = () => {
        const on = chip.getAttribute('aria-checked') !== 'true';
        chip.setAttribute('aria-checked', String(on));
        chip.classList.toggle('active', on);
        if (on) draft.extras.push({ id: it.raw.id, name: it.raw.name, price: it.raw.price_pence });
        else draft.extras = draft.extras.filter((x) => x.id !== it.raw.id);
        refreshTotal();
      };
      wrap.appendChild(chip);
    }
    g.appendChild(wrap);
    inner.appendChild(g);
  }

  // Sauce — required for butty & loaded
  let sauceSection = null;
  if (requiredSauce) {
    sauceSection = section('Sauce', { required: true, name: 'sauce' });
    sauceSection.appendChild(chipGroup(SAUCES, [], (val) => {
      draft.sauce = val;
      markSatisfied(sauceSection, true);
    }));
    inner.appendChild(sauceSection);
  }

  // Hot drink — milk + sugars required
  let milkSection = null;
  let sugarsSection = null;
  if (item.item_type === 'drink') {
    milkSection = section('Milk', { required: true, name: 'milk' });
    milkSection.appendChild(chipGroup(MILKS, [], (val) => {
      draft.milk = val;
      markSatisfied(milkSection, true);
    }));
    inner.appendChild(milkSection);

    sugarsSection = section('Sugars', { required: true, name: 'sugars' });
    sugarsSection.appendChild(chipGroup(SUGARS.map(String), [], (val) => {
      draft.sugars = Number(val);
      markSatisfied(sugarsSection, true);
    }));
    inner.appendChild(sugarsSection);
  }

  // Note (optional, free text)
  const noteGroup = section('Note (optional)');
  const ta = document.createElement('textarea');
  ta.rows = 2;
  ta.placeholder = 'Anything special?';
  ta.oninput = (e) => { draft.note = e.target.value; };
  noteGroup.appendChild(ta);
  inner.appendChild(noteGroup);

  // Actions
  const actions = document.createElement('div');
  actions.className = 'sheet-actions';
  const cancel = document.createElement('button');
  cancel.className = 'btn';
  cancel.textContent = 'Cancel';
  cancel.onclick = close;
  const add = document.createElement('button');
  add.className = 'btn btn-primary';
  add.innerHTML = `<span>Add</span><span id="addTotal">${pence(item.price_pence)}</span>`;
  add.onclick = () => {
    const missing = [];
    if (requiredLoadedFillings && draft.loadedChoices.length !== 5) missing.push({ name: 'fillings', label: 'Pick exactly 5 fillings' });
    if (requiredDrinkChoice && !draft.drinkChoice) missing.push({ name: 'drink', label: 'Pick tea or coffee' });
    if (requiredSauce && !draft.sauce) missing.push({ name: 'sauce', label: 'Pick a sauce' });
    if (requiredMilk && !draft.milk) missing.push({ name: 'milk', label: 'Pick a milk option' });
    if (requiredSugars && draft.sugars == null) missing.push({ name: 'sugars', label: 'Pick sugars' });

    if (missing.length) {
      const first = missing[0];
      toast(first.label, 'bad');
      flashMissing(inner, first.name);
      return;
    }

    update((s) => s.cart.push(draft));
    toast('Added to order', 'ok');
    close();
  };
  actions.appendChild(cancel);
  actions.appendChild(add);
  inner.appendChild(actions);

  function refreshTotal() {
    const ex = draft.extras.reduce((s, e) => s + e.price, 0);
    const t = (draft.basePrice + ex) * draft.qty;
    const el = document.getElementById('addTotal');
    if (el) el.textContent = pence(t);
  }

  document.getElementById('sheetBackdrop').hidden = false;
  document.getElementById('itemSheet').classList.add('open');
}

function section(title, { required = false, name = '' } = {}) {
  const div = document.createElement('div');
  div.className = 'mods-group' + (required ? ' required' : '');
  if (name) div.dataset.section = name;
  const t = document.createElement('div');
  t.className = 'mods-title';
  t.textContent = title;
  if (required) {
    const tag = document.createElement('span');
    tag.className = 'mods-required';
    tag.textContent = 'Required';
    t.appendChild(tag);
  }
  div.appendChild(t);
  return div;
}

function markSatisfied(sectionEl, satisfied) {
  if (!sectionEl) return;
  sectionEl.classList.toggle('satisfied', !!satisfied);
}

function flashMissing(root, name) {
  const el = root.querySelector(`.mods-group[data-section="${name}"]`);
  if (!el) return;
  el.classList.add('missing');
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  setTimeout(() => el.classList.remove('missing'), 1400);
}

function chipGroup(values, preselected, onPick, { multi = false } = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'chip-group';
  for (const v of values) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'chip' + (preselected.includes(v) ? ' active' : '');
    chip.setAttribute('aria-checked', preselected.includes(v) ? 'true' : 'false');
    chip.textContent = String(v);
    chip.onclick = () => {
      if (multi) {
        const on = chip.getAttribute('aria-checked') !== 'true';
        const ok = onPick(v, on);
        if (ok === false) return;
        chip.setAttribute('aria-checked', String(on));
        chip.classList.toggle('active', on);
      } else {
        wrap.querySelectorAll('.chip').forEach((c) => { c.classList.remove('active'); c.setAttribute('aria-checked', 'false'); });
        chip.classList.add('active');
        chip.setAttribute('aria-checked', 'true');
        onPick(v);
      }
    };
    wrap.appendChild(chip);
  }
  return wrap;
}

document.getElementById('sheetBackdrop').addEventListener('click', close);
