// Works out which boxes an order goes in. Sizes are in cm.
import { SETTINGS } from './settings.mjs';
import { isOn } from '../../site/assets/deals.js';

// The starting prices with HQ's own on top (config document "postage"). Anything missing or odd is ignored.
export function ratesFrom(conf) {
  const c = conf || {}, ok = (v, max, was) => typeof v === 'number' && v >= 0 && v <= max ? v : was;
  const m = c.mailer || {}, M = SETTINGS.mailer;
  return { ...SETTINGS, bubbleWrap: ok(c.bubbleWrap, 20, SETTINGS.bubbleWrap), cardPercent: ok(c.cardPercent, 10, SETTINGS.cardPercent), cardFixed: ok(c.cardFixed, 5, SETTINGS.cardFixed),
    mailer: { ...M, on: isOn(m, M.on), regular: ok(m.regular, 200, M.regular) || M.regular, express: ok(m.express, 200, M.express) || M.express, use: Object.fromEntries(Object.entries(M.use).map(([k, on]) => [k, typeof (m.use || {})[k] === 'boolean' ? m.use[k] : on])) },
    boxes: SETTINGS.boxes.map(b => { const x = (c.boxes || {})[b.name] || {}; return { ...b, cost: ok(x.cost, 50, b.cost), regular: ok(x.regular, 200, b.regular) || b.regular, express: ok(x.express, 200, b.express) || b.express }; }) };
}
// What to charge so that, once Stripe has taken its fee on the whole payment, the posting cost is left.
// Rounded up to the next 5 cents.
export const withFee = (cost, goods, r) => Math.ceil(Math.round((cost + r.cardFixed + goods * r.cardPercent / 100) / (1 - r.cardPercent / 100) * 1000) / 50) / 20;

const volume = d => d[0] * d[1] * d[2];
const unitGrams = units => units.reduce((a, u) => a + u.grams, 0) + SETTINGS.packagingGrams;

// Does this list of units fit in one box? A simple 3D packer: biggest items first, each wrapped in
// bubble wrap and tried every way up at each free corner. box is [length, width, height] inside.
const seen = new Map();
function fitsIn(units, box) {
  const key = box.join('x') + '|' + units.map(u => u.dims.join('x')).sort().join();
  if (!seen.has(key)) { if (seen.size > 20000) seen.clear(); seen.set(key, pack(units, box)); }
  return seen.get(key);
}
function pack(units, B) {
  const items = units.map(u => u.dims.map(x => x + SETTINGS.wrapCm)).sort((x, y) => volume(y) - volume(x));
  if (items.reduce((a, d) => a + volume(d), 0) > volume(B)) return false;
  const placed = [], pts = [[0, 0, 0]];
  const overlap = (p, d, q) => p[0] < q.p[0] + q.d[0] && q.p[0] < p[0] + d[0] && p[1] < q.p[1] + q.d[1] && q.p[1] < p[1] + d[1] && p[2] < q.p[2] + q.d[2] && q.p[2] < p[2] + d[2];
  for (const [a, b, c] of items) {
    const turns = [[a, b, c], [a, c, b], [b, a, c], [b, c, a], [c, a, b], [c, b, a]];
    let best = null;
    for (const p of pts) for (const d of turns) {
      if (p[0] + d[0] > B[0] + 1e-9 || p[1] + d[1] > B[1] + 1e-9 || p[2] + d[2] > B[2] + 1e-9) continue;
      const score = p[2] * 1e6 + p[1] * 1e3 + p[0];
      if (best && score >= best.score || placed.some(q => overlap(p, d, q))) continue;
      best = { p, d, score };
    }
    if (!best) return false;
    placed.push(best);
    const [x, y, z] = best.p, [w, h, t] = best.d;
    pts.push([x + w, y, z], [x, y + h, z], [x, y, z + t]);
  }
  return true;
}

