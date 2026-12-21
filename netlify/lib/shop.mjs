// Shared shop logic for the Netlify functions. Prices are always taken from
// the catalogue here, never from the customer's browser.
import catalogue from '../../site/assets/products.json';

export const SETTINGS = {
  bubbleWrap: 1.0,          // added to every Australia Post quote
  packagingGrams: 150,      // box, tape and bubble wrap added to the parcel weight
  maxParcelGrams: 22000,    // Australia Post's limit for one parcel
  // Box sizes (cm) picked by total parcel weight. Change these to the boxes you use.
  boxes: [
    { upTo: 1000, length: 22, width: 16, height: 10 },
    { upTo: 3000, length: 31, width: 22, height: 14 },
    { upTo: 7000, length: 40, width: 30, height: 20 },
    { upTo: 22000, length: 45, width: 35, height: 30 }
  ],
  services: {               // which Australia Post services to offer
    AUS_PARCEL_REGULAR: 'Australia Post Parcel Post',
    AUS_PARCEL_EXPRESS: 'Australia Post Express Post'
  },
  pickupLabel: 'Local pickup (free, by arrangement)'
};

const typeById = Object.fromEntries(catalogue.types.map(t => [t.id, t]));

export function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

// Turn [{id, qty}] from the browser into priced lines, ignoring anything unknown.
export function priceCart(items) {
  if (!Array.isArray(items)) throw new Error('Your cart is empty.');
  const lines = [];
  for (const it of items.slice(0, 60)) {
    const p = catalogue.products[it && it.id];
    const qty = Math.floor(Number(it && it.qty));
    if (!p || !(qty > 0) || qty > 500) continue;
    const t = typeById[p.type];
    lines.push({ id: it.id, name: p.name, price: p.price, qty, grams: t.weight });
  }
  if (!lines.length) throw new Error('Your cart is empty.');
  const subtotal = lines.reduce((a, l) => a + l.price * l.qty, 0);
  const grams = lines.reduce((a, l) => a + l.grams * l.qty, 0) + SETTINGS.packagingGrams;
  return { lines, subtotal, grams };
}

export function validPostcode(pc) {
  return /^\d{4}$/.test(String(pc || '').trim());
}

// Ask Australia Post for live prices, then add the bubble wrap charge.
export async function quote(toPostcode, grams) {
  const from = process.env.FROM_POSTCODE;
  const key = process.env.AUSPOST_API_KEY;
  if (!from || !key) throw new Error('Shipping quotes are not set up yet.');
  if (!validPostcode(toPostcode)) throw new Error('Please enter a 4-digit Australian postcode.');
  if (grams > SETTINGS.maxParcelGrams) throw new Error('This order is too heavy for one parcel. Please contact us for a delivery quote.');
  const box = SETTINGS.boxes.find(b => grams <= b.upTo);
  const q = new URLSearchParams({
    from_postcode: from, to_postcode: String(toPostcode).trim(),
    length: box.length, width: box.width, height: box.height,
    weight: (grams / 1000).toFixed(2)
  });
  const r = await fetch('https://digitalapi.auspost.com.au/postage/parcel/domestic/service.json?' + q, { headers: { 'AUTH-KEY': key } });
  if (!r.ok) throw new Error('Australia Post could not give a price for that postcode.');
  const data = await r.json();
  let list = data && data.services && data.services.service;
  if (!list) throw new Error('Australia Post could not give a price for that postcode.');
  if (!Array.isArray(list)) list = [list];
  const options = list
    .filter(s => SETTINGS.services[s.code] && Number(s.price) > 0)
    .map(s => ({ code: s.code, name: SETTINGS.services[s.code], price: Math.round((Number(s.price) + SETTINGS.bubbleWrap) * 100) / 100 }))
    .sort((a, b) => a.price - b.price);
  if (!options.length) throw new Error('Australia Post could not give a price for that postcode.');
  return options;
}
