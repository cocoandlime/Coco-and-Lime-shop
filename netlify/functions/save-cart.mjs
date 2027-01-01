// POST {email, items, agree}: remembers a cart for one reminder email, only if the customer ticked the box.
// agree:false (they unticked it) forgets the cart again.
import { isOn } from '../../site/assets/deals.js';
import { randomUUID } from 'node:crypto';
import { json } from '../lib/shop.mjs';
import { configured } from '../lib/hq.mjs';
import { getDoc, putDoc, deleteDoc, cleanEmail } from '../lib/db.mjs';
import { liveRange } from '../lib/range.mjs';
import { cartId, cleanItems, canSend } from '../lib/reminders.mjs';

export default async (req) => {
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405);
  try {
    const b = await req.json(), email = cleanEmail(b.email), items = cleanItems(b.items, await liveRange());
    if (!configured() || !email) return json({ saved: false });
    const id = cartId(email), old = await getDoc('carts', id);
    if (b.agree !== true) { if (old && !old.sentAt) await deleteDoc('carts', id); return json({ saved: false }); }
    const config = await getDoc('config', 'cartEmail');
    if (!items.length || !isOn(config) || !canSend()) return json({ saved: false });
    // At most one reminder a month to any address, and never after they've unsubscribed
    if (await getDoc('nomail', id) || (old && old.sentAt && Date.now() - old.sentAt < 30 * 864e5)) return json({ saved: false });
    await putDoc('carts', id, { email, items, agreedAt: (old && !old.sentAt && old.agreedAt) || Date.now(), how: 'Ticked the reminder box in the cart', updated: Date.now(), token: randomUUID() });
    return json({ saved: true });
  } catch { return json({ saved: false }); }
};
