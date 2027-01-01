// GET ?id= : a product photo uploaded in HQ. Every upload gets a new id, so browsers can keep it for good.
// GET ?wall= : a customer's photo Tara has approved. Only kept for an hour, so it's really gone soon after Tara deletes it.
import { getDoc } from '../lib/db.mjs';
import { configured } from '../lib/hq.mjs';

const missing = () => new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } });
export default async (req) => {
  const q = new URL(req.url).searchParams, wall = q.has('wall'), id = q.get(wall ? 'wall' : 'id') || '', keep = wall ? 'max-age=3600' : 'max-age=31536000, immutable';
  if (!/^[a-z0-9]{6,40}$/.test(id) || !configured()) return missing();
  try {
    const p = await getDoc(wall ? 'wallpics' : 'photos', id), bytes = Buffer.from((p && p.jpg) || '', 'base64');
    if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return missing();   // JPEGs only
    return new Response(bytes, { headers: { 'content-type': 'image/jpeg', 'x-content-type-options': 'nosniff',
      'cache-control': 'public, ' + keep, 'netlify-cdn-cache-control': 'public, durable, ' + keep } });
  } catch { return missing(); }
};
