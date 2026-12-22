// Unfinished-cart emails. One email per cart, only to people who ticked the box in the cart.
// Spam Act rules this follows: a tick box nobody ticks for them, a record of when they agreed,
// the business name and contact details in the email, and an unsubscribe link that works at once.
import { createHash } from 'node:crypto';
import catalogue from '../../site/assets/products.json';

export const SITE = () => (process.env.URL || 'https://cocoandlimecandles.com.au').replace(/\/$/, '');
export const DEFAULTS = { on: false, hours: 4, subject: 'Your candles are still in your cart', message: 'You left something lovely behind. We’ve kept your cart so you can pick up where you left off.' };
export const cartId = email => createHash('sha256').update(email).digest('hex').slice(0, 40);
// Reminders only run once there's a sending account
export const canSend = () => !!process.env.RESEND_API_KEY;
const CONTACT = 'cocoandlime@outlook.com.au';   // used unless HQ > Settings has a business email
const esc = v => String(v ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export const cleanItems = items => (Array.isArray(items) ? items : []).slice(0, 60)
  .map(i => ({ id: String(i && i.id), qty: Math.floor(Number(i && i.qty)) })).filter(i => Object.hasOwn(catalogue.products, i.id) && i.qty > 0 && i.qty <= 500);

export async function sendReminder({ to, items, id, token, settings, config, key }) {
  const contact = (settings && settings.email) || CONTACT;
  settings = settings || {};
  const business = settings.business || 'Coco and Lime', site = SITE();
  const link = site + '/cart.html#cart=' + items.map(i => i.id + ':' + i.qty).join(',');
  const stop = `${site}/.netlify/functions/unsubscribe?c=${id}&t=${token}`;
  const list = items.map(i => `${i.qty} × ${catalogue.products[i.id].name}`);
  const who = [business, settings.abn && 'ABN ' + settings.abn, contact, settings.phone].filter(Boolean).join(' · ');
  const why = 'You’re getting this one-off reminder because you asked for it in our cart.';
  const text = `Hi,\n\n${config.message}\n\n${list.join('\n')}\n\nFinish your order: ${link}\n\n--\n${why}\nUnsubscribe: ${stop}\n${who}`;
  const html = `<div style="background:#f4f4f4;padding:24px 12px;font-family:Arial,sans-serif;color:#111"><div style="max-width:520px;margin:0 auto;background:#fff;border-radius:16px;overflow:hidden">
<div style="background:#000;text-align:center;padding:22px"><img src="${site}/assets/img/logo-white.png" width="96" height="96" alt="Coco and Lime"></div>
<div style="padding:28px"><h1 style="font-size:24px;font-weight:500;margin:0 0 14px">${esc(config.subject)}</h1><p style="font-size:16px;line-height:1.6;margin:0 0 18px;white-space:pre-line">${esc(config.message)}</p>
<p style="font-size:16px;line-height:1.8;margin:0 0 24px">${list.map(esc).join('<br>')}</p>
<a href="${esc(link)}" style="display:inline-block;background:#000;color:#fff;text-decoration:none;font-weight:bold;padding:14px 28px;border-radius:99px">Finish my order</a></div>
<div style="padding:18px 28px;border-top:1px solid #e6e6e6;font-size:13px;line-height:1.6;color:#5e5e5e">${why} <a href="${esc(stop)}" style="color:#5e5e5e">Unsubscribe</a><br>${esc(who)}</div></div></div>`;
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'content-type': 'application/json', 'Idempotency-Key': key },
    body: JSON.stringify({ from: process.env.MAIL_FROM || 'Coco and Lime <hello@cocoandlimecandles.com.au>', to: [to], reply_to: contact, subject: config.subject, text, html,
      headers: { 'List-Unsubscribe': `<${stop}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } })
  });
  if (!r.ok) { const b = await r.json().catch(() => ({})); throw new Error(b.message || 'The email service answered ' + r.status); }
}
