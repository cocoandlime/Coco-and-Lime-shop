// POST {items:[{id, qty}]} -> {types:[product type ids that still fit in the same box]}
import { json, priceCart, roomFor } from '../lib/shop.mjs';

export default async (req) => {
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405);
  try {
    return json({ types: roomFor(priceCart((await req.json()).items)) });
  } catch (e) {
    return json({ error: e.message || 'Something went wrong.' }, 400);
  }
};
