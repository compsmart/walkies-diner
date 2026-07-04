import express, { Router } from 'express';
import { z } from 'zod';
import { db } from '../db.js';
import { verifyLogin, requireAdmin } from '../auth.js';
import { loginLimiter } from '../middleware/rateLimit.js';
import { getConfig, saveConfig, loadConfig, isShopOpenNow } from '../config.js';
import { buildOrderSummary, whatsAppLink } from '../services/whatsappService.js';
import { getOrderById } from '../services/orderService.js';
import { notifyOrderStatus } from '../services/pushService.js';

const router = Router();

router.post('/login', loginLimiter, async (req, res, next) => {
  try {
    const { username, password } = req.body || {};
    if (!username || !password) return res.status(400).json({ error: 'missing_credentials' });
    const admin = await verifyLogin(String(username), String(password));
    if (!admin) return res.status(401).json({ error: 'invalid_credentials' });
    req.session.adminId = admin.id;
    req.session.username = admin.username;
    res.json({ ok: true, username: admin.username });
  } catch (err) {
    next(err);
  }
});

router.post('/logout', (req, res) => {
  req.session.destroy(() => res.json({ ok: true }));
});

router.get('/me', (req, res) => {
  if (req.session?.adminId) return res.json({ username: req.session.username });
  res.status(401).json({ error: 'unauthorised' });
});

// Everything below requires admin
router.use(requireAdmin);

// --- Config ---
router.get('/config', (_req, res) => {
  res.json(loadConfig());
});

router.put('/config', (req, res) => {
  const next = req.body;
  if (!next || typeof next !== 'object') return res.status(400).json({ error: 'invalid_config' });
  saveConfig(next);
  res.json({ ok: true });
});

router.post('/status/toggle', (req, res) => {
  const cfg = getConfig();
  const open = isShopOpenNow(cfg);
  cfg.status.manualOverride = open ? 'closed' : 'open';
  saveConfig(cfg);
  res.json({ manualOverride: cfg.status.manualOverride, open: isShopOpenNow(cfg) });
});

// --- Categories ---
const catSchema = z.object({ name: z.string().min(1).max(60), sort_order: z.number().int().optional(), active: z.number().int().optional() });

