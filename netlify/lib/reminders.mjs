// Unfinished-cart emails. One email per cart, only to people who ticked the box in the cart.
// Spam Act rules this follows: a tick box nobody ticks for them, a record of when they agreed,
// the business name and contact details in the email, and an unsubscribe link that works at once.
import { createHash } from 'node:crypto';
import { liveRange } from './range.mjs';
import { SITE, mailReady, contactOf, escHtml as esc, button, layout, sendMail } from './mail.mjs';

export const DEFAULTS = { on: false, hours: 4, subject: 'Your candles are still in your cart', message: 'You left something lovely behind. We’ve kept your cart so you can pick up where you left off.' };
export const cartId = email => createHash('sha256').update(email).digest('hex').slice(0, 40);
export const canSend = mailReady;   // reminders only run once there's a sending account

export const cleanItems = (items, catalogue) => (Array.isArray(items) ? items : []).slice(0, 60)
  .map(i => ({ id: String(i && i.id), qty: Math.floor(Number(i && i.qty)) })).filter(i => Object.hasOwn(catalogue.products, i.id) && i.qty > 0 && i.qty <= 500);

export async function sendReminder({ to, items, id, token, settings, config, key }) {
  const contact = contactOf(settings), { products } = await liveRange();
  items = items.filter(i => products[i.id]); if (!items.length) return;   // everything in it has since been taken off the website
  settings = settings || {};
  const business = settings.business || 'Coco and Lime', site = SITE();
  const link = site + '/cart.html#cart=' + items.map(i => i.id + ':' + i.qty).join(',');
  const stop = `${site}/.netlify/functions/unsubscribe?c=${id}&t=${token}`;
  const list = items.map(i => `${i.qty} × ${products[i.id].name}`);
  const who = [business, settings.abn && 'ABN ' + settings.abn, contact, settings.phone].filter(Boolean).join(' · ');
  const why = 'You’re getting this one-off reminder because you asked for it in our cart.';
  const text = `Hi,\n\n${config.message}\n\n${list.join('\n')}\n\nFinish your order: ${link}\n\n--\n${why}\nUnsubscribe: ${stop}\n${who}`;
  const html = layout(config.subject, `<p style="margin:0 0 18px;white-space:pre-line">${esc(config.message)}</p><p style="line-height:1.8;margin:0 0 24px">${list.map(esc).join('<br>')}</p>${button(link, 'Finish my order')}`,
    `${why} <a href="${esc(stop)}" style="color:#5e5e5e">Unsubscribe</a><br>${esc(who)}`);
  await sendMail({ to, replyTo: contact, subject: config.subject, text, html, key,
    headers: { 'List-Unsubscribe': `<${stop}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } });
}
