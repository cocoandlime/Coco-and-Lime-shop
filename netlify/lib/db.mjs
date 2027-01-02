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
// The documents in a collection where one field has this value
export const findDocs = async (collection, field, value) => (await rest(`select=id,data&collection=eq.${collection}&data->>${field}=eq.${encodeURIComponent(value)}&limit=1000`)).json();
// Creates a document only if it isn't there yet. True if this call made it, so only one of two at once goes ahead.
export const claimDoc = async (collection, id, data) => (await (await rest('on_conflict=collection,id', {
  method: 'POST', headers: { 'content-type': 'application/json', Prefer: 'resolution=ignore-duplicates,return=representation' },
  body: JSON.stringify({ collection, id, data, updated_at: new Date().toISOString() })
})).json()).length > 0;
// Changes a counting document without losing anyone when two visits land together: `n` goes up by one each time,
// and a change only saves if nobody else's got in first. Returns false if `change` says no (null) or it kept losing.
export async function bumpDoc(collection, id, change) {
  for (let i = 0; i < 6; i++) {
    const was = await getDoc(collection, id), next = change({ ...(was || { n: 0 }) }); if (!next) return false;
    next.n = (was ? was.n : 0) + 1;
    if (!was) { if (await claimDoc(collection, id, next)) return true; continue; }
    const r = await rest(`collection=eq.${collection}&id=eq.${encodeURIComponent(id)}&data->>n=eq.${was.n}`, { method: 'PATCH', headers: { 'content-type': 'application/json', Prefer: 'return=representation' }, body: JSON.stringify({ data: next, updated_at: new Date().toISOString() }) });
    if ((await r.json()).length) return true;
    await new Promise(r => setTimeout(r, 30 + Math.random() * 120 * (i + 1)));
  }
  return false;
}
// Removes everything in a collection that last changed before then (`at`, in milliseconds)
export const deleteOld = (collection, before) => rest(`collection=eq.${collection}&data->>at=lt.${Math.floor(before)}`, { method: 'DELETE' });
export const putDoc = (collection, id, data) => rest('on_conflict=collection,id', {
  method: 'POST', headers: { 'content-type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
  body: JSON.stringify({ collection, id, data, updated_at: new Date().toISOString() })
});
export const deleteDoc = (collection, id) => rest(`collection=eq.${collection}&id=eq.${encodeURIComponent(id)}`, { method: 'DELETE' });

export const cleanEmail = v => { const e = String(v || '').trim().toLowerCase(); return e.length <= 200 && /^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]+$/.test(e) ? e : ''; };
export const sameEmail = (a, b) => String(a || '').trim().toLowerCase() === b;
