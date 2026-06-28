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