const inside = b => [b.length, b.width, b.height];
const wrapped = units => units.reduce((a, u) => a + volume(u.dims.map(x => x + SETTINGS.wrapCm)), 0);
const fits = (units, box) => unitGrams(units) <= SETTINGS.flatRateMaxGrams && !(wrapped(units) > box.fullest) && fitsIn(units, inside(box));
const contents = units => { const n = {}; for (const u of units) n[u.name] = (n[u.name] || 0) + 1; return Object.entries(n).map(([k, q]) => q + ' × ' + k).join(', '); };

// Share the units out, filling each parcel before starting the next. The first `big` parcels can be as
// large as the `biggest` box, the rest only as large as `next`, a size down. Null if something doesn't fit.
function share(units, big, next, biggest, boxes) {
  const parcels = [];
  for (const u of units) {
    let i = parcels.findIndex((p, i) => fits([...p, u], i < big ? biggest : next));
    if (i < 0) { i = parcels.length; if (!fits([u], i < big ? biggest : next)) return null; parcels.push([]); }
    parcels[i].push(u);
  }
  return parcels.map(units => ({ ...boxes.find(b => fits(units, b)), units }));   // then the smallest box for each
}

const sum = (list, k) => list.reduce((a, x) => a + x[k], 0);
const cents = n => Math.round(n * 100) / 100;
export const describe = (parcels, service) => parcels.map(p => (p.use ? service === 'express' ? p.expressName : p.name : p.name + (service === 'express' ? ' Express Post box' : ' box')) + ': ' + contents(p.units)).join('; ');

// The sensible ways to post an order: [{parcels, regular, express}], where the prices include the boxes
// and bubble wrap. Empty if something is too big, or there are too many items.
// rates: see ratesFrom. Leave it out for the starting prices.
export function postingPlans(lines, rates = SETTINGS) {
  const units = lines.flatMap(l => Array(l.qty).fill({ name: l.typeName || l.id, key: l.pack ?? l.typeName ?? l.id, dims: l.dims, grams: l.grams }));
  if (units.length > SETTINGS.maxUnits) return [];
  const plans = [], had = new Set();
  const add = parcels => {
    const key = describe(parcels); if (had.has(key)) return; had.add(key);
    const wrap = rates.bubbleWrap * parcels.length;   // the Express prices already include the box
    plans.push({ parcels, regular: cents(sum(parcels, 'regular') + sum(parcels, 'cost') + wrap), express: cents(sum(parcels, 'express') + wrap) });
  };
  // An order that is exactly what a padded mailer holds always goes in one, while they're switched on
  const exactly = items => { const left = { ...items }; return units.length === sum(Object.values(items).map(q => ({ q })), 'q') && units.every(u => left[u.key]-- > 0); };
  if (rates.mailer.on && Object.entries(rates.mailer.holds).some(([k, items]) => rates.mailer.use[k] && exactly(items))) { add([{ ...rates.mailer, units }]); return plans; }
  for (const h of SETTINGS.packedByHand) {
    const left = { ...h.items };
    if (units.length && units.every(u => left[u.key]-- > 0)) add([{ ...rates.boxes.find(b => b.name === h.box), units }]);
  }
  for (const order of [(a, b) => volume(b.dims) - volume(a.dims) || b.grams - a.grams, (a, b) => b.grams - a.grams || volume(b.dims) - volume(a.dims)]) {
    const list = [...units].sort(order);
    // Try each pair of neighbouring sizes, so adding a bigger box can only ever make an order cheaper.
    for (let s = 1; s < rates.boxes.length; s++) for (let big = 0, most = null; most === null || big <= most; big++) {
      const pair = rates.boxes.slice(s - 1, s + 1);
      if (most === null) most = (share(list, Infinity, ...pair, rates.boxes) || []).length;
      const parcels = share(list, big, ...pair, rates.boxes); if (parcels) add(parcels);
    }
  }
  return plans;
}
