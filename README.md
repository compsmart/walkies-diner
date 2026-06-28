# Walkies Diner — Ordering Web App

Mobile-first ordering site for Walkies Diner with Stripe Checkout, cash, collection or delivery, a configurable shop status, and a secure admin panel.

## Stack
- Node.js 20+, Express, better-sqlite3
- Stripe Checkout (hosted)
- postcodes.io for postcode validation/distance (free, no key)
- Optional getAddress.io for address autocomplete (free tier — 20 lookups/day)
- Vanilla HTML/CSS/JS frontend (ES modules)

## Quick start

```bash
npm install
cp .env.example .env       # fill in real values (see below)
npm run seed               # seed menu from the example HTML's items
npm run set-password       # set admin username + password
npm run dev                # http://localhost:3000
```

### Required .env vars

| Key | Notes |
| --- | --- |
| `PORT` | Defaults to 3000 |
| `SESSION_SECRET` | Long random string — used to sign session cookies |
| `STRIPE_SECRET_KEY` | `sk_test_…` or `sk_live_…` |
| `STRIPE_WEBHOOK_SECRET` | `whsec_…` — see Stripe webhook section |
| `PUBLIC_BASE_URL` | e.g. `http://localhost:3000`, used for Stripe success/cancel redirects |
| `GETADDRESS_API_KEY` | Optional. Without it, customers enter addresses manually after postcode validation |

## Admin

Visit `/admin`, sign in with the credentials you set via `npm run set-password`. The admin can:
- See live orders (auto-polls every 5s, plays a ding on new orders)
- Send a prefilled WhatsApp message to staff for any order (uses `wa.me`)
- Mark orders through `placed → confirmed → preparing → ready → completed`
- Toggle shop open/closed instantly
- Manage categories, items, prices, extras
- Configure delivery zones (postcode prefixes + max distance from base postcode), fees, payment options, opening hours
- View payment records

The login is rate-limited (5 attempts/min/IP). Passwords are bcrypted.

## Customer flow

1. **Menu** — browse categories, tap "Add", customise in a bottom sheet (extras, sauces, milk/sugar for drinks, pick-5 for loaded muffins)
2. **Details** — name, phone, service (collection / delivery / eat-in), time slot. Delivery shows postcode lookup → address picker (or manual) with live "we deliver here / outside our area" feedback
3. **Payment** — card (Stripe Checkout) or cash, options auto-hidden if disabled in config
4. **Confirm** — review and place the order

After ordering, the user lands on `/order/<reference>` — a tracking page that polls every 10s as staff move the order through statuses.

## Stripe webhook (local dev)

Install the Stripe CLI, then:

```bash
stripe listen --forward-to localhost:3000/api/stripe/webhook
```

The CLI prints a `whsec_…` secret — put it in `.env` as `STRIPE_WEBHOOK_SECRET`. Test card: `4242 4242 4242 4242`, any future expiry, any CVC.

## Configuration

`config/config.json` is editable in-place via the admin UI. Key sections:

- `shop` — name, phone, base postcode (used for delivery distance)
- `status.manualOverride` — `"open"`, `"closed"`, or `null` (use opening hours)
- `status.openingHours` — `{ mon: [["08:00","14:00"]], ... }` — empty array = closed that day
- `payments.stripeEnabled` / `payments.cashEnabled`
- `delivery.enabled`, `delivery.minOrderPence`, `delivery.feeFlatPence`, `delivery.maxDistanceMiles`, `delivery.allowedPostcodePrefixes`
- `collection.enabled`, `collection.leadTimeMinutes`
- `notifications.whatsappStaffNumberE164`, `notifications.emailTo`
- `branding.primary` etc. — applied via CSS custom properties at load

## File layout

```
server/        Express app + SQLite + routes + services
public/        Frontend HTML/CSS/JS (vanilla, modular)
config/        config.json (editable) + config.example.json
data/          SQLite db (gitignored)
scripts/       seed + admin-password CLIs
```

## Notes

- All money handled as integer pence end-to-end.
- Server recalculates totals on every order POST — the client total is display only.
- The existing `Walkies_Diner_Android_Order_Link_2026-06-09.html` is kept as reference; not served.

## Deploy notes

- Behind a reverse proxy (nginx, Caddy) with TLS. Set `NODE_ENV=production` so session cookies are `Secure`.
- Run as a systemd service or under a process manager (pm2). SQLite file lives in `data/` — back it up.
- Stripe webhook needs a public URL — point Stripe at `https://yourhost/api/stripe/webhook` and use the production `whsec_…`.
