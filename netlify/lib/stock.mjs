// Website orders come off HQ's stock when Tara imports them. Until then, count what's in paid orders
// that haven't been imported, so the shop doesn't sell the same candle twice.
import { configured, secretHeaders, URL_ } from './hq.mjs';

// checkout.mjs saves the cart on the Stripe session as items, items2, ... in the form "id:qty,id:qty"
export function packItems(lines) {
  const out = []; let cur = '';
  for (const l of lines) {
    const bit = l.id + ':' + l.qty;
    if (cur && cur.length + bit.length > 480) { out.push(cur); cur = ''; }
    cur += (cur ? ',' : '') + bit;
  }
  if (cur) out.push(cur);
  return Object.fromEntries(out.map((v, i) => ['items' + (i ? i + 1 : ''), v]));
}
export const unpackItems = meta => Object.keys(meta || {}).filter(k => /^items\d*$/.test(k)).flatMap(k => meta[k].split(',')).map(x => { const i = x.lastIndexOf(':'); return { id: x.slice(0, i), qty: Number(x.slice(i + 1)) || 0 }; });

// How many paid orders used a coupon code, counting any HQ hasn't imported yet. Throws if it can't tell.
export async function timesUsed(code) {
  const q = await fetch(`${URL_()}/rest/v1/docs?select=stripeId:data->>stripeId,status:data->>status&collection=eq.orders&data->>coupon=eq.${code}`, { headers: secretHeaders(), signal: AbortSignal.timeout(4000) });
  const r = await fetch('https://api.stripe.com/v1/checkout/sessions?status=complete&limit=100', { headers: { Authorization: 'Bearer ' + process.env.STRIPE_SECRET_KEY }, signal: AbortSignal.timeout(4000) });
  if (!q.ok || !r.ok) throw new Error('uses');
  const rows = await q.json(), known = new Set(rows.map(x => x.stripeId));
  return rows.filter(x => x.status !== 'Cancelled').length + ((await r.json()).data || []).filter(s => s.payment_status === 'paid' && s.metadata && s.metadata.coupon === code && !known.has(s.id)).length;
}

// { product id: how many }. If Stripe or the database can't be reached, nothing is held back.
export async function unimported() {
  const key = process.env.STRIPE_SECRET_KEY, sold = {};
  if (!key || !configured()) return sold;
  try {
    const since = Math.floor(Date.now() / 1000) - 30 * 86400;
    const r = await fetch('https://api.stripe.com/v1/checkout/sessions?status=complete&limit=100&created[gte]=' + since, { headers: { Authorization: 'Bearer ' + key }, signal: AbortSignal.timeout(4000) });
    if (!r.ok) return sold;
    const paid = ((await r.json()).data || []).filter(s => s.payment_status === 'paid' && s.metadata && s.metadata.source === 'website' && s.metadata.items);
    if (!paid.length) return sold;
    const q = await fetch(`${URL_()}/rest/v1/docs?select=stripeId:data->>stripeId&collection=eq.orders&data->>stripeId=in.(${paid.map(s => s.id).join(',')})`, { headers: secretHeaders(), signal: AbortSignal.timeout(4000) });
    if (!q.ok) return sold;
    const done = new Set((await q.json()).map(x => x.stripeId));
    for (const s of paid) if (!done.has(s.id)) for (const { id, qty } of unpackItems(s.metadata)) sold[id] = (sold[id] || 0) + qty;
  } catch { return {}; }
  return sold;
}
