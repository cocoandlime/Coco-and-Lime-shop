// POST {items:[{id, qty}], delivery:'pickup'|'ship', postcode, service, shipping, subtotal, saving, code, friendEmail, isGift, gift}
// subtotal, saving and shipping are what the customer was shown. If any no longer matches, they're asked to check again.
// Re-prices everything here, then opens a Stripe Checkout page and returns its url.
import { json, priceCart, quote, shortage } from '../lib/shop.mjs';
import { livePromos, findCode } from '../lib/promos.mjs';
import { ratesFrom } from '../lib/pack.mjs';
import { cleanEmail } from '../lib/db.mjs';
import { findPersonal, friendOk } from '../lib/rewards.mjs';
import { cartId } from '../lib/reminders.mjs';
import { packItems, timesUsed } from '../lib/stock.mjs';
import { applyAll, freePost } from '../../site/assets/deals.js';

const cents = n => String(Math.round(n * 100));

// A Stripe coupon for this amount off. The same coupon is reused for every order with the same saving.
async function couponFor(amount, code, secret) {
  const id = (code ? 'website-code-' + code + '-' : 'website-deal-') + cents(amount);
  const r = await fetch('https://api.stripe.com/v1/coupons', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + secret, 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ id, amount_off: cents(amount), currency: 'aud', duration: 'once', name: code ? 'Code ' + code : 'Deal savings' })
  });
  if (r.ok) return id;
  const s = await r.json().catch(() => ({}));
  if (s.error && s.error.code === 'resource_already_exists') return id;
  throw new Error('The deal couldn’t be added just now. Please try again in a minute.');
}

