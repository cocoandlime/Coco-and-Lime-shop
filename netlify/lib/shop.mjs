// Shared shop logic for the Netlify functions. Prices are always taken from
// the catalogue here, never from the customer's browser.
import catalogue from '../../site/assets/products.json';
import { SETTINGS } from './settings.mjs';
import { flatPlans, oneBox, describe } from './pack.mjs';


const typeById = Object.fromEntries(catalogue.types.map(t => [t.id, t]));

export function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

// Turn [{id, qty}] from the browser into priced lines, ignoring anything unknown.
// live is what HQ has changed (see shopFrom in promos.mjs). Leave it out when prices don't matter, such as postage.
export function priceCart(items, live = {}) {
  if (!Array.isArray(items)) throw new Error('Your cart is empty.');
  const lines = [];
  for (const it of items.slice(0, 60)) {
    const p = catalogue.products[it && it.id];
    const qty = Math.floor(Number(it && it.qty));
    if (!p || !(qty > 0) || qty > 500) continue;
    const t = typeById[p.type];
    lines.push({ id: it.id, type: t.id, typeName: t.name, name: p.name, price: (live[it.id] || {}).price || p.price, qty, grams: t.weight, dims: t.dims || [15, 15, 15] });
  }
  if (!lines.length) throw new Error('Your cart is empty.');
  const subtotal = lines.reduce((a, l) => a + l.price * l.qty, 0);
  const grams = lines.reduce((a, l) => a + l.grams * l.qty, 0) + SETTINGS.packagingGrams;
  return { lines, subtotal, grams, plans: flatPlans(lines) };
}

const cheapest = (plans, service) => plans.reduce((a, b) => a && a[service] <= b[service] ? a : b, null);

// Which product types could the customer add one more of without paying any more postage?
// Only for orders in a single parcel, where the price is the same to every postcode.
export function roomFor(cart) {
  const now = cheapest(cart.plans, 'regular');
  if (!now || now.parcels.length !== 1) return [];
  return catalogue.types.filter(t => {
    const more = cheapest(flatPlans([...cart.lines, { id: t.key, typeName: t.name, qty: 1, grams: t.weight, dims: t.dims }]), 'regular');
    return more && more.parcels.length === 1 && more.regular === now.regular && more.express === now.express;
  }).map(t => t.id);
}

// What to pack in which box, for the packing screen
export const packingNote = cart => { const p = cheapest(cart.plans, 'regular'); return p ? describe(p.parcels) : (oneBox(cart.lines) || { name: '' }).name; };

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

export function validPostcode(pc) {
  return /^\d{4}$/.test(String(pc || '').trim());
}

const money = n => Math.round(n * 100) / 100;
// A live price from Australia Post for one parcel of your own, including its box and bubble wrap
async function pacQuote(toPostcode, grams, box) {
  const from = process.env.FROM_POSTCODE;
  const key = process.env.AUSPOST_API_KEY;
  if (!from || !key) throw new Error('Shipping quotes are not set up yet.');
  const q = new URLSearchParams({
    from_postcode: from, to_postcode: String(toPostcode).trim(),
    length: box.length, width: box.width, height: box.height,
    weight: (grams / 1000).toFixed(2)
  });
  const failed = 'Australia Post could not give a price for that postcode.';
  const r = await fetch('https://digitalapi.auspost.com.au/postage/parcel/domestic/service.json?' + q, { headers: { 'AUTH-KEY': key }, signal: AbortSignal.timeout(6000) });
  if (!r.ok) throw new Error(failed);
  const data = await r.json();
  let list = data && data.services && data.services.service;
  if (!list) throw new Error(failed);
  if (!Array.isArray(list)) list = [list];
  const options = list
    .filter(s => SETTINGS.services[s.code] && Number(s.price) > 0)
    .map(s => ({ code: s.code, name: SETTINGS.services[s.code], price: money(Number(s.price) + SETTINGS.bubbleWrap + box.cost), packing: box.name }));
  if (!options.length) throw new Error(failed);
  return options;
}

// The price of each service: [{code, name, price, packing}]. One parcel goes at a flat rate. When an order
// needs several, compare them with one bigger parcel at a live price, and charge whichever is cheaper.
export async function quote(toPostcode, cart) {
  if (!validPostcode(toPostcode)) throw new Error('Please enter a 4-digit Australian postcode.');
  const flat = [['AUS_PARCEL_REGULAR', 'regular'], ['AUS_PARCEL_EXPRESS', 'express']].map(([code, service]) => {
    const p = cheapest(cart.plans, service);
    return p && { code, name: SETTINGS.services[code] + (p.parcels.length > 1 ? ' (' + p.parcels.length + ' parcels)' : ''), price: p[service], packing: describe(p.parcels), many: p.parcels.length > 1 };
  }).filter(Boolean);
  let best = flat;
  if (!flat.length || flat.some(f => f.many)) {
    const box = oneBox(cart.lines);
    let own = [];
    if (box) { try { own = await pacQuote(toPostcode, cart.grams, box); } catch (e) { if (!flat.length) throw e; } }
    if (!flat.length && !own.length) throw new Error('This order is too big for our usual parcels. Please contact us for a delivery quote.');
    best = flat.length ? flat.map(f => { const o = own.find(x => x.code === f.code); return o && o.price < f.price ? o : f; }) : own;
  }
  return best.map(({ code, name, price, packing }) => ({ code, name, price, packing })).sort((a, b) => a.price - b.price);
}
