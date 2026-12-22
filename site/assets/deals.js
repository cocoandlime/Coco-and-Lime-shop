// Deals and banners: the rules shared by the shop pages, HQ and the checkout function.
// A deal is { id, qty, price, types:[product type ids], mix, start, end, on }:
//   mix false: qty of the SAME product, any fragrances   (e.g. any 2 Medium Tins)
//   mix true:  qty of ANY of the ticked products together (e.g. a Medium Tin and a Large Tin)
// Dates are YYYY-MM-DD in Perth time, both inclusive. Blank means no limit.

export const perthToday = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);

export function statusOf(x, day = perthToday()) {
  if (!x.on) return 'off';
  if (x.end && x.end < day) return 'ended';
  if (x.start && x.start > day) return 'soon';
  return 'live';
}

// Only one banner shows in each place: the live one that started most recently.
export function bannerFor(place, banners, day) {
  return banners.filter(b => b.place === place && statusOf(b, day) === 'live')
    .sort((a, b) => (b.start || '').localeCompare(a.start || '') || (b.created || 0) - (a.created || 0))[0] || null;
}

export const dollars = n => '$' + (Number.isInteger(+n) ? +n : (+n).toFixed(2));
export const dealLabel = d => d.qty === 1 ? 'Now ' + dollars(d.price) : d.qty + ' for ' + dollars(d.price);
export function dealText(d, types) {
  const names = d.types.map(id => (types.find(t => t.id === id) || {}).name).filter(Boolean);
  if (d.qty === 1) return 'On sale for ' + dollars(d.price) + '.';
  if (d.mix && names.length > 1) return 'Any ' + d.qty + ' for ' + dollars(d.price) + '. Mix and match: ' + names.join(', ') + ', in any fragrance.';
  return 'Any ' + d.qty + ' for ' + dollars(d.price) + '. Mix the fragrances however you like.';
}

// What one product costs right now. s is what HQ saved for its product type (may be missing):
// { price, sale, start, end, scents:[fragrances on sale, empty = all] }. was is set only while it's on sale.
export function priceNow(s, scent, base, day) {
  const normal = s && +s.price > 0 ? +s.price : base, sale = s ? +s.sale || 0 : 0;
  const on = sale > 0 && sale < normal && statusOf({ on: true, start: s.start, end: s.end }, day) === 'live' && (!(s.scents || []).length || s.scents.includes(scent));
  return on ? { price: sale, was: normal } : { price: normal, was: null };
}

// Work out the biggest saving for a cart. If something is on sale and in a deal, the shopper simply pays
// whichever comes out cheaper: a deal is a set price for the group, so the two never stack. lines: [{ type, name, price, qty }], where name is
// the product type's name. Each item counts towards one deal only. Works in cents.
export function applyDeals(lines, deals) {
  const stock = new Map();
  for (const l of lines) {   // the same product can have two prices when only some fragrances are on sale
    const cents = Math.round(l.price * 100), key = l.type + '@' + cents;
    const s = stock.get(key) || { type: l.type, name: l.name, cents, qty: 0 };
    s.qty += l.qty; stock.set(key, s);
  }
  const kinds = [...stock.values()].sort((a, b) => b.cents - a.cents);
  const at = t => kinds.map((k, i) => k.type === t ? i : -1).filter(i => i >= 0);   // dearest first
  // Each offer draws from a pool of product types. A "same product" deal is one offer per product.
  const offers = [];
  for (const d of deals) {
    const have = [...new Set(d.types)].map(at).filter(p => p.length);
    const pools = d.mix && have.length ? [have.flat().sort((a, b) => a - b)] : have;
    for (const pool of pools) offers.push({ d, pool, cents: Math.round(d.price * 100) });
  }
  // Offers that share a product compete with each other; the rest are worked out separately.
  const groups = [];
  for (const o of offers) {
    const touching = groups.filter(g => g.some(x => x.pool.some(i => o.pool.includes(i))));
    const merged = [o, ...touching.flat()];
    for (const g of touching) groups.splice(groups.indexOf(g), 1);
    groups.push(merged);
  }
  const used = [];
  let saving = 0;
  for (const g of groups) {
    const best = bestOf(g, kinds.map(k => k.qty), kinds);
    saving += best.save;
    used.push(...best.picks);
  }
  const applied = used.map(({ o, times, save }) => ({
    id: o.d.id,
    label: (o.d.mix && o.d.types.length > 1 ? 'Mix and match' : kinds[o.pool[0]].name) + ' ' + dealLabel(o.d).replace(/^Now/, 'sale') + (times > 1 ? ' × ' + times : ''),
    saving: save / 100
  }));
  return { saving: saving / 100, applied };
}

// Use an offer once, taking the dearest items in its pool. Returns the saving, or 0 if it can't be used.
function take(o, left, kinds) {
  let need = o.d.qty, normal = 0;
  const after = left.slice();
  for (const i of o.pool) {
    const n = Math.min(need, after[i]);
    after[i] -= n; need -= n; normal += n * kinds[i].cents;
    if (!need) break;
  }
  const save = normal - o.cents;
  return need || save <= 0 ? null : { after, save };
}
function bestOf(offers, start, kinds) {
  const memo = new Map();
  let steps = 0;
  const go = (i, left) => {
    if (i === offers.length) return { save: 0, picks: null };
    const key = i + ':' + left.join();
    if (memo.has(key)) return memo.get(key);
    // Try every number of times this offer could be used. For enormous carts, just use it as often as possible.
    const o = offers[i], tries = [{ left, save: 0, times: 0 }];
    for (let t = take(o, left, kinds), sum = 0, n = 1; t; t = take(o, t.after, kinds), n++) { sum += t.save; tries.push({ left: t.after, save: sum, times: n }); }
    let best = null;
    for (const t of ++steps > 20000 ? tries.slice(-1) : tries) {
      const rest = go(i + 1, t.left), save = t.save + rest.save;
      if (!best || save > best.save) best = { save, picks: { o, times: t.times, save: t.save, next: rest.picks } };
    }
    memo.set(key, best);
    return best;
  };
  // Biggest saving per item first, so the shortcut above still gives a good answer
  offers.sort((a, b) => perItem(b, kinds) - perItem(a, kinds));
  const best = go(0, start), picks = [];
  for (let p = best.picks; p; p = p.next) if (p.times) picks.push(p);
  return { save: best.save, picks };
}
const perItem = (o, kinds) => kinds[o.pool[0]].cents - o.cents / o.d.qty;
