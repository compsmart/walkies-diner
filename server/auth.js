import bcrypt from 'bcryptjs';
import { db } from './db.js';

export async function verifyLogin(username, password) {
  const row = db.prepare('SELECT id, username, password_hash FROM admins WHERE username = ?').get(username);
  if (!row) return null;
  const ok = await bcrypt.compare(password, row.password_hash);
  return ok ? { id: row.id, username: row.username } : null;
}

export async function setAdminPassword(username, password) {
  const hash = await bcrypt.hash(password, 12);
  const existing = db.prepare('SELECT id FROM admins WHERE username = ?').get(username);
  if (existing) {
    db.prepare('UPDATE admins SET password_hash = ? WHERE id = ?').run(hash, existing.id);
  } else {
    db.prepare('INSERT INTO admins (username, password_hash) VALUES (?, ?)').run(username, hash);
  }
}

export function requireAdmin(req, res, next) {
  if (req.session?.adminId) return next();
  return res.status(401).json({ error: 'unauthorised' });
}

// --- Customer auth ---

export async function registerUser(email, password, name, phone) {
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email.toLowerCase());
  if (existing) throw Object.assign(new Error('email_taken'), { status: 409 });
  const hash = await bcrypt.hash(password, 12);
  const r = db.prepare('INSERT INTO users (email, password_hash, name, phone) VALUES (?, ?, ?, ?)').run(
    email.toLowerCase(), hash, name || null, phone || null
  );
  return db.prepare('SELECT id, email, name, phone FROM users WHERE id = ?').get(r.lastInsertRowid);
}

export async function verifyUserLogin(email, password) {
  const row = db.prepare('SELECT id, email, password_hash, name, phone FROM users WHERE email = ?').get(email.toLowerCase());
  if (!row) return null;
  const ok = await bcrypt.compare(password, row.password_hash);
  return ok ? { id: row.id, email: row.email, name: row.name, phone: row.phone } : null;
}

export function requireUser(req, res, next) {
  if (req.session?.userId) return next();
  return res.status(401).json({ error: 'unauthorised' });
}
