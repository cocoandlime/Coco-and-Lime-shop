// Phone notifications for new orders (web push). They carry no text at all, so no customer details pass through
// Google or Apple: site/hq/sw.js shows the same fixed words every time.
import { createHash, createPrivateKey, generateKeyPairSync, sign } from 'node:crypto';
import { getDoc, getDocs, putDoc, deleteDoc } from './db.mjs';
import { CONTACT } from './mail.mjs';

const HOSTS = /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)$/;
export const goodEndpoint = v => { try { const u = new URL(v); return u.protocol === 'https:' && !u.port && HOSTS.test(u.hostname) && v.length < 1000; } catch { return false; } };
export const phoneId = endpoint => createHash('sha256').update(endpoint).digest('hex').slice(0, 40);

// The shop's own push key pair, made the first time it's needed
export async function pushKeys() {
  const old = await getDoc('keys', 'push'); if (old) return old;
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' }), jwk = privateKey.export({ format: 'jwk' });
  const pub = Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, 'base64url'), Buffer.from(jwk.y, 'base64url')]).toString('base64url');
  await putDoc('keys', 'push', { jwk, pub }); return { jwk, pub };
}
// Sends to one phone. Returns false if that phone has gone for good.
export async function pushTo(endpoint, keys) {
  if (!goodEndpoint(endpoint)) return false;
  const part = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const body = part({ typ: 'JWT', alg: 'ES256' }) + '.' + part({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: 'mailto:' + CONTACT });
  const sig = sign('sha256', Buffer.from(body), { key: createPrivateKey({ key: keys.jwk, format: 'jwk' }), dsaEncoding: 'ieee-p1363' }).toString('base64url');
  const r = await fetch(endpoint, { method: 'POST', headers: { TTL: '86400', Urgency: 'high', 'Content-Length': '0', Authorization: `vapid t=${body}.${sig}, k=${keys.pub}` }, signal: AbortSignal.timeout(8000) });
  if (r.status === 404 || r.status === 410) return false;
  if (!r.ok) throw new Error('Push service ' + r.status);
  return true;
}
export async function pushAll() {
  const phones = await getDocs('push'); if (!phones.length) return 0;
  const keys = await pushKeys(); let sent = 0;
  for (const p of phones) try { if (await pushTo(p.data.endpoint, keys)) sent++; else await deleteDoc('push', p.id); } catch (e) { console.error('Phone notification:', e.message); }
  return sent;
}
