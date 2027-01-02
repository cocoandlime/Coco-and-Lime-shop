// Puts each product's own name, description, photo and price in the head of product.html before it's sent,
// because Facebook, Messenger and most other apps don't run the page's scripts when someone shares a link.
// If anything goes wrong, the page goes out as it is.
import catalogue from '../../site/assets/products.json' with { type: 'json' };
import { mergeRange } from '../../site/assets/range.js';
import { withHead } from '../../site/assets/about.js';

export default async (req, context) => {
  const url = new URL(req.url), type = url.searchParams.get('type'); if (!type || req.method !== 'GET') return;
  const [res, promos] = await Promise.all([context.next(), fetch(new URL('/.netlify/functions/promos', url), { signal: AbortSignal.timeout(2500) }).then(r => r.ok ? r.json() : {}).catch(() => ({}))]);
  if (res.status !== 200 || !(res.headers.get('content-type') || '').includes('text/html')) return res;
  const html = await res.text(), headers = new Headers(res.headers);
  for (const h of ['content-length', 'content-encoding', 'etag']) headers.delete(h);
  let out = html; try { out = withHead(html, mergeRange(catalogue, promos.range), promos.shop || {}, type, url.searchParams.get('scent')); } catch {}
  return new Response(out, { status: 200, headers });
};
export const config = { path: ['/product.html', '/product'], onError: 'bypass' };
