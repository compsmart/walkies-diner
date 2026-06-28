import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db.js';
import { verifyLogin, requireAdmin } from '../auth.js';
import { loginLimiter } from '../middleware/rateLimit.js';
import { getConfig, saveConfig, loadConfig, isShopOpenNow } from '../config.js';
import { buildOrderSummary, whatsAppLink } from '../services/whatsappService.js';
import { getOrderById } from '../services/orderService.js';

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

// --- Orders ---
router.get('/orders', (req, res) => {
  const { status, from, to } = req.query;
  const where = [];
  const params = [];
  if (status) { where.push('status = ?'); params.push(status); }
  if (from) { where.push('created_at >= ?'); params.push(from); }
  if (to) { where.push('created_at <= ?'); params.push(to); }
  const sql = `SELECT * FROM orders ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY created_at DESC LIMIT 500`;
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

export default router;
