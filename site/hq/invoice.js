// Lays out a wholesale invoice. Used by HQ (view, print, save as PDF) and by the function that emails it.
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const n = v => Number(v) || 0;
export const cash = v => (v < 0 ? '-$' : '$') + Math.abs(n(v)).toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const niceDate = s => { if (!s) return ''; const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }); };
export const invoiceNo = o => 'INV-' + o.inv.no;
export const invoiceTitle = o => o.inv.gst ? 'Tax invoice' : 'Invoice';

export function invoiceSums(o) {
  const sub = (o.items || []).reduce((a, i) => a + n(i.qty) * n(i.price), 0), total = n(o.total);
  const off = Math.round((sub + n(o.shipping) - total) * 100) / 100;   // discounts and any loyalty reward
  return { sub, off, shipping: n(o.shipping), total, gst: o.inv.gst ? Math.round(total / 11 * 100) / 100 : 0 };
}

export function invoiceHTML(o, customer, settings) {
  const c = customer || {}, s = settings || {}, t = invoiceSums(o), cell = 'padding:10px 6px;border-bottom:1px solid #e6e6e6;', right = cell + 'text-align:right;white-space:nowrap;';
  const line = (a, b, strong) => `<tr><td style="padding:5px 6px;${strong ? 'font-weight:bold;font-size:18px' : ''}">${a}</td><td style="padding:5px 6px;text-align:right;${strong ? 'font-weight:bold;font-size:18px' : ''}">${b}</td></tr>`;
  const lines = a => a.filter(Boolean).map(esc).join('<br>');
  return `<div style="color:#111;font-family:Arial,sans-serif;font-size:14px;line-height:1.5">
<table style="width:100%;border-collapse:collapse"><tr><td style="vertical-align:top;padding:0 6px 20px"><b style="font-size:18px">${esc(s.business || 'Coco and Lime')}</b><br>${lines([s.abn && 'ABN ' + s.abn, s.email, s.phone, s.web])}</td>
<td style="vertical-align:top;text-align:right;padding:0 6px 20px"><b style="font-size:24px;font-weight:500">${invoiceTitle(o)}</b><br>${esc(invoiceNo(o))}<br>Date: ${niceDate(o.inv.date)}<br>${o.inv.paid ? '<b>Paid ' + niceDate(o.inv.paid) + '</b>' : '<b>Due: ' + niceDate(o.inv.due) + '</b>'}</td></tr></table>
<p style="margin:0 6px 20px"><b>Bill to</b><br>${lines([c.business, c.name || o.customerName || 'Customer', c.abn && 'ABN ' + c.abn, c.address, c.email])}</p>
<table style="width:100%;border-collapse:collapse"><thead><tr><th style="${cell}text-align:left">Item</th><th style="${right}">Qty</th><th style="${right}">Each</th><th style="${right}">Amount</th></tr></thead><tbody>
${(o.items || []).map(i => `<tr><td style="${cell}">${esc(i.name)}</td><td style="${right}">${n(i.qty)}</td><td style="${right}">${cash(i.price)}</td><td style="${right}">${cash(n(i.qty) * n(i.price))}</td></tr>`).join('')}</tbody></table>
<table style="margin:14px 0 0 auto;border-collapse:collapse;min-width:240px">${line('Subtotal', cash(t.sub))}${t.off > 0 ? line('Discount', cash(-t.off)) : ''}${t.shipping ? line('Shipping', cash(t.shipping)) : ''}${line('Total', cash(t.total), true)}${o.inv.gst ? line('Total includes GST of', cash(t.gst)) : line('No GST has been charged', '')}</table>
${s.bank && !o.inv.paid ? `<p style="margin:24px 6px 0;white-space:pre-line"><b>How to pay</b>\n${esc(s.bank)}\nReference: ${esc(invoiceNo(o))}</p>` : ''}
<p style="margin:24px 6px 0">Thank you for stocking Coco and Lime.</p></div>`;
}

export function invoiceText(o, settings) {
  const s = settings || {};
  return `Hi,\n\nHere is ${invoiceTitle(o).toLowerCase()} ${invoiceNo(o)} for ${cash(o.total)}, ${o.inv.paid ? 'paid ' + niceDate(o.inv.paid) + '. Thank you' : 'due ' + niceDate(o.inv.due)}.\n\n${(o.items || []).map(i => i.qty + ' x ' + i.name + ' at ' + cash(i.price)).join('\n')}\n\nTotal: ${cash(o.total)}${o.inv.gst ? ' (includes GST of ' + cash(invoiceSums(o).gst) + ')' : ''}\n${s.bank && !o.inv.paid ? '\nHow to pay:\n' + s.bank + '\nReference: ' + invoiceNo(o) + '\n' : ''}\nThank you,\n${s.business || 'Coco and Lime'}${s.abn ? '\nABN ' + s.abn : ''}`;
}
