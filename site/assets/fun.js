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

/* ---- the hunt: one small thing hidden on each of a few pages, and one code for finding them all. It's a surprise, so nothing
   mentions it until someone taps one. Only that tap opens the little window. ---- */
function hunt(h) {
  const KEY = 'cocolime-hunt', keys = Object.keys(h.items), page = (location.pathname.split('/').pop() || 'index').replace(/\.html$/, ''), $$ = n => CL.money(n).replace('.00', '');
  let me = kept(KEY), box = null, now = '', again = false, problem = '', asking = false; if (!me || me.round !== h.round) me = { round: h.round, device: crypto.randomUUID(), found: [], code: null };
  const left = () => keys.filter(k => !me.found.includes(k)).length, name = k => ITEMS[k].name.toLowerCase(), day = d => new Date(d + 'T00:00').toLocaleDateString('en-AU', { day: 'numeric', month: 'long' });
  const say = t => esc(t.replace(/\{item\}/g, name(now)).replace(/\{left\}/g, left()));
  const code = c => c.used ? '<p>You’ve used your secret code. Thanks for playing.</p>' : `<p>${say(h.words.prize)}</p><div class="secret"><code>${esc(c.code)}</code><button type="button" class="btn" data-copy>Copy</button></div><p class="small">${$$(c.off)} off when you spend ${$$(c.min)} or more on full-price items. Use it once, by ${day(c.end)}. It’s ready in your cart.</p>`;
  function draw() {
    if (!box || !box.open) return; const done = !left();
    box.querySelector('.huntsay').innerHTML = `<h2 id="hunt-h" tabindex="-1">${say(again ? h.words.again : done ? h.words.all : h.words.found)}</h2>` + (!done ? `<p>${say(h.words.more)}</p>` : me.code ? code(me.code) : problem ? `<p>${esc(problem)}</p><div class="secret"><button type="button" class="btn" data-try>Try again</button></div>` : '<p>Getting your code…</p>');
  }
  function open(k) {
    now = k;
    if (!box) {
      box = Object.assign(document.createElement('dialog'), { className: 'huntpop', innerHTML: '<button type="button" class="shut" data-shut aria-label="Close"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19"/></svg></button><div class="pic"></div><div class="huntsay" aria-live="polite"></div><button type="button" class="btn ghost" data-shut>Keep looking around</button>' });
      box.setAttribute('aria-labelledby', 'hunt-h'); document.body.append(box);
      box.onclick = async e => {
        if (e.target === box || e.target.closest('[data-shut]')) return box.close();   // the dark part around it closes it too
        if (e.target.closest('[data-try]')) return claim();
        const c = e.target.closest('[data-copy]'); if (c) { try { await navigator.clipboard.writeText(me.code.code); c.textContent = 'Copied'; } catch { c.textContent = 'Hold the code to copy'; } }
      };
    }
    box.querySelector('.pic').innerHTML = ITEMS[k].art; box.showModal(); draw(); box.querySelector('h2').focus();
  }
  async function claim() {
    if (me.code || asking || left()) return; asking = true; problem = ''; draw();
    try { me.code = await send({ op: 'hunt', round: h.round, found: me.found, device: me.device }); keep(KEY, me); try { if (!sessionStorage.getItem('cocolime-code')) sessionStorage.setItem('cocolime-code', me.code.code); } catch {} }
    catch (e) { problem = e.message; }
    asking = false; draw();
  }
  for (const k of keys.filter(k => h.items[k] === page)) {
    const at = spot(document, page, k); if (!at) continue;
    const b = Object.assign(document.createElement('button'), { type: 'button', className: 'hid', innerHTML: ITEMS[k].art }); b.setAttribute('aria-label', ITEMS[k].name); b.setAttribute('aria-haspopup', 'dialog'); at.append(b);
    b.onclick = () => { again = me.found.includes(k); if (!again) { me.found.push(k); keep(KEY, me); } open(k); claim(); };
  }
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
