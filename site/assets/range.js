// The range: products.json with what Tara changed in HQ on top. Used by the shop pages, HQ and the checkout functions, so they always agree.
// What HQ saves (config document "range"):
//   { order:[type ids], scents:[added fragrances], hide:{types:[], scents:[], products:[]},
//     types:{type id:{added, name, kind, size, detail, weight, dims:[l, w, h], price, blurb, boxed}} }
// A product type's id never changes, even if it's renamed, so old orders, deals and stock stay matched.
const text = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const arr = v => Array.isArray(v) ? v : [], ids = v => arr(v).filter(x => typeof x === 'string' && x.length <= 80).slice(0, 400);
export const slug = s => text(s, 60).toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const KINDS = ['Tin', 'Jar', 'Diffuser', 'Other'];
export const WRAP = 1.5;   // bubble wrap added to each side, as in settings.mjs
// Will one of these, wrapped, go in Australia Post's biggest box?
export const canPost = (dims, grams) => { const d = dims.map(x => x + WRAP).sort((a, b) => b - a); return grams <= 4850 && d[0] <= 44 && d[1] <= 27.7 && d[2] <= 16.8 && d[0] * d[1] * d[2] <= 14100; };

export function cleanRange(r) {
  r = r && typeof r === 'object' ? r : {}; const types = {}, hide = r.hide || {};
  for (const [id, t] of Object.entries(r.types || {}).slice(0, 40)) {
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id) || id.length > 50 || !t || typeof t !== 'object') continue;
    const x = {}, dims = arr(t.dims).map(Number);
    for (const [k, max] of [['name', 40], ['size', 40], ['detail', 400], ['blurb', 400]]) if (text(t[k], max)) x[k] = text(t[k], max);
    if (KINDS.includes(t.kind)) x.kind = t.kind;
    if (dims.length === 3 && dims.every(n => n > 0) && +t.weight > 0 && canPost(dims, +t.weight)) { x.dims = dims; x.weight = Math.round(+t.weight); }
    if (+t.price > 0 && +t.price < 10000) x.price = Math.round(+t.price * 100) / 100;
    if (t.added) { if (!x.name || !x.dims || !x.price) continue; x.added = true; x.boxed = !!t.boxed; }
    types[id] = x;
  }
  return { order: ids(r.order), scents: [...new Set(arr(r.scents).map(s => text(s, 40)).filter(slug))].slice(0, 60), types, hide: { types: ids(hide.types), scents: ids(hide.scents), products: ids(hide.products) } };
}
// all: keep what's hidden, marked hide, for HQ. Without it, hidden things simply aren't there.
export function mergeRange(base, set, all) {
  const r = cleanRange(set), sizes = (a, b) => a.weight === b.weight && a.dims.join() === b.dims.join();
  const scents = [...base.scents, ...r.scents.filter(s => !base.scents.some(b => slug(b) === slug(s)))], rank = t => { const i = r.order.indexOf(t.id); return i < 0 ? 999 : i; };
  // pack: the name the hand-packed orders and padded mailers go by. None once the size changes, so those no longer apply.
  const types = [...base.types.map(t => { const x = { ...t, ...r.types[t.id], price: t.price }; return { ...x, pack: sizes(t, x) ? t.name : '' }; }),
    ...Object.entries(r.types).filter(([id, t]) => t.added && !base.types.some(b => b.id === id)).map(([id, t]) => ({ key: id, kind: 'Other', size: '', blurb: '', ...t, id, img: 'logo.png', pos: 'center', pack: '' }))].sort((a, b) => rank(a) - rank(b));
  const products = {};
  for (const t of types) for (const s of scents) {
    const id = t.key + '-' + slug(s); if (products[id]) continue;
    const hide = r.hide.types.includes(t.id) || r.hide.scents.includes(s) || r.hide.products.includes(id);
    if (all || !hide) products[id] = { type: t.id, scent: s, name: t.name + ' – ' + s, price: (base.products[id] || t).price, ...(hide ? { hide } : {}) };
  }
  const seen = (k, v) => Object.values(products).some(p => !p.hide && p[k] === v);
  const out = { scents: scents.filter(s => all || seen('scent', s)), types: types.filter(t => all || seen('type', t.id)).map(t => all && !seen('type', t.id) ? { ...t, hide: true } : t), products };
  return all || out.types.length ? out : mergeRange(base, { ...set, hide: {} });   // never an empty shop
}
// A product's photos in order, the main one first. Each is a file in assets/img or the id of one uploaded in HQ.
// row is what HQ saved for the product: pics (the whole list), or only photo (its main photo) from before there could be more.
export const MOSTPICS = 6, isUpload = v => typeof v === 'string' && /^[a-z0-9]{6,40}$/.test(v);
export function picsOf(t, row = {}) {
  const own = [t.img, ...(t.more || [])], start = [isUpload(row.photo) ? row.photo : t.img, ...(t.more || [])];
  const list = arr(row.pics).filter((v, i, a) => (isUpload(v) || own.includes(v)) && a.indexOf(v) === i).slice(0, MOSTPICS);
  return list.length ? list : start;
}
export const picPath = v => isUpload(v) ? '.netlify/functions/photo?id=' + v : 'assets/img/' + v;
const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
export const inWords = n => WORDS[n] || String(n);
