// Explore the scents, in Our fragrances on the home page: tap or swipe a fragrance to see a candle, what's in the scent and how it smells.
// The website and HQ's preview both use this. Each fragrance has three photo spots Tara can change in HQ: scent-<name>-c (candle), -1 and -2 (ingredients).
import { slug } from './range.js';
import { photoUrl } from './site.js';
const DIR = 'assets/img/scents/';
// The medium tin's sticker says Persian Lime & Lemongrass, so that photo only goes with that fragrance.
const CANDLE = { monaco: ['black-monaco.jpg', 'Black Monaco candle with its gift box'], large: ['large-tin.jpg', 'Large Tin candle with its gift box'], board: ['large-tin-board.jpg', 'Large Tin candle on a wooden board with its gift box'], medium: ['medium-tin.jpg', 'Medium Tin candle with its gift box'] };
const PICS = {
  'black-raspberry': ['monaco', 'Raspberries', 'Blackberries'],
  'caramel-vanilla': ['large', 'Caramel poured from a spoon', 'Vanilla pods'],
  'grapefruit-and-lime': ['monaco', 'Grapefruit pieces', 'Fresh limes'],
  'island-spa': ['board', 'Orange slices', 'Green apples being washed'],
  'lychee-and-black-tea': ['monaco', 'Fresh lychees, one peeled', 'A cup of black tea'],
  'passionfruit-and-lime': ['board', 'Cut passionfruit', 'Fresh coconut'],
  'persian-lime-and-lemongrass': ['medium', 'Limes, one cut in half', 'Lemongrass']
};
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// The three photo spots of a fragrance: what each is called in HQ and the photo it starts with. Fragrances added in HQ start with a candle only.
export function spotsOf(name) {
  const s = slug(name), x = PICS[s], c = CANDLE[x ? x[0] : 'monaco'];
  return [{ key: `scent-${s}-c`, name: name + ', candle', src: DIR + c[0], alt: c[1] },
    ...[1, 2].map(i => ({ key: `scent-${s}-${i}`, name: `${name}, ingredient ${i}`, src: x ? `${DIR}${s}-${i}.jpg` : '', alt: x ? x[i] : '' }))];
}
// pics: Tara's own photos, {spot: {id, alt}}
export function photosOf(name, pics = {}, url = photoUrl) {
  const all = spotsOf(name).map(x => pics[x.key] ? { ...x, src: url(pics[x.key].id), alt: pics[x.key].alt || '', own: true } : x).filter(x => x.src), first = all.find(x => /-1$/.test(x.key)) || all[1] || all[0];
  return { all, small: !first.own && /-1$/.test(first.key) ? first.src.replace('-1.jpg', '-s.jpg') : first.src };
}
const arrow = d => `<svg aria-hidden="true" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><path d="${d}"/></svg>`;
// Fills box with scents, [{name, about, pop}] (pop: the "Popular" label, if it has one), starting on number at. Returns show(number).
export function explore(box, scents, { pics, url, at = 0 } = {}) {
  const P = scents.map(s => photosOf(s.name, pics, url)), $ = s => box.querySelector(s);
  $('.expic').innerHTML = P.map(({ all }) => `<div class="n${all.length}">${all.map(x => `<img data-src="${esc(x.src)}" data-p="${x.key}" alt="${esc(x.alt)}" loading="lazy" draggable="false">`).join('')}</div>`).join('')
    + `<button type="button" class="prev" aria-label="Previous scent">${arrow('M12 4l-6 6 6 6')}</button><button type="button" class="next" aria-label="Next scent">${arrow('M8 4l6 6-6 6')}</button>`;
  $('.expick').innerHTML = scents.map((s, i) => `<button type="button"><img src="${esc(P[i].small)}" alt="" loading="lazy" width="64" height="64">${esc(s.name)}${s.pop ? ` <span class="pop">${esc(s.pop)}</span>` : ''}</button>`).join('');
  $('.extext').innerHTML = '<h3></h3><p></p>';
  const slides = [...box.querySelectorAll('.expic>div')], picks = [...$('.expick').children], row = $('.expick'), text = $('.extext'), wrap = k => (k + scents.length) % scents.length;
  let now = 0;
  const show = (k, tapped) => {
    now = wrap(k);
    for (const i of [now, wrap(now + 1), wrap(now - 1)]) slides[i].querySelectorAll('img[data-src]').forEach(e => { e.src = e.dataset.src; e.removeAttribute('data-src'); });   // only the ones about to be seen
    slides.forEach((e, i) => { e.classList.toggle('on', i === now); e.setAttribute('aria-hidden', i !== now); });
    picks.forEach((e, i) => e.setAttribute('aria-pressed', i === now));
    text.children[0].textContent = scents[now].name; text.children[1].textContent = scents[now].about || '';
    $('.exshop').href = 'scent-finder.html?scent=' + encodeURIComponent(scents[now].name);
    if (!tapped) return;
    text.classList.remove('exin'); void text.offsetWidth; text.classList.add('exin');
    row.scrollTo({ left: picks[now].offsetLeft - row.offsetLeft - (row.clientWidth - picks[now].offsetWidth) / 2, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
  };
  picks.forEach((b, i) => b.onclick = () => show(i, true));
  $('.prev').onclick = () => show(now - 1, true); $('.next').onclick = () => show(now + 1, true);
  const pic = $('.expic'); let x = null;
  pic.onpointerdown = e => { x = e.clientX; }; pic.onpointercancel = () => { x = null; };
  pic.onpointerup = e => { if (x !== null && Math.abs(e.clientX - x) > 40) show(now + (e.clientX < x ? 1 : -1), true); x = null; };
  show(at);
  return show;
}