export default async (req) => {
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405);
  const secret = process.env.STRIPE_SECRET_KEY;
  if (!secret) return json({ error: 'Checkout is not switched on yet.' }, 503);
  try {
    const body = await req.json();
    const shown = Math.round((Number(body.saving) || 0) * 100);
    let promos = { deals: [], codes: [], shop: { products: {} } };
    try { promos = await livePromos(); } catch { if (shown || body.code) throw new Error('We couldn’t confirm your discount just now. Please try again in a minute.'); }
    const live = promos.shop.products, cart = priceCart(body.items, live, ratesFrom(promos.postage), promos.cat), short = shortage(cart.lines, live);
    const pickup = body.delivery === 'pickup';
    if (pickup && !promos.pickup) return json({ error: 'Local pickup isn’t available right now. Please enter your postcode for a shipping price.', changed: true }, 409);
    if (short) return json({ error: short, changed: true }, 409);
    if (body.subtotal !== undefined && cents(cart.subtotal) !== cents(Number(body.subtotal) || 0)) return json({ error: 'Our prices have just changed. Please check your new total, then press Checkout again.', changed: true }, 409);
    const site = (process.env.URL || new URL(req.url).origin).replace(/\/$/, '');
    const f = new URLSearchParams();
    f.set('mode', 'payment');
    f.set('currency', 'aud');
    f.set('success_url', site + '/thanks.html?session_id={CHECKOUT_SESSION_ID}');
    f.set('cancel_url', site + '/cart.html');
    f.set('phone_number_collection[enabled]', 'true');
    f.set('metadata[source]', 'website');
    for (const [k, v] of Object.entries(packItems(cart.lines))) f.set(`metadata[${k}]`, v);   // so stock is right before HQ imports the order
    if (cleanEmail(body.email)) f.set('metadata[cart]', cartId(cleanEmail(body.email)));   // so a finished order cancels its reminder
    cart.lines.forEach((l, i) => {
      f.set(`line_items[${i}][quantity]`, String(l.qty));
      f.set(`line_items[${i}][price_data][currency]`, 'aud');
      f.set(`line_items[${i}][price_data][unit_amount]`, cents(l.price));
      f.set(`line_items[${i}][price_data][product_data][name]`, l.name);
      f.set(`line_items[${i}][price_data][product_data][metadata][hq_id]`, l.id);
    });
    const code = findCode(promos, body.code) || body.code && promos.coupons && await findPersonal(body.code, promos.settings) || null;
    if (body.code && !code) return json({ error: 'That coupon code has stopped working, so we’ve taken it off. Please check your new total, then press Checkout again.', changed: true, noCode: true }, 409);
    if (code && code.limit && await timesUsed(code.code).catch(() => { throw new Error('We couldn’t check your coupon code just now. Please try again in a minute.'); }) >= code.limit) return json({ error: 'That coupon code has already been used, so we’ve taken it off. Please check your new total, then press Checkout again.', changed: true, noCode: true }, 409);
    const deal = applyAll(cart.lines.map(l => ({ ...l, name: l.typeName })), promos.deals, code);
    if (Math.round(deal.saving * 100) !== shown) return json({ error: 'Our discounts have just changed. Please check your new total, then press Checkout again.', changed: true }, 409);
    const offers = [];   // what came off, for HQ's order notes
    if (deal.saving > 0) {
      f.set('discounts[0][coupon]', await couponFor(deal.saving, deal.code, secret));
      offers.push(...deal.applied.filter(a => a.label !== 'Code ' + deal.code && a.label !== 'Reward ' + deal.code).map(a => a.label));
      if (deal.code) f.set('metadata[coupon]', deal.code);
      if (deal.code && code.friend) {   // a friend's code is for a first order, so the email is checked here and fixed at Stripe
        const email = cleanEmail(body.friendEmail);
        if (!email) return json({ error: 'Please enter your email, so we can check your friend’s code.' }, 400);
        if (!await friendOk(email, code.friend)) return json({ error: 'A friend’s code only works on a first order, so we’ve taken it off. Please check your new total, then press Checkout again.', changed: true, noCode: true }, 409);
        f.set('customer_email', email);
        f.set('metadata[friend]', code.friend);
      }
    }
    const gift = String(body.gift || '').replace(/\s+/g, ' ').trim().slice(0, 250);
    if (body.isGift) f.set('metadata[isgift]', 'yes');
    if (gift && promos.gift) f.set('metadata[gift]', gift);   // shown on HQ's packing screen
    let ship = { name: 'Local pickup (free, by arrangement)', price: 0 };
    f.set('metadata[delivery]', pickup ? 'pickup' : 'ship');
    if (!pickup) {
      const options = quote(body.postcode, cart);
      ship = options.find(o => o.code === body.service) || options[0];
      if (ship.code === 'AUS_PARCEL_REGULAR' && freePost(promos.freePost, cart.subtotal - deal.saving)) {
        offers.push('Free postage');
        f.set('metadata[freepost]', ship.price.toFixed(2));   // what the shopper would have paid, so HQ can take it off the profit
        ship = { ...ship, price: 0 };
      }
      if (body.shipping !== undefined && cents(ship.price) !== cents(Number(body.shipping) || 0)) return json({ error: 'The postage price has just changed. Please check your new total, then press Checkout again.', changed: true, requote: true }, 409);
      f.set('shipping_address_collection[allowed_countries][0]', 'AU');
      f.set('metadata[postcode]', String(body.postcode).trim());
      f.set('metadata[service]', ship.code);
      f.set('metadata[packing]', ship.packing.slice(0, 490));   // shown on HQ's packing screen
    }
    if (offers.length) f.set('metadata[deals]', offers.join('; ').slice(0, 490));
    f.set('shipping_options[0][shipping_rate_data][type]', 'fixed_amount');
    f.set('shipping_options[0][shipping_rate_data][display_name]', ship.name);
    f.set('shipping_options[0][shipping_rate_data][fixed_amount][amount]', cents(ship.price));
    f.set('shipping_options[0][shipping_rate_data][fixed_amount][currency]', 'aud');
    const r = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + secret, 'content-type': 'application/x-www-form-urlencoded' },
      body: f
    });
    const s = await r.json();
    if (!r.ok) { console.error('Checkout:', r.status, (s.error && (s.error.code || s.error.type)) || ''); return json({ error: 'Checkout couldn’t start just now. Please try again in a minute.' }, 502); }
    return json({ url: s.url });
  } catch (e) {
    return json({ error: e.message || 'Something went wrong.' }, 400);
  }
};
