// POST /api/seen {s, p, cart}: adds one to the day's visitor numbers that HQ shows. Sent by site/assets/app.js, a few times a visit at most.
// Nothing about the person is sent or kept: no cookie, no name, no visitor number, no internet address. The browser remembers
// which day, week and month it was last counted in, and only says "new today", "new this week" or "new this month".
//   visits/<day>      {n, v, vw, vm, c, cw, cm, k, kw, km, p:{type: people}}  v visited, c had a cart, k started checkout; w and m: first time that week or month
//   opencarts/<id>    {items, at}: an unfinished cart under a random number. Gone once it's paid for or emptied, or a week after it last changed.
import { liveRange } from '../lib/range.mjs';
import { configured } from '../lib/hq.mjs';
import { bumpDoc, putDoc, deleteDoc } from '../lib/db.mjs';
import { cleanItems } from '../lib/reminders.mjs';
import { SITE } from '../lib/mail.mjs';
import { perthToday } from '../../site/assets/deals.js';

const STEPS = ['v', 'vw', 'vm', 'c', 'cw', 'cm', 'k', 'kw', 'km'];
const MOST = 5000;   // a day. Past this it's a flood, not shoppers, so counting stops until tomorrow
const BOT = /bot|crawl|spider|slurp|preview|headless|lighthouse|pagespeed|facebookexternal|whatsapp|monitor|scan|curl|wget|python|axios|node-fetch|go-http|java\//i;
const done = () => new Response(null, { status: 204 });
let full = '';

export default async (req) => {
  const ua = req.headers.get('user-agent') || '';
  if (req.method !== 'POST' || !configured() || !ua || BOT.test(ua) || req.headers.get('origin') !== new URL(SITE()).origin) return done();
  const day = perthToday(); if (full === day) return done();
  try {
    const raw = await req.text(); if (raw.length > 6000) return done();
    const b = JSON.parse(raw), cat = await liveRange(), TYPES = cat.types.map(t => t.id), steps = STEPS.filter(s => Array.isArray(b.s) && b.s.includes(s)), types = TYPES.filter(t => Array.isArray(b.p) && b.p.includes(t));
    const cart = b.cart && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(b.cart.id) ? b.cart : null;
    if (!steps.length && !types.length && !cart) return done();
    const ok = await bumpDoc('visits', day, d => {
      if (d.n >= MOST) { full = day; return null; }
      for (const s of steps) d[s] = (d[s] || 0) + 1;
      for (const t of types) d.p = { ...d.p, [t]: ((d.p || {})[t] || 0) + 1 };
      return d;
    });
    if (ok && cart) { const items = cleanItems(cart.items, cat); items.length ? await putDoc('opencarts', cart.id, { items, at: Date.now() }) : await deleteDoc('opencarts', cart.id); }
  } catch (e) { console.error('Visitor count:', e.message); }
  return done();
};
// Each internet address can only be counted so often. Netlify does this itself, and doesn't tell us the address.
export const config = { path: '/api/seen', rateLimit: { windowLimit: 30, windowSize: 60, aggregateBy: ['ip', 'domain'] } };
