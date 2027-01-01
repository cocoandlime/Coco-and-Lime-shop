// POST {postcode, items:[{id, qty}]} -> {options:[{code, name, price}]}
import { json, priceCart, quote } from '../lib/shop.mjs';
import { livePromos } from '../lib/promos.mjs';
import { ratesFrom } from '../lib/pack.mjs';

export default async (req) => {
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405);
  try {
    const body = await req.json(), live = await livePromos().catch(() => ({}));   // checkout checks the price again
    const cart = priceCart(body.items, (live.shop || {}).products, ratesFrom(live.postage), live.cat);
    const options = quote(body.postcode, cart);
    return json({ options: options.map(({ code, name, price }) => ({ code, name, price })), subtotal: cart.subtotal });
  } catch (e) {
    return json({ error: e.message || 'Something went wrong.' }, 400);
  }
};
