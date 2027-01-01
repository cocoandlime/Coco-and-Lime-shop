// Deals and banners: the rules shared by the shop pages, HQ and the checkout function.
// A deal is { id, qty, price, types:[product type ids], mix, start, end, on }:
//   mix false: qty of the SAME product, any fragrances   (e.g. any 2 Medium Tins)
//   mix true:  qty of ANY of the ticked products together (e.g. a Medium Tin and a Large Tin)
// A set bundle is a deal with a name and set:{product type id: how many}, such as 1 Rose Gold and 1 Reed Diffuser. A key can be
// several ids joined with |, for any mix of those products: {'rose-gold|black-monaco': 2}. types is then the products in it, and the price only counts when everything in the set is in the cart.
// start and end are Perth time: YYYY-MM-DD, or YYYY-MM-DDTHH:MM for an exact time. An end with no time lasts all of that day. Blank means no limit.

export const perthToday = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);

export const perthNow = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 16);
export const startsAt = v => v && (v.length > 10 ? v : v + 'T00:00'), endsAt = v => v && (v.length > 10 ? v : v + 'T24:00');
const WHEN = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/;
export const cleanWhen = v => typeof v === 'string' && WHEN.test(v) ? v : '';

export function statusOf(x, now = perthNow()) {
  if (!x.on) return 'off';
  now = startsAt(now);
  if (x.end && endsAt(x.end) <= now) return 'ended';
  if (x.start && startsAt(x.start) > now) return 'soon';
  return 'live';
}
// Whether a switch in HQ is on right now. x is what HQ saved, { on, start, end }, or nothing if Tara hasn't touched it, when `normally` decides.
export const isOn = (x, normally = false) => statusOf({ on: typeof (x || {}).on === 'boolean' ? x.on : normally, start: cleanWhen((x || {}).start), end: cleanWhen((x || {}).end) }) === 'live';

// Only one banner shows in each place: the live one that started most recently.
export function bannerFor(place, banners, day) {
  return banners.filter(b => b.place === place && statusOf(b, day) === 'live')
    .sort((a, b) => (b.start || '').localeCompare(a.start || '') || (b.created || 0) - (a.created || 0))[0] || null;
}

