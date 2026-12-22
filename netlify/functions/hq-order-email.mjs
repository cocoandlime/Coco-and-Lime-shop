// POST {kind:'posted'|'invoice', id}: emails the customer on that HQ order. Signed-in HQ users only.
// Everything in the email comes from the saved order, not from the request.
import { randomUUID } from 'node:crypto';
import { json, configured, hqUser } from '../lib/hq.mjs';
import { getDoc, cleanEmail } from '../lib/db.mjs';
import { mailReady, contactOf, escHtml as esc, button, layout, sendMail } from '../lib/mail.mjs';
import { invoiceHTML, invoiceText, invoiceNo, invoiceTitle } from '../../site/hq/invoice.js';

export default async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'POST only' });
  if (!configured()) return json(503, { error: 'Not set up' });
  if (!(await hqUser(req).catch(() => null))) return json(401, { error: 'Please sign in again.' });
  if (!mailReady()) return json(409, { error: 'The email sending account isn’t connected yet.', notConnected: true });
  try {
    const b = await req.json(), o = await getDoc('orders', String(b.id || ''));
    if (!o) return json(404, { error: 'That order wasn’t found.' });
    const customer = o.customerId ? await getDoc('customers', o.customerId) : null, settings = await getDoc('config', 'settings') || {};
    const to = cleanEmail(o.email) || cleanEmail(customer && customer.email);
    if (!to) return json(400, { error: 'This customer has no email address.' });
    const replyTo = contactOf(settings), business = settings.business || 'Coco and Lime';
    const foot = [business, settings.abn && 'ABN ' + settings.abn, replyTo].filter(Boolean).map(esc).join(' · ');
    if (b.kind === 'posted' && o.status === 'Shipped') {
      const track = /^[A-Z0-9]{6,40}$/.test(o.tracking || '') ? 'https://auspost.com.au/track/' + o.tracking : '';
      const list = (o.items || []).map(i => i.qty + ' × ' + i.name), hi = 'Hi ' + (String((customer && customer.name) || '').trim().split(/\s+/)[0] || 'there') + ',';
      const intro = 'Good news: your order is packed and on its way with Australia Post.';
      await sendMail({ to, replyTo, key: 'posted-' + b.id + '-' + randomUUID(), subject: 'Your Coco and Lime order is on its way',
        text: `${hi}\n\n${intro}\n\n${list.join('\n')}\n\n${track ? 'Tracking number: ' + o.tracking + '\nTrack it: ' + track + '\n\n' : ''}If anything isn’t right when it arrives, just reply to this email.\n\n${business}`,
        html: layout('Your order is on its way', `<p style="margin:0 0 14px">${esc(hi)}</p><p style="margin:0 0 18px">${intro}</p><p style="line-height:1.8;margin:0 0 22px">${list.map(esc).join('<br>')}</p>${track ? `<p style="margin:0 0 18px">Tracking number: <b>${o.tracking}</b></p>${button(track, 'Track my parcel')}` : ''}<p style="margin:24px 0 0">If anything isn’t right when it arrives, just reply to this email.</p>`, foot) });
      return json(200, { to });
    }
    if (b.kind === 'invoice' && o.inv) {
      await sendMail({ to, replyTo, key: 'invoice-' + b.id + '-' + randomUUID(), subject: `${invoiceTitle(o)} ${invoiceNo(o)} from ${business}`, text: invoiceText(o, { ...settings, business }), html: layout('', invoiceHTML(o, customer, { ...settings, business, email: replyTo }), foot, 680) });
      return json(200, { to });
    }
    return json(400, { error: 'Nothing to send for this order.' });
  } catch (e) { return json(502, { error: e.message }); }
};
