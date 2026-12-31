// GET -> {on, questions, scents}: the scent finder's words and matches, with HQ's changes on top of scents.json.
import base from '../../site/assets/scents.json';
import { configured, secretHeaders, URL_ } from '../lib/hq.mjs';
import { mergeFinder } from '../../site/assets/finder.js';

export default async () => {
  let set = {}, ok = true;
  if (configured()) try {
    const r = await fetch(`${URL_()}/rest/v1/docs?select=collection,id,data&collection=eq.config&id=eq.scentFinder`, { headers: secretHeaders(), signal: AbortSignal.timeout(5000) });
    if (!r.ok) throw new Error('finder ' + r.status);
    set = ((await r.json())[0] || {}).data || {};
  } catch { ok = false; }
  return new Response(JSON.stringify(mergeFinder(base, set)), { headers: { 'content-type': 'application/json', 'cache-control': ok ? 'public, max-age=30' : 'no-store' } });
};
