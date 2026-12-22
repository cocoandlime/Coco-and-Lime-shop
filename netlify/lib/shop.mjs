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
    { name: 'Small',        length: 22,   width: 16,   height: 7,    cost: 2.55, regular: 11.70, express: 15.20 },
    { name: 'Medium',       length: 24,   width: 19,   height: 12,   cost: 2.95, regular: 16.00, express: 20.00 },
    { name: 'Large',        length: 39,   width: 28,   height: 14,   cost: 3.70, regular: 20.25, express: 24.75 }
  ],
  fillLimit: 0.85,
  wrapGapCm: 1.5,           // room left between items for bubble wrap          // items may fill at most this share of a box (room for bubble wrap)
  flatRateMaxGrams: 5000,   // Australia Post boxes get size-based postage up to 5 kg
  ownBoxCost: 3.70,         // what a bigger box of your own costs you (used when that's cheaper than several parcels)
  padCm: 1,                 // used only for orders too big for the boxes above
  packFactor: 1.1,
  services: {               // which Australia Post services to offer
    AUS_PARCEL_REGULAR: 'Australia Post Parcel Post',
    AUS_PARCEL_EXPRESS: 'Australia Post Express Post'
  }
};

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
  return { lines, subtotal, grams, box: parcelSize(lines) };
}

const sorted = d => [...d].sort((x, y) => y - x);
// Does this list of units fit in one box? A simple 3D packer: biggest items first,
// each tried every way up at each free corner, leaving wrapGapCm between items.
function fitsIn(units, box) {
  const g = SETTINGS.wrapGapCm;
  const B = [box.length + g, box.width + g, box.height + g];
  let volume = 0;
  for (const u of units) volume += u.dims[0] * u.dims[1] * u.dims[2];
  if (volume > box.length * box.width * box.height * SETTINGS.fillLimit) return false;
  const placed = [], pts = [[0, 0, 0]];
  const items = [...units].sort((x, y) => (y.dims[0] * y.dims[1] * y.dims[2]) - (x.dims[0] * x.dims[1] * x.dims[2]));
  const overlap = (p, d, q) => p[0] < q.p[0] + q.d[0] && q.p[0] < p[0] + d[0] && p[1] < q.p[1] + q.d[1] && q.p[1] < p[1] + d[1] && p[2] < q.p[2] + q.d[2] && q.p[2] < p[2] + d[2];
  for (const u of items) {
    const [a, b, c] = u.dims.map(x => x + g);
    const turns = [[a, b, c], [a, c, b], [b, a, c], [b, c, a], [c, a, b], [c, b, a]];
    let best = null;
    for (const p of pts) for (const d of turns) {
      if (p[0] + d[0] > B[0] + 1e-9 || p[1] + d[1] > B[1] + 1e-9 || p[2] + d[2] > B[2] + 1e-9) continue;
      if (placed.some(q => overlap(p, d, q))) continue;
      const score = p[2] * 1e6 + p[1] * 1e3 + p[0];
      if (!best || score < best.score) best = { p, d, score };
    }
    if (!best) return false;
    placed.push({ p: best.p, d: best.d });
    const [x, y, z] = best.p, [w, h, t] = best.d;
    pts.push([x + w, y, z], [x, y + h, z], [x, y, z + t]);
  }
  return true;
}
const unitGrams = units => units.reduce((a, u) => a + u.grams, 0) + SETTINGS.packagingGrams;

