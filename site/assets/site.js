// What Tara changes in HQ about how the pages look: wording, photos, hidden sections and banners. The shop pages and HQ's
// previews both use this, so a preview always matches the website. A page marks a spot with data-t="name" (wording)
// or data-p="name" (a photo). Spots without a mark can't be changed in HQ.
export const TONES = { light: 'Light grey', black: 'Black', green: 'Soft green', rose: 'Soft rose gold', cream: 'Warm cream' };
export const SECTIONS = { fragrances: 'Our fragrances', making: 'Made by hand', story: 'Our story', club: 'Rewards', wholesale: 'Wholesale', custom: 'Custom orders', leaves: 'Leaves' };
export const photoUrl = id => '/.netlify/functions/photo?id=' + id;
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const list = e => /^(UL|OL)$/.test(e.tagName);

// The wording in a spot now. A list is one line for each point.
export const textOf = e => (list(e) ? [...e.children].map(li => li.textContent) : e.hasAttribute('data-lines') ? e.textContent.trim().split('\n') : [e.textContent]).map(t => t.replace(/\s+/g, ' ').trim()).join('\n');
export function putText(e, v) {
  e.hidden = false;
  if (list(e)) return e.replaceChildren(...v.split('\n').map(l => l.trim()).filter(Boolean).map(l => Object.assign(e.ownerDocument.createElement('li'), { textContent: l })));
  e.textContent = v; if (v.includes('\n')) e.style.whiteSpace = 'pre-line';
}
// site: { t: {spot: words}, p: {spot: {id, alt}}, off: [hidden sections] }
export function applySite(doc, site, src = photoUrl) {
  for (const [k, v] of Object.entries(site.t || {})) doc.querySelectorAll(`[data-t="${k}"]`).forEach(e => putText(e, v));
  for (const [k, x] of Object.entries(site.p || {})) doc.querySelectorAll(`[data-p="${k}"]`).forEach(e => { const url = src(x.id); if (e.getAttribute('src') !== url) { e.src = url; e.style.objectPosition = 'center'; } e.alt = x.alt || ''; });
  for (const k of Object.keys(SECTIONS)) doc.documentElement.classList.toggle('off-' + k, (site.off || []).includes(k));
}
// The big banner on the home page. img is the address of its picture, if it has one.
export function homeBanner(el, b, img) {
  const over = b.look === 'over' && img;
  el.className = 'tone-' + (TONES[b.tone] ? b.tone : 'light') + (over ? ' over' : '');
  el.innerHTML = (over ? `<img class="back" src="${esc(img)}" alt="">` : '') + `<div class="wrap"><div><h2>${esc(b.title)}</h2>${b.text ? `<p>${esc(b.text)}</p>` : ''}${b.link ? `<a class="btn" href="${esc(b.link)}">${esc(b.button || 'Shop now')}</a>` : ''}</div>${img && !over ? `<img src="${esc(img)}" alt="">` : ''}</div>`;
  el.hidden = false;
}
// The thin strip at the top of every page
export function stripBanner(el, b) {
  el.className = 'bar' + (TONES[b.tone] ? ' tone-' + b.tone : '');
  el.innerHTML = esc(b.title) + (b.link ? ` <a href="${esc(b.link)}">${esc(b.button || 'Shop now')}</a>` : '');
}