router.get('/categories', (_req, res) => {
  res.json(db.prepare('SELECT * FROM categories ORDER BY sort_order, id').all());
});
router.post('/categories', (req, res) => {
  const v = catSchema.parse(req.body);
  const info = db.prepare('INSERT INTO categories (name, sort_order, active) VALUES (?, ?, ?)').run(v.name, v.sort_order ?? 0, v.active ?? 1);
  res.json({ id: info.lastInsertRowid });
});
router.put('/categories/:id', (req, res) => {
  const v = catSchema.partial().parse(req.body);
  const existing = db.prepare('SELECT * FROM categories WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'not_found' });
  const merged = { ...existing, ...v };
  db.prepare('UPDATE categories SET name = ?, sort_order = ?, active = ? WHERE id = ?').run(merged.name, merged.sort_order, merged.active, req.params.id);
  res.json({ ok: true });
});
router.delete('/categories/:id', (req, res) => {
  db.prepare('DELETE FROM categories WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// --- Items ---
const itemSchema = z.object({
  category_id: z.number().int(),
  name: z.string().min(1).max(120),
  description: z.string().max(500).optional().nullable(),
  price_pence: z.number().int().min(0),
  image_url: z.string().max(300).optional().nullable(),
  sort_order: z.number().int().optional(),
  active: z.number().int().optional(),
  item_type: z.enum(['butty', 'drink', 'snack', 'loaded', 'misc']).optional()
});

router.get('/items', (_req, res) => {
  res.json(db.prepare('SELECT * FROM items ORDER BY category_id, sort_order, id').all());
});
router.post('/items', (req, res) => {
  const v = itemSchema.parse(req.body);
  const info = db.prepare(`
    INSERT INTO items (category_id, name, description, price_pence, image_url, sort_order, active, item_type)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(v.category_id, v.name, v.description ?? null, v.price_pence, v.image_url ?? null, v.sort_order ?? 0, v.active ?? 1, v.item_type ?? 'misc');
  res.json({ id: info.lastInsertRowid });
});
router.put('/items/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM items WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'not_found' });
  const v = itemSchema.partial().parse(req.body);
  const merged = { ...existing, ...v };
  db.prepare(`
    UPDATE items SET category_id = ?, name = ?, description = ?, price_pence = ?, image_url = ?, sort_order = ?, active = ?, item_type = ?
    WHERE id = ?
  `).run(merged.category_id, merged.name, merged.description, merged.price_pence, merged.image_url, merged.sort_order, merged.active, merged.item_type, req.params.id);
  res.json({ ok: true });
});
router.delete('/items/:id', (req, res) => {
  db.prepare('DELETE FROM items WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// --- Extras ---
const extraSchema = z.object({
  name: z.string().min(1).max(60),
  price_pence: z.number().int().min(0),
  applies_to_item_type: z.string().max(20).optional(),
  active: z.number().int().optional()
});
router.get('/extras', (_req, res) => {
  res.json(db.prepare('SELECT * FROM extras ORDER BY id').all());
});
router.post('/extras', (req, res) => {
  const v = extraSchema.parse(req.body);
  const info = db.prepare('INSERT INTO extras (name, price_pence, applies_to_item_type, active) VALUES (?, ?, ?, ?)').run(v.name, v.price_pence, v.applies_to_item_type ?? 'butty', v.active ?? 1);
  res.json({ id: info.lastInsertRowid });
});
router.put('/extras/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM extras WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'not_found' });
  const v = extraSchema.partial().parse(req.body);
  const merged = { ...existing, ...v };
  db.prepare('UPDATE extras SET name = ?, price_pence = ?, applies_to_item_type = ?, active = ? WHERE id = ?').run(merged.name, merged.price_pence, merged.applies_to_item_type, merged.active, req.params.id);
  res.json({ ok: true });
});
router.delete('/extras/:id', (req, res) => {
  db.prepare('DELETE FROM extras WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// --- Menu CSV export / import ---

function csvEsc(v) {
  const s = String(v ?? '');
  return (s.includes(',') || s.includes('"') || s.includes('\n')) ? `"${s.replace(/"/g, '""')}"` : s;
}
function csvRow(...cols) { return cols.map(csvEsc).join(','); }

function parseCSV(text) {
  const rows = []; let row = [], cell = '', inQ = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') { inQ = false; }
      else { cell += c; }
    } else if (c === '"') { inQ = true; }
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\r' || c === '\n') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some(Boolean)) rows.push(row);
      row = [];
    } else { cell += c; }
  }
  if (cell !== '' || row.length) { row.push(cell); if (row.some(Boolean)) rows.push(row); }
  return rows;
}

router.get('/menu/export-csv', requireAdmin, (_req, res) => {
  const categories = db.prepare('SELECT * FROM categories ORDER BY sort_order, id').all();
  const items      = db.prepare('SELECT * FROM items ORDER BY category_id, sort_order, id').all();
  const extras     = db.prepare('SELECT * FROM extras ORDER BY id').all();
  const catMap = Object.fromEntries(categories.map(c => [c.id, c.name]));

  const header    = csvRow('type', 'id', 'category', 'name', 'description', 'price_gbp', 'item_type', 'applies_to', 'active');
  const itemRows  = items.map(i  => csvRow('item',  i.id, catMap[i.category_id] ?? '', i.name, i.description ?? '', (i.price_pence / 100).toFixed(2), i.item_type,              '',                     i.active ? 'yes' : 'no'));
  const extraRows = extras.map(e => csvRow('extra', e.id, '',                          e.name, '',                  (e.price_pence / 100).toFixed(2), '',           e.applies_to_item_type, e.active ? 'yes' : 'no'));

  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="walkies-menu.csv"');
  res.send([header, ...itemRows, ...extraRows].join('\r\n'));
});

router.post('/menu/import-csv', requireAdmin, (req, res, next) => {
  // express.text() is applied inline so it only parses text/csv here
  express.text({ type: 'text/csv', limit: '500kb' })(req, res, (err) => {
    if (err) return next(err);

    const rows = parseCSV(req.body || '');
    if (rows.length < 2) return res.status(400).json({ error: 'CSV is empty or has no data rows' });

    const headers = rows[0].map(h => h.toLowerCase().trim());
    const col = (row, name) => (row[headers.indexOf(name)] ?? '').trim();

    const created = { items: 0, extras: 0, categories: 0 };
    const updated = { items: 0, extras: 0 };
    const errors = [];

    db.exec('BEGIN');
    try {
      for (let i = 1; i < rows.length; i++) {
        const row = rows[i];
        if (!row.some(Boolean)) continue;

        const type     = col(row, 'type').toLowerCase();
        const id       = parseInt(col(row, 'id'), 10) || null;
        const name     = col(row, 'name');
        const active   = col(row, 'active').toLowerCase() === 'no' ? 0 : 1;
        const priceGbp = parseFloat(col(row, 'price_gbp'));

        if (!name) { errors.push(`Row ${i + 1}: name is required`); continue; }
        if (isNaN(priceGbp) || priceGbp < 0) { errors.push(`Row ${i + 1}: invalid price "${col(row, 'price_gbp')}"`); continue; }
        const price_pence = Math.round(priceGbp * 100);

        if (type === 'item') {
          const catName   = col(row, 'category');
          const item_type = col(row, 'item_type') || 'misc';
          const desc      = col(row, 'description') || null;
          if (!catName) { errors.push(`Row ${i + 1}: category is required for items`); continue; }

          let cat = db.prepare('SELECT id FROM categories WHERE name = ? COLLATE NOCASE').get(catName);
          if (!cat) {
            const r = db.prepare('INSERT INTO categories (name, sort_order) VALUES (?, 0)').run(catName);
            cat = { id: r.lastInsertRowid };
            created.categories++;
          }
          if (id && db.prepare('SELECT id FROM items WHERE id = ?').get(id)) {
            db.prepare('UPDATE items SET category_id=?,name=?,description=?,price_pence=?,item_type=?,active=? WHERE id=?').run(cat.id, name, desc, price_pence, item_type, active, id);
            updated.items++;
          } else {
            db.prepare('INSERT INTO items (category_id,name,description,price_pence,item_type,active) VALUES (?,?,?,?,?,?)').run(cat.id, name, desc, price_pence, item_type, active);
            created.items++;
          }
        } else if (type === 'extra') {
          const applies_to = col(row, 'applies_to') || 'any';
          if (id && db.prepare('SELECT id FROM extras WHERE id = ?').get(id)) {
            db.prepare('UPDATE extras SET name=?,price_pence=?,applies_to_item_type=?,active=? WHERE id=?').run(name, price_pence, applies_to, active, id);
            updated.extras++;
          } else {
            db.prepare('INSERT INTO extras (name,price_pence,applies_to_item_type,active) VALUES (?,?,?,?)').run(name, price_pence, applies_to, active);
            created.extras++;
          }
        }
      }
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      return next(e);
    }

    res.json({ ok: true, created, updated, errors: errors.length ? errors : undefined });
  });
});

// --- Orders ---
router.get('/orders', (req, res) => {
  const { status, from, to } = req.query;
  const where = [];
  const params = [];
  if (status) { where.push('o.status = ?'); params.push(status); }
  if (from) { where.push('o.created_at >= ?'); params.push(from); }
  if (to) { where.push('o.created_at <= ?'); params.push(to); }
  const sql = `
    SELECT o.*, u.name AS user_name, u.email AS user_email
    FROM orders o
    LEFT JOIN users u ON o.user_id = u.id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY o.created_at DESC LIMIT 500
  `;
  const orders = db.prepare(sql).all(...params);
  for (const o of orders) {
    o.items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(o.id);
  }
  res.json(orders);
});

router.patch('/orders/:id/status', (req, res) => {
  const allowed = ['placed', 'confirmed', 'preparing', 'ready', 'completed', 'cancelled'];
  const next = req.body?.status;
  if (!allowed.includes(next)) return res.status(400).json({ error: 'invalid_status' });
  db.prepare('UPDATE orders SET status = ? WHERE id = ?').run(next, req.params.id);
  const order = db.prepare('SELECT reference, service_type FROM orders WHERE id = ?').get(req.params.id);
  if (order) notifyOrderStatus(order.reference, next, order.service_type).catch(() => {});
  res.json({ ok: true });
});

router.get('/orders/:id/whatsapp', (req, res) => {
  const order = getOrderById(req.params.id);
  if (!order) return res.status(404).json({ error: 'not_found' });
  const text = buildOrderSummary(order, order.items);
  res.json({ url: whatsAppLink(text), text });
});

// --- Payments ---
router.get('/payments', (_req, res) => {
  res.json(db.prepare('SELECT * FROM payments ORDER BY created_at DESC LIMIT 500').all());
});

// --- Users ---
router.get('/users', (_req, res) => {
  const users = db.prepare(`
    SELECT u.id, u.email, u.name, u.phone, u.created_at,
           COUNT(o.id) AS order_count,
           SUM(o.total_pence) AS total_spend_pence
    FROM users u
    LEFT JOIN orders o ON o.user_id = u.id
    GROUP BY u.id
    ORDER BY u.created_at DESC
  `).all();
  res.json(users);
});

router.get('/users/:id', (req, res) => {
  const user = db.prepare('SELECT id, email, name, phone, created_at FROM users WHERE id = ?').get(req.params.id);
  if (!user) return res.status(404).json({ error: 'not_found' });
  const orders = db.prepare(`
    SELECT id, reference, status, service_type, slot_time, total_pence, payment_method, payment_status, created_at
    FROM orders WHERE user_id = ? ORDER BY created_at DESC LIMIT 100
  `).all(req.params.id);
  for (const o of orders) {
    o.items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(o.id);
  }
  res.json({ ...user, orders });
});

export default router;
