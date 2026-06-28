// Postcode lookup + delivery zone calculation.
// Uses postcodes.io (free, no key) for validation + distance, and optionally
// getAddress.io for the address list when GETADDRESS_API_KEY is set.

import { getConfig } from '../config.js';

function normalisePostcode(pc) {
  return String(pc || '').toUpperCase().replace(/\s+/g, '');
}

function prefixOf(pc) {
  const n = normalisePostcode(pc);
  // Outward code = everything before the last 3 chars
  return n.length > 3 ? n.slice(0, n.length - 3) : n;
}

function haversineMiles(a, b) {
  const toRad = (d) => (d * Math.PI) / 180;
  const R = 3958.8;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

async function fetchPostcodeInfo(pc) {
  const url = `https://api.postcodes.io/postcodes/${encodeURIComponent(pc)}`;
  const r = await fetch(url);
  if (!r.ok) return null;
  const json = await r.json();
  if (json.status !== 200) return null;
  return { lat: json.result.latitude, lon: json.result.longitude, formatted: json.result.postcode };
}

async function fetchAddresses(pc) {
  const key = process.env.GETADDRESS_API_KEY;
  if (!key) return null;
  const url = `https://api.getAddress.io/find/${encodeURIComponent(pc)}?api-key=${encodeURIComponent(key)}&expand=true`;
  try {
    const r = await fetch(url);
    if (!r.ok) return null;
    const json = await r.json();
    return (json.addresses || []).slice(0, 30).map((a) => ({
      line1: [a.line_1, a.line_2].filter(Boolean).join(', '),
      line2: a.line_3 || '',
      city: a.town_or_city || '',
      county: a.county || '',
      postcode: json.postcode
    }));
  } catch {
    return null;
  }
}

export async function lookupPostcode(rawPc) {
  const cfg = getConfig();
  const pcNorm = normalisePostcode(rawPc);
  if (!pcNorm) return { valid: false, error: 'empty_postcode' };

  const [info, addresses] = await Promise.all([fetchPostcodeInfo(pcNorm), fetchAddresses(pcNorm)]);

  if (!info) return { valid: false, error: 'unknown_postcode' };

  const basePc = normalisePostcode(cfg.shop.basePostcode);
  const baseInfo = await fetchPostcodeInfo(basePc);
  const distanceMiles = baseInfo
    ? Math.round(haversineMiles({ lat: info.lat, lon: info.lon }, { lat: baseInfo.lat, lon: baseInfo.lon }) * 10) / 10
    : null;

  const delivery = cfg.delivery || {};
  const allowedPrefixes = (delivery.allowedPostcodePrefixes || []).map((p) => p.toUpperCase().replace(/\s+/g, ''));
  const prefix = prefixOf(pcNorm);
  const prefixOk = allowedPrefixes.length === 0 || allowedPrefixes.includes(prefix);
  const distanceOk = distanceMiles == null || distanceMiles <= (delivery.maxDistanceMiles ?? Infinity);
  const withinDeliveryZone = !!delivery.enabled && prefixOk && distanceOk;

  return {
    valid: true,
    postcode: info.formatted,
    distanceMiles,
    withinDeliveryZone,
    deliveryEnabled: !!delivery.enabled,
    addresses: addresses || []
  };
}
