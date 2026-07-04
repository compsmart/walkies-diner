import { Router } from 'express';
import { z } from 'zod';
import crypto from 'crypto';
import { db } from '../db.js';
import { registerUser, verifyUserLogin, requireUser } from '../auth.js';
import { loginLimiter } from '../middleware/rateLimit.js';
import { sendPasswordReset } from '../services/emailService.js';
import bcrypt from 'bcryptjs';

const router = Router();

const registerSchema = z.object({
  email: z.string().email().max(120),
  password: z.string().min(8).max(128),
  name: z.string().min(2).max(80).optional().nullable(),
  phone: z.string().max(20).optional().nullable()
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1)
});

router.post('/register', loginLimiter, async (req, res, next) => {
  try {
    const { email, password, name, phone } = registerSchema.parse(req.body);
    const user = await registerUser(email, password, name, phone);
    req.session.userId = user.id;
    res.json({ ok: true, user: { id: user.id, email: user.email, name: user.name, phone: user.phone } });
  } catch (err) {
    if (err?.issues) return res.status(400).json({ error: 'invalid_input' });
    if (err?.message === 'email_taken') return res.status(409).json({ error: 'email_taken' });
    next(err);
  }
});

router.post('/login', loginLimiter, async (req, res, next) => {
  try {
    const { email, password } = loginSchema.parse(req.body);
    const user = await verifyUserLogin(email, password);
    if (!user) return res.status(401).json({ error: 'invalid_credentials' });
    req.session.userId = user.id;
    res.json({ ok: true, user: { id: user.id, email: user.email, name: user.name, phone: user.phone } });
  } catch (err) {
    if (err?.issues) return res.status(400).json({ error: 'invalid_input' });
    next(err);
  }
});

router.post('/logout', (req, res) => {
  req.session.userId = null;
  res.json({ ok: true });
});

router.get('/me', (req, res) => {
  if (!req.session?.userId) return res.status(401).json({ error: 'unauthorised' });
  const user = db.prepare('SELECT id, email, name, phone FROM users WHERE id = ?').get(req.session.userId);
  if (!user) return res.status(401).json({ error: 'unauthorised' });
  res.json(user);
});

router.post('/change-password', requireUser, async (req, res, next) => {
  try {
    const { oldPassword, newPassword } = req.body || {};
    if (!oldPassword || !newPassword || newPassword.length < 8) {
      return res.status(400).json({ error: 'invalid_input' });
    }
    const row = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.session.userId);
    const ok = await bcrypt.compare(String(oldPassword), row.password_hash);
    if (!ok) return res.status(401).json({ error: 'wrong_password' });
    const hash = await bcrypt.hash(String(newPassword), 12);
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, req.session.userId);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.post('/forgot-password', loginLimiter, async (req, res, next) => {
  try {
    const email = (req.body?.email || '').toLowerCase().trim();
    // Always respond OK to prevent email enumeration
    res.json({ ok: true });
    const user = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (!user) return;
    const token = crypto.randomBytes(32).toString('hex');
    const expires = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    db.prepare('DELETE FROM password_reset_tokens WHERE user_id = ?').run(user.id);
    db.prepare('INSERT INTO password_reset_tokens (user_id, token, expires_at) VALUES (?, ?, ?)').run(user.id, token, expires);
    const baseUrl = process.env.PUBLIC_BASE_URL || 'http://localhost:3000';
    const resetUrl = `${baseUrl}/reset-password/${token}`;
    sendPasswordReset(email, resetUrl).catch((e) => console.error('Email send failed:', e));
  } catch (err) {
    next(err);
  }
});

router.post('/reset-password', async (req, res, next) => {
  try {
    const { token, password } = req.body || {};
    if (!token || !password || String(password).length < 8) {
      return res.status(400).json({ error: 'invalid_input' });
    }
    const row = db.prepare('SELECT * FROM password_reset_tokens WHERE token = ?').get(token);
    if (!row) return res.status(400).json({ error: 'invalid_token' });
    if (new Date(row.expires_at) < new Date()) {
      db.prepare('DELETE FROM password_reset_tokens WHERE id = ?').run(row.id);
      return res.status(400).json({ error: 'token_expired' });
    }
    const hash = await bcrypt.hash(String(password), 12);
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, row.user_id);
    db.prepare('DELETE FROM password_reset_tokens WHERE id = ?').run(row.id);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.get('/my-orders', requireUser, (req, res) => {
  const orders = db.prepare(`
    SELECT id, reference, status, service_type, slot_time, total_pence, payment_method, payment_status, created_at
    FROM orders WHERE user_id = ? ORDER BY created_at DESC LIMIT 50
  `).all(req.session.userId);
  for (const o of orders) {
    o.items = db.prepare('SELECT name_snapshot, qty FROM order_items WHERE order_id = ?').all(o.id);
  }
  res.json(orders);
});

export default router;
