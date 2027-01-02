// The words in the shop's automatic emails, and the look they share. The functions that send them and HQ's preview both use this.
// Tara's own words are in config document "emails": { signoff, <email>: { subject, text } }. Words in {curly brackets} are filled in.
// What an email has to say (the items, prices, codes, rules, unsubscribe link) is added by the sender and isn't here.
export const EMAILS = {
  order: { name: 'Order confirmation', when: 'When an order is paid', subject: 'Thanks for your order', text: 'Thank you for your order.', vars: {}, adds: 'Their items, totals, address, any Rewards points and when to expect it' },
  posted: { name: 'Order posted', when: 'When you press “Email the customer” on an order', subject: 'Your Coco and Lime order is on its way', heading: 'Your order is on its way', text: 'Good news: your order is packed and on its way with Australia Post.', vars: {}, adds: 'Their items and the tracking link' },
  back: { name: 'Back in stock', when: 'When something they asked about is back', subject: 'Back in stock: {product}', heading: 'It’s back', text: '{product} is back in stock. We pour in small batches, so it may not last long.', vars: { product: 'Rose Gold – Island Spa' }, adds: 'A button to the product' },
  welcome: { name: 'Welcome to Rewards', when: 'When someone joins Rewards', subject: 'Welcome to Coco and Lime Rewards', text: 'Thanks for joining.', vars: {}, adds: 'Their points, how rewards work and their code for a friend' },
  reward: { name: 'Reward earned', when: 'When someone has enough points', subject: 'Your {amount} reward from Coco and Lime', text: 'Thank you for shopping with us. Your points have earned you {amount} off.', vars: { amount: '$10' }, adds: 'Their code and its rules' },
  thanks: { name: 'Thanks for a friend', when: 'When a friend’s first order is paid', subject: 'Your friend ordered, so here’s {amount}', text: 'Thanks for sharing Coco and Lime. A friend has just used your code, so here’s {amount} off for you too.', vars: { amount: '$10' }, adds: 'Their code and its rules' },
  birthday: { name: 'Birthday treat', when: 'In their birthday month', subject: 'Happy birthday month! Here’s {amount} off', text: 'Happy birthday from Coco and Lime. Here’s {amount} off to treat yourself in {month}.', vars: { amount: '$5', month: 'March' }, adds: 'Their code and its rules' }
};
const str = (v, max) => String(v ?? '').replace(/\r/g, '').trim().slice(0, max);
export const escMail = v => String(v ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// -> {subject, heading, text, signoff}, with {these} filled in from vars
export function emailWords(set, key, vars = {}) {
  const base = EMAILS[key], own = (set || {})[key] || {}, fill = s => s.replace(/\{(\w+)\}/g, (all, k) => k in vars ? vars[k] : all), subject = str(own.subject, 120).replace(/\n/g, ' ');
  return { subject: fill(subject || base.subject), heading: fill(subject || base.heading || base.subject), text: fill(str(own.text, 1000) || base.text), signoff: str((set || {}).signoff, 200) };
}
export const para = t => `<p style="white-space:pre-line">${escMail(t)}</p>`;
export const mailButton = (href, label) => `<a href="${escMail(href)}" style="display:inline-block;background:#000;color:#fff;text-decoration:none;font-weight:bold;padding:14px 28px;border-radius:99px">${escMail(label)}</a>`;
export const mailLayout = (site, title, body, foot, width = 520) => `<div style="background:#f4f4f4;padding:24px 12px;font-family:Arial,sans-serif;color:#111"><div style="max-width:${width}px;margin:0 auto;background:#fff;border-radius:16px;overflow:hidden">
<div style="background:#000;text-align:center;padding:22px"><img src="${site}/assets/img/logo-white.png" width="96" height="96" alt="Coco and Lime"></div>
<div style="padding:28px;font-size:16px;line-height:1.6">${title ? `<h1 style="font-size:24px;font-weight:500;margin:0 0 14px">${escMail(title)}</h1>` : ''}${body}</div>
<div style="padding:18px 28px;border-top:1px solid #e6e6e6;font-size:13px;line-height:1.6;color:#5e5e5e">${foot}</div></div></div>`;
