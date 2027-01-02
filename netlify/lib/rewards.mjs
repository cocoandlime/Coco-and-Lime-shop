// Coco and Lime Rewards: points for paid website orders, and the codes HQ emails by itself.
//   credits/<Stripe session>  says an order's points have been added, so they're never added twice
//   codes/<id>                one shopper's own code: reward (from points), birthday, thanks (their friend ordered), hunt (the secret discount hunt) or friend
//                             (the code they share). `who` is the customer. Kept apart from Tara's own coupon codes.
// Rewards emails only go to people who joined Rewards or agreed to offers, and never after they unsubscribe.
import { createHash, randomInt, randomUUID } from 'node:crypto';
import { SITE, mailReady, contactOf, escHtml as esc, button, layout, sendMail, para, wordsFor } from './mail.mjs';
import { getDoc, getDocs, findDocs, putDoc, claimDoc, deleteDoc, cleanEmail, sameEmail } from './db.mjs';
import { cartId } from './reminders.mjs';
import { statusOf, isOn, perthToday, dollars, codeText } from '../../site/assets/deals.js';

const DAY = 864e5, MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// The Rewards settings in HQ, with the starting figures for anything not set
export function rewardConf(s) {
  s = s || {};
  const n = (k, was, max = 100000) => s[k] !== '' && s[k] != null && Number(s[k]) >= 0 && Number(s[k]) <= max ? Number(s[k]) : was;
  const at = k => ({ ...(s.when || {})[k], on: s[k] }), on = k => isOn(at(k), true), market = isOn(at('marketRewards')), points = n('threshold', 100), off = n('reward', 5), friendOff = n('friendOff', 10), bdayKind = s.bdayKind === 'percent' ? 'percent' : 'amount', bdayOff = n('bdayOff', 5, bdayKind === 'percent' ? 90 : 100000);
  return { market, ppd: n('ppd', 1), points, off, min: n('rewardMin', 35), friendMin: n('friendMin', 50), join: Math.floor(n('joinPoints', 20)), auto: on('autoReward') && points > 0 && off > 0, friend: on('friendOn') && friendOff > 0, friendOff, bday: on('bdayOn') && bdayOff > 0, bdayOff, bdayKind, bdayMin: n('bdayMin', 35) };
}
// What the website can say. The emailed extras only count once there's a sending account.
export const publicRewards = s => { const c = rewardConf(s), m = mailReady(); return { market: c.market, points: c.points, off: c.off, min: c.min, friendMin: c.friend && m ? c.friendMin : 0, join: c.join, auto: c.auto && m, friend: c.friend && m ? c.friendOff : 0, bday: c.bday && m ? (c.bdayKind === 'percent' ? c.bdayOff + '%' : dollars(c.bdayOff)) : '', bdayMin: c.bday && m ? c.bdayMin : 0 }; };

// Whether emailed codes may be out there, so the cart needs its coupon box. Codes still work after a switch's end date.
export const codesOut = s => mailReady() && ['autoReward', 'friendOn', 'bdayOn'].some(k => ['live', 'ended'].includes(statusOf({ ...((s || {}).when || {})[k], on: (s || {})[k] !== false })));

const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const newCode = word => word + '-' + Array.from({ length: 6 }, () => ABC[randomInt(ABC.length)]).join('');
const hash = v => createHash('sha256').update(v).digest('hex').slice(0, 40);
const plain = v => String(v || '').toLowerCase().replace(/[^a-z0-9]/g, '');
// The same inbox written another way counts as the same person: name+tag@, and dots in Gmail addresses
export function person(email) {
  const [name, host] = cleanEmail(email).split('@'); if (!host) return '';
  const gmail = /^(gmail|googlemail)\.com$/.test(host), base = name.split('+')[0];
  return (gmail ? base.replace(/\./g, '') : base) + '@' + (gmail ? 'gmail.com' : host);
}
const agreed = c => !!(c && cleanEmail(c.email) && (c.rewards || c.consent) && c.type !== 'Wholesale');
export const canMail = async c => mailReady() && agreed(c) && !await getDoc('nomail', cartId(cleanEmail(c.email)));

