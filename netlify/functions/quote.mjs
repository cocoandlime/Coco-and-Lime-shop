// POST {postcode, items:[{id, qty}]} -> {options:[{code, name, price}]}
import { json, priceCart, quote } from '../lib/shop.mjs';

export default async (req) => {
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405);
  try {
    const body = await req.json();
    const cart = priceCart(body.items);
    const options = await quote(body.postcode, cart);
    return json({ options: options.map(({ code, name, price }) => ({ code, name, price })), subtotal: cart.subtotal });
  } catch (e) {
    return json({ error: e.message || 'Something went wrong.' }, 400);
  }
};
