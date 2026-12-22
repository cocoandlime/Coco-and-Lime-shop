// Shared shop logic for the Netlify functions. Prices are always taken from
// the catalogue here, never from the customer's browser.
import catalogue from '../../site/assets/products.json';

export const SETTINGS = {
  bubbleWrap: 1.0,          // added to every Australia Post quote
  packagingGrams: 150,      // box, tape and bubble wrap added to the parcel weight
  maxParcelGrams: 22000,    // Australia Post's limit for one parcel
  // Australia Post boxes, smallest first. The shop picks the smallest box the whole
  // order fits in. Sizes are inside measurements in cm; cost is what you pay per box.
  // regular/express are Australia Post's flat-rate postage for that size (up to 5 kg).
  // Australia Post usually changes these prices each July: update them here.
  boxes: [
    { name: 'Small (BX1)',  length: 22,   width: 16,   height: 7.7,  cost: 1.80, regular: 11.70, express: 15.20 },
    { name: 'Medium (BX2)', length: 31,   width: 22.5, height: 10.2, cost: 2.40, regular: 16.00, express: 20.00 },
    { name: 'Large (BX5)',  length: 40.5, width: 30,   height: 26,   cost: 4.30, regular: 20.25, express: 24.75 }
  ],
  fillLimit: 0.85,          // items may fill at most this share of a box (room for bubble wrap)
  flatRateMaxGrams: 5000,   // Australia Post boxes get size-based postage up to 5 kg
  padCm: 1,                 // used only for orders too big for the boxes above
  packFactor: 1.1,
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
    lines.push({ id: it.id, name: p.name, price: p.price, qty, grams: t.weight, dims: t.dims || [15, 15, 15] });
  }
  if (!lines.length) throw new Error('Your cart is empty.');
  const subtotal = lines.reduce((a, l) => a + l.price * l.qty, 0);
  const grams = lines.reduce((a, l) => a + l.grams * l.qty, 0) + SETTINGS.packagingGrams;
  return { lines, subtotal, grams, box: parcelSize(lines, grams) };
}

const sorted = d => [...d].sort((x, y) => y - x);
// How many of one item fit in a box in neat rows, trying every way up.
function capacity([a, b, c], box) {
  const turns = [[a, b, c], [a, c, b], [b, a, c], [b, c, a], [c, a, b], [c, b, a]];
  return Math.max(...turns.map(([x, y, z]) => Math.floor(box.length / x) * Math.floor(box.width / y) * Math.floor(box.height / z)));
}

// Smallest Australia Post box the whole order fits in, packed in neat rows,
// filling no more than fillLimit of the box.
export function parcelSize(lines, grams) {
  let volume = 0, longest = 0, maxW = 0, maxH = 0;
  for (const l of lines) {
    const [a, b, c] = sorted(l.dims);
    longest = Math.max(longest, a); maxW = Math.max(maxW, b); maxH = Math.max(maxH, c);
    volume += a * b * c * l.qty;
  }
  if (grams <= SETTINGS.flatRateMaxGrams) {
    for (const box of SETTINGS.boxes) {
      // Share of the box each product line takes, packed in neat rows (any way up).
      let used = 0;
      for (const l of lines) {
        const cap = capacity(l.dims, box);
        if (!cap) { used = 2; break; }
        used += l.qty / cap;
      }
      if (used <= 1 && volume <= box.length * box.width * box.height * SETTINGS.fillLimit) return { ...box };
    }
  }
  // Too big or heavy for the boxes: estimate a parcel size and let Australia Post price it by weight.
  const pad = SETTINGS.padCm;
  const inner = volume * SETTINGS.packFactor / longest;
  const w = Math.max(maxW, Math.sqrt(inner)), h = Math.max(maxH, inner / w);
  return { name: 'Own box', length: Math.ceil(longest + pad * 2), width: Math.ceil(w + pad * 2), height: Math.ceil(h + pad * 2), cost: 0 };
}

export function validPostcode(pc) {
  return /^\d{4}$/.test(String(pc || '').trim());
}

// Price the parcel: Australia Post boxes up to 5 kg use their flat rate; anything
// bigger gets a live price from Australia Post. Then add the box and bubble wrap.
const money = n => Math.round(n * 100) / 100;
export async function quote(toPostcode, grams, box) {
  if (!validPostcode(toPostcode)) throw new Error('Please enter a 4-digit Australian postcode.');
  if (box && box.regular) {
    const extra = SETTINGS.bubbleWrap + (box.cost || 0);
    return [
      { code: 'AUS_PARCEL_REGULAR', name: SETTINGS.services.AUS_PARCEL_REGULAR, price: money(box.regular + extra) },
      { code: 'AUS_PARCEL_EXPRESS', name: SETTINGS.services.AUS_PARCEL_EXPRESS, price: money(box.express + extra) }
    ];
  }
  const from = process.env.FROM_POSTCODE;
  const key = process.env.AUSPOST_API_KEY;
  if (!from || !key) throw new Error('Shipping quotes are not set up yet.');
  if (grams > SETTINGS.maxParcelGrams) throw new Error('This order is too heavy for one parcel. Please contact us for a delivery quote.');
  if (!box || box.length > 105) throw new Error('This order is too big for one parcel. Please contact us for a delivery quote.');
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
    .map(s => ({ code: s.code, name: SETTINGS.services[s.code], price: Math.round((Number(s.price) + SETTINGS.bubbleWrap + (box.cost || 0)) * 100) / 100 }))
    .sort((a, b) => a.price - b.price);
  if (!options.length) throw new Error('Australia Post could not give a price for that postcode.');
  return options;
}
