// Sending email through Resend, and the look every Coco and Lime email shares
export const SITE = () => (process.env.URL || 'https://cocoandlimecandles.com.au').replace(/\/$/, '');
export const mailReady = () => !!process.env.RESEND_API_KEY;
export const CONTACT = 'cocoandlime@outlook.com.au';   // used unless HQ > Settings has a business email
export const contactOf = settings => (settings && settings.email) || CONTACT;
export const escHtml = v => String(v ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const button = (href, label) => `<a href="${escHtml(href)}" style="display:inline-block;background:#000;color:#fff;text-decoration:none;font-weight:bold;padding:14px 28px;border-radius:99px">${escHtml(label)}</a>`;
export const layout = (title, body, foot, width = 520) => `<div style="background:#f4f4f4;padding:24px 12px;font-family:Arial,sans-serif;color:#111"><div style="max-width:${width}px;margin:0 auto;background:#fff;border-radius:16px;overflow:hidden">
<div style="background:#000;text-align:center;padding:22px"><img src="${SITE()}/assets/img/logo-white.png" width="96" height="96" alt="Coco and Lime"></div>
<div style="padding:28px;font-size:16px;line-height:1.6">${title ? `<h1 style="font-size:24px;font-weight:500;margin:0 0 14px">${escHtml(title)}</h1>` : ''}${body}</div>
<div style="padding:18px 28px;border-top:1px solid #e6e6e6;font-size:13px;line-height:1.6;color:#5e5e5e">${foot}</div></div></div>`;

export async function sendMail({ to, replyTo, subject, text, html, headers, key }) {
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'content-type': 'application/json', 'Idempotency-Key': key },
    body: JSON.stringify({ from: process.env.MAIL_FROM || 'Coco and Lime <hello@cocoandlimecandles.com.au>', to: [to], reply_to: replyTo, subject, text, html, headers })
  });
  if (!r.ok) { const b = await r.json().catch(() => ({})); throw new Error(String(b.message || 'The email service answered ' + r.status).replace(/[^\s@<>()"',]+@[^\s@<>()"',]+/g, '(email address)')); }
}
