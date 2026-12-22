// Sends the signed-in HQ user a sample of the unfinished-cart email
import { randomUUID } from 'node:crypto';
import { json, configured, hqUser } from '../lib/hq.mjs';
import { getDoc } from '../lib/db.mjs';
import { DEFAULTS, canSend, cartId, sendReminder } from '../lib/reminders.mjs';

export default async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'POST only' });
  if (!configured()) return json(503, { error: 'Not set up' });
  const to = await hqUser(req).catch(() => null);
  if (!to) return json(401, { error: 'Please sign in again.' });
  try {
    if (!canSend()) return json(400, { error: 'The email sending account isn’t connected yet.' });
    const settings = await getDoc('config', 'settings');
    const config = { ...DEFAULTS, ...await getDoc('config', 'cartEmail') }, token = randomUUID();
    await sendReminder({ to, items: [{ id: 'med-island-spa', qty: 2 }], id: cartId('test'), token, settings, config: { ...config, subject: 'Test: ' + config.subject }, key: 'test-' + token });
    return json(200, { to });
  } catch (e) { return json(502, { error: e.message }); }
};
