// GET -> {on, questions, scents}: the scent finder's words and matches, with HQ's changes on top of scents.json.
import base from '../../site/assets/scents.json';
import { configured, secretHeaders, URL_ } from '../lib/hq.mjs';
import { cleanRange } from '../../site/assets/range.js';
import { mergeFinder } from '../../site/assets/finder.js';

export default async () => {
  let set = {}, range = cleanRange(), ok = true;
  if (configured()) try {
    const r = await fetch(`${URL_()}/rest/v1/docs?select=collection,id,data&collection=eq.config&id=in.(scentFinder,range)`, { headers: secretHeaders(), signal: AbortSignal.timeout(5000) });
    if (!r.ok) throw new Error('finder ' + r.status);
    const rows = await r.json(), of = id => (rows.find(x => x.id === id) || {}).data;
    set = of('scentFinder') || {}; range = cleanRange(of('range'));
  } catch { ok = false; }
  return new Response(JSON.stringify(mergeFinder(base, set, range.scents, range.hide.scents)), { headers: { 'content-type': 'application/json', 'cache-control': ok ? 'public, max-age=30' : 'no-store' } });
};