// Pack the order into as few Australia Post boxes as possible (each up to the
// flat-rate weight), then use the smallest box size for each parcel.
export function parcelSize(lines) {
  const units = [];
  for (const l of lines) for (let i = 0; i < l.qty; i++) units.push({ id: l.id.split('-')[0] + ':' + l.dims.join('x'), dims: l.dims, grams: l.grams });
  units.sort((x, y) => (y.dims[0] * y.dims[1] * y.dims[2]) - (x.dims[0] * x.dims[1] * x.dims[2]) || y.grams - x.grams);
  const biggest = SETTINGS.boxes[SETTINGS.boxes.length - 1];
  const everyUnitFits = units.every(u => fitsIn([u], biggest) && unitGrams([u]) <= SETTINGS.flatRateMaxGrams);
  if (everyUnitFits && units.length <= 200) {
    const parcels = [];
    for (const u of units) {
      const p = parcels.find(p => unitGrams([...p, u]) <= SETTINGS.flatRateMaxGrams && fitsIn([...p, u], biggest));
      if (p) p.push(u); else parcels.push([u]);
    }
    const boxes = parcels.map(p => ({ ...SETTINGS.boxes.find(b => fitsIn(p, b)), items: p.length, grams: unitGrams(p) }));
    const sum = k => Math.round(boxes.reduce((a, b) => a + b[k], 0) * 100) / 100;
    const names = boxes.map(b => b.name);
    return {
      own: boxes.length > 1 ? ownBox(lines) : null,
      name: boxes.length === 1 ? names[0] : boxes.length + ' parcels (' + names.join(', ') + ')',
      parcels: boxes.length, boxes,
      cost: sum('cost'), regular: sum('regular'), express: sum('express')
    };
  }
  return ownBox(lines);
}

// Which product types could the customer add one more of without paying any more postage?
// Only for orders in a single flat-rate box: there the price depends on the box alone,
// so staying in the same box means the same postage to every postcode.
export function roomFor(cart) {
  if (!cart.box.regular || cart.box.parcels !== 1) return [];
  return catalogue.types.filter(t => {
    const box = parcelSize([...cart.lines, { id: t.key, qty: 1, grams: t.weight, dims: t.dims }]);
    return box.regular && box.parcels === 1 && box.name === cart.box.name;
  }).map(t => t.id);
}

// One bigger parcel for the whole order, priced by Australia Post on weight and size.
function ownBox(lines) {
  let volume = 0, longest = 0, maxW = 0, maxH = 0;
  for (const l of lines) {
    const [a, b, c] = sorted(l.dims);
    longest = Math.max(longest, a); maxW = Math.max(maxW, b); maxH = Math.max(maxH, c);
    volume += a * b * c * l.qty;
  }
  const pad = SETTINGS.padCm;
  const inner = volume * SETTINGS.packFactor / longest;
  const w = Math.max(maxW, Math.sqrt(inner)), h = Math.max(maxH, inner / w);
  return { name: 'Own box', parcels: 1, length: Math.ceil(longest + pad * 2), width: Math.ceil(w + pad * 2), height: Math.ceil(h + pad * 2), cost: SETTINGS.ownBoxCost };
}

// Which boxes to grab, for the packing screen
export const boxNames = cart => cart.box.boxes ? cart.box.boxes.map(b => b.name) : [];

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

// Price the parcel: Australia Post boxes up to 5 kg use their flat rate; anything
// bigger gets a live price from Australia Post. Then add the box and bubble wrap.
const money = n => Math.round(n * 100) / 100;
async function pacQuote(toPostcode, grams, box) {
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
    .map(s => ({ code: s.code, name: SETTINGS.services[s.code], price: money(Number(s.price) + SETTINGS.bubbleWrap + (box.cost || 0)) }))
    .sort((a, b) => a.price - b.price);
  if (!options.length) throw new Error('Australia Post could not give a price for that postcode.');
  return options;
}

export async function quote(toPostcode, grams, box) {
  if (!validPostcode(toPostcode)) throw new Error('Please enter a 4-digit Australian postcode.');
  if (!(box && box.regular)) return pacQuote(toPostcode, grams, box);
  const extra = SETTINGS.bubbleWrap * (box.parcels || 1) + (box.cost || 0);
  const many = box.parcels > 1 ? ' (' + box.parcels + ' parcels)' : '';
  const flat = [
    { code: 'AUS_PARCEL_REGULAR', name: SETTINGS.services.AUS_PARCEL_REGULAR + many, price: money(box.regular + extra) },
    { code: 'AUS_PARCEL_EXPRESS', name: SETTINGS.services.AUS_PARCEL_EXPRESS + many, price: money(box.express + extra) }
  ];
  if (!box.own) return flat;
  // Several boxes: check whether one bigger parcel would be cheaper, service by service.
  let own = [];
  try { own = await pacQuote(toPostcode, grams, box.own); } catch { return flat; }
  return flat.map(f => { const o = own.find(x => x.code === f.code); return o && o.price < f.price ? o : f; });
}
