/* Coco and Lime shop: shared helpers, catalogue and cart (kept in this browser). */
const CL = (() => {
  const KEY = 'cocolime-cart-v1';
  const money = n => '$' + (Math.round(n * 100) / 100).toFixed(2);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const tidy = n => money(n).replace('.00', '');   // price tags: $35, not $35.00
  let base = null;
  // The catalogue with HQ's current prices, photos and stock on top. If HQ can't be reached within a few
  // seconds, the shop shows its built-in prices, and checkout asks the shopper to check if they've changed.
  async function load(fresh) {
    base = base || fetch('assets/products.json').then(r => r.json());
    const [file, p] = await Promise.all([base, Promise.race([promos(fresh), new Promise(r => setTimeout(r, 3000, none))])]);
    const cat = p.range ? (await import('./range.js')).mergeRange(file, p.range) : structuredClone(file), shop = p.shop || { photos: {}, products: {} };
    for (const [id, x] of Object.entries(shop.products)) if (cat.products[id]) Object.assign(cat.products[id], x);
    for (const t of cat.types) {
      if (shop.blurbs && shop.blurbs[t.id]) t.blurb = shop.blurbs[t.id];
      const all = Object.values(cat.products).filter(p => p.type === t.id), prices = all.map(p => p.price);
      t.price = Math.min(...prices); t.from = prices.some(p => p !== t.price); t.was = !t.from && all[0].was || null;
      t.sale = all.some(p => p.was); t.out = all.every(p => p.out);
      const src = v => v.includes('.') ? 'assets/img/' + v : '/.netlify/functions/photo?id=' + v, main = shop.photos[t.id];
      t.pics = ((shop.pics || {})[t.id] || [main || t.img, ...(t.more || [])]).map((v, i) => ({ src: src(v), alt: (t.alts || {})[v] || (i ? t.name + ', photo ' + (i + 1) : ''), pos: v === t.img ? t.pos : 'center' }));
      t.src = src(main || t.img); if (main) t.pos = 'center';
    }
    return cat;
  }
  // x is a product or a product type: "$15 $18" with the old price crossed out while it's on sale
  const price = x => `${x.from ? 'From ' : ''}${tidy(x.price)}${x.was ? ` <s class="was"><span class="sr">Usually </span>${tidy(x.was)}</s>` : ''}`;
  // The "Popular" label for a fragrance, or '' (also once everything in it is sold out)
  const popOf = (p, cat, s) => p.popular && p.popular.scents.includes(s) && Object.values(cat.products).some(x => x.scent === s && !x.out) ? p.popular.word : '';
  // Live deals and banners from HQ. Resolves to none if they can't be reached.
  const none = { deals: [], bar: null, home: null };
  // The scent finder can be hidden in HQ. The last answer is remembered, so its links don't flash up on the next page.
  const FINDER = 'cocolime-no-finder', noFinder = off => document.documentElement.classList.toggle('no-finder', off);
  try { noFinder(localStorage.getItem(FINDER) === '1'); } catch {}
  let promoLoad = null;
  function promos(fresh) {
    if (!promoLoad || fresh) promoLoad = fetch('/.netlify/functions/promos' + (fresh ? '?t=' + Date.now() : '')).then(r => r.ok ? r.json() : none).catch(() => none);
    return promoLoad;
  }
  // The deal to show against a product type: the one with the fewest items to buy.
  // Leaves out a deal that no longer saves anything because the product is on sale for less.
  const dealsFor = (t, deals) => deals.filter(d => d.types.includes(t.id) && (d.set || d.mix || t.from || d.qty * t.price > d.price)).sort((a, b) => a.qty - b.qty);
  // Wording, markets, ABN and contact details from HQ. Spots with nothing to say stay hidden.
  function showWords(p) {
    const w = p.words || {}, all = s => document.querySelectorAll(s);
    all('[data-word]').forEach(e => { const v = w[e.dataset.word]; if (!v) return; e.textContent = v; e.hidden = false; const box = e.closest('[data-need]'); if (box) box.hidden = false; });
    if (w.strip) { const bar = document.querySelector('.bar'); if (bar) bar.textContent = w.strip; }
    if (w.email) all('main a[href^="mailto:"]').forEach(a => { a.href = 'mailto:' + w.email; a.textContent = w.email; });
    if (w.instagram) all('[data-insta]').forEach(a => { a.href = 'https://www.instagram.com/' + w.instagram + '/'; a.rel = 'noopener'; if (a.dataset.insta) a.textContent = '@' + w.instagram; a.hidden = false; const box = a.closest('[data-need]'); if (box) box.hidden = false; });
    if (p.rewards) all('[data-rw]').forEach(e => { const v = p.rewards[e.dataset.rw]; e.textContent = /^(points|join)$/.test(e.dataset.rw) ? v : e.dataset.rw === 'bday' ? v : '$' + (Number.isInteger(v) ? v : v.toFixed(2)); });
    if (p.rewards) all('[data-rwif]').forEach(e => e.hidden = e.dataset.rwif[0] === '!' ? !!p.rewards[e.dataset.rwif.slice(1)] : !p.rewards[e.dataset.rwif]);
    for (const [k, url] of [['facebook', 'https://www.facebook.com/'], ['tiktok', 'https://www.tiktok.com/@'], ['phone', 'tel:']]) if (w[k]) all(`[data-social="${k}"]`).forEach(a => { a.href = url + (k === 'phone' ? w[k].replace(/[^\d+]/g, '') : w[k]); if (k === 'phone') a.textContent = w[k]; else a.rel = 'noopener'; a.hidden = false; const box = a.closest('[data-need]'); if (box) box.hidden = false; });
    if (p.abn) all('[data-abn]').forEach(e => { e.textContent = ' · ABN ' + p.abn; e.hidden = false; });
    const m = document.getElementById('markets');
    if (m && (p.markets || []).length) {
      m.innerHTML = p.markets.map(x => { const [y, mo, d] = x.date.split('-'), when = new Date(+y, mo - 1, +d).toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long' }), rest = [x.place, x.time].filter(Boolean).map(esc).join(' · ');
        return `<p><b>${when}</b> · ${esc(x.name)}${rest ? ` · <span class="mute">${rest}</span>` : ''}</p>`; }).join('');
      m.closest('[data-need]').hidden = false;
    }
  }
  // The home page video plays silently over the main photo while it's switched on in HQ. Shoppers who ask their
  // device for less movement or less data keep the photo.
  function showVideo() {
    const box = document.getElementById('herophoto');
    if (!box || box.querySelector('video') || matchMedia('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData) return;
    const v = Object.assign(document.createElement('video'), { muted: true, loop: true, playsInline: true, autoplay: true, src: 'assets/video/home.mp4' }), b = document.createElement('button');
    v.setAttribute('muted', ''); v.setAttribute('aria-hidden', 'true'); v.tabIndex = -1; b.type = 'button'; b.hidden = true;
    const label = () => { b.setAttribute('aria-label', v.paused ? 'Play video' : 'Pause video'); b.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="${v.paused ? 'M7 4l13 8-13 8z' : 'M6 4h4v16H6zM14 4h4v16h-4z'}"/></svg>`; };
    v.onplaying = () => { v.classList.add('on'); b.hidden = false; label(); }; v.onpause = label; v.onerror = () => { v.remove(); b.remove(); };
    b.onclick = () => v.paused ? v.play().catch(() => {}) : v.pause();
    box.append(v, b); v.play().catch(() => {});
  }
  // Leaves sway a little, and photos further down the page fade in as they come into view
  function move() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !window.IntersectionObserver || document.documentElement.classList.contains('move')) return;
    document.documentElement.classList.add('move');
    import('./leaves.js').then(l => l.breeze()).catch(() => {});
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); setTimeout(() => e.target.classList.remove('rise', 'in'), 900); } }), { rootMargin: '0px 0px -6% 0px' });
    document.querySelectorAll('main .card, main figure, .bundle, main section img:not(.card img, figure img, .bundle img, .herologo)').forEach(e => { if (e.getBoundingClientRect().top > innerHeight) { e.classList.add('rise'); io.observe(e); } });
  }
  // A link from a Rewards email (?code=THANKS-ABC123) keeps the code ready for the cart
  function keepCode() {
    const c = (new URLSearchParams(location.search).get('code') || '').toUpperCase(); if (!/^[A-Z]+-[A-Z0-9]{6}$/.test(c)) return;
    try { sessionStorage.setItem('cocolime-code', c); } catch { return; }
    history.replaceState(null, '', location.pathname + location.hash); toast('Your code ' + c + ' is ready in your cart');
  }
  // What Tara changed about the pages in HQ. The last answer is remembered, so the next page starts out right.
  const SITE = 'cocolime-site';
  async function showPromos() {
    keepCode();
    const look = await import('./site.js'); let last = '';
    try { last = localStorage.getItem(SITE) || ''; if (last) look.applySite(document, JSON.parse(last)); } catch {}
    const p = await promos();
    if (p.site && JSON.stringify(p.site) !== last) { look.applySite(document, p.site); try { localStorage.setItem(SITE, JSON.stringify(p.site)); } catch {} }
    showWords(p);
    if (p.video) showVideo();
    if (p.move) move();
    document.querySelectorAll('[data-wall]').forEach(e => e.hidden = !p.wall);
    document.querySelectorAll('[data-giftbox]').forEach(e => e.hidden = !p.giftbox);
    if ('finder' in p) { noFinder(!p.finder); try { p.finder ? localStorage.removeItem(FINDER) : localStorage.setItem(FINDER, '1'); } catch {} }
    document.querySelectorAll('[data-freepost]').forEach(e => { e.textContent = p.freePost ? p.freePost.text + '. ' : ''; e.hidden = !p.freePost; });
    document.querySelectorAll('[data-pickup]').forEach(e => e.hidden = !p.pickup);   // wording about local pickup
    const bar = document.querySelector('.bar');
    if (p.bar && bar) look.stripBanner(bar, p.bar);
    else if (p.freePost && bar) bar.innerHTML = esc(p.freePost.text) + ' <a href="index.html#shop">Shop now</a>';
    const home = document.getElementById('homebanner');
    if (p.home && home) look.homeBanner(home, p.home, p.home.photo ? look.photoUrl(p.home.photo) : p.home.img ? 'assets/img/' + p.home.img : '');
    showBundles(p).catch(() => {});
    const cat = await load(); layRange(cat, await import('./range.js'));
    document.querySelectorAll('#scentlist a.pill').forEach(a => { const w = popOf(p, cat, a.textContent); if (w) a.insertAdjacentHTML('beforeend', ` <span class="pop">${esc(w)}</span>`); });
    if (p.explore) showExplore(cat, p).catch(() => {});
    const funHome = document.getElementById('light');
    if (p.hunt || funHome && (p.light || p.vote || (p.wall || []).length)) import('./fun.js').then(f => f.showFun(p)).catch(() => {});
    const cards = document.querySelectorAll('a.card[href*="type="]');
    if (!cards.length) return;
    const { dealLabel } = await import('./deals.js');
    cards.forEach(c => {
      const q = new URL(c.href).searchParams, t = cat.types.find(t => t.id === q.get('type')); if (!t) return;
      const x = Object.values(cat.products).find(p => p.type === t.id && p.scent === q.get('scent')) || t;   // some cards are for one fragrance
      const img = c.querySelector('img'), cost = c.querySelector('.row > b:last-child');
      if (img && img.getAttribute('src') !== t.src) { img.src = t.src; img.style.objectPosition = t.pos; }
      if (cost && (x.from || x.was || x.price !== parseFloat(cost.textContent.replace(/[^\d.]/g, '')))) cost.innerHTML = price(x);
      const tags = x.out ? ['Sold out'] : [...(x.was || x.sale ? ['Sale'] : []), ...dealsFor(t, p.deals).filter(d => !d.set).map(d => esc(dealLabel(d)))];
      if (tags.length && !c.querySelector('.dealtag')) c.insertAdjacentHTML('beforeend', `<span class="dealtag">${tags.join(' · ')}</span>`);
    });
  }
  // Puts the home page, menus and footer in step with the range: new products and fragrances, hidden ones gone, in HQ's order
  function layRange(cat, { inWords }) {
    const href = t => 'product.html?type=' + t.id, has = id => cat.types.some(t => t.id === id), typeOf = a => new URL(a.href).searchParams.get('type');
    document.querySelectorAll('a[href*="product.html?type="],a[href*="/product?type="]')   // Netlify shortens the links in our pages
      .forEach(a => { if (!has(typeOf(a))) a.remove(); });
    const grid = document.querySelector('#shop .grid'), tile = grid && grid.querySelector('.tile');
    if (grid) for (const t of cat.types) {
      let c = [...grid.querySelectorAll('a.card[href*="type="]')].find(a => typeOf(a) === t.id);
      if (!c) { c = Object.assign(document.createElement('a'), { className: 'card', href: href(t) }); c.innerHTML = `<img src="${esc(t.src)}" alt="${esc(t.name)}" style="object-position:${t.pos}" loading="lazy"><div class="row"><span><b style="font-size:17px"></b><br><span class="mute small"></span></span><b class="cost">${price(t)}</b></div>`; }
      const [b, s] = c.querySelectorAll('.row>span>b,.row>span>span'); if (b.textContent !== t.name) b.textContent = t.name; if (s.textContent !== t.size) s.textContent = t.size;
      grid.insertBefore(c, tile);
    }
    const foot = document.querySelector('footer .links');
    if (foot) for (const t of cat.types) { let a = [...foot.querySelectorAll('a')].find(a => typeOf(a) === t.id); if (!a) { a = Object.assign(document.createElement('a'), { href: href(t) }); foot.append(a); } a.textContent = t.name; }
    const pills = document.querySelector('#fragrances .pill')?.parentElement, want = cat.scents.join('|');
    if (pills && [...pills.children].map(a => a.textContent).join('|') !== want) pills.innerHTML = cat.scents.map(s => `<a class="pill" href="scent-finder.html?scent=${encodeURIComponent(s)}">${esc(s)}</a>`).join('');
    if (cat.scents.length !== 7) { const w = document.createTreeWalker(document.querySelector('main'), NodeFilter.SHOW_TEXT); while (w.nextNode()) { const n = w.currentNode, v = n.data.replace(/\bseven(?= (of our )?fragrances)/g, inWords(cat.scents.length)); if (v !== n.data) n.data = v; } }
  }
  // Explore the scents, switched in HQ. The plain list of fragrances stays if it's off or can't load.
  async function showExplore(cat, p) {
    const box = document.getElementById('explore'); if (!box || !box.hidden) return;
    const [{ explore }, d] = await Promise.all([import('./explore.js'), fetch('/.netlify/functions/finder').then(r => r.ok ? r.json() : Promise.reject()).catch(() => fetch('assets/scents.json').then(r => r.json()))]);
    const about = Object.fromEntries(d.scents.filter(s => !s.check).map(s => [s.name, s.about]));
    explore(box, cat.scents.map(name => ({ name, about: about[name], pop: popOf(p, cat, name) })), { pics: (p.site || {}).p });
    document.getElementById('scentlist').style.display = 'none'; box.hidden = false;
    const to = location.hash.length > 1 && document.getElementById(location.hash.slice(1)); if (to && performance.now() < 4000) to.scrollIntoView();   // the page just got longer
  }
  // Set bundles from HQ, on the home page: a fragrance for each item, then everything goes in the cart together
  async function showBundles(p) {
    const box = document.getElementById('bundles'), sets = (p.deals || []).filter(d => d.set);
    if (!box || !sets.length) return;
    const cat = await load(), { setText, setParts, dollars } = await import('./deals.js');
    const list = sets.map(d => ({ d, items: setParts(d.set).flatMap(({ ids, need }) => { const ts = ids.map(id => cat.types.find(t => t.id === id)); return Array.from({ length: need }, (_, i) => ({ ts, label: (ts.length > 1 ? 'Your choice' : ts[0].name) + (need > 1 ? ' ' + (i + 1) : '') })); }) }))
      .filter(b => b.items.reduce((a, i) => a + Math.max(...i.ts.flatMap(t => of(cat, t)).map(x => x.price)), 0) > b.d.price)   // not while sale prices beat it
      .sort((a, b) => (a.d.created || 0) - (b.d.created || 0) || a.d.price - b.d.price);
    if (!list.length) return;
    const wrap = box.querySelector('.bundles');
    wrap.innerHTML = list.map(({ d, items }, n) => {
      const pics = [...new Set(setParts(d.set).flatMap(s => s.ids))].map(id => cat.types.find(t => t.id === id));
      const opts = (t, pre = '') => of(cat, t).map(x => `<option value="${esc(x.id)}"${x.out ? ' disabled' : ''}>${pre}${esc(x.scent)}${x.out ? ' (sold out)' : ''}</option>`).join('');
      return `<form class="bundle" id="b-${esc(d.id)}" data-b="${n}"><div class="bpics n${Math.min(pics.length, 4)}">${pics.slice(0, 4).map(t => `<img src="${t.src}" alt="${esc(t.name)}" style="object-position:${t.pos}" loading="lazy">`).join('')}</div>
        <h3>${esc(d.name)}</h3><p class="mute">${esc(setText(d, cat.types))}</p><p class="bprice"></p>
        ${items.map((i, k) => `<label>${esc(i.label)}<select data-k="${k}">${i.ts.length > 1 ? i.ts.map(t => `<optgroup label="${esc(t.name)}">${opts(t, esc(t.name) + ', ')}</optgroup>`).join('') : opts(i.ts[0])}</select></label>`).join('')}
        <button class="btn" type="submit">Add to cart</button><p class="small badd" role="status"></p></form>`;
    }).join('');
    const chosen = f => [...f.querySelectorAll('select')].map(s => s.value);
    const draw = f => {
      const { d, items } = list[f.dataset.b], ids = chosen(f), b = f.querySelector('.btn'), out = items.some(i => i.ts.every(t => t.out)), normal = ids.reduce((a, id) => a + (cat.products[id] ? cat.products[id].price : 0), 0);
      b.disabled = out; b.textContent = out ? 'Sold out' : 'Add to cart';
      f.querySelector('.bprice').innerHTML = out || normal > d.price ? `<b>${dollars(d.price)}</b>${out ? '' : ` <s class="was"><span class="sr">Usually </span>${tidy(normal)}</s> <span class="dealtag">Save ${tidy(normal - d.price)}</span>`}` : `<b>${tidy(normal)}</b> <span class="mute">at today’s sale prices</span>`;
    };
    wrap.querySelectorAll('.bundle').forEach(f => {
      f.querySelectorAll('select').forEach(s => { const o = [...s.options].find(o => !o.disabled); if (o) s.value = o.value; });
      draw(f);
      f.onchange = () => { f.querySelector('.badd').textContent = ''; draw(f); };
      f.onsubmit = e => {
        e.preventDefault();
        const ids = chosen(f), want = {}, note = f.querySelector('.badd'); for (const id of ids) want[id] = (want[id] || 0) + 1;
        for (const [id, n] of Object.entries(want)) { const x = cat.products[id], have = (read().find(l => l.id === id) || {}).qty || 0;
          if (!x || x.out || x.left && have + n > x.left) { note.textContent = `We only have ${x && x.left || 0} of ${x ? x.name : 'that'} left${have ? ', and some are in your cart already' : ''}. Please choose another fragrance.`; return; } }
        for (const [id, n] of Object.entries(want)) add(id, n);
        note.innerHTML = 'Added. <a href="cart.html">Go to your cart</a>'; toast(list[f.dataset.b].d.name + ' added to your cart');
      };
    });
    box.hidden = false;
    if (/^#b(undles$|-)/.test(location.hash)) (document.getElementById(location.hash.slice(1)) || box).scrollIntoView();
  }
  // The code from the secret discount hunt, until it runs out or it's been used: { code, off, min, end }
  const HUNT = 'cocolime-hunt';
  function secret() { try { const c = JSON.parse(localStorage.getItem(HUNT) || '{}').code; return c && !c.used && c.end >= new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10) ? c : null; } catch { return null; } }
  function usedSecret() { try { const h = JSON.parse(localStorage.getItem(HUNT) || '{}'); if (h.code && h.code.code === sessionStorage.getItem('cocolime-code')) { h.code.used = true; localStorage.setItem(HUNT, JSON.stringify(h)); } } catch {} }
  const of = (cat, t) => Object.entries(cat.products).filter(([, x]) => x.type === t.id).map(([id, x]) => ({ ...x, id }));
  function read() {
    try { const c = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(c) ? c : []; } catch { return []; }
  }
  function write(cart) {
    try { localStorage.setItem(KEY, JSON.stringify(cart)); } catch {}
    badge();
  }
  // Counts visitors for HQ without knowing who anyone is. This browser remembers the day, week and month it was last
  // counted in, and sends "new today" and so on. The cart goes under a random number, with no name. See netlify/functions/seen.mjs.
  // Browsers that have opened HQ aren't counted.
  const SEEN = 'cocolime-seen', OWN = 'cocolime-own';
  const seen = { s: [], p: [] };
  function saw(step, type) {
    try {
      const now = new Date(Date.now() + 8 * 3600e3), day = now.toISOString().slice(0, 10), monday = new Date(now - (now.getUTCDay() + 6) % 7 * 864e5).toISOString().slice(0, 10);
      const was = JSON.parse(localStorage.getItem(SEEN) || '{}'), mine = was[step] || {};
      if (type) { const today = was.p && was.p.day === day ? was.p.ids : []; if (!today.includes(type)) { seen.p.push(type); was.p = { day, ids: [...today, type] }; } }
      else { for (const [k, v] of [['', day], ['w', monday], ['m', day.slice(0, 7)]]) if (mine[k] !== v) { seen.s.push(step + k); mine[k] = v; } was[step] = mine; }
      localStorage.setItem(SEEN, JSON.stringify(was));
    } catch {}
  }
  function tell() {
    try {
      if (navigator.webdriver || localStorage.getItem(OWN)) return;
      const items = read().map(l => ({ id: l.id, qty: l.qty })), sent = JSON.parse(localStorage.getItem(SEEN + '-cart') || 'null');
      const text = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10) + JSON.stringify(items); let cart = null;
      if (items.length) saw('c');
      if (items.length ? !sent || sent.text !== text : sent) {
        cart = { id: sent ? sent.id : crypto.randomUUID(), items };
        items.length ? localStorage.setItem(SEEN + '-cart', JSON.stringify({ id: cart.id, text })) : localStorage.removeItem(SEEN + '-cart');
      }
      if (!seen.s.length && !seen.p.length && !cart) return;
      navigator.sendBeacon('/api/seen', new Blob([JSON.stringify({ s: seen.s.splice(0), p: seen.p.splice(0), ...(cart ? { cart } : {}) })], { type: 'application/json' }));
    } catch {}
  }
  function startCounting() {
    let on = false;
    const begin = () => setTimeout(() => {   // a page that's opened and never looked at isn't a visit
      if (on || document.hidden) return; on = true;
      saw('v'); const type = /\/product(\.html)?$/.test(location.pathname) && new URLSearchParams(location.search).get('type'); if (type) saw('p', type);
      tell();
    }, 1500);
    begin();
    document.addEventListener('visibilitychange', () => { if (!document.hidden) begin(); else if (on) tell(); });
    addEventListener('pagehide', () => { if (on) tell(); });
  }
  function add(id, qty) {
    const cart = read(); const line = cart.find(l => l.id === id);
    if (line) line.qty += qty; else cart.push({ id, qty });
    write(cart);
  }
  function setQty(id, qty) {
    write(read().map(l => l.id === id ? { ...l, qty } : l).filter(l => l.qty > 0));
  }
  function count() { return read().reduce((a, l) => a + l.qty, 0); }
  function badge() { document.querySelectorAll('[data-cart-count]').forEach(e => e.textContent = count()); }
  function toast(t) {
    let e = document.getElementById('toast');
    if (!e) { e = document.createElement('div'); e.id = 'toast'; e.setAttribute('role', 'status'); document.body.append(e); }
    e.textContent = t; e.classList.add('on'); clearTimeout(e._t); e._t = setTimeout(() => e.classList.remove('on'), 2600);
  }
  // Anything marked class="tbc" is a guess Tara still needs to confirm. It is highlighted
  // everywhere except the live shop, where it stays hidden (see style.css).
  if (!/(^|\.)cocoandlimecandles\.com\.au$/.test(location.hostname)) document.documentElement.classList.add('preview');
  // The menu button on phones and small tablets
  function menu() {
    const b = document.querySelector('.menubtn'), n = document.getElementById('menu'); if (!b || !n) return;
    const set = on => { n.classList.toggle('open', on); b.setAttribute('aria-expanded', on); };
    b.onclick = () => set(!n.classList.contains('open'));
    n.onclick = e => { if (e.target.closest('a')) set(false); };
    document.addEventListener('click', e => { if (!e.target.closest('header.site')) set(false); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && n.classList.contains('open')) { set(false); b.focus(); } });
  }
  document.addEventListener('DOMContentLoaded', () => { menu(); badge(); showPromos().catch(() => {}); startCounting(); });
  return { secret, price, promos, checkingOut: () => { saw('k'); tell(); }, dealsFor, showPromos, load, read, write, add, setQty, count, money, esc, toast, clear: () => { write([]); usedSecret(); try { sessionStorage.removeItem('cocolime-code'); sessionStorage.removeItem('cocolime-gift'); sessionStorage.removeItem('cocolime-isgift'); } catch {} tell(); } };
})();
