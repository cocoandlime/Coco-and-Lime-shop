// GET -> {deals, bar, home}: the deals and banners that are live now. Cached for a minute.
import { livePromos } from '../lib/promos.mjs';

export default async () => {
  let body = { deals: [], bar: null, home: null }, ok = true;
  try { body = await livePromos(); } catch { ok = false; }
  return new Response(JSON.stringify(body), { headers: {
    'content-type': 'application/json',
    'cache-control': ok ? 'public, max-age=30' : 'no-store',
    ...(ok ? { 'netlify-cdn-cache-control': 'public, s-maxage=60' } : {})
  } });
};
