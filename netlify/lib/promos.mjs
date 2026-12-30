// Reads the deals and banners Tara sets up in HQ. Only clean, known fields get out to the shop.
import catalogue from '../../site/assets/products.json';
import { statusOf, bannerFor, priceNow } from '../../site/assets/deals.js';
import { canSend } from './reminders.mjs';
import { configured, secretHeaders, URL_ } from './hq.mjs';
import { unimported } from './stock.mjs';

const typeIds = catalogue.types.map(t => t.id);
const images = catalogue.types.map(t => t.img);
const text = (v, max) => String(v ?? '').trim().slice(0, max);
const day = v => /^\d{4}-\d{2}-\d{2}$/.test(v || '') ? v : '';
export const LINKS = ['index.html#shop', 'scent-finder.html', 'care.html', 'enquire.html', 'enquire.html?type=custom', 'index.html#club', ...typeIds.map(t => 'product.html?type=' + t)];

export function cleanDeal(id, d) {
  const deal = { id, qty: Math.floor(+d.qty), price: Math.round(+d.price * 100) / 100, mix: !!d.mix, on: !!d.on, start: day(d.start), end: day(d.end),
    types: (Array.isArray(d.types) ? d.types : []).filter(t => typeIds.includes(t)) };
  return deal.qty >= 1 && deal.qty <= 100 && deal.price > 0 && deal.types.length ? deal : null;
}
export function cleanBanner(id, b) {
  const x = { id, place: b.place === 'home' ? 'home' : 'bar', title: text(b.title, 120), text: text(b.text, 300), button: text(b.button, 40),
    link: LINKS.includes(b.link) ? b.link : '', img: images.includes(b.img) ? b.img : '', on: !!b.on, start: day(b.start), end: day(b.end), created: +b.created || 0 };
  return x.title ? x : null;
}

// Prices, photos and stock from HQ, for the products that differ from products.json:
// { photos:{type id: photo id}, products:{id:{price, was, out, left}} }
// Sold out only counts once Tara has counted that product in HQ. left is only given when it's low.
export function shopFrom(rows, sold = {}) {
  const of = c => Object.fromEntries(rows.filter(x => x.collection === c).map(x => [x.id, x.data || {}])), set = of('shop'), hq = of('products');
  const shop = { photos: {}, products: {} };
  for (const t of typeIds) if (/^[a-z0-9]{6,40}$/.test((set[t] || {}).photo || '')) shop.photos[t] = set[t].photo;
  for (const [id, p] of Object.entries(catalogue.products)) {
    const { price, was } = priceNow(set[p.type], p.scent, p.price), h = hq[id], x = {};
    if (price !== p.price || was) x.price = Math.round(price * 100) / 100;
    if (was) x.was = Math.round(was * 100) / 100;
    if (h && h.counted) {
      const left = Math.floor(Number(h.stock) || 0) - (sold[id] || 0);
      if (left <= 0) x.out = true; else if (left <= 20) x.left = left;
    }
    if (Object.keys(x).length) shop.products[id] = x;
  }
  return shop;
}

// What's live right now: { deals, bar, home, remind, pickup, shop }. remind: whether the cart offers a reminder email. pickup: whether shoppers can choose local pickup. Throws if the database can't be reached.
export async function livePromos() {
  if (!configured()) return { deals: [], bar: null, home: null, remind: false, pickup: false, shop: { photos: {}, products: {} } };
  const [r, sold] = await Promise.all([fetch(`${URL_()}/rest/v1/docs?select=collection,id,data&collection=in.(deals,banners,config,shop,products)`, { headers: secretHeaders(), signal: AbortSignal.timeout(5000) }), unimported()]);
  if (!r.ok) throw new Error('promos ' + r.status);
  const rows = await r.json();
  const pick = (c, clean) => rows.filter(x => x.collection === c).map(x => clean(x.id, x.data || {})).filter(Boolean);
  const conf = id => (rows.find(x => x.collection === 'config' && x.id === id) || {}).data;
  const banners = pick('banners', cleanBanner);
  return { deals: pick('deals', cleanDeal).filter(d => statusOf(d) === 'live'), bar: bannerFor('bar', banners), home: bannerFor('home', banners), remind: !!(conf('cartEmail') || {}).on && canSend(), pickup: !!(conf('pickup') || {}).on, shop: shopFrom(rows, sold) };
}
