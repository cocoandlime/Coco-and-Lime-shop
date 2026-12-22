// Netlify runs this by itself (the file name matters) after each genuine form submission.
// Rewards sign-ups become customers in HQ. Every submission also stays in Netlify Forms as a backup.
import { randomUUID } from 'node:crypto';
import { configured } from '../lib/hq.mjs';
import { getDocs, putDoc, cleanEmail, sameEmail } from '../lib/db.mjs';

const perthDay = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);

export default async (req) => {
  const { payload } = await req.json();
  if (!payload || payload.form_name !== 'coco-club' || !configured()) return new Response('Nothing to do');
  const d = payload.data || {}, email = cleanEmail(d.email);
  if (!email) return new Response('No email');
  const name = String(d.name || '').trim().slice(0, 120), phone = String(d.mobile || '').trim().slice(0, 40), yes = d.marketing === 'yes';
  const old = (await getDocs('customers')).find(c => sameEmail(c.data.email, email));
  const agreed = yes ? { consent: true, consentDate: perthDay(), consentHow: 'Website Rewards sign-up form' } : {};
  if (old) await putDoc('customers', old.id, { ...old.data, ...agreed, phone: old.data.phone || phone, rewards: true });
  else await putDoc('customers', randomUUID(), { name: name || email, email, phone, type: 'Retail', points: 0, consent: false, created: perthDay(), notes: 'Joined Rewards on the website', rewards: true, ...agreed });
  return new Response('Saved');
};
