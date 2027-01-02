// GET /products.xml: everything for sale, one entry per product and fragrance, for Google Merchant Center to fetch each day.
// Made from what's live in HQ. If HQ can't be reached it answers 503, so Google keeps the list it has.
import scentWords from '../../site/assets/scents.json';
import { livePromos } from '../lib/promos.mjs';
import { ratesFrom } from '../lib/pack.mjs';
import { priceCart, quote } from '../lib/shop.mjs';
import { configured } from '../lib/hq.mjs';
import { getDoc } from '../lib/db.mjs';
import { mergeFinder } from '../../site/assets/finder.js';
import { startsAt, endsAt, perthToday } from '../../site/assets/deals.js';
import { HOME, pageOf, imageOf, moreImages, blurbOf, isCandle } from '../../site/assets/about.js';

const esc = s => String(s ?? '').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const aud = n => n.toFixed(2) + ' AUD', perth = v => v.replace('T24:00', 'T23:59') + '+0800';

// Regular postage for one of these by itself. Never less than the cart would charge: it uses the full price and leaves out free postage,
// and if padded mailers are only on for a set time it uses the dearer of mailer and box, because Google may not look again until tomorrow.
export function feedPostage(id, live) {
  const price = postage => quote('6000', priceCart([{ id, qty: 1 }], {}, ratesFrom(postage), live.cat))[0].price, p = live.postage || {}, m = p.mailer || {};
  return m.start || m.end ? Math.max(price(p), price({ ...p, mailer: { ...m, on: false } })) : price(p);
}
export function feed(live, smells = {}) {
  const items = Object.entries(live.cat.products).map(([id, p]) => {
    const t = live.cat.types.find(t => t.id === p.type), x = { ...p, ...live.shop.products[id] }, d = (live.saleDates || {})[t.id] || {}, size = String(t.size || '').replace(/(^| )soy wax$/i, '');
    const rows = [['id', id], ['title', [p.scent + (isCandle(t) ? ' Soy Candle' : ''), t.name, size].filter(Boolean).join(', ') + ' | Coco and Lime'],
      ['description', [blurbOf(t, live.shop).replace(/[^.!?]$/, '$&.'), smells[p.scent] && p.scent + ': ' + smells[p.scent], 'Hand-poured in Katanning, Western Australia.'].filter(Boolean).join(' ')],
      ['link', pageOf(t, p.scent)], ['image_link', imageOf(t, live.shop)], ...moreImages(t, live.shop).map(u => ['additional_image_link', u]), ['availability', x.out ? 'out_of_stock' : 'in_stock'], ['price', aud(x.was || x.price)],
      ...(x.was ? [['sale_price', aud(x.price)], ...(d.end ? [['sale_price_effective_date', perth(startsAt(d.start || perthToday())) + '/' + perth(endsAt(d.end))]] : [])] : []),
      ['brand', 'Coco and Lime'], ['condition', 'new'], ['identifier_exists', 'no'], ['item_group_id', t.id], ['item_group_title', 'Coco and Lime ' + t.name], ['product_type', isCandle(t) ? 'Candles > ' + t.name : t.name],
      ...(isCandle(t) ? [['google_product_category', 'Home & Garden > Decor > Home Fragrances > Candles']] : t.kind === 'Diffuser' ? [['google_product_category', 'Home & Garden > Decor > Home Fragrances']] : [])];
    return `<item>\n${rows.map(([k, v]) => `<g:${k}>${esc(v)}</g:${k}>`).join('\n')}\n<g:variant_option><g:name>Fragrance</g:name><g:value>${esc(p.scent)}</g:value></g:variant_option>\n<g:shipping><g:country>AU</g:country><g:service>Standard</g:service><g:price>${aud(feedPostage(id, live))}</g:price></g:shipping>\n</item>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">\n<channel>\n<title>Coco and Lime</title>\n<link>${HOME}</link>\n<description>Hand-poured soy candles and reed diffusers</description>\n${items.join('\n')}\n</channel>\n</rss>\n`;
}

export default async () => {
  try {
    if (!configured()) throw new Error('no database');
    const [live, finder] = await Promise.all([livePromos(), getDoc('config', 'scentFinder')]);
    const smells = Object.fromEntries(mergeFinder(scentWords, finder || {}, live.cat.scents).scents.filter(s => !s.check).map(s => [s.name, s.about]));
    return new Response(feed(live, smells), { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=300', 'netlify-cdn-cache-control': 'public, s-maxage=600', 'x-robots-tag': 'noindex' } });
  } catch { return new Response('Please try again shortly.', { status: 503, headers: { 'cache-control': 'no-store', 'retry-after': '600' } }); }
};
export const config = { path: '/products.xml' };
