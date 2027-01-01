// POST /api/fun {op, ...}: the parts of the fun extras that save something.
//   vote   {poll, option}            adds one to votes/<poll> {n, c:{option: votes}, day, today}
//   hunt   {round, found, device}    everything found: makes one code, saved as codes/hunt-<round>-<device>. device is a random number
//                                    the browser made up, so asking twice gives the same code. hunts/<round> counts them against Tara's limit.
//   photo  {photo, name, words, agree}   waits in sent/<id> (details) and sentpics/<id> (the picture) until Tara checks it in HQ.
//                                    Nothing public can read those two. Once approved, HQ copies it to wall and wallpics.
import { randomInt } from 'node:crypto';
import { json } from '../lib/shop.mjs';
import { configured } from '../lib/hq.mjs';
import { getDoc, getDocs, putDoc, claimDoc, bumpDoc } from '../lib/db.mjs';
import { cleanVote, cleanHunt, cleanJpeg } from '../lib/fun.mjs';
import { newCode } from '../lib/rewards.mjs';
import { SITE, mailReady, contactOf, button, layout, sendMail } from '../lib/mail.mjs';
import { pushAll } from '../lib/push.mjs';
import { perthToday } from '../../site/assets/deals.js';

const no = (error, status = 400) => json({ error }, status), AGAIN = 'That didn’t work. Please try again in a minute.';
const MOSTVOTES = 500, MOSTPHOTOS = 20, MOSTWAITING = 60;   // votes and photos a day, and photos waiting at once. Past this it's a flood.
const line = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

async function vote(b) {
  const v = cleanVote(await getDoc('config', 'vote')); if (!v || v.poll !== b.poll) return no('This vote has finished. Thanks for stopping by.', 409);
  if (!v.options.some(o => o.id === b.option)) return no(AGAIN);
  const day = perthToday(), ok = await bumpDoc('votes', v.poll, d => { if (d.day !== day) { d.day = day; d.today = 0; } if (d.today >= MOSTVOTES) return null; d.today++; d.c = { ...d.c, [b.option]: ((d.c || {})[b.option] || 0) + 1 }; return d; });
  return ok ? json({ ok: true }) : no('We couldn’t count that just now. Please try again later.', 503);
}
async function hunt(b) {
  const h = cleanHunt(await getDoc('config', 'hunt')); if (!h || h.round !== b.round) return no('This hunt has finished. Keep an eye out for the next one.', 409);
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(b.device || '') || !Array.isArray(b.found) || Object.keys(h.items).some(k => !b.found.includes(k))) return no(AGAIN);
  const id = `hunt-${h.round}-${b.device}`, tell = c => json({ code: c.code, off: c.value, min: c.min, end: c.end }), was = await getDoc('codes', id); if (was) return tell(was);
  if (!await bumpDoc('hunts', h.round, d => d.n >= h.limit ? null : d)) { const t = await getDoc('hunts', h.round); return t && t.n >= h.limit ? no('You found them all, but every code has been claimed. Sorry you just missed out!', 410) : no(AGAIN, 503); }
  const end = new Date(Date.parse(perthToday()) + 7 * 864e5).toISOString().slice(0, 10);
  await claimDoc('codes', id, { code: newCode('FOUND'), for: 'hunt', who: '', hand: true, kind: 'amount', value: h.off, min: h.min, on: true, created: Date.now(), end });   // hand: nobody to email it to
  return tell(await getDoc('codes', id));
}
async function photo(b) {
  if (((await getDoc('config', 'wall')) || {}).on === false) return no('We’re not taking photos just now. Thanks for thinking of us.', 409);
  if (b.company) return json({ ok: true });   // a box people can't see, so only a robot filled it in
  const name = line(b.name, 30), words = line(b.words, 200); if (!name) return no('Please tell us your first name.');
  if (b.agree !== true) return no('Please tick the box so we know we can use your photo.');
  const jpg = cleanJpeg(Buffer.from(String(b.photo || ''), 'base64')); if (!jpg) return no('That photo couldn’t be used. Please try a different one.');
  const day = perthToday(), waiting = (await getDocs('sent')).length;
  if (waiting >= MOSTWAITING || !await bumpDoc('sentcount', 'days', d => { if (d.day !== day) { d.day = day; d.today = 0; } if (d.today >= MOSTPHOTOS) return null; d.today++; return d; })) return no('We’ve had lots of photos today. Please try again tomorrow.', 503);
  const id = Date.now().toString(36) + Array.from({ length: 12 }, () => randomInt(36).toString(36)).join(''), at = Date.now();
  await putDoc('sentpics', id, { jpg: jpg.toString('base64'), at });
  await putDoc('sent', id, { name, words, at, agreed: day });
  try {
    const s = await getDoc('config', 'settings') || {};
    if (s.photoPush !== false) await pushAll('photo').catch(e => console.error('Phone notification:', e.message));
    if (s.photoMail !== false && mailReady()) await sendMail({ to: contactOf(s), replyTo: contactOf(s), subject: 'A customer sent you a photo', key: 'photo-' + id, text: `Someone sent in a photo of their candle. It’s not on your website until you say so.\n\nCheck it in HQ: ${SITE()}/hq/#extras`,
      html: layout('A customer sent you a photo', `<p>Someone sent in a photo of their candle. It’s not on your website until you say so.</p><p style="margin:24px 0">${button(SITE() + '/hq/#extras', 'Check it in HQ')}</p>`, 'Sent by your website. You can turn these off in HQ > Settings.') });
  } catch (e) { console.error('Photo alert:', e.message); }
  return json({ ok: true });
}
export default async req => {
  if (req.method !== 'POST') return no('Use POST', 405);
  if (!configured() || req.headers.get('origin') !== new URL(SITE()).origin) return no(AGAIN);
  try {
    const raw = await req.text(); if (raw.length > 1300000) return no('That photo is too big. Please try a smaller one.', 413);
    const b = JSON.parse(raw), run = { vote, hunt, photo }[b.op]; return run && Object.hasOwn({ vote, hunt, photo }, b.op) ? await run(b) : no(AGAIN);
  } catch (e) { console.error('Fun extras:', e.message); return no(AGAIN, 500); }
};
// Netlify holds each internet address to this and doesn't tell us the address. The plan allows two rules like this: the other is in seen.mjs.
export const config = { path: '/api/fun', rateLimit: { windowLimit: 15, windowSize: 60, aggregateBy: ['ip', 'domain'] } };
