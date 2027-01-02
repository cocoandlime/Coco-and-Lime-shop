// The unsubscribe link in cart reminders (c) and Rewards emails (m, the customer). Opening it shows a button (some mail apps open links by themselves);
// pressing it, or the mail app's own Unsubscribe button, stops all marketing to that address straight away.
import { getDoc, getDocs, putDoc, cleanEmail, sameEmail } from '../lib/db.mjs';
import { cartId } from '../lib/reminders.mjs';

const page = (title, body, status = 200) => new Response(`<!DOCTYPE html><html lang="en-AU"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title} · Coco and Lime</title><link rel="stylesheet" href="/assets/style.css"></head><body><main class="wrap" style="max-width:560px;padding-top:72px;text-align:center"><img src="/assets/img/logo.png" alt="Coco and Lime" style="width:110px;margin:0 auto 20px"><h1 style="font-size:36px">${title}</h1>${body}</main></body></html>`, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });

export default async (req) => {
  const q = new URL(req.url).searchParams, who = q.get('m') || '', token = q.get('t') || '';
  try {
    const c = who ? await getDoc('customers', who) : null, id = who ? c ? cartId(cleanEmail(c.email)) : '' : q.get('c') || '';
    const cart = who ? c && { token: c.mailToken, email: cleanEmail(c.email) } : /^[a-f0-9]{40}$/.test(id) ? await getDoc('carts', id) : null;
    if (!cart || !cart.token || cart.token !== token) return page('This link has expired', '<p>Please <a href="/info.html#contact">contact us</a> and we’ll take you off our list.</p>', 404);
    if (req.method !== 'POST') return page('Unsubscribe?', '<p>We’ll stop sending you marketing emails.</p><form method="POST"><button class="btn">Unsubscribe</button></form>');
    await putDoc('nomail', id, { at: Date.now(), how: 'Unsubscribe link' });
    for (const c of await getDocs('customers')) if (c.data.consent && sameEmail(c.data.email, cart.email)) await putDoc('customers', c.id, { ...c.data, consent: false });
    return page('You’re unsubscribed', '<p>You won’t get any more marketing emails from us.</p><a class="btn" href="/">Back to the shop</a>');
  } catch { return page('Something went wrong', '<p>Please try again in a minute.</p>', 500); }
};
