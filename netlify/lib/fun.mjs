// The fun extras, as set up in HQ > Fun extras: config documents light, vote, hunt, meter and wall, each with `on`.
import { statusOf, perthToday } from '../../site/assets/deals.js';
import { ITEMS, HIDEOUTS, HUNTWORDS } from '../../site/assets/hunt.js';
const text = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max), day = v => /^\d{4}-\d{2}-\d{2}$/.test(v || '') ? v : '';
const KEY = /^[a-z0-9]{6,40}$/;

// { poll, q, options:[{id, name, about}] }, or null unless there are at least two to choose from
export function cleanVote(v) {
  const options = (Array.isArray(v && v.options) ? v.options : []).filter(o => o && /^[a-z0-9]{1,12}$/.test(o.id) && text(o.name, 40)).slice(0, 3).map(o => ({ id: o.id, name: text(o.name, 40), about: text(o.about, 140) }));
  return v && v.on && KEY.test(v.poll || '') && options.length > 1 ? { poll: v.poll, q: text(v.q, 120) || 'Which scent should we make next?', text: text(v.text, 200), options } : null;
}
// The hunt while it's running, with the parts only the server should know (off, min, limit)
export function cleanHunt(h) {
  if (!h || !KEY.test(h.round || '')) return null;
  const x = { on: !!h.on, start: day(h.start), end: day(h.end) }, off = Math.round(+h.off * 100) / 100, min = Math.round(+h.min * 100) / 100, limit = Math.floor(+h.limit), pages = HIDEOUTS.map(p => p[0]), set = h.items || {};
  const items = Object.fromEntries(Object.entries(ITEMS).filter(([k]) => (set[k] || {}).on !== false).map(([k, i]) => [k, pages.includes((set[k] || {}).page) ? set[k].page : i.page]));
  return x.end && statusOf(x) === 'live' && off > 0 && min > off && limit > 0 && Object.keys(items).length ? { round: h.round, off, min, limit, items, words: Object.fromEntries(Object.entries(HUNTWORDS).map(([k, v]) => [k, text((h.words || {})[k], 140) || v])) } : null;
}
// Codes from a hunt last a week, so the cart keeps its coupon box for a week after the last day, even if Tara stops the hunt early
export const huntCodes = h => !!(h && KEY.test(h.round || '') && day(h.end) && (!day(h.start) || h.start <= perthToday()) && Date.parse(h.end) + 7 * 864e5 >= Date.parse(perthToday()));
export const cleanMeter = m => m && m.on === false ? null : { more: /\{amount\}/.test((m || {}).more || '') ? text(m.more, 120) : '', done: text((m || {}).done, 120) };
export const cleanWall = rows => rows.filter(x => KEY.test(x.id)).sort((a, b) => (+b.data.at || 0) - (+a.data.at || 0)).slice(0, 24).map(x => ({ id: x.id, name: text(x.data.name, 30), words: text(x.data.words, 200) }));

// Checks a photo is a JPEG of a sensible size and copies only the picture itself. Where and when it was taken, the phone's
// name, and anything tacked on the end are all left behind. Returns null if it isn't right.
export function cleanJpeg(b) {
  if (!b || b.length < 500 || b.length > 900000 || b[0] !== 0xff || b[1] !== 0xd8) return null;
  const out = [Buffer.from([0xff, 0xd8])]; let i = 2, size = null, scans = 0;
  while (i < b.length - 1) {
    if (b[i] !== 0xff) return null;
    while (b[i + 1] === 0xff) i++;
    const m = b[i + 1]; if (m === 0xd9) { out.push(Buffer.from([0xff, 0xd9])); return size && scans ? Buffer.concat(out) : null; }
    const len = b.length > i + 3 ? b.readUInt16BE(i + 2) : 0; if (len < 2 || i + 2 + len > b.length) return null;
    const part = b.subarray(i, i + 2 + len);
    if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) { if (len < 8) return null; size = [part.readUInt16BE(7), part.readUInt16BE(5)]; if (size.some(n => n < 50 || n > 2000)) return null; }
    if (!(m >= 0xe0 && m <= 0xef || m === 0xfe)) out.push(part);   // notes of every kind are dropped
    i += 2 + len;
    if (m === 0xda) { scans++; const from = i; while (i < b.length - 1 && !(b[i] === 0xff && b[i + 1] !== 0 && !(b[i + 1] >= 0xd0 && b[i + 1] <= 0xd7))) i++; out.push(b.subarray(from, i)); }
  }
  return null;
}
