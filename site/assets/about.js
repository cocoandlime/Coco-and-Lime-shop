// How a product is described to Google, Facebook and the like. Used by the product page's head (netlify/edge-functions/product-head.js) and the product list for Google (products-feed.mjs).
import { inWords, picPath } from './range.js';
export const HOME = 'https://cocoandlimecandles.com.au/';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const isCandle = t => ['Tin', 'Jar'].includes(t.kind);
export const pageOf = (t, scent) => HOME + 'product.html?type=' + t.id + (scent ? '&scent=' + encodeURIComponent(scent) : '');
export const imageOf = (t, shop) => HOME + picPath((shop.photos || {})[t.id] || t.img);
export const moreImages = (t, shop) => ((shop.pics || {})[t.id] || [t.img, ...(t.more || [])]).slice(1).map(v => HOME + picPath(v));
export const blurbOf = (t, shop) => (shop.blurbs || {})[t.id] || t.blurb;

// The product page with its own title, description, photo and price in the head. shop and cat are what the website shows right now.
export function withHead(html, cat, shop, typeId, scent) {
  const t = cat.types.find(t => t.id === typeId); if (!t) return html;
  const mine = Object.entries(cat.products).filter(([, p]) => p.type === t.id), live = id => ({ ...cat.products[id], ...(shop.products || {})[id] });
  const [id] = mine.find(([, p]) => p.scent === scent) || mine.find(([id]) => !live(id).out) || mine[0], n = mine.length;
  const name = t.name + (isCandle(t) ? ' soy candle' : ''), title = name + ' · Coco and Lime', page = pageOf(t), image = imageOf(t, shop);
  const about = [blurbOf(t, shop), t.size].filter(Boolean).join(' ') + ', in ' + inWords(n) + (n === 1 ? ' fragrance' : ' fragrances') + '. Hand-poured by Coco and Lime.';
  const data = { '@context': 'https://schema.org', '@type': 'Product', name: 'Coco and Lime ' + t.name, description: about, image, brand: { '@type': 'Brand', name: 'Coco and Lime' },
    offers: { '@type': 'Offer', url: page, price: live(id).price.toFixed(2), priceCurrency: 'AUD', availability: 'https://schema.org/' + (live(id).out ? 'OutOfStock' : 'InStock'), itemCondition: 'https://schema.org/NewCondition' } };
  const put = (find, text) => { html = html.replace(find, (_, a, b) => a + esc(text) + b); };
  put(/(<title>)[^<]*(<\/title>)/, title); put(/(<meta name="description" content=")[^"]*(">)/, about);
  put(/(<meta property="og:title" content=")[^"]*(">)/, title); put(/(<meta property="og:description" content=")[^"]*(">)/, about); put(/(<meta property="og:image" content=")[^"]*(">)/, image);
  return html.replace('</head>', () => `<meta property="og:image:alt" content="${esc(t.name)}">\n<meta property="og:url" content="${esc(page)}">\n<meta name="twitter:card" content="summary_large_image">\n<link rel="canonical" href="${esc(page)}">\n<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>\n</head>`);
}
