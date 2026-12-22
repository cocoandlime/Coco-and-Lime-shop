// Reads the deals and banners Tara sets up in HQ. Only clean, known fields get out to the shop.
import catalogue from '../../site/assets/products.json';
import { statusOf, bannerFor } from '../../site/assets/deals.js';
import { canSend } from './reminders.mjs';
import { configured, secretHeaders, URL_ } from './hq.mjs';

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

// What's live right now: { deals, bar, home, remind }. remind: whether the cart offers a reminder email. Throws if the database can't be reached.
export async function livePromos() {
  if (!configured()) return { deals: [], bar: null, home: null, remind: false };
  const r = await fetch(`${URL_()}/rest/v1/docs?select=collection,id,data&collection=in.(deals,banners,config)`, { headers: secretHeaders(), signal: AbortSignal.timeout(5000) });
  if (!r.ok) throw new Error('promos ' + r.status);
  const rows = await r.json();
  const pick = (c, clean) => rows.filter(x => x.collection === c).map(x => clean(x.id, x.data || {})).filter(Boolean);
  const conf = id => (rows.find(x => x.collection === 'config' && x.id === id) || {}).data;
  const banners = pick('banners', cleanBanner);
  return { deals: pick('deals', cleanDeal).filter(d => statusOf(d) === 'live'), bar: bannerFor('bar', banners), home: bannerFor('home', banners), remind: !!(conf('cartEmail') || {}).on && canSend() };
}
