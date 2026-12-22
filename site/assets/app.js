/* Coco and Lime shop: shared helpers, catalogue and cart (kept in this browser). */
const CL = (() => {
  const KEY = 'cocolime-cart-v1';
  const money = n => '$' + (Math.round(n * 100) / 100).toFixed(2);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let catalogue = null;
  async function load() {
    if (!catalogue) catalogue = await fetch('assets/products.json').then(r => r.json());
    return catalogue;
  }
  // Live deals and banners from HQ. Resolves to none if they can't be reached.
  const none = { deals: [], bar: null, home: null };
  let promoLoad = null;
  function promos(fresh) {
    if (!promoLoad || fresh) promoLoad = fetch('/.netlify/functions/promos' + (fresh ? '?t=' + Date.now() : '')).then(r => r.ok ? r.json() : none).catch(() => none);
    return promoLoad;
  }
  // The deal to show against a product type: the one with the fewest items to buy.
  const dealsFor = (type, deals) => deals.filter(d => d.types.includes(type)).sort((a, b) => a.qty - b.qty);
  async function showPromos() {
    const p = await promos();
    const bar = document.querySelector('.bar');
    if (p.bar && bar) bar.innerHTML = esc(p.bar.title) + (p.bar.link ? ` <a href="${esc(p.bar.link)}">${esc(p.bar.button || 'Shop now')}</a>` : '');
    const home = document.getElementById('homebanner');
    if (p.home && home) {
      const b = p.home;
      home.innerHTML = `<div class="wrap"><div><h2>${esc(b.title)}</h2>${b.text ? `<p>${esc(b.text)}</p>` : ''}${b.link ? `<a class="btn" href="${esc(b.link)}">${esc(b.button || 'Shop now')}</a>` : ''}</div>${b.img ? `<img src="assets/img/${esc(b.img)}" alt="">` : ''}</div>`;
      home.hidden = false;
    }
    const cards = document.querySelectorAll('a.card[href*="type="]');
    if (!p.deals.length || !cards.length) return;
    const { dealLabel } = await import('./deals.js');
    cards.forEach(c => {
      const ds = dealsFor(new URL(c.href).searchParams.get('type'), p.deals);
      if (ds.length && !c.querySelector('.dealtag')) c.insertAdjacentHTML('beforeend', `<span class="dealtag">${ds.map(d => esc(dealLabel(d))).join(' · ')}</span>`);
    });
  }
  function read() {
    try { const c = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(c) ? c : []; } catch { return []; }
  }
  function write(cart) {
    try { localStorage.setItem(KEY, JSON.stringify(cart)); } catch {}
    badge();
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
  document.addEventListener('DOMContentLoaded', () => { badge(); showPromos().catch(() => {}); });
  return { promos, dealsFor, showPromos, load, read, write, add, setQty, count, money, esc, toast, clear: () => write([]) };
})();
