// POST {code} -> {coupon:{id, code, kind, value, min, stack, reward, friend}}, or an error if it isn't live.
import { json } from '../lib/shop.mjs';
import { livePromos, findCode } from '../lib/promos.mjs';
import { findPersonal } from '../lib/rewards.mjs';
import { timesUsed } from '../lib/stock.mjs';

export default async (req) => {
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405);
  let promos, typed, used = 0, c;
  try { typed = (await req.json()).code; } catch { typed = ''; }
  try { promos = await livePromos(); } catch { return json({ error: 'We couldn’t check that code just now. Please try again in a minute.' }, 503); }
  try { c = findCode(promos, typed) || promos.coupons && await findPersonal(typed, promos.settings); } catch { return json({ error: 'We couldn’t check that code just now. Please try again in a minute.' }, 503); }
  if (!c) return json({ error: 'That code isn’t working. Check the spelling, or it may have ended.' }, 404);
  try { if (c.limit) used = await timesUsed(c.code); } catch { return json({ error: 'We couldn’t check that code just now. Please try again in a minute.' }, 503); }
  if (c.limit && used >= c.limit) return json({ error: 'That code has already been used.' }, 404);
  const { id, code, kind, value, min, stack, reward } = c;
  return json({ coupon: { id, code, kind, value, min, stack: !!stack, reward, ...(c.friend ? { friend: true } : {}) } });
};
