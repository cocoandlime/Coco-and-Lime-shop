// Phone notifications, for signed-in HQ users. POST {op:'key'} | {op:'add'|'remove'|'test', endpoint, keys}
import { json, configured, hqUser } from '../lib/hq.mjs';
import { getDoc, putDoc, deleteDoc } from '../lib/db.mjs';
import { pushKeys, pushTo, goodEndpoint, goodKeys, phoneId } from '../lib/push.mjs';

export default async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'POST only' });
  if (!configured()) return json(503, { error: 'HQ isn’t set up yet.' });
  if (!(await hqUser(req).catch(() => null))) return json(401, { error: 'Please sign in again.' });
  try {
    const { op, endpoint, keys } = await req.json();
    if (op === 'key') return json(200, { key: (await pushKeys()).pub });
    if (!goodEndpoint(endpoint)) return json(400, { error: 'This browser’s notifications aren’t supported. Try Chrome on your phone.' });
    const id = phoneId(endpoint);
    if (op === 'add') { await putDoc('push', id, { endpoint, at: Date.now(), ...(goodKeys(keys) ? { keys: { p256dh: keys.p256dh, auth: keys.auth } } : {}) }); return json(200, { ok: true }); }
    if (op === 'remove') { await deleteDoc('push', id); return json(200, { ok: true }); }
    if (op === 'test') {
      if (!(await getDoc('push', id))) return json(404, { error: 'Turn notifications on for this phone first.' });
      if (await pushTo(endpoint, await pushKeys())) return json(200, { ok: true });
      await deleteDoc('push', id); return json(410, { error: 'This phone’s notifications have stopped. Turn them on again.' });
    }
    return json(400, { error: 'Unknown request' });
  } catch (e) { console.error('hq-push', e.message); return json(502, { error: 'That didn’t work. Please try again in a minute.' }); }
};