/* ---------- points ---------- */
// Adds a paid order's points to the shopper, once. Returns { customerId, points, done }.
export async function creditOrder(s, now = Date.now()) {
  const fresh = await claimDoc('credits', s.id, { at: now });
  if (!fresh) { const was = await getDoc('credits', s.id); if (was && (was.done || now - was.at < 2 * 60e3)) return was; }
  const d = s.customer_details || {}, email = cleanEmail(d.email), settings = await getDoc('config', 'settings'), conf = rewardConf(settings);
  const points = Math.floor(Math.max(0, (s.amount_subtotal || 0) - ((s.total_details || {}).amount_discount || 0)) / 100 * conf.ppd);
  const at = ((s.collected_information || {}).shipping_details || s.shipping_details || {}).address || {}, home = at.line1 && at.postal_code ? hash(plain(at.line1) + plain(at.postal_code)) : '';
  const [order] = await findDocs('orders', 'stripeId', s.id);   // HQ imported it first and added the points
  let customerId = order ? order.data.customerId || '' : '', earned = order ? Number(order.data.points) || 0 : points;
  if (!order) {
    const all = email ? await getDocs('customers') : [], old = all.find(c => sameEmail(c.data.email, email));
    customerId = old ? old.id : email ? randomUUID() : ''; earned = customerId ? points : 0;
    const c = old ? old.data : { name: String(d.name || email).slice(0, 120), email, phone: d.phone || '', type: 'Retail', consent: false, points: 0, created: perthToday(), notes: 'Added from a website order' };
    if (customerId && !(c.credited || []).includes(s.id)) await putDoc('customers', customerId, { ...c, points: (Number(c.points) || 0) + points, credited: [...(c.credited || []), s.id].slice(-20) });
  }
  const credit = { customerId, points: earned, at: now, paid: s.created * 1000, done: true, ...(home ? { home } : {}) };
  await putDoc('credits', s.id, credit);
  return credit;
}
// For the order email: what they earned and how far they have to go
export function pointsLine(c, earned, conf, madeReward) {
  const have = Math.floor(Number(c.points) || 0), got = earned > 0 ? `You earned ${earned} Rewards point${earned === 1 ? '' : 's'} with this order. ` : '', total = `${have} point${have === 1 ? '' : 's'}`;
  if (!conf.points || !conf.off) return '';
  if (madeReward) return `${got}That’s a ${dollars(conf.off)} reward! Your code is in a separate email, and you have ${total} towards your next one.`;
  if (have >= conf.points) return `${got}You have ${total}, enough for ${dollars(conf.off)} off. Reply to this email to use them.`;
  return `${got}You have ${total}, only ${conf.points - have} to go until ${dollars(conf.off)} off.`;
}

