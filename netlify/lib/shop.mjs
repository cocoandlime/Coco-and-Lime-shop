// Shared shop logic for the Netlify functions. Prices are always taken from
// the catalogue here, never from the customer's browser.
import catalogue from '../../site/assets/products.json';
import { SETTINGS } from './settings.mjs';
import { realPostcode } from './postcodes.mjs';
import { postingPlans, describe, withFee } from './pack.mjs';



export function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

// Turn [{id, qty}] from the browser into priced lines, ignoring anything unknown.
// rates: postage costs from ratesFrom in pack.mjs.
// live is what HQ has changed (see shopFrom in promos.mjs). Leave it out when prices don't matter, such as postage.
// cat: the range from livePromos, with HQ's own products.
export function priceCart(items, live = {}, rates = SETTINGS, cat = catalogue) {
  if (!Array.isArray(items)) throw new Error('Your cart is empty.');
  const lines = [];
  for (const it of items.slice(0, 60)) {
    const p = Object.hasOwn(cat.products, it && it.id) && cat.products[it.id];
    const qty = Math.floor(Number(it && it.qty));
    if (!p || !(qty > 0) || qty > 500) continue;
    const t = cat.types.find(t => t.id === p.type);
    lines.push({ id: it.id, type: t.id, typeName: t.name, pack: t.pack ?? t.name, name: p.name, price: (live[it.id] || {}).price || p.price, was: (live[it.id] || {}).was || null, qty, grams: t.weight, dims: t.dims || [15, 15, 15] });
  }
  if (!lines.length) throw new Error('Your cart is empty.');
  const subtotal = lines.reduce((a, l) => a + l.price * l.qty, 0);
  return { lines, subtotal, plans: postingPlans(lines, rates), rates, cat };
}

const cheapest = (plans, service) => plans.reduce((a, b) => a && a[service] <= b[service] ? a : b, null);

// Which product types could the customer add one more of for no more than the card fee on it, because it fits in the same box or mailer?
// Only for orders in a single parcel, where the price is the same to every postcode.
export function roomFor(cart) {
  const now = cheapest(cart.plans, 'regular');
  if (!now || now.parcels.length !== 1) return [];
  return cart.cat.types.filter(t => {
    const more = cheapest(postingPlans([...cart.lines, { id: t.key, typeName: t.name, pack: t.pack ?? t.name, qty: 1, grams: t.weight, dims: t.dims }], cart.rates), 'regular');
    return more && more.parcels.length === 1 && more.regular === now.regular && more.express === now.express;
  }).map(t => t.id);
}

// For the bundle builder (build-a-bundle.html): which product types could go in and still leave everything in a single Australia Post box?
export function boxRoom(cart, cat) {
  const lines = cart ? cart.lines : [], one = ls => postingPlans(ls, cart ? cart.rates : SETTINGS).some(p => p.parcels.length === 1);
  return cat.types.filter(t => one([...lines, { id: t.key, typeName: t.name, pack: t.pack ?? t.name, qty: 1, grams: t.weight, dims: t.dims }])).map(t => t.id);
}

// What to pack in which box, for the packing screen
export const packingNote = (cart, service = 'regular') => cart.plans.length ? describe(cheapest(cart.plans, service).parcels, service) : '';

// The first line that can't be filled from stock, as a message for the shopper. Empty if everything's there.
export function shortage(lines, live = {}) {
  const want = {};
  for (const l of lines) want[l.id] = (want[l.id] || 0) + l.qty;
  for (const l of lines) {
    const x = live[l.id] || {};
    if (x.out) return l.name + ' has just sold out. Please take it out of your cart.';
    if (x.left && want[l.id] > x.left) return `We only have ${x.left} of ${l.name} left. Please change how many you’d like.`;
  }
  return '';
}

// The price of each service: [{code, name, price, packing}]. Australia Post charges the same for a box or mailer to
// anywhere in Australia, so the postcode doesn't change the price. Shoppers still give one first,
// and it has to be real.
export function quote(postcode, cart) {
  if (!/^\d{4}$/.test(String(postcode ?? '').trim())) throw new Error('Please enter a 4-digit Australian postcode.');
  if (!realPostcode(postcode)) throw new Error('We can’t find that postcode. Please check it and try again.');
  if (!cart.plans.length) throw new Error('This order is too big to price here. Please contact us for a delivery quote.');
  return [['AUS_PARCEL_REGULAR', 'regular'], ['AUS_PARCEL_EXPRESS', 'express']].map(([code, service]) => {
    const p = cheapest(cart.plans, service), n = p.parcels.length;
    return { code, name: SETTINGS.services[code] + (n > 1 ? ` (${n} parcels)` : ''), price: withFee(p[service], cart.subtotal, cart.rates), packing: describe(p.parcels, service) };
  });
}
