// POST {items:[{id, qty}]} -> {types:[product type ids that still fit in the same box or mailer],
// packing: which boxes or mailer to use and what goes in each; empty if the order is too big to work out}
import { json, priceCart, roomFor, packingNote } from '../lib/shop.mjs';
import { livePromos } from '../lib/promos.mjs';
import { ratesFrom } from '../lib/pack.mjs';

export default async (req) => {
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405);
  try {
    const cart = priceCart((await req.json()).items, {}, ratesFrom((await livePromos().catch(() => ({}))).postage));
    return json({ types: roomFor(cart), packing: packingNote(cart) });
  } catch (e) {
    return json({ error: e.message || 'Something went wrong.' }, 400);
  }
};
