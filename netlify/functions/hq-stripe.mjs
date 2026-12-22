import { json, configured, hqUser } from '../lib/hq.mjs';
// Lets signed-in HQ users read paid website orders from Stripe
const stripe = async (path, params = {}) => {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (Array.isArray(v)) v.forEach(x => q.append(k + '[]', x)); else if (v !== undefined && v !== null) q.append(k, String(v));
  }
  const r = await fetch('https://api.stripe.com/v1/' + path + (q.toString() ? '?' + q : ''), {
    headers: { Authorization: 'Bearer ' + process.env.STRIPE_SECRET_KEY }
  });
  const b = await r.json();
  if (!r.ok) throw new Error(b?.error?.message || 'Stripe ' + r.status);
  return b;
};
export default async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'POST only' });
  if (!configured() || !process.env.STRIPE_SECRET_KEY) return json(503, { error: 'Not set up' });
  if (!(await hqUser(req).catch(() => null))) return json(401, { error: 'Please sign in again.' });
  let b; try { b = await req.json(); } catch { return json(400, { error: 'Bad request' }); }
  const livemode = process.env.STRIPE_SECRET_KEY.startsWith('sk_live') || process.env.STRIPE_SECRET_KEY.startsWith('rk_live');
  try {
    if (b.op === 'sessions') {
      const p = b.params || {};
      const r = await stripe('checkout/sessions', { status: 'complete', limit: Math.min(100, +p.limit || 30), starting_after: p.starting_after });
      return json(200, { ...r, livemode });
    }
    if (b.op === 'lineitems' && /^cs_[A-Za-z0-9_]+$/.test(b.id || '')) {
      const r = await stripe('checkout/sessions/' + b.id + '/line_items', { limit: 100, expand: ['data.price.product'] });
      return json(200, r);
    }
    return json(400, { error: 'Unknown request' });
  } catch (e) { return json(502, { error: e.message }); }
};
