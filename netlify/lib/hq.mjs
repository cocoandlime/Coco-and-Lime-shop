// Shared helpers for the HQ functions
export const URL_ = () => (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
export const secretHeaders = () => {
  const k = process.env.SUPABASE_SECRET_KEY || '';
  // New sb_secret_ keys go in apikey only; older service_role keys (JWTs) also need Authorization
  return k.startsWith('eyJ') ? { apikey: k, Authorization: 'Bearer ' + k } : { apikey: k };
};
export const json = (status, body) => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }
});
export const configured = () => !!(process.env.SUPABASE_URL && process.env.SUPABASE_PUBLISHABLE_KEY && process.env.SUPABASE_SECRET_KEY);

// First-time setup only works while a setup code of 12 or more characters is saved in Netlify
export const setupOpen = () => (process.env.HQ_SETUP_CODE || '').trim().length >= 12;

export async function isAllowed(email) {
  if (!email) return false;
  const r = await fetch(`${URL_()}/rest/v1/hq_users?select=email`, { headers: secretHeaders() });
  if (!r.ok) throw new Error('allowlist ' + r.status);
  const rows = await r.json();
  return rows.some(x => String(x.email).toLowerCase() === String(email).toLowerCase());
}

// Returns the signed-in HQ user's email, or null
export async function hqUser(req) {
  const tok = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!tok) return null;
  const r = await fetch(`${URL_()}/auth/v1/user`, {
    headers: { apikey: process.env.SUPABASE_PUBLISHABLE_KEY, Authorization: 'Bearer ' + tok }
  });
  if (!r.ok) return null;
  const u = await r.json();
  if (needsCode(u, tok)) return null;
  return (await isAllowed(u.email)) ? u.email : null;
}
// Has two-step sign-in, but this session only gave the password. The token was just checked by Supabase above.
export const twoStep = u => (u.factors || []).some(f => f.status === 'verified');
export const needsCode = (u, tok) => { try { return twoStep(u) && JSON.parse(Buffer.from(tok.split('.')[1], 'base64url').toString()).aal !== 'aal2'; } catch { return true; } };

export async function createUser(email, password) {
  const r = await fetch(`${URL_()}/auth/v1/admin/users`, {
    method: 'POST',
    headers: { ...secretHeaders(), 'content-type': 'application/json' },
    body: JSON.stringify({ email, password, email_confirm: true })
  });
  const body = await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, body };
}