export const dollars = n => '$' + (Number.isInteger(+n) ? +n : (+n).toFixed(2));
// What a bundle needs: [{ ids, need }], exact products first so a choice never takes what they need
export const setParts = set => Object.entries(set).map(([k, n]) => ({ ids: k.split('|'), need: +n })).sort((a, b) => a.ids.length - b.ids.length);
export const setText = (d, types) => setParts(d.set).map(({ ids, need }) => (ids.length > 1 ? 'Any ' : '') + need + ' ' + ids.map(t => ((types.find(x => x.id === t) || {}).name || t).replace(/(Tin|Diffuser)$/, need > 1 ? '$1s' : '$1')).join(' or ')).join(' + ');
export const dealLabel = d => d.set ? d.name + ' ' + dollars(d.price) : d.qty === 1 ? 'Now ' + dollars(d.price) : d.qty + ' for ' + dollars(d.price);
export function dealText(d, types) {
  const names = d.types.map(id => (types.find(t => t.id === id) || {}).name).filter(Boolean);
  if (d.set) return setText(d, types) + ' for ' + dollars(d.price) + ', in any fragrance.';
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
// the product type's name. Each item counts towards one deal only. Works in cents. full is what the items that
// are neither on sale nor used in a deal come to.
export function applyDeals(lines, deals) {
  const stock = new Map();
  for (const l of lines) {   // the same product can have two prices when only some fragrances are on sale
    const cents = Math.round(l.price * 100), key = l.type + '@' + cents + (l.was ? '-sale' : '');
    const s = stock.get(key) || { type: l.type, name: l.name, cents, qty: 0, sale: !!l.was };
    s.qty += l.qty; stock.set(key, s);
  }
  const kinds = [...stock.values()].sort((a, b) => b.cents - a.cents);
  const at = t => kinds.map((k, i) => k.type === t ? i : -1).filter(i => i >= 0);   // dearest first
  // Each offer draws from a pool of product types. A "same product" deal is one offer per product.
  const offers = [];
  for (const d of deals) {
    if (d.set) {   // needs its own number of each product
      const parts = setParts(d.set).map(({ ids, need }) => ({ need, wide: ids.length, pool: ids.flatMap(at).sort((a, b) => a - b) }));
      if (parts.length && parts.every(p => p.pool.length)) offers.push({ d, parts, wide: Math.max(...parts.map(p => p.wide)), pool: [...new Set(parts.flatMap(p => p.pool))], cents: Math.round(d.price * 100) });
      continue;
    }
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
  let saving = 0, left = kinds.map(k => k.qty);
  for (const g of groups) {
    const best = bestOf(g, kinds.map(k => k.qty), kinds);
    saving += best.save;
    used.push(...best.picks);
    for (const p of best.picks) for (let n = 0; n < p.times; n++) left = take(p.o, left, kinds).after;
  }
  const applied = used.map(({ o, times, save }) => ({
    id: o.d.id,
    label: o.d.set ? dealLabel(o.d) + (times > 1 ? ' × ' + times : '') : (o.d.mix && o.d.types.length > 1 ? 'Mix and match' : kinds[o.pool[0]].name) + ' ' + dealLabel(o.d).replace(/^Now/, 'sale') + (times > 1 ? ' × ' + times : ''),
    saving: save / 100
  }));
  return { saving: saving / 100, applied, full: kinds.reduce((a, k, i) => a + (k.sale ? 0 : left[i] * k.cents), 0) / 100 };
}

// Coupon codes. A code is { id, code, kind:'percent'|'amount', value, min, stack, start, end, on }.
// A code never adds to a sale price or a deal unless stack is on. Without it, the code only counts items at
// full price, and the shopper gets the code or the deals, whichever saves more. With it, the code comes off
// what's left after sales and deals.
// A code made from a Rewards reward (reward: true) comes off full-price items that aren't in a deal, and min counts only
// those. Sales and deals on the rest of the cart stay.
export const codeText = v => String(v ?? '').toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 20);
export const codeLabel = c => c.kind === 'amount' ? dollars(c.value) + ' off' : +c.value + '% off';

// The cart's whole saving with the deals and one code: { saving, applied, note }. note tells the shopper what
// happened if the code didn't simply add on. lines are as for applyDeals, plus was if the item is on sale.
export function applyAll(lines, deals, c) {
  const deal = applyDeals(lines, deals);
  if (!c) return deal;
  const cents = n => Math.round(n * 100), sum = ls => ls.reduce((a, l) => a + cents(l.price) * l.qty, 0);
  const all = sum(lines), got = cents(deal.saving), min = cents(+c.min || 0);
  if (!c.reward && all < min) return { ...deal, note: `${c.code} works when you spend ${dollars(min / 100)} or more. You’re ${dollars((min - all) / 100)} away.` };
  if (c.reward) {
    const full = cents(deal.full), need = Math.max(min, 1), off = Math.max(0, Math.min(cents(c.value), full, all - got - 100));
    if (full < need || !off) return { ...deal, note: `Your reward needs ${min ? dollars(min / 100) + ' or more of' : 'some'} full-price items. Items on sale or in a deal don’t count.${min ? ` You’re ${dollars((min - full) / 100)} away.` : ''} Your code will keep for next time.` };
    return { saving: (got + off) / 100, applied: [...deal.applied, { id: c.id, label: 'Reward ' + c.code, saving: off / 100 }], code: c.code, note: full < all ? 'Your reward is off your full-price items.' : '' };
  }
  const base = c.stack ? all - got : sum(lines.filter(l => !l.was)), left = all - (c.stack ? got : 0);
  if (base <= 0) return { ...deal, note: `${c.code} only works on full-price items.` };
  const off = Math.max(0, Math.min(c.kind === 'amount' ? cents(c.value) : Math.round(base * c.value / 100), base, left - 100));   // always leaves at least $1 to pay
  const mine = { id: c.id, label: 'Code ' + c.code, saving: off / 100 };
  if (c.stack) return { saving: (got + off) / 100, applied: off ? [...deal.applied, mine] : deal.applied, code: off ? c.code : '' };
  if (off <= got) return { ...deal, note: `Your deal already saves you ${off === got ? 'as much as' : 'more than'} ${c.code}, so we’ve kept the deal.` };
  return { saving: off / 100, applied: [mine], code: c.code, note: got ? `${c.code} saves you more than the deal, so we’ve used that instead.` : base < all ? `${c.code} is only off your full-price items.` : '' };
}

// Free regular postage. An offer is { over, start, end, on }. goods is what the cart comes to after sales, deals and codes.
// Express is never free.
export const freePost = (f, goods) => !!f && Math.round(goods * 100) >= Math.round(f.over * 100);
export const freePostText = f => 'Free regular postage on ' + (+f.over ? 'orders of ' + dollars(f.over) + ' or more' : 'every order');

// Use an offer once, taking the dearest items in its pool. Returns the saving, or 0 if it can't be used.
function take(o, left, kinds) {
  let normal = 0;
  const after = left.slice();
  for (const part of o.parts || [{ need: o.d.qty, pool: o.pool }]) {
    let need = part.need;
    for (const i of part.pool) {
      const n = Math.min(need, after[i]);
      after[i] -= n; need -= n; normal += n * kinds[i].cents;
      if (!need) break;
    }
    if (need) return null;
  }
  const save = normal - o.cents;
  return save <= 0 ? null : { after, save };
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
  // Offers that need exact products first, because the ones with a choice can use whatever's left.
  // Then the biggest saving per item, so the shortcut above still gives a good answer
  offers.sort((a, b) => choice(a) - choice(b) || perItem(b, kinds) - perItem(a, kinds));
  const best = go(0, start), picks = [];
  for (let p = best.picks; p; p = p.next) if (p.times) picks.push(p);
  return { save: best.save, picks };
}
const choice = o => o.parts ? o.wide : o.d.mix && o.d.types.length > 1 ? 50 + o.d.types.length : 50;
const perItem = (o, kinds) => o.parts ? (o.parts.reduce((a, p) => a + p.need * kinds[p.pool[0]].cents, 0) - o.cents) / o.d.qty : kinds[o.pool[0]].cents - o.cents / o.d.qty;
