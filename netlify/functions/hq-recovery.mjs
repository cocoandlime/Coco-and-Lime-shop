// Two-step sign-in's way back in. POST {op:'new'} makes a recovery code (needs a full two-step sign-in).
// POST {op:'use', code} turns two-step sign-in off for someone who has given their password and that code.
// Only a scrambled copy of the code is kept, so nobody can read it back.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { json, configured, isAllowed, needsCode, secretHeaders, URL_ } from '../lib/hq.mjs';
import { getDoc, putDoc, deleteDoc } from '../lib/db.mjs';

const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';   // nothing that looks like something else
const tidy = v => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const scramble = (id, code) => createHash('sha256').update(id + '|' + tidy(code)).digest('hex');
const make = () => { let s = ''; while (s.length < 20) for (const b of randomBytes(32)) if (b < 248 && s.length < 20) s += LETTERS[b % 31]; return s.match(/.{5}/g).join('-'); };

export default async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'POST only' });
  if (!configured()) return json(503, { error: 'HQ isn’t set up yet.' });
  try {
    const tok = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, ''), b = await req.json();
    const r = tok && await fetch(`${URL_()}/auth/v1/user`, { headers: { apikey: process.env.SUPABASE_PUBLISHABLE_KEY, Authorization: 'Bearer ' + tok } });
    const u = r && r.ok ? await r.json() : null;
    if (!u || !(await isAllowed(u.email))) return json(401, { error: 'Please sign in again.' });
    if (b.op === 'new') {
      if (needsCode(u, tok)) return json(401, { error: 'Please sign in again.' });
      const code = make(); await putDoc('recovery', u.id, { hash: scramble(u.id, code), made: Date.now() });
      return json(200, { code });
    }
    if (b.op === 'use') {
      const saved = await getDoc('recovery', u.id), given = scramble(u.id, b.code);
      if (!saved || !timingSafeEqual(Buffer.from(saved.hash), Buffer.from(given))) return json(403, { error: 'That recovery code isn’t right. Check each letter and try again.' });
      for (const f of u.factors || []) {
        const d = await fetch(`${URL_()}/auth/v1/admin/users/${u.id}/factors/${f.id}`, { method: 'DELETE', headers: secretHeaders() });
        if (!d.ok) return json(502, { error: 'Couldn’t turn two-step sign-in off just now. Please try again.' });
      }
      await deleteDoc('recovery', u.id);
      return json(200, { ok: true });
    }
    return json(400, { error: 'Unknown request' });
  } catch { return json(500, { error: 'Something went wrong. Please try again.' }); }
};
