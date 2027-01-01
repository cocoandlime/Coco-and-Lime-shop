// POST {email, product}: remembers someone who wants one email when a sold-out product is back.
import { json } from '../lib/shop.mjs';
import { configured } from '../lib/hq.mjs';
import { getDocs, putDoc, cleanEmail } from '../lib/db.mjs';
import { livePromos } from '../lib/promos.mjs';
import { waitId } from '../lib/waiting.mjs';

export default async (req) => {
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405);
  try {
    const b = await req.json(), email = cleanEmail(b.email), id = String(b.product || '');
    if (!email) return json({ error: 'Please check your email address.' }, 400);
    if (!configured()) return json({ error: 'That didn’t work. Please try again.' }, 400);
    const p = await livePromos();
    if (!Object.hasOwn(p.cat.products, id)) return json({ error: 'That didn’t work. Please try again.' }, 400);
    if (!p.notify) return json({ error: 'We can’t take emails for this just now. Please try again later.' }, 503);
    if (!(p.shop.products[id] || {}).out) return json({ error: 'Good news: this one is back in stock already. Refresh the page to order it.' }, 409);
    const all = await getDocs('waiting'), key = waitId(email, id);
    // Quietly ignores anyone filling the list up: at most 10 products for one address, and 2,000 people in all
    if (!all.some(w => w.id === key) && all.length < 2000 && all.filter(w => w.data.email === email).length < 10) await putDoc('waiting', key, { email, product: id, at: Date.now() });
    return json({ saved: true });
  } catch { return json({ error: 'That didn’t work. Please try again in a minute.' }, 500); }
};
