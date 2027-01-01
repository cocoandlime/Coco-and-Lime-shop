// Phone notifications for new orders and Rewards sign-ups (web push). An order's carries nothing at all, and a sign-up's only the
// word "join", scrambled for that phone. No customer details pass through Google or Apple: site/hq/sw.js has the fixed words it shows.
import { createCipheriv, createECDH, createHash, createPrivateKey, generateKeyPairSync, hkdfSync, randomBytes, sign } from 'node:crypto';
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
// Scrambles a message so only that phone can read it (RFC 8291, aes128gcm)
export const goodKeys = k => !!k && typeof k.p256dh === 'string' && typeof k.auth === 'string' && Buffer.from(k.p256dh, 'base64url').length === 65 && Buffer.from(k.auth, 'base64url').length === 16;
export function scramble(text, phone) {
  const theirs = Buffer.from(phone.p256dh, 'base64url'), pair = createECDH('prime256v1'), ours = pair.generateKeys(), salt = randomBytes(16);
  const key = Buffer.from(hkdfSync('sha256', pair.computeSecret(theirs), Buffer.from(phone.auth, 'base64url'), Buffer.concat([Buffer.from('WebPush: info\0'), theirs, ours]), 32));
  const part = (name, size) => Buffer.from(hkdfSync('sha256', key, salt, Buffer.from(`Content-Encoding: ${name}\0`), size));
  const c = createCipheriv('aes-128-gcm', part('aes128gcm', 16), part('nonce', 12)), size = Buffer.alloc(4); size.writeUInt32BE(4096);
  return Buffer.concat([salt, size, Buffer.from([ours.length]), ours, c.update(Buffer.concat([Buffer.from(text), Buffer.from([2])])), c.final(), c.getAuthTag()]);
}
// Sends to one phone. Returns false if that phone has gone for good.
export async function pushTo(endpoint, keys, message) {
  if (!goodEndpoint(endpoint)) return false;
  const part = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const body = part({ typ: 'JWT', alg: 'ES256' }) + '.' + part({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: 'mailto:' + CONTACT });
  const sig = sign('sha256', Buffer.from(body), { key: createPrivateKey({ key: keys.jwk, format: 'jwk' }), dsaEncoding: 'ieee-p1363' }).toString('base64url');
  const r = await fetch(endpoint, { method: 'POST', ...(message ? { body: message } : {}), headers: { TTL: '86400', Urgency: 'high', ...(message ? { 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream' } : { 'Content-Length': '0' }), Authorization: `vapid t=${body}.${sig}, k=${keys.pub}` }, signal: AbortSignal.timeout(8000) });
  if (r.status === 404 || r.status === 410) return false;
  if (!r.ok) throw new Error('Push service ' + r.status);
  return true;
}
// kind 'join' is a Rewards sign-up. Anything else is an order. A phone that can't read messages is left out, so it never shows the wrong one.
export async function pushAll(kind) {
  const phones = await getDocs('push'); if (!phones.length) return 0;
  const keys = await pushKeys(); let sent = 0;
  for (const p of phones) try { if (kind && !goodKeys(p.data.keys)) continue; if (await pushTo(p.data.endpoint, keys, kind && scramble(kind, p.data.keys))) sent++; else await deleteDoc('push', p.id); } catch (e) { console.error('Phone notification:', e.message); }
  return sent;
}
