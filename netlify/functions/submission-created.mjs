// Netlify runs this by itself (the file name matters) after each genuine form submission.
// Rewards sign-ups become customers in HQ. Every submission also stays in Netlify Forms as a backup.
import { randomUUID } from 'node:crypto';
import { configured } from '../lib/hq.mjs';
import { getDoc, getDocs, putDoc, deleteDoc, cleanEmail, sameEmail } from '../lib/db.mjs';
import { rewardConf, person, sendWelcome } from '../lib/rewards.mjs';
import { cartId } from '../lib/reminders.mjs';
import { SITE, mailReady, contactOf, escHtml as esc, button, layout, sendMail } from '../lib/mail.mjs';
import { pushAll } from '../lib/push.mjs';

const perthDay = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);

// Tells Tara about someone new. The phone notification has no details in it. Each has a switch in HQ > Settings.
async function tellTara(id, c, yes, settings) {
  const s = settings || {};
  if (s.joinPush !== false) await pushAll('join').catch(e => console.error('Phone notification:', e.message));
  if (s.joinMail === false || !mailReady()) return;
  const lines = [`${c.name} (${c.email}) just joined Rewards.`, yes ? 'They’re happy to get offers by email or text.' : 'They didn’t ask for other offers, so they’ll only get emails about their points and codes.'];
  await sendMail({ to: contactOf(s), replyTo: c.email, subject: 'New Rewards member', key: 'join-' + id, text: lines.join('\n\n') + `\n\nSee them in HQ: ${SITE()}/hq/#customers`,
    html: layout('New Rewards member', lines.map(l => `<p>${esc(l)}</p>`).join('') + `<p style="margin:24px 0">${button(SITE() + '/hq/#customers', 'Open HQ')}</p>`, 'Sent by your website. You can turn these off in HQ > Settings.') });
}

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
  // Someone new, not a repeat or the same person writing their email another way. A flood of sign-ups stops alerting after 20 in a day.
  const isNew = !was.rewards && !all.some(c => c.data.rewards && person(c.data.email) === person(email)), today = all.filter(c => c.data.joined === perthDay()).length;
  const id = old ? old.id : randomUUID(), base = old ? was : { name: name || email, email, type: 'Retail', consent: false, created: perthDay(), notes: 'Joined Rewards on the website' };
  const now = { ...base, ...agreed, ...born, ...(isNew ? { joined: perthDay() } : {}), phone: was.phone || phone, rewards: true, points: (Number(was.points) || 0) + bonus, ...(bonus ? { joinBonus: perthDay() } : {}) };
  await putDoc('customers', id, now);
  if (yes) await deleteDoc('nomail', cartId(email));   // they've asked for emails again
  if (!was.rewards) try { await sendWelcome(id, settings); } catch (e) { console.error('Welcome email:', e.message); }
  if (isNew && today < 20) try { await tellTara(id, now, yes, settings); } catch (e) { console.error('Sign-up alert:', e.message); }
  return new Response('Saved');
};
