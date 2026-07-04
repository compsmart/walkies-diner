import 'dotenv/config';
import express from 'express';
import session from 'express-session';
import path from 'path';
import { fileURLToPath } from 'url';

import './db.js';
import { apiLimiter } from './middleware/rateLimit.js';
import menuRoutes from './routes/menu.js';
import orderRoutes from './routes/orders.js';
import stripeRoutes, { rawWebhookHandler } from './routes/stripe.js';
import postcodeRoutes from './routes/postcode.js';
import adminRoutes from './routes/admin.js';
import customerAuthRoutes from './routes/customerAuth.js';
import pushRoutes from './routes/push.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, '..', 'public');

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

// Stripe webhook needs the raw body — mount BEFORE express.json()
app.post('/api/stripe/webhook', express.raw({ type: 'application/json' }), rawWebhookHandler);

app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: false, limit: '100kb' }));

app.use(session({
  name: 'wd.sid',
  secret: process.env.SESSION_SECRET || 'dev-only-change-me',
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 1000 * 60 * 60 * 12
  }
}));

app.use('/api', apiLimiter);
app.use('/api', menuRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/stripe', stripeRoutes);
app.use('/api/postcode', postcodeRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/auth', customerAuthRoutes);
app.use('/api/push', pushRoutes);

// Static assets — no cache in dev so frontend changes pick up immediately
const staticMaxAge = process.env.NODE_ENV === 'production' ? '1h' : 0;
app.use(express.static(PUBLIC_DIR, { index: false, maxAge: staticMaxAge }));

// Customer page (order tracking + password reset handled by SPA)
app.get(['/', '/order/:reference', '/reset-password/:token'], (_req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
});

// Admin page
app.get(['/admin', '/admin/*'], (_req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, 'admin.html'));
});

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(err.status || 500).json({ error: err.message || 'server_error' });
});

const PORT = Number(process.env.PORT || 3000);
app.listen(PORT, () => {
  console.log(`Walkies Diner running on http://localhost:${PORT}`);
});
