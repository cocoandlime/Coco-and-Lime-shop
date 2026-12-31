// Works out which boxes an order goes in. Sizes are in cm.
import { SETTINGS } from './settings.mjs';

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
const ownInside = d => d.map(x => x - SETTINGS.cardboardCm);
const contents = units => { const n = {}; for (const u of units) n[u.name] = (n[u.name] || 0) + 1; return Object.entries(n).map(([k, q]) => q + ' × ' + k).join(', '); };

// The cheapest way to post these units as one parcel at a flat rate, or null
function parcel(units) {
  if (unitGrams(units) > SETTINGS.flatRateMaxGrams) return null;
  const b = SETTINGS.boxes.find(b => fitsIn(units, inside(b)));
  if (b) return { name: b.name + ' box', cost: b.cost, regular: b.regular, express: b.express, units };
  const own = SETTINGS.ownBoxes.find(d => fitsIn(units, ownInside(d)));
  return own ? { name: `own box, about ${own.join(' × ')} cm`, cost: SETTINGS.ownBoxCost, ...SETTINGS.ownBoxPostage, units } : null;
}

// Share the units out, filling each parcel before starting the next. The first `own` parcels may use
// one of your own boxes; the rest stay in Australia Post boxes.
function share(units, own) {
  const large = inside(SETTINGS.boxes[SETTINGS.boxes.length - 1]), parcels = [];
  const ok = (us, i) => unitGrams(us) <= SETTINGS.flatRateMaxGrams && (fitsIn(us, large) || i < own && SETTINGS.ownBoxes.some(d => fitsIn(us, ownInside(d))));
  for (const u of units) {
    let i = parcels.findIndex((p, i) => ok([...p, u], i));
    if (i < 0) { i = parcels.length; if (!ok([u], i)) return null; parcels.push([]); }
    parcels[i].push(u);
  }
  return parcels.map(parcel);
}

const sum = (list, k) => list.reduce((a, x) => a + x[k], 0);
const cents = n => Math.round(n * 100) / 100;
export const describe = parcels => parcels.map(p => p.name[0].toUpperCase() + p.name.slice(1) + ': ' + contents(p.units)).join('; ');

// All the sensible ways to post an order at flat rates: [{parcels, regular, express}], where the prices
// include the boxes and bubble wrap. Empty if something can't go at a flat rate.
export function flatPlans(lines) {
  const units = lines.flatMap(l => Array(l.qty).fill({ name: l.typeName || l.id, dims: l.dims, grams: l.grams }));
  if (units.length > SETTINGS.maxUnits) return [];
  const plans = [], had = new Set();
  for (const order of [(a, b) => volume(b.dims) - volume(a.dims) || b.grams - a.grams, (a, b) => b.grams - a.grams || volume(b.dims) - volume(a.dims)]) {
    const list = [...units].sort(order);
    for (let own = 0, most = 1; own <= most; own++) {
      const parcels = share(list, own);
      if (!parcels) return [];
      most = Math.max(most, parcels.length);
      const key = describe(parcels); if (had.has(key)) continue; had.add(key);
      const extra = sum(parcels, 'cost') + SETTINGS.bubbleWrap * parcels.length;
      plans.push({ parcels, regular: cents(sum(parcels, 'regular') + extra), express: cents(sum(parcels, 'express') + extra) });
    }
  }
  return plans;
}

// The smallest single box the whole order fits in, for parcels over 5 kg. Outside measurements, or null.
export function oneBox(lines) {
  const units = lines.flatMap(l => Array(l.qty).fill(l));
  if (units.length > SETTINGS.maxUnits || unitGrams(units) > SETTINGS.maxParcelGrams) return null;
  const least = units.reduce((a, u) => a + volume(u.dims.map(x => x + SETTINGS.wrapCm)), 0);
  for (let litres = Math.max(20, Math.floor(least / 4000) * 4); litres <= SETTINGS.maxParcelGrams / 250; litres += 4)
    for (const shape of [[1.6, 1.2, 1], [1.4, 1.4, 1], [1.2, 1, 1], [2, 1.5, 1], [2.4, 2, 1], [1, 1, 1]]) {
      const k = Math.cbrt(litres * 1000 / volume(shape)), d = shape.map(x => Math.floor(x * k));
      if (fitsIn(units, ownInside(d))) return { name: `Own box, about ${d.join(' × ')} cm: ${contents(units.map(u => ({ name: u.typeName || u.id })))}`, length: d[0], width: d[1], height: d[2], cost: SETTINGS.ownBoxCost };
    }
  return null;
}
