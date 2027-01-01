// The fun extras on the shop: light the candle, the scent vote, the hunt, customer photos and the cart's filling candle.
// Each has a switch in HQ > Fun extras. This file is only loaded when something needs it.
import { ITEMS, spot } from './hunt.js';
const $ = id => document.getElementById(id), { esc } = CL, still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const keep = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } }, kept = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
export async function send(body) {
  let r; try { r = await fetch('/api/fun', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); } catch { throw new Error('We couldn’t reach our website just now. Please try again.'); }
  const d = await r.json().catch(() => ({})); if (!r.ok || d.error) throw Object.assign(new Error(d.error || (r.status === 429 ? 'That’s a lot of tries. Please wait a minute and try again.' : 'That didn’t work. Please try again in a minute.')), { status: r.status }); return d;
}
let shown = false;
export function showFun(p) {
  if (shown) return; shown = true;   // product pages ask twice
  const jump = location.hash.length > 1 && $(location.hash.slice(1)), was = jump && jump.hidden;
  if ($('light')) { if (p.light) light(); if (p.vote) vote(p.vote); if ((p.wall || []).length) wall(p.wall); }
  if (p.hunt) hunt(p.hunt);
  if (jump && was && !jump.hidden && performance.now() < 5000) jump.scrollIntoView();   // it wasn't there yet when the page opened
}

/* ---- light the candle: the page goes dark and warm while it burns ---- */
function light() {
  const box = $('light'), pic = box.querySelector('.candle'), img = pic.querySelector('img'), b = box.querySelector('.btn'); let c = null, loading = null, on = false;
  try { if (!document.createElement('canvas').getContext('webgl')) return; } catch { return; }
  const dim = Object.assign(document.createElement('div'), { id: 'dim' }); document.body.append(dim); box.hidden = false;
  const ready = () => loading ||= (async () => { img.loading = 'eager'; await img.decode(); const { candle } = await import('./light.js'), cv = document.createElement('canvas'); cv.setAttribute('aria-hidden', 'true'); pic.append(cv); c = candle(img, cv, still()); if (!c) { cv.remove(); box.hidden = true; } })().catch(() => { loading = null; });
  const set = async v => { if (v) await ready(); if (v && !c) return; on = v; c && c.set(v); b.setAttribute('aria-pressed', v); box.classList.toggle('lit', v); dim.classList.toggle('on', v); };
  b.onclick = () => set(!on); pic.onclick = () => set(!on);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && on) set(false); });
  new IntersectionObserver(([e]) => { if (e.isIntersecting) ready(); }, { rootMargin: '300px' }).observe(pic);
  new IntersectionObserver(([e]) => { if (!e.isIntersecting && on) set(false); }, { threshold: .2 }).observe(pic);   // scrolling away brings the lights back up
}

/* ---- vote for the next scent: one go for each browser ---- */
function vote(v) {
  const box = $('vote'), KEY = 'cocolime-vote'; let mine = (kept(KEY) || {})[v.poll] || '';
  box.innerHTML = `<div class="votebox"><h2>${esc(v.q)}</h2>${v.text ? `<p class="mute">${esc(v.text)}</p>` : ''}<div class="votes">${v.options.map(o => `<button type="button" data-o="${o.id}" aria-pressed="false"><b>${esc(o.name)}</b>${o.about ? `<span class="mute small">${esc(o.about)}</span>` : ''}</button>`).join('')}</div><p role="status"></p></div>`;
  const say = box.querySelector('[role=status]'), draw = () => box.querySelectorAll('button').forEach(b => { b.disabled = !!mine; b.setAttribute('aria-pressed', b.dataset.o === mine); });
  const thanks = () => { const o = v.options.find(o => o.id === mine); say.textContent = o ? `Thanks for voting. You picked ${o.name}.` : 'Thanks for voting.'; };
  draw(); if (mine) thanks(); box.hidden = false;
  box.onclick = async e => { const b = e.target.closest('button'); if (!b || mine) return; mine = b.dataset.o; draw(); say.textContent = 'Saving your vote…';
    try { await send({ op: 'vote', poll: v.poll, option: mine }); keep(KEY, { [v.poll]: mine }); thanks(); } catch (x) { mine = ''; draw(); say.textContent = x.message; } };
}

