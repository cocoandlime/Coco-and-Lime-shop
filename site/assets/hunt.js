// The secret discount hunt: what's hidden, and where. The shop pages and HQ both use this.
const leaf = (x, y, r, a, b) => `<g transform="translate(${x} ${y}) rotate(${r})"><path fill="${a}" d="M0 0C5-9 17-11 27-5Q13-3 0 0Z"/><path fill="${b}" d="M0 0C8 6 20 4 27-5Q13-3 0 0Z"/></g>`;
const seg = Array.from({ length: 9 }, (_, i) => `<path transform="rotate(${i * 40} 24 24)" fill="${i % 2 ? '#a9bc9e' : '#b8c8ad'}" d="M24 22.4L19.4 10.6Q24 7.9 28.6 10.6Z"/>`).join('');
const svg = s => `<svg viewBox="0 0 48 48" width="34" height="34" aria-hidden="true">${s}</svg>`;
export const ITEMS = {
  lime: { name: 'Lime', page: 'care', art: svg(`<circle cx="24" cy="24" r="19" fill="#6d8a6b"/><circle cx="24" cy="24" r="17.2" fill="#eef1e4"/>${seg}<circle cx="24" cy="24" r="1.5" fill="#eef1e4"/>`) },
  leaf: { name: 'Leaf', page: 'info', art: svg(`<path d="M6 40Q20 30 41 11" stroke="#7d8a66" stroke-width="1.4" fill="none" stroke-linecap="round"/>${leaf(13, 35, -72, '#86a07c', '#9bb290')}${leaf(20, 29.5, 8, '#5f7c60', '#769473')}${leaf(25, 25.5, -84, '#7f9a7a', '#a3b698')}`) },
  coconut: { name: 'Coconut', page: 'product', art: svg('<path d="M4 20C4 35 13 44 24 44S44 35 44 20Z" fill="#7b6450"/><path d="M9 30q3 7 8 10M31 40q6-3 8-10M18 34q5 5 11 4" stroke="#604c3b" stroke-width="1" fill="none" stroke-linecap="round"/><ellipse cx="24" cy="20" rx="20" ry="9.6" fill="#8d7560"/><ellipse cx="24" cy="20" rx="17.8" ry="8" fill="#fbf8f1"/><ellipse cx="24" cy="21.3" rx="12.6" ry="5.2" fill="#e9e2d3"/>') },
  candle: { name: 'Little candle', page: 'index', art: svg('<path d="M9 25v14c0 3.2 6.7 5.6 15 5.6S39 42.200 39 39V25Z" fill="#1c1c1c"/><ellipse cx="24" cy="25" rx="15" ry="5.200" fill="#333"/><ellipse cx="24" cy="25" rx="13" ry="4.100" fill="#f3ead8"/><path d="M24 25v-5" stroke="#3a322a" stroke-width="1.300" stroke-linecap="round"/><path d="M24 21c-3.600-1.400-3.700-5.400 0-12 3.700 6.600 3.600 10.600 0 12Z" fill="#e3ad55"/><path d="M24 20.400c-1.900-1-1.900-3.500 0-7 1.900 3.500 1.900 6 0 7Z" fill="#fbecc4"/>') },
  diffuser: { name: 'Reed diffuser', page: 'enquire', art: svg('<g stroke="#a98d68" stroke-width="1.400" stroke-linecap="round"><path d="M22 22L12.500 3.500M23 22L19.500 2.500M24 22V2.500M25 22L29 3M26 22L36 5"/></g><path d="M20.500 18h7v6.500c5.500 1.300 8.500 4 8.500 8V41q0 4-4 4H16q-4 0-4-4v-8.500c0-4 3-6.700 8.500-8Z" fill="#1d1d1d"/><path d="M15.200 41v-8.300c0-2.200 1.300-3.900 3.800-4.900" stroke="#5b5b5b" stroke-width="1.200" fill="none" stroke-linecap="round"/><rect x="19.600" y="16.400" width="8.800" height="3.400" rx="1.200" fill="#333"/><rect x="18" y="32" width="12" height="7" rx="1" fill="#f3efe6"/><path d="M20.500 35.500h7" stroke="#1d1d1d" stroke-width=".900"/>') }
};
// Where each page can hide something, one place for each item in turn
const SPOTS = {
  index: ['#shop h2', '[data-sec=making] h2', '[data-sec=making] h2', '#story h2'],   // the little candle stays away from the real one beside "Made by hand"
  care: ['[data-t=care-store-h]', '[data-t=care-every-h]', '[data-t=care-reed-h]', '[data-t=care-first-h]'],
  info: ['#care h2', '#returns h2', '#rewards h2', '#shipping h2'],
  product: ['[data-t=product-more-h]'],
  returns: ['main h2'], enquire: ['main h1']
};
export const HIDEOUTS = [['index', 'Home page'], ['care', 'Candle care'], ['info', 'Help'], ['product', 'Product pages'], ['returns', 'Returns'], ['enquire', 'Wholesale and custom orders']];
// The words in the little window. {item} is what they found and {left} is how many are still hidden.
export const HUNTWORDS = { found: 'You found the {item}!', more: '{left} more to go to unlock a secret discount.', again: 'You’ve already found the {item}.', all: 'You found them all!', prize: 'Here’s your secret discount.' };
// The heading an item sits beside: its own place if that's showing, or else the first free one on the page
export const spot = (doc, page, key) => {
  const list = SPOTS[page] || [], ok = e => e && !e.closest('[hidden]') && e.getClientRects().length && !e.querySelector('.hid');
  const e = doc.querySelector(list[Object.keys(ITEMS).indexOf(key) % list.length] || 'main h2'); return ok(e) ? e : [...doc.querySelectorAll('main h2, main h1')].find(ok) || null;
};
