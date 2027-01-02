import { json, configured, setupOpen } from '../lib/hq.mjs';
// Public settings the HQ page needs to connect (safe to share)
export default async () => configured()
  ? json(200, { url: process.env.SUPABASE_URL, key: process.env.SUPABASE_PUBLISHABLE_KEY, setup: setupOpen() })
  : json(503, { error: 'HQ isn’t set up yet: add the Supabase keys in Netlify.' });
