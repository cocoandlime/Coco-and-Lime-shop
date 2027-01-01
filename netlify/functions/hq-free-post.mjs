// Lets signed-in HQ users check a free postage offer. POST -> {rows:[[how many of each product type, goods, cost]], types}
// for lots of different orders at today's prices and deals. goods is what the shopper pays for them; cost is the
// regular postage, packaging and card fee Tara would cover. HQ adds what each product costs to make.
import { json, configured, hqUser } from '../lib/hq.mjs';
import { livePromos } from '../lib/promos.mjs';
import { postingPlans, ratesFrom } from '../lib/pack.mjs';
import { applyDeals } from '../../site/assets/deals.js';

const MANY = 16;   // every mix of a few items, then up to MANY of a single product

export default async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'POST only' });
  if (!configured()) return json(503, { error: 'Not set up' });
  if (!(await hqUser(req).catch(() => null))) return json(401, { error: 'Please sign in again.' });
  try {
    const promos = await livePromos(), rates = ratesFrom(promos.postage), catalogue = promos.cat, types = catalogue.types, MOST = types.length < 6 ? 6 : types.length < 8 ? 5 : types.length < 12 ? 4 : 3;
    // The lowest price each product type is selling for now
    const price = types.map(t => Math.min(...Object.entries(catalogue.products).filter(([, p]) => p.type === t.id).map(([id, p]) => (promos.shop.products[id] || {}).price || p.price)));
    const rows = [], add = n => {
      const lines = types.map((t, i) => ({ type: t.id, typeName: t.name, pack: t.pack, name: t.name, price: price[i], qty: n[i], grams: t.weight, dims: t.dims })).filter(l => l.qty);
      const plans = postingPlans(lines, rates); if (!plans.length) return;
      const goods = lines.reduce((a, l) => a + l.price * l.qty, 0) - applyDeals(lines, promos.deals).saving;
      rows.push([n, Math.round(goods * 100) / 100, Math.round((Math.min(...plans.map(p => p.regular)) + goods * rates.cardPercent / 100 + rates.cardFixed) * 100) / 100]);
    };
    const mixes = (i, left, n) => { if (i === types.length) { if (n.some(Boolean)) add(n); return; } for (let q = 0; q <= left; q++) mixes(i + 1, left - q, [...n, q]); };
    mixes(0, MOST, []);
    types.forEach((t, i) => { for (let q = MOST + 1; q <= MANY; q++) add(types.map((x, j) => j === i ? q : 0)); });
    return json(200, { rows, types: types.map(t => t.id) });
  } catch { return json(502, { error: 'Couldn’t check that just now.' }); }
};
