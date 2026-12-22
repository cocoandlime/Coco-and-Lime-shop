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
  document.addEventListener('DOMContentLoaded', badge);
  return { load, read, write, add, setQty, count, money, esc, toast, clear: () => write([]) };
})();
