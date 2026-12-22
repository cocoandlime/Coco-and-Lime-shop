// GET ?id= : a product photo uploaded in HQ. Every upload gets a new id, so browsers can keep it for good.
import { getDoc } from '../lib/db.mjs';
import { configured } from '../lib/hq.mjs';

const missing = () => new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } });
export default async (req) => {
  const id = new URL(req.url).searchParams.get('id') || '';
  if (!/^[a-z0-9]{6,40}$/.test(id) || !configured()) return missing();
  try {
    const p = await getDoc('photos', id), bytes = Buffer.from((p && p.jpg) || '', 'base64');
    if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return missing();   // JPEGs only
    return new Response(bytes, { headers: { 'content-type': 'image/jpeg', 'x-content-type-options': 'nosniff',
      'cache-control': 'public, max-age=31536000, immutable', 'netlify-cdn-cache-control': 'public, durable, max-age=31536000, immutable' } });
  } catch { return missing(); }
};
