// POST {items:[{id, qty}], delivery:'pickup'|'ship', postcode, service, saving}
// saving is the deal discount the customer was shown. If it no longer matches, they're asked to check again.
// Re-prices everything here, then opens a Stripe Checkout page and returns its url.
import { json, priceCart, quote, SETTINGS } from '../lib/shop.mjs';
import { livePromos } from '../lib/promos.mjs';
import { cleanEmail } from '../lib/db.mjs';
import { cartId } from '../lib/reminders.mjs';
import { applyDeals } from '../../site/assets/deals.js';

const cents = n => String(Math.round(n * 100));

// A Stripe coupon for this amount off. The same coupon is reused for every order with the same saving.
async function couponFor(amount, secret) {
  const id = 'website-deal-' + cents(amount);
  const r = await fetch('https://api.stripe.com/v1/coupons', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + secret, 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ id, amount_off: cents(amount), currency: 'aud', duration: 'once', name: 'Deal savings' })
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
    const cart = priceCart(body.items);
    const site = (process.env.URL || new URL(req.url).origin).replace(/\/$/, '');
    const f = new URLSearchParams();
    f.set('mode', 'payment');
    f.set('currency', 'aud');
    f.set('success_url', site + '/thanks.html?session_id={CHECKOUT_SESSION_ID}');
    f.set('cancel_url', site + '/cart.html');
    f.set('phone_number_collection[enabled]', 'true');
    f.set('metadata[source]', 'website');
    if (cleanEmail(body.email)) f.set('metadata[cart]', cartId(cleanEmail(body.email)));   // so a finished order cancels its reminder
    cart.lines.forEach((l, i) => {
      f.set(`line_items[${i}][quantity]`, String(l.qty));
      f.set(`line_items[${i}][price_data][currency]`, 'aud');
      f.set(`line_items[${i}][price_data][unit_amount]`, cents(l.price));
      f.set(`line_items[${i}][price_data][product_data][name]`, l.name);
      f.set(`line_items[${i}][price_data][product_data][metadata][hq_id]`, l.id);
    });
    const shown = Math.round((Number(body.saving) || 0) * 100);
    let promos = { deals: [] };
    try { promos = await livePromos(); } catch { if (shown) throw new Error('We couldn’t confirm your deal just now. Please try again in a minute.'); }
    const deal = applyDeals(cart.lines.map(l => ({ ...l, name: l.typeName })), promos.deals);
    if (Math.round(deal.saving * 100) !== shown) return json({ error: 'Our deals have just changed. Please check your new total, then press Checkout again.', changed: true }, 409);
    if (deal.saving > 0) {
      f.set('discounts[0][coupon]', await couponFor(deal.saving, secret));
      f.set('metadata[deals]', deal.applied.map(a => a.label).join('; ').slice(0, 490));
    }
    let ship;
    if (body.delivery === 'pickup') {
      ship = { name: SETTINGS.pickupLabel, price: 0 };
      f.set('metadata[delivery]', 'pickup');
    } else {
      const options = await quote(body.postcode, cart.grams, cart.box);
      ship = options.find(o => o.code === body.service) || options[0];
      f.set('shipping_address_collection[allowed_countries][0]', 'AU');
      f.set('metadata[delivery]', 'ship');
      f.set('metadata[postcode]', String(body.postcode).trim());
      f.set('metadata[service]', ship.code);
    }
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
    if (!r.ok) return json({ error: (s.error && s.error.message) || 'Checkout could not start.' }, 502);
    return json({ url: s.url });
  } catch (e) {
    return json({ error: e.message || 'Something went wrong.' }, 400);
  }
};
