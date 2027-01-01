// Sending email through Resend, and the look every Coco and Lime email shares
export const SITE = () => (process.env.URL || 'https://cocoandlimecandles.com.au').replace(/\/$/, '');
export const mailReady = () => !!process.env.RESEND_API_KEY;
export const CONTACT = 'cocoandlime@outlook.com.au';   // used unless HQ > Settings has a business email
export const contactOf = settings => (settings && settings.email) || CONTACT;
export { escMail as escHtml, mailButton as button, para } from '../../site/assets/emails.js';
import { mailLayout, emailWords } from '../../site/assets/emails.js';
import { getDoc } from './db.mjs';
export const layout = (...a) => mailLayout(SITE(), ...a);
// An email's words, with Tara's own from HQ. If they can't be read, the usual words go out.
export const wordsFor = async (key, vars) => emailWords(await getDoc('config', 'emails').catch(() => null), key, vars);

export async function sendMail({ to, replyTo, subject, text, html, headers, key }) {
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'content-type': 'application/json', 'Idempotency-Key': key },
    body: JSON.stringify({ from: process.env.MAIL_FROM || 'Coco and Lime <hello@cocoandlimecandles.com.au>', to: [to], reply_to: replyTo, subject, text, html, headers })
  });
  if (!r.ok) { const b = await r.json().catch(() => ({})); throw new Error(String(b.message || 'The email service answered ' + r.status).replace(/[^\s@<>()"',]+@[^\s@<>()"',]+/g, '(email address)')); }
}
