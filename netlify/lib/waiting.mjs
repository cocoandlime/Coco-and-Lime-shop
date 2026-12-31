// "Email me when it's back": one email per person per product, then their address is deleted from the list.
import { createHash } from 'node:crypto';
import catalogue from '../../site/assets/products.json';
import { SITE, contactOf, escHtml as esc, button, layout, sendMail, mailReady } from './mail.mjs';
import { getDocs, getDoc, putDoc, deleteDoc } from './db.mjs';
import { livePromos } from './promos.mjs';

export const waitId = (email, product) => createHash('sha256').update(email + '|' + product).digest('hex').slice(0, 40);
const DAY = 864e5, KEEP = 180 * DAY;   // forget people after about 6 months

export async function tellWaiting(now = Date.now()) {
  const all = await getDocs('waiting'); if (!all.length) return { sent: 0 };
  const list = [];
  for (const w of all) if (now - w.data.at > KEEP || !catalogue.products[w.data.product]) await deleteDoc('waiting', w.id); else list.push(w);
  const hour = new Date(now + 8 * 3600e3).getUTCHours();   // Perth
  if (!mailReady() || !list.length || hour < 8 || hour >= 20) return { sent: 0 };
  const live = (await livePromos()).shop.products, settings = (await getDoc('config', 'settings')) || {}, contact = contactOf(settings);
  let sent = 0;
  for (const w of list.filter(w => !(live[w.data.product] || {}).out).sort((a, b) => a.data.at - b.data.at).slice(0, 40)) {
    const p = catalogue.products[w.data.product], link = `${SITE()}/product.html?type=${p.type}&scent=${encodeURIComponent(p.scent)}`, name = p.name;
    const why = 'You asked us to tell you when this was back. This is the only email we’ll send about it, and your address is now off that list.';
    await deleteDoc('waiting', w.id);   // taken off first, so nobody can be emailed twice
    try {
      await sendMail({ to: w.data.email, replyTo: contact, subject: `Back in stock: ${name}`, key: 'back-' + w.id + '-' + w.data.at,
        text: `Hi,\n\n${name} is back in stock. We pour in small batches, so it may not last long.\n\n${link}\n\n${why}\n\n${settings.business || 'Coco and Lime'} · ${contact}`,
        html: layout('It’s back', `<p><b>${esc(name)}</b> is back in stock. We pour in small batches, so it may not last long.</p><p style="margin:24px 0">${button(link, 'See it in the shop')}</p>`, `${esc(why)}<br>${esc(settings.business || 'Coco and Lime')} · ${esc(contact)}`) });
      sent++;
    } catch (e) { console.error('Back in stock email not sent:', e.message); await putDoc('waiting', w.id, w.data); break; }
  }
  return { sent };
}
