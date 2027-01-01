// Netlify runs this by itself (the file name matters) after each genuine form submission.
// Rewards sign-ups become customers in HQ. Every submission also stays in Netlify Forms as a backup.
import { randomUUID } from 'node:crypto';
import { configured } from '../lib/hq.mjs';
import { getDoc, getDocs, putDoc, deleteDoc, cleanEmail, sameEmail } from '../lib/db.mjs';
import { rewardConf, person, sendWelcome } from '../lib/rewards.mjs';
import { cartId } from '../lib/reminders.mjs';

const perthDay = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);

export default async (req) => {
  const { payload } = await req.json();
  if (!payload || payload.form_name !== 'coco-club' || !configured()) return new Response('Nothing to do');
  const d = payload.data || {}, email = cleanEmail(d.email);
  if (!email) return new Response('No email');
  const name = String(d.name || '').trim().slice(0, 120), phone = String(d.mobile || '').trim().slice(0, 40), yes = d.marketing === 'yes';
  const all = await getDocs('customers'), old = all.find(c => sameEmail(c.data.email, email)), was = old ? old.data : {}, settings = await getDoc('config', 'settings');
  const agreed = yes ? { consent: true, consentDate: perthDay(), consentHow: 'Website Rewards sign-up form' } : {};
  // Points for joining, once per person, even if they write their email another way or join again
  const bonus = was.rewards || all.some(c => c.data.joinBonus && person(c.data.email) === person(email)) ? 0 : rewardConf(settings).join;
  const month = Math.floor(Number(d.birthmonth)), born = !was.birthMonth && month >= 1 && month <= 12 ? { birthMonth: month } : {};   // set once, so it can't be moved to get another birthday code
  const id = old ? old.id : randomUUID(), base = old ? was : { name: name || email, email, type: 'Retail', consent: false, created: perthDay(), notes: 'Joined Rewards on the website' };
  await putDoc('customers', id, { ...base, ...agreed, ...born, phone: was.phone || phone, rewards: true, points: (Number(was.points) || 0) + bonus, ...(bonus ? { joinBonus: perthDay() } : {}) });
  if (yes) await deleteDoc('nomail', cartId(email));   // they've asked for emails again
  if (!was.rewards) try { await sendWelcome(id, settings); } catch (e) { console.error('Welcome email:', e.message); }
  return new Response('Saved');
};
