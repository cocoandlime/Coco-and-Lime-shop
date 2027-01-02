// Reads the deals and banners Tara sets up in HQ. Only clean, known fields get out to the shop.
import catalogue from '../../site/assets/products.json';
import { setParts, statusOf, isOn, cleanWhen, bannerFor, priceNow, codeText, perthToday, freePostText } from '../../site/assets/deals.js';
import { canSend } from './reminders.mjs';
import { publicRewards, codesOut } from './rewards.mjs';
import { cleanEmail } from './db.mjs';
import { configured, secretHeaders, URL_ } from './hq.mjs';
import { unimported } from './stock.mjs';
import { cleanVote, cleanHunt, huntCodes, cleanMeter, cleanWall } from './fun.mjs';
import { cleanRange, mergeRange, picsOf } from '../../site/assets/range.js';
import { popularNow } from '../../site/assets/finder.js';
import { TONES, SECTIONS } from '../../site/assets/site.js';

const images = catalogue.types.flatMap(t => [t.img, ...(t.more || [])]);
const text = (v, max) => String(v ?? '').trim().slice(0, max);
const day = v => /^\d{4}-\d{2}-\d{2}$/.test(v || '') ? v : '';
export const LINKS = ['index.html#shop', 'scent-finder.html', 'care.html', 'enquire.html', 'enquire.html?type=custom', 'index.html#club', 'index.html#bundles', 'index.html#markets', 'index.html#fragrances', 'build-a-bundle.html', 'send-photo.html', 'index.html#vote'];

export function cleanDeal(id, d, cat = catalogue) {
  const typeIds = cat.types.map(t => t.id);
  const deal = { id, qty: Math.floor(+d.qty), price: Math.round(+d.price * 100) / 100, mix: !!d.mix, on: !!d.on, start: cleanWhen(d.start), end: cleanWhen(d.end),
    types: (Array.isArray(d.types) ? d.types : []).filter(t => typeIds.includes(t)) };
  if (d.set && typeof d.set === 'object') {   // a set bundle
    const parts = setParts(d.set).filter(p => p.need);
    if (parts.length > 10 || parts.some(p => !(p.need > 0 && p.need <= 20 && Number.isInteger(p.need)) || p.ids.some(t => !typeIds.includes(t)) || new Set(p.ids).size !== p.ids.length)) return null;
    deal.set = Object.fromEntries(parts.map(p => [p.ids.join('|'), p.need]));
    deal.name = text(d.name, 40); deal.types = [...new Set(parts.flatMap(p => p.ids))]; deal.qty = Object.values(deal.set).reduce((a, n) => a + n, 0); deal.mix = true; deal.created = +d.created || 0;
    if (!deal.name || deal.qty < 2) return null;
  }
  return deal.qty >= 1 && deal.qty <= 100 && deal.price > 0 && deal.types.length ? deal : null;
}
const PHOTO = /^[a-z0-9]{6,40}$/, okLink = (l, cat) => LINKS.includes(l) || cat.types.some(t => l === 'product.html?type=' + t.id) || /^index\.html#b-[\w-]{3,60}$/.test(l || '') || cat.scents.some(s => l === 'scent-finder.html?scent=' + encodeURIComponent(s));
export function cleanBanner(id, b, cat = catalogue) {
  const x = { id, place: b.place === 'home' ? 'home' : 'bar', title: text(b.title, 120), text: text(b.text, 300), button: text(b.button, 40),
    link: okLink(b.link, cat) ? b.link : '', photo: PHOTO.test(b.photo || '') ? b.photo : '', look: b.look === 'over' ? 'over' : 'side', tone: TONES[b.tone] ? b.tone : '', img: images.includes(b.img) ? b.img : '', on: !!b.on, start: cleanWhen(b.start), end: cleanWhen(b.end), created: +b.created || 0 };
  return x.title ? x : null;
}
export function cleanCoupon(id, c) {
  const x = { id, code: codeText(c.code), kind: c.kind === 'amount' ? 'amount' : 'percent', value: Math.round(+c.value * 100) / 100, min: Math.max(0, Math.round(+c.min * 100) / 100 || 0),
    limit: Math.max(0, Math.floor(+c.limit) || 0), stack: !!c.stack, reward: !!c.reward, on: !!c.on, start: cleanWhen(c.start), end: cleanWhen(c.end) };
  return x.code.length >= 3 && x.value > 0 && (x.kind === 'amount' || x.value <= 90) ? x : null;
}
// The free postage offer, if it's live now: { over, text }
export function cleanFreePost(f) {
  const over = Math.round(Number(f.over ?? NaN) * 100) / 100;
  return over >= 0 && over <= 10000 && statusOf({ on: !!f.on, start: cleanWhen(f.start), end: cleanWhen(f.end) }) === 'live' ? { over, text: freePostText({ over }) } : null;
}
// The live coupon of Tara's for what a shopper typed, or null. Always null while the coupon box is hidden in HQ.
// Codes that belong to one shopper are in rewards.mjs.
export const findCode = (promos, typed) => promos.ownCodes && codeText(typed) && promos.codes.find(c => c.code === codeText(typed)) || null;

