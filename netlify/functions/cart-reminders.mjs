// Runs every hour on the live site. Emails people whose cart has sat unfinished, once each, then anyone
// waiting for a sold-out product that's back, then any order whose confirmation hasn't gone out, then Rewards and birthday codes.
import { configured } from '../lib/hq.mjs';
import { getDocs, getDoc, putDoc, deleteDoc, deleteOld } from '../lib/db.mjs';
import { tellWaiting } from '../lib/waiting.mjs';
import { rewardsRun } from '../lib/rewards.mjs';
import { mailMissed } from '../lib/orders-mail.mjs';
import { DEFAULTS, canSend, cartId, sendReminder } from '../lib/reminders.mjs';

const HOUR = 3600e3, DAY = 24 * HOUR;

// Everyone who has paid since then, by cart and by email. Throws if Stripe can't be read, so buyers are never chased.
async function buyersSince(time) {
  const ids = new Set();
  for (let after = '', page = 0; page < 20; page++) {
    const q = new URLSearchParams({ status: 'complete', limit: '100', 'created[gte]': String(Math.floor(time / 1000)) });
    if (after) q.set('starting_after', after);
    const r = await fetch('https://api.stripe.com/v1/checkout/sessions?' + q, { headers: { Authorization: 'Bearer ' + process.env.STRIPE_SECRET_KEY } });
    if (!r.ok) throw new Error('Stripe ' + r.status);
    const b = await r.json();
    for (const s of b.data) {
      if (s.metadata && s.metadata.cart) ids.add(s.metadata.cart);
      const email = s.customer_details && s.customer_details.email;
      if (email) ids.add(cartId(email.trim().toLowerCase()));
    }
    if (!b.has_more) return ids;
    after = b.data[b.data.length - 1].id;
  }
  throw new Error('Too many orders to check');
}

export async function run(now = Date.now()) {
  if (!configured() || !process.env.STRIPE_SECRET_KEY) return { sent: 0 };
  const carts = await getDocs('carts');
  // Don't keep addresses longer than needed: 7 days unsent, 60 days after a reminder (so its unsubscribe link still works)
  for (const c of carts) if (c.data.sentAt ? now - c.data.sentAt > 60 * DAY : now - c.data.updated > 7 * DAY) await deleteDoc('carts', c.id);
  const settings = await getDoc('config', 'settings'), config = { ...DEFAULTS, ...await getDoc('config', 'cartEmail') };
  const hour = new Date(now + 8 * HOUR).getUTCHours();   // Perth
  if (!config.on || !canSend() || hour < 8 || hour >= 20) return { sent: 0 };
  const wait = Math.max(1, Number(config.hours) || DEFAULTS.hours) * HOUR;
  const due = carts.filter(c => !c.data.sentAt && now - c.data.updated >= wait && now - c.data.updated <= 3 * DAY).slice(0, 20);
  if (!due.length) return { sent: 0 };
  const bought = await buyersSince(Math.min(...due.map(c => c.data.agreedAt || c.data.updated)) - HOUR);
  const stopped = new Set((await getDocs('nomail')).map(d => d.id));
  let sent = 0;
  for (const c of due) {
    if (bought.has(c.id) || stopped.has(c.id)) { await deleteDoc('carts', c.id); continue; }
    await putDoc('carts', c.id, { ...c.data, sentAt: now });   // marked first, so nobody can be emailed twice
    try { await sendReminder({ to: c.data.email, items: c.data.items, id: c.id, token: c.data.token, settings, config, key: 'cart-' + c.data.token }); sent++; }
    catch (e) { console.error('Reminder not sent:', e.message); await putDoc('carts', c.id, c.data); break; }
  }
  return { sent };
}
export default async () => { try { console.log(JSON.stringify(await run())); } catch (e) { console.error('Cart reminders skipped:', e.message); }
  try { if (configured()) console.log('Back in stock', JSON.stringify(await tellWaiting())); } catch (e) { console.error('Back in stock emails skipped:', e.message); }
  try { if (configured()) await deleteOld('opencarts', Date.now() - 7 * DAY); } catch (e) { console.error('Old carts not cleared:', e.message); }
  try { if (configured()) for (const c of ['sent', 'sentpics']) await deleteOld(c, Date.now() - 90 * DAY); } catch (e) { console.error('Old photos not cleared:', e.message); }   // photos Tara never used
  try { if (configured()) await mailMissed(); } catch (e) { console.error('Order emails skipped:', e.message); }
  try { if (configured()) console.log('Rewards', JSON.stringify(await rewardsRun())); } catch (e) { console.error('Rewards emails skipped:', e.message); }
};
export const config = { schedule: '@hourly' };