/* ---------- codes ---------- */
// Swaps points for a code once someone has enough. Running it twice at once makes one code, not two.
export async function payReward(id, conf) {
  const c = await getDoc('customers', id); if (!conf.auto || !c || !((Number(c.points) || 0) >= conf.points) || !await canMail(c)) return '';
  const n = (Number(c.rewardsMade) || 0) + 1, key = `reward-${id}-${n}`;
  await claimDoc('codes', key, { code: newCode('THANKS'), for: 'reward', who: id, kind: 'amount', value: conf.off, min: conf.min, on: true, created: Date.now() });
  await putDoc('customers', id, { ...c, points: c.points - conf.points, rewardsMade: n });
  return key;
}
export async function friendCode(id) {
  const c = await getDoc('customers', id); if (!c) return '';
  const key = 'friend-' + id; await claimDoc('codes', key, { code: newCode('FRIEND'), for: 'friend', who: id, on: true, created: Date.now() });
  return (await getDoc('codes', key)).code;
}
// A shopper's own code for what they typed, ready for applyAll, or null. friend is the customer who shared it.
export async function findPersonal(typed, settings) {
  const code = codeText(typed); if (!/^[A-Z]+-[A-Z0-9]{6}$/.test(code)) return null;
  const [x] = await findDocs('codes', 'code', code); if (!x || statusOf(x.data) !== 'live') return null;
  const d = x.data, conf = rewardConf(settings);
  if (d.for === 'friend') return conf.friend && await getDoc('customers', d.who) ? { id: x.id, code, kind: 'amount', value: conf.friendOff, min: conf.friendMin, limit: 0, reward: true, friend: d.who } : null;
  return { id: x.id, code, kind: d.kind === 'percent' ? 'percent' : 'amount', value: Number(d.value) || 0, min: Number(d.min) || 0, limit: 1, reward: true };
}
// Can this email use a friend's code? Only for a first order, and never the friend's own address.
export async function friendOk(email, who) {
  const key = person(email), all = await getDocs('customers'), from = all.find(c => c.id === who);
  if (!key || !from || person(from.data.email) === key) return false;
  const bought = o => o.data.status !== 'Cancelled';
  if ((await findDocs('orders', 'email', cleanEmail(email))).some(bought)) return false;
  for (const c of all.filter(c => person(c.data.email) === key)) if ((await findDocs('orders', 'customerId', c.id)).some(bought) || (await findDocs('credits', 'customerId', c.id)).length) return false;
  return true;
}
// A friend's first order is paid: thank whoever shared the code, unless it looks like the same person or household.
export async function thankFriend(s, credit, conf) {
  const who = (s.metadata || {}).friend, c = who && conf.friend && credit.customerId && credit.customerId !== who ? await getDoc('customers', who) : null; if (!c) return '';
  const d = s.customer_details || {}, phone = v => String(v || '').replace(/\D/g, '').slice(-9), at = ((s.collected_information || {}).shipping_details || s.shipping_details || {}).address || {};
  const orders = await findDocs('orders', 'customerId', who), credits = await findDocs('credits', 'customerId', who), street = plain(at.line1), post = plain(at.postal_code);
  const same = person(c.email) === person(d.email) || phone(d.phone).length === 9 && [c.phone, ...orders.map(o => o.data.phone)].some(p => phone(p) === phone(d.phone))
    || !!credit.home && credits.some(x => x.data.home === credit.home) || !!street && !!post && [c.address, ...orders.map(o => o.data.address)].some(a => plain(a).includes(street) && plain(a).includes(post));
  if (same) return '';
  const key = 'thanks-' + credit.customerId;
  await claimDoc('codes', key, { code: newCode('THANKS'), for: 'thanks', who, kind: 'amount', value: conf.friendOff, min: conf.friendMin, on: true, created: Date.now() });
  return key;
}

