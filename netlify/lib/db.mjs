// Reading and writing HQ records from the server, with the secret key
import { secretHeaders, URL_ } from './hq.mjs';

async function rest(query, init = {}) {
  const r = await fetch(`${URL_()}/rest/v1/docs?${query}`, { ...init, headers: { ...secretHeaders(), ...init.headers }, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error('Database error ' + r.status);
  return r;
}
export const getDocs = async collection => {
  const all = [];
  for (let from = 0; ; from += 1000) {
    const page = await (await rest(`select=id,data&collection=eq.${collection}&order=id&limit=1000&offset=${from}`)).json();
    all.push(...page);
    if (page.length < 1000) return all;
  }
};
export const getDoc = async (collection, id) => {
  const rows = await (await rest(`select=id,data&collection=eq.${collection}&id=eq.${encodeURIComponent(id)}`)).json();
  return rows[0] ? rows[0].data : null;
};
export const putDoc = (collection, id, data) => rest('on_conflict=collection,id', {
  method: 'POST', headers: { 'content-type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
  body: JSON.stringify({ collection, id, data, updated_at: new Date().toISOString() })
});
export const deleteDoc = (collection, id) => rest(`collection=eq.${collection}&id=eq.${encodeURIComponent(id)}`, { method: 'DELETE' });

export const cleanEmail = v => { const e = String(v || '').trim().toLowerCase(); return e.length <= 200 && /^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]+$/.test(e) ? e : ''; };
export const sameEmail = (a, b) => String(a || '').trim().toLowerCase() === b;