// The wording Tara changes in HQ > Website wording. Anything blank is left out, and the page keeps its own words or hides that spot.
const WORDS = { strip: 140, heading: 90, intro: 300, posting: 300 };
export function cleanWords(w) {
  const x = Object.fromEntries(Object.entries(WORDS).map(([k, max]) => [k, text(w[k], max)])), insta = text(w.instagram, 60).replace(/^.*instagram\.com\//i, '').replace(/^@/, '').replace(/[/?].*$/, '');
  if (/^[\w.]{1,30}$/.test(insta)) x.instagram = insta;
  const fb = text(w.facebook, 120).replace(/^.*facebook\.com\//i, '').replace(/^@|\/$/g, ''), tt = text(w.tiktok, 60).replace(/^.*tiktok\.com\//i, '').replace(/^@/, '').replace(/[/?].*$/, ''), ph = text(w.phone, 20);
  if (/^([\w.-]{1,80}|profile\.php\?id=\d{1,20})$/.test(fb)) x.facebook = fb;
  if (/^[\w.]{1,30}$/.test(tt)) x.tiktok = tt;
  if (/^[\d+() ]{8,20}$/.test(ph)) x.phone = ph;
  x.email = cleanEmail(w.email);
  return Object.fromEntries(Object.entries(x).filter(([, v]) => v));
}
// The pages' other wording, photos and hidden sections (HQ > Wording and photos). Spots a page doesn't have are simply ignored there.
export function cleanSite(s) {
  const some = (o, f) => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).filter(([k]) => /^[a-z]+(-[a-z0-9]+)*$/.test(k) && k.length <= 60).slice(0, 250).map(([k, v]) => [k, f(v)]).filter(([, v]) => v));
  return { t: some(s.t, v => text(v, 1500)), p: some(s.p, v => v && PHOTO.test(v.id || '') ? { id: v.id, alt: text(v.alt, 160) } : null), off: Object.keys(SECTIONS).filter(k => !isOn({ ...(s.when || {})[k], on: !(Array.isArray(s.off) && s.off.includes(k)) })) };
}
// Markets still to come, soonest first
export const cleanMarkets = (rows, now) => rows.map(m => ({ date: day(m.date), name: text(m.name, 80), place: text(m.place, 80), time: text(m.time, 40) }))
  .filter(m => m.date >= now && m.name).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 6);
// An ABN only shows if its check digits add up, so a typo never reaches the website
export function cleanAbn(v) {
  const d = String(v ?? '').replace(/\D/g, '');
  if (d.length !== 11 || [10, 1, 3, 5, 7, 9, 11, 13, 15, 17, 19].reduce((a, w, i) => a + w * (d[i] - (i ? 0 : 1)), 0) % 89) return '';
  return d.replace(/^(..)(...)(...)(...)$/, '$1 $2 $3 $4');
}

