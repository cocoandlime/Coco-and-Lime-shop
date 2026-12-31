// POST {id}: the thank-you page calls this with its Stripe session, to send the order emails.
import { json, configured } from '../lib/hq.mjs';
import { mailOrder } from '../lib/orders-mail.mjs';

export default async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'POST only' });
  try {
    const { id } = await req.json();
    if (!configured() || !/^cs_[A-Za-z0-9_]{1,200}$/.test(id || '')) return json(200, { emailed: false });
    return json(200, { emailed: await mailOrder(id) });
  } catch (e) { console.error('Order email:', e.message); return json(200, { emailed: false }); }
};
