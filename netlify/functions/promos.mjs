// GET -> {deals, bar, home, remind, pickup, finder, coupons, freePost, shop}: the deals, banners, prices, photos and stock that are live now. Cached for a minute.
import { livePromos } from '../lib/promos.mjs';

export default async () => {
  let body = { deals: [], bar: null, home: null }, ok = true;
  try { const { codes, postage, settings, ownCodes, cat, saleDates, ...open } = await livePromos(); body = open; } catch { ok = false; }
  return new Response(JSON.stringify(body), { headers: {
    'content-type': 'application/json',
    'cache-control': ok ? 'public, max-age=30' : 'no-store',
    ...(ok ? { 'netlify-cdn-cache-control': 'public, s-maxage=60, stale-while-revalidate=60' } : {})
  } });
};
