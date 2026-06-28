import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CONFIG_PATH = path.resolve(__dirname, '..', 'config', 'config.json');

let cached = null;

export function loadConfig() {
  const raw = fs.readFileSync(CONFIG_PATH, 'utf8');
  cached = JSON.parse(raw);
  return cached;
}

export function getConfig() {
  if (!cached) loadConfig();
  return cached;
}

export function saveConfig(next) {
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(next, null, 2), 'utf8');
  cached = next;
  return cached;
}

export function isShopOpenNow(cfg = getConfig(), now = new Date()) {
  const override = cfg.status?.manualOverride;
  if (override === 'open') return true;
  if (override === 'closed') return false;

  const days = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  const key = days[now.getDay()];
  const ranges = cfg.status?.openingHours?.[key] || [];
  const hhmm = now.toTimeString().slice(0, 5);
  return ranges.some(([from, to]) => hhmm >= from && hhmm <= to);
}

loadConfig();
