// POST {items:[{id, qty}], express} -> {types:[product type ids that still fit in the same box or mailer],
// With box: true, types are the ones that still fit when everything has to go in one box (build-a-bundle.html).
// packing: which boxes or mailer to use and what goes in each; empty if the order is too big to work out}
import { json, priceCart, roomFor, boxRoom, packingNote } from '../lib/shop.mjs';
import catalogue from '../../site/assets/products.json';
import { livePromos } from '../lib/promos.mjs';
import { ratesFrom } from '../lib/pack.mjs';

export default async (req) => {
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405);
  try {
    const body = await req.json(), live = await livePromos().catch(() => ({}));
    if (body.box) { const items = Array.isArray(body.items) && body.items.length; return json({ types: boxRoom(items ? priceCart(body.items, {}, ratesFrom(live.postage), live.cat) : null, live.cat || catalogue) }); }
    const cart = priceCart(body.items, {}, ratesFrom(live.postage), live.cat);
    return json({ types: roomFor(cart), packing: packingNote(cart, body.express ? 'express' : 'regular') });
  } catch (e) {
    return json({ error: e.message || 'Something went wrong.' }, 400);
  }
};
