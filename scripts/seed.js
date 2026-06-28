// Seeds the menu from the items found in the existing example HTML.
// Idempotent — clears the menu tables before re-seeding.
import { db } from '../server/db.js';

const categories = [
  { name: 'Muffins', sort_order: 1 },
  { name: 'Tea & Drinks', sort_order: 2 },
  { name: 'Human Snacks', sort_order: 3 },
  { name: 'For The Dog', sort_order: 4 }
];

const items = [
  // Muffins
  { cat: 'Muffins', name: 'Bacon Muffin', price: 400, type: 'butty' },
  { cat: 'Muffins', name: 'Sausage Muffin', price: 420, type: 'butty' },
  { cat: 'Muffins', name: 'Egg Muffin', price: 400, type: 'butty' },
  { cat: 'Muffins', name: 'Bacon & Egg Muffin', price: 460, type: 'butty' },
  { cat: 'Muffins', name: 'Sausage & Egg Muffin', price: 460, type: 'butty' },
  { cat: 'Muffins', name: 'Bacon & Sausage Muffin', price: 500, type: 'butty' },
  { cat: 'Muffins', name: 'Bacon, Sausage & Egg Muffin', price: 560, type: 'butty' },
  { cat: 'Muffins', name: 'Steak Canadian', price: 600, type: 'butty', desc: 'Steak in a muffin with onions and mushrooms' },
  { cat: 'Muffins', name: 'Walkies Loaded Muffin + Tea or Coffee', price: 850, type: 'loaded', desc: 'Pick any 5 fillings, includes a tea or coffee' },

  // Drinks
  { cat: 'Tea & Drinks', name: 'Tea', price: 220, type: 'drink' },
  { cat: 'Tea & Drinks', name: 'Coffee', price: 220, type: 'drink' },
  { cat: 'Tea & Drinks', name: 'Can', price: 220, type: 'snack' },
  { cat: 'Tea & Drinks', name: 'Bottled Water', price: 150, type: 'snack' },

  // Snacks
  { cat: 'Human Snacks', name: 'Walkers Cheese & Onion Crisps', price: 150, type: 'snack' },
  { cat: 'Human Snacks', name: 'Walkers Salt & Vinegar Crisps', price: 150, type: 'snack' },
  { cat: 'Human Snacks', name: 'Walkers Ready Salted Crisps', price: 150, type: 'snack' },
  { cat: 'Human Snacks', name: 'Kit Kat 4 Finger', price: 150, type: 'snack' },
  { cat: 'Human Snacks', name: 'Mars Bar', price: 150, type: 'snack' },
  { cat: 'Human Snacks', name: 'Maltesers', price: 150, type: 'snack' },

  // Dog
  { cat: 'For The Dog', name: 'Dog Sausage', price: 70, type: 'misc' },
  { cat: 'For The Dog', name: 'Dog Bacon', price: 70, type: 'misc' },
  { cat: 'For The Dog', name: 'Roll of poo bags', price: 100, type: 'misc' }
];

const extras = [
  { name: 'Extra Sausage', price: 140, applies: 'butty' },
  { name: 'Extra Bacon', price: 140, applies: 'butty' },
  { name: 'Extra Spam', price: 140, applies: 'butty' },
  { name: 'Extra Egg', price: 100, applies: 'butty' },
  { name: 'Extra Cheese', price: 100, applies: 'butty' },
  { name: 'Onions', price: 80, applies: 'butty' },
  { name: 'Mushrooms', price: 80, applies: 'butty' }
];

const tx = db.transaction(() => {
  db.exec('DELETE FROM order_items; DELETE FROM orders; DELETE FROM extras; DELETE FROM items; DELETE FROM categories;');
  db.exec(`DELETE FROM sqlite_sequence WHERE name IN ('categories','items','extras','orders','order_items');`);

  const insCat = db.prepare('INSERT INTO categories (name, sort_order, active) VALUES (?, ?, 1)');
  const catIds = {};
  for (const c of categories) {
    const info = insCat.run(c.name, c.sort_order);
    catIds[c.name] = info.lastInsertRowid;
  }
  const insItem = db.prepare(`
    INSERT INTO items (category_id, name, description, price_pence, sort_order, active, item_type)
    VALUES (?, ?, ?, ?, ?, 1, ?)
  `);
  items.forEach((it, idx) => {
    insItem.run(catIds[it.cat], it.name, it.desc || null, it.price, idx, it.type);
  });
  const insExtra = db.prepare('INSERT INTO extras (name, price_pence, applies_to_item_type, active) VALUES (?, ?, ?, 1)');
  for (const e of extras) insExtra.run(e.name, e.price, e.applies);
});

tx();
console.log('Seeded menu.');
