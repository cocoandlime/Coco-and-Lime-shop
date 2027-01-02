import { createHash, timingSafeEqual } from 'node:crypto';
import { json, configured, isAllowed, createUser, setupOpen } from '../lib/hq.mjs';
// First-time password setup. Closed unless HQ_SETUP_CODE is set in Netlify, because the shop's email address is
// public: without the code, a stranger could choose the first password. Remove HQ_SETUP_CODE again afterwards.
const same = (a, b) => timingSafeEqual(...[a, b].map(v => createHash('sha256').update(v).digest()));
export default async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'POST only' });
  if (!configured()) return json(503, { error: 'HQ isn’t set up yet.' });
  if (!setupOpen()) return json(403, { error: 'First-time setup is closed. Sign in with your password, or tap “Forgot password?”.' });
  let b; try { b = await req.json(); } catch { return json(400, { error: 'Bad request' }); }
  const email = String(b.email || '').trim().toLowerCase(), password = String(b.password || '');
  if (!same(String(b.code || '').trim(), process.env.HQ_SETUP_CODE.trim())) return json(403, { error: 'That setup code isn’t right.' });
  if (password.length < 10) return json(400, { error: 'Use a password of at least 10 characters.' });
  try {
    if (!(await isAllowed(email))) return json(403, { error: 'That email isn’t allowed to use HQ.' });
    const r = await createUser(email, password);
    if (r.ok) return json(200, { ok: true });
    const msg = String(r.body?.msg || r.body?.message || r.body?.error_description || '');
    if (r.status === 422 || /already/i.test(msg)) return json(409, { error: 'This email already has a password. Sign in instead.' });
    return json(500, { error: 'Couldn’t set the password (' + (msg || r.status) + ').' });
  } catch (e) { return json(500, { error: 'Couldn’t reach the database. Has the setup script been run?' }); }
};
