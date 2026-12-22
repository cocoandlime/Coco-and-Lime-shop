// POST {items:[{id, qty}]} -> {types:[product type ids that still fit in the same box],
// boxes:[Australia Post box names, one per parcel; empty if it needs a bigger box of your own]}
import { json, priceCart, roomFor, boxNames } from '../lib/shop.mjs';

export default async (req) => {
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405);
  try {
    const cart = priceCart((await req.json()).items);
    return json({ types: roomFor(cart), boxes: boxNames(cart) });
  } catch (e) {
    return json({ error: e.message || 'Something went wrong.' }, 400);
  }
};