// Prices, photos and stock from HQ, for the products that differ from products.json:
// { photos:{type id: main photo}, pics:{type id: all its photos, main first}, blurbs:{type id: description}, products:{id:{price, was, out, left}} }
// Sold out only counts once Tara has counted that product in HQ. left is only given when it's low.
export function shopFrom(rows, sold = {}, cat = catalogue) {
  const typeIds = cat.types.map(t => t.id);
  const of = c => Object.fromEntries(rows.filter(x => x.collection === c).map(x => [x.id, x.data || {}])), set = of('shop'), hq = of('products');
  const shop = { photos: {}, blurbs: {}, products: {} };
  for (const t of typeIds) if (text((set[t] || {}).blurb, 400)) shop.blurbs[t] = text(set[t].blurb, 400);
  for (const t of cat.types) {
    const list = picsOf(t, set[t.id]); if (list[0] !== t.img) shop.photos[t.id] = list[0];
    if (list.join() !== [t.img, ...(t.more || [])].join()) (shop.pics ||= {})[t.id] = list;
  }
  for (const [id, p] of Object.entries(cat.products)) {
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

// What's live right now: { deals, bar, home, remind, pickup, finder, coupons, codes, shop }. codes are the live coupons: never send them to the shop.
// finder: whether the scent finder shows. coupons: whether the cart has a coupon box. ownCodes: whether Tara's own codes work. settings: HQ's settings, never sent to the shop.
// video: whether the home page video plays. words, markets, abn: from HQ. gift: whether the cart takes a gift note (the "This is a gift" tick is always there). freePost: the free postage offer. postage: Tara's postage costs, never sent to the shop. notify: whether sold-out products offer an email when they're back. remind: whether the cart offers a reminder email. pickup: whether shoppers can choose local pickup. Throws if the database can't be reached.
export async function livePromos() {
  if (!configured()) return { deals: [], bar: null, home: null, remind: false, pickup: false, finder: true, coupons: false, ownCodes: false, settings: null, codes: [], words: {}, markets: [], abn: '', site: null, range: null, cat: mergeRange(catalogue), gift: false, freePost: null, rewards: null, postage: null, video: false, move: true, explore: true, popular: popularNow(), giftbox: false, light: true, vote: null, hunt: null, meter: null, wall: null, notify: false, shop: { photos: {}, products: {} } };
  const [r, sold] = await Promise.all([fetch(`${URL_()}/rest/v1/docs?select=collection,id,data&collection=in.(deals,banners,coupons,markets,config,shop,products,wall)`, { headers: secretHeaders(), signal: AbortSignal.timeout(5000) }), unimported()]);
  if (!r.ok) throw new Error('promos ' + r.status);
  const rows = await r.json();
  const conf = id => (rows.find(x => x.collection === 'config' && x.id === id) || {}).data;
  const range = cleanRange(conf('range')), cat = mergeRange(catalogue, range);
  const pick = (c, clean) => rows.filter(x => x.collection === c).map(x => clean(x.id, x.data || {}, cat)).filter(Boolean);
  const rewards = publicRewards(conf('settings')), ownCodes = isOn(conf('coupons')), coupons = ownCodes || codesOut(conf('settings')) || huntCodes(conf('hunt'));   // emailed codes need the box too
  const finder = isOn(conf('scentFinder'), true);
  const freePost = cleanFreePost(conf('freePost') || {});
  const site = cleanSite(conf('site') || {}), deals = pick('deals', cleanDeal).filter(d => statusOf(d) === 'live'), markets = cleanMarkets(rows.filter(x => x.collection === 'markets').map(x => x.data || {}), perthToday());
  const hunt = cleanHunt(conf('hunt')), wall = !isOn(conf('wall'), true) ? null : cleanWall(rows.filter(x => x.collection === 'wall'));
  // Never a button to something that isn't showing
  const gone = l => l === 'scent-finder.html' && !finder || l === 'build-a-bundle.html' && !isOn(conf('giftbox')) || l === 'send-photo.html' && !wall || l === 'index.html#vote' && !cleanVote(conf('vote')) || l === 'index.html#markets' && !markets.length || l === 'index.html#club' && site.off.includes('club') || l === 'index.html#bundles' && !deals.some(d => d.set) || l.startsWith('index.html#b-') && !deals.some(d => d.set && l === 'index.html#b-' + d.id);
  const banners = pick('banners', cleanBanner).map(b => gone(b.link) ? { ...b, link: 'index.html#shop', button: '' } : b).filter(b => b.id !== 'ban-post' || freePost);   // the ready-made free postage banner comes down with the offer
  return { deals, bar: bannerFor('bar', banners), home: bannerFor('home', banners), remind: isOn(conf('cartEmail')) && canSend(), pickup: isOn(conf('pickup')), finder, coupons, ownCodes,
    words: cleanWords(conf('words') || {}), markets, abn: cleanAbn((conf('settings') || {}).abn),
    site, gift: isOn(conf('gift')), freePost, rewards, settings: conf('settings') || null, postage: conf('postage') || null, video: isOn(conf('video')), move: isOn(conf('movement'), true), explore: isOn(conf('explore'), true), popular: popularNow(conf('popular')), giftbox: isOn(conf('giftbox')), light: isOn(conf('light'), true), vote: cleanVote(conf('vote')), hunt: hunt && { round: hunt.round, items: hunt.items, words: hunt.words }, meter: freePost ? cleanMeter(conf('meter')) : null, wall, notify: canSend(), codes: pick('coupons', cleanCoupon).filter(c => statusOf(c) === 'live'), shop: shopFrom(rows, sold, cat), range, cat,
    saleDates: Object.fromEntries(rows.filter(x => x.collection === 'shop').map(x => [x.id, { start: cleanWhen((x.data || {}).start), end: cleanWhen((x.data || {}).end) }])) };   // for the Google list only, never sent to the shop
}