/* ---- the hunt: one small thing hidden on each of a few pages, and one code for finding them all ---- */
function hunt(h) {
  const KEY = 'cocolime-hunt', keys = Object.keys(h.items), $$ = n => CL.money(n).replace('.00', '');
  let me = kept(KEY); if (!me || me.round !== h.round) me = { round: h.round, device: crypto.randomUUID(), found: [], code: null };
  const left = () => keys.filter(k => !me.found.includes(k)), count = () => `${keys.length - left().length} of ${keys.length} found`, day = d => new Date(d + 'T00:00').toLocaleDateString('en-AU', { day: 'numeric', month: 'long' });
  const terms = `The code takes ${$$(h.off)} off when you spend ${$$(h.min)} or more on full-price items. It works once, within 7 days of finding them all.`;
  const code = c => `<div class="secret"><code>${esc(c.code)}</code><button type="button" class="btn" data-copy>Copy</button></div><p class="small">${$$(c.off)} off when you spend ${$$(c.min)} or more on full-price items. Use it once, by ${day(c.end)}. It’s ready in your cart.</p>`;
  const panel = $('hunt'), page = (location.pathname.split('/').pop() || 'index').replace(/\.html$/, ''), cards = new Set(); let problem = '', asking = false;
  const inside = () => me.code ? me.code.used ? '<p>You’ve used your secret code. Thanks for playing.</p>' : '<p><b>You found them all. Here’s your secret code.</b></p>' + code(me.code) : left().length ? '' : problem ? `<p>${esc(problem)}</p><div class="secret"><button type="button" class="btn" data-again>Try again</button></div>` : '<p>You found them all. Getting your code…</p>';
  function draw() {
    if (panel) { panel.innerHTML = `<div class="huntbox"><h2>${esc(h.title)}</h2><p>${esc(h.text)}</p><ul class="finds">${keys.map(k => `<li${me.found.includes(k) ? ' class="got"' : ''}><i>${ITEMS[k].art}</i>${ITEMS[k].name}<span class="sr">${me.found.includes(k) ? ', found' : ', not found yet'}</span></li>`).join('')}</ul><p role="status"><b>${count()}</b></p>${inside() || `<p class="small mute">${terms}</p>`}</div>`; panel.hidden = false; }
    cards.forEach(c => c.innerHTML = inside());
  }
  async function claim() {
    if (me.code || asking || left().length) return; asking = true; problem = ''; draw();
    try { me.code = await send({ op: 'hunt', round: h.round, found: me.found, device: me.device }); keep(KEY, me); try { if (!sessionStorage.getItem('cocolime-code')) sessionStorage.setItem('cocolime-code', me.code.code); } catch {} }
    catch (e) { problem = e.message; }
    asking = false; draw();
  }
  draw();
  for (const k of keys.filter(k => h.items[k] === page)) {
    const at = spot(document, page, k); if (!at) continue;
    const b = Object.assign(document.createElement('button'), { type: 'button', className: 'hid', innerHTML: ITEMS[k].art }), name = ITEMS[k].name.toLowerCase(), label = () => { const got = me.found.includes(k); b.setAttribute('aria-label', got ? `You found the ${name}` : `A hidden ${name}`); b.setAttribute('aria-disabled', got); };
    label(); at.append(b);
    b.onclick = () => {
      if (me.found.includes(k)) return; me.found.push(k); keep(KEY, me); label(); draw();
      const done = !left().length, note = document.createElement(done ? 'div' : 'p'); note.className = done ? 'huntcard' : 'huntnote'; note.setAttribute('role', 'status'); at.after(note);
      if (done) { cards.add(note); claim(); } else note.innerHTML = `You found the ${name}. ${count()}. <a href="index.html#hunt">See what’s left</a>`;
    };
  }
  document.addEventListener('click', async e => { if (e.target.closest('[data-again]')) claim(); const c = e.target.closest('.secret [data-copy]'); if (c) { try { await navigator.clipboard.writeText(me.code.code); CL.toast('Copied'); } catch { CL.toast('Press and hold the code to copy it'); } } });
  claim();   // in case the code didn't arrive last time
}

/* ---- photos customers sent in, once Tara has said yes to them ---- */
function wall(list) {
  const box = $('wall'), some = list.slice(0, 8);
  box.querySelector('.wallpics').innerHTML = some.map(x => `<figure><img src="/.netlify/functions/photo?wall=${x.id}" alt="Photo from ${esc(x.name)}" loading="lazy"><figcaption>${x.words ? esc(x.words) + '<br>' : ''}<span class="mute">${esc(x.name)}</span></figcaption></figure>`).join('');
  box.querySelectorAll('img').forEach(i => i.onerror = () => { i.closest('figure').remove(); if (!box.querySelector('figure')) box.hidden = true; }); box.hidden = false;
}

/* ---- the cart's candle fills with wax as the order gets closer to free postage ---- */
export function fillMeter(box, part) {
  box.classList.toggle('on', part !== null); if (part === null) { const s = box.querySelector('svg'); if (s) s.remove(); return; }
  let s = box.querySelector('svg');
  if (!s) { box.insertAdjacentHTML('afterbegin', `<svg width="58" height="76" viewBox="0 0 58 76" aria-hidden="true"><defs>
    <clipPath id="mj"><path d="M9 25H49V65Q49 71 43 71H15Q9 71 9 65Z"/></clipPath>
    <linearGradient id="mw" x2="1"><stop stop-color="#e5d8bf"/><stop offset=".3" stop-color="#f8f0e0"/><stop offset="1" stop-color="#ddceb2"/></linearGradient>
    <radialGradient id="mf" cy=".72" r=".62"><stop stop-color="#fff6d8"/><stop offset=".5" stop-color="#ffcf70"/><stop offset="1" stop-color="#ee9230"/></radialGradient>
    <radialGradient id="mg"><stop stop-color="#ffc25e" stop-opacity=".55"/><stop offset="1" stop-color="#ffc25e" stop-opacity="0"/></radialGradient></defs>
    <circle class="lit" cx="29" cy="19" r="19" fill="url(#mg)"/><path d="M7.500 22H50.500V65Q50.500 73 42.500 73H15.500Q7.500 73 7.500 65Z" fill="#fff" stroke="#b9b9b9" stroke-width="1.200"/>
    <g clip-path="url(#mj)"><g class="wax"><rect x="9" y="33" width="40" height="40" fill="url(#mw)"/><ellipse cx="29" cy="33" rx="20" ry="2.600" fill="#fffaf0"/><path d="M29 33V26" stroke="#4a4038" stroke-width="1.500" stroke-linecap="round"/></g></g>
    <path d="M13 28V62" stroke="#fff" stroke-opacity=".75" stroke-width="2.200" stroke-linecap="round"/><path class="lit" d="M29 28.500C22.500 26.500 23 19.500 29 9C35 19.500 35.500 26.500 29 28.500Z" fill="url(#mf)"/></svg>`); s = box.querySelector('svg'); s.querySelector('.wax').style.transform = 'translateY(38px)'; s.getBoundingClientRect(); }
  s.querySelector('.wax').style.transform = `translateY(${(38 * (1 - part)).toFixed(1)}px)`; s.classList.toggle('full', part >= 1);
}
