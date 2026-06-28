import { Router } from 'express';
import { db } from '../db.js';
import { getConfig, isShopOpenNow } from '../config.js';

const router = Router();

router.get('/menu', (_req, res) => {
  const categories = db.prepare(`
    SELECT id, name, sort_order FROM categories WHERE active = 1 ORDER BY sort_order, id
  `).all();

  const items = db.prepare(`
    SELECT id, category_id, name, description, price_pence, image_url, sort_order, item_type
    FROM items WHERE active = 1 ORDER BY sort_order, id
  `).all();

  const extras = db.prepare(`
    SELECT id, name, price_pence, applies_to_item_type
    FROM extras WHERE active = 1 ORDER BY id
  `).all();

  const byCat = new Map(categories.map((c) => [c.id, { ...c, items: [] }]));
  for (const it of items) {
    const cat = byCat.get(it.category_id);
    if (cat) cat.items.push(it);
  }

  const cfg = getConfig();
  res.json({
    categories: Array.from(byCat.values()),
    extras,
    config: {
      shop: cfg.shop,
      minOrderPence: cfg.minOrderPence || 0,
      payments: cfg.payments,
      delivery: { ...cfg.delivery, allowedPostcodePrefixes: undefined },
      collection: cfg.collection,
      branding: cfg.branding,
      openingHours: cfg.status?.openingHours || {}
    },
    open: isShopOpenNow(cfg)
  });
});

router.get('/status', (_req, res) => {
  res.json({ open: isShopOpenNow(getConfig()) });
});

export default router;
