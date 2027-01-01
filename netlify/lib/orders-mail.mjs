// What happens when a website order is paid: a confirmation email to the shopper, and an email and phone
// notification to Tara. The emails need Resend; the phone notification doesn't.
// Each order is only emailed once, whether the thank-you page or the hourly job gets to it first.
import { SITE, mailReady, contactOf, escHtml as esc, button, layout, sendMail } from './mail.mjs';
import { getDoc, getDocs, putDoc, deleteDoc, cleanEmail } from './db.mjs';
import { pushAll } from './push.mjs';
import { cleanAbn, cleanWords } from './promos.mjs';

const money = c => '$' + ((c || 0) / 100).toFixed(2), DAY = 864e5;
const stripe = async path => {
  const r = await fetch('https://api.stripe.com/v1/checkout/sessions' + path, { headers: { Authorization: 'Bearer ' + process.env.STRIPE_SECRET_KEY }, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error('Stripe ' + r.status);
  return r.json();
};
const ours = (s, now) => s.payment_status === 'paid' && s.metadata && s.metadata.source === 'website' && now - s.created * 1000 < 2 * DAY;

// Returns true if the shopper has been emailed, now or before
export async function mailOrder(id, now = Date.now()) {
  if (!process.env.STRIPE_SECRET_KEY) return false;
  const done = (await getDoc('mailed', id)) || {};
  if (done.phone && (!mailReady() || done.shopper && done.shop)) return done.shopper === 'sent';
  const s = await stripe('/' + id);
  if (!ours(s, now)) return done.shopper === 'sent';
  if (!done.phone) { done.phone = true; await putDoc('mailed', id, { ...done, at: now }); await pushAll().catch(e => console.error('Phone notification:', e.message)); }
  if (!mailReady()) return false;
  const lines = (await stripe('/' + id + '/line_items?limit=100')).data || [], meta = s.metadata;
  const settings = (await getDoc('config', 'settings')) || {}, words = cleanWords((await getDoc('config', 'words')) || {}), contact = contactOf(settings), business = settings.business || 'Coco and Lime', abn = cleanAbn(settings.abn);
  const c = s.customer_details || {}, to = cleanEmail(c.email), pickup = meta.delivery === 'pickup';
  const at = (s.collected_information && s.collected_information.shipping_details) || s.shipping_details || {}, a = at.address || {};
  const where = [at.name || c.name, a.line1, a.line2, [a.city, a.state, a.postal_code].filter(Boolean).join(' ')].filter(Boolean);
  const t = s.total_details || {}, post = s.shipping_cost ? s.shipping_cost.amount_total : t.amount_shipping;
  const sums = [['Subtotal', money(s.amount_subtotal)], ...(t.amount_discount ? [[meta.coupon ? 'Savings (code ' + meta.coupon + ')' : 'Savings', '-' + money(t.amount_discount)]] : []), [pickup ? 'Local pickup' : 'Postage', meta.freepost ? 'Free' : money(post)], ['Total paid', money(s.amount_total)]];
  const items = lines.map(l => [`${l.quantity} × ${l.description}`, money(l.amount_subtotal)]);
  const table = rows => `<table style="width:100%;border-collapse:collapse;margin:14px 0">${rows.map(([x, y]) => `<tr><td style="padding:6px 0;border-bottom:1px solid #eee">${esc(x)}</td><td style="padding:6px 0 6px 12px;border-bottom:1px solid #eee;text-align:right;white-space:nowrap">${esc(y)}</td></tr>`).join('')}</table>`;
  const plain = rows => rows.map(r => r.join('  ')).join('\n');
  const next = pickup ? 'We’ll email you to arrange a pickup time.' : ['We’ll let you know when it’s posted.', words.posting].filter(Boolean).join(' ');
  if (!done.shopper) {
    if (!to || settings.mailShopper === false) done.shopper = 'skipped';
    else {
      const foot = [business, abn && 'ABN ' + abn, contact].filter(Boolean).join(' · ');
      await sendMail({ to, replyTo: contact, subject: 'Thanks for your order', key: 'order-' + id,
        text: `Hi${c.name ? ' ' + c.name.split(' ')[0] : ''},\n\nThank you for your order. ${next}\n\n${plain(items)}\n\n${plain(sums)}\n${pickup ? '' : '\nPosting to:\n' + where.join('\n') + '\n'}${meta.gift ? '\nGift note: ' + meta.gift + '\n' : ''}\nIf anything looks wrong, reply to this email.\nReturns: ${SITE()}/returns.html\n\n${foot}`,
        html: layout('Thanks for your order', `<p>Hi${c.name ? ' ' + esc(c.name.split(' ')[0]) : ''}, thank you for your order. ${esc(next)}</p>${table(items)}${table(sums)}${pickup ? '' : `<p><b>Posting to</b><br>${where.map(esc).join('<br>')}</p>`}${meta.gift ? `<p><b>Gift note</b><br>${esc(meta.gift)}</p>` : ''}<p>If anything looks wrong, reply to this email.</p>`, `${esc(foot)}<br><a href="${SITE()}/returns.html" style="color:#5e5e5e">Returns</a> · <a href="${SITE()}/care.html" style="color:#5e5e5e">Candle care</a>`) });
      done.shopper = 'sent';
    }
    await putDoc('mailed', id, { ...done, at: now });
  }
  if (!done.shop) {
    if (settings.mailMe !== false) await sendMail({ to: contact, replyTo: to || contact, subject: `New order: ${money(s.amount_total)}${s.livemode === false ? ' (test)' : ''}`, key: 'new-' + id,
      text: `${c.name || 'Someone'} just ordered.\n\n${plain(items)}\n\n${plain(sums)}\n${meta.packing ? '\nPack in: ' + meta.packing + '\n' : ''}${meta.isgift ? '\nThis is a gift.\n' : ''}${meta.gift ? '\nGift note: ' + meta.gift + '\n' : ''}\nImport it in HQ: ${SITE()}/hq/#orders`,
      html: layout('New website order', `<p>${esc(c.name || 'Someone')} just ordered.</p>${table(items)}${table(sums)}${meta.packing ? `<p><b>Pack in</b><br>${esc(meta.packing).split('; ').join('<br>')}</p>` : ''}${meta.isgift ? '<p><b>This is a gift.</b></p>' : ''}${meta.gift ? `<p><b>Gift note</b><br>${esc(meta.gift)}</p>` : ''}<p style="margin:24px 0">${button(SITE() + '/hq/#orders', 'Open HQ')}</p>`, 'Sent by your website. You can turn these off in HQ > Settings.') });
    done.shop = 'done'; await putDoc('mailed', id, { ...done, at: now });
  }
  return done.shopper === 'sent';
}

// Catches orders where the shopper closed the page before it could ask for the email
export async function mailMissed(now = Date.now()) {
  if (!process.env.STRIPE_SECRET_KEY) return;
  const marks = await getDocs('mailed'), done = new Set(marks.filter(m => m.data.phone && (!mailReady() || m.data.shopper && m.data.shop)).map(m => m.id));
  for (const m of marks) if (now - m.data.at > 7 * DAY) await deleteDoc('mailed', m.id);
  const recent = (await stripe('?status=complete&limit=100&created[gte]=' + Math.floor((now - DAY) / 1000))).data || [];
  for (const s of recent) if (ours(s, now) && now - s.created * 1000 > 3 * 60e3 && !done.has(s.id)) await mailOrder(s.id, now);
}