/* ---------- emails ---------- */
async function token(id, c) { if (c.mailToken) return c.mailToken; const t = randomUUID(); await putDoc('customers', id, { ...(await getDoc('customers', id)), mailToken: t }); return t; }
export const stopLink = async (id, c) => `${SITE()}/.netlify/functions/unsubscribe?m=${encodeURIComponent(id)}&t=${await token(id, c)}`;
async function send({ id, c, settings, subject, paras, code, small, link, label, key, signoff }) {
  const contact = contactOf(settings), stop = await stopLink(id, c), who = [(settings || {}).business || 'Coco and Lime', (settings || {}).abn && 'ABN ' + settings.abn, contact].filter(Boolean).join(' · ');
  const first = String(c.name || '').includes('@') ? '' : String(c.name || '').trim().split(' ')[0], why = 'You’re getting this because you’re part of Coco and Lime Rewards.', hi = first ? `Hi ${first},` : 'Hi,';
  await sendMail({ to: cleanEmail(c.email), replyTo: contact, subject, key,
    text: [hi, ...paras, code && 'Your code: ' + code, small, `${label}: ${link}`, signoff, `--\n${why}\nUnsubscribe: ${stop}\n${who}`].filter(Boolean).join('\n\n'),
    html: layout(subject, `<p>${esc(hi)}</p>${paras.map(para).join('')}${code ? `<p style="font-size:24px;font-weight:bold;letter-spacing:1px;border:2px dashed #111;border-radius:12px;padding:14px;text-align:center;margin:20px 0">${esc(code)}</p>` : ''}${small ? `<p style="font-size:14px;color:#5e5e5e">${esc(small)}</p>` : ''}<p style="margin:24px 0">${button(link, label)}</p>${signoff ? para(signoff) : ''}`, `${why} <a href="${esc(stop)}" style="color:#5e5e5e">Unsubscribe</a><br>${esc(who)}`),
    headers: { 'List-Unsubscribe': `<${stop}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } });
}
const rules = min => `It comes off full-price items${min ? ` when you spend ${dollars(min)} or more on them` : ''}. Items on sale or in a deal don’t count, but they can be in the same order. One code per order.`;
const use = code => SITE() + '/?code=' + code + '#shop';

export async function sendCode(key, settings, now = Date.now()) {
  const x = await getDoc('codes', key); if (!x || x.mailedAt || x.for === 'friend' || statusOf(x) !== 'live') return false;
  const c = await getDoc('customers', x.who); if (!await canMail(c)) return false;
  const amount = x.kind === 'percent' ? x.value + '%' : dollars(x.value), month = x.end ? MONTHS[+x.end.slice(5, 7) - 1] : '';
  const how = rewardConf(settings).market ? 'Use it online once, or give us the code at a market.' : 'Use it once on our website.', at = rewardConf(settings).market ? ', online or at a market,' : ' on our website';
  const w = await wordsFor(x.for, { amount, month }), last = x.for === 'birthday' ? `Use it once${at} by the end of ${month}.` : how;
  await putDoc('codes', key, { ...x, mailedAt: now });   // marked first, so nobody is emailed twice
  try { await send({ id: x.who, c, settings, subject: w.subject, signoff: w.signoff, paras: [w.text, last], code: x.code, small: rules(x.min), link: use(x.code), label: 'Shop with my code', key: 'code-' + key }); return true; }
  catch (e) { await putDoc('codes', key, x); throw e; }
}
export async function sendWelcome(id, settings) {
  const c = await getDoc('customers', id), conf = rewardConf(settings); if (!await canMail(c)) return false;
  const have = Number(c.points) || 0, code = conf.friend ? await friendCode(id) : '';
  const w = await wordsFor('welcome');
  await send({ id, c, settings, subject: w.subject, signoff: w.signoff, key: 'welcome-' + id,
    paras: [`${w.text} ${have ? `You have ${have} points to start with. ` : ''}At ${conf.points} points, ${conf.auto ? `we’ll email you ${dollars(conf.off)} off` : `you get ${dollars(conf.off)} off`}. Use this email address when you order, so we can add your points.`, ...(code ? [friendText(conf)] : [])],
    code, small: code ? 'This code is for your friends. ' + rules(conf.friendMin) : '', link: SITE() + '/#shop', label: 'Shop the range' });
  return true;
}
export const friendText = conf => `Give a friend ${dollars(conf.friendOff)} off their first order. Once it’s paid, we’ll email you ${dollars(conf.friendOff)} off too.`;

/* ---------- every hour ---------- */
// Rewards for points added at markets, birthday codes, and anything that couldn't be emailed earlier
export async function rewardsRun(now = Date.now()) {
  const hour = new Date(now + 8 * 3600e3).getUTCHours(), today = new Date(now + 8 * 3600e3).toISOString().slice(0, 10);
  if (!mailReady() || hour < 8 || hour >= 20) return { sent: 0 };
  const settings = await getDoc('config', 'settings'), conf = rewardConf(settings), people = (await getDocs('customers')).filter(c => agreed(c.data)), month = +today.slice(5, 7), year = today.slice(0, 4);
  for (const c of people) {
    if (conf.auto && Number(c.data.points) >= conf.points) await payReward(c.id, conf);
    if (conf.bday && birthMonth(c.data) === month && Number(c.data.bdayYear) !== +year && await canMail(c.data)) {
      const end = new Date(Date.UTC(+year, month, 0)).toISOString().slice(0, 10);
      await claimDoc('codes', `birthday-${c.id}-${year}`, { code: newCode('BIRTHDAY'), for: 'birthday', who: c.id, kind: conf.bdayKind, value: conf.bdayOff, min: conf.bdayMin, on: true, start: today.slice(0, 8) + '01', end, created: now });
      await putDoc('customers', c.id, { ...(await getDoc('customers', c.id)), bdayYear: +year });
    }
  }
  let sent = 0;
  for (const x of await getDocs('codes')) {
    if (x.data.end && Date.parse(x.data.end) < now - 60 * DAY) { await deleteDoc('codes', x.id); continue; }
    if (sent >= 40 || x.data.mailedAt || x.data.for === 'friend' || x.data.hand) continue;
    try { if (await sendCode(x.id, settings, now)) sent++; } catch (e) { console.error('Rewards email not sent:', e.message); break; }
  }
  return { sent };
}
export const birthMonth = c => Number(c.birthMonth) || Number(String(c.birthday || '').slice(5, 7)) || 0;
