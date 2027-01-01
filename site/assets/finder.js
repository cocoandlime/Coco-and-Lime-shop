import { isOn } from './deals.js';
// The scent finder's content: scents.json with HQ's changes on top. Used by the website and HQ.
// set is what HQ saved: { on, questions:{key:{ask, options:{key:words}}}, scents:{name:{about, skip, score:{key:0-6}}} }
const words = (v, normal, max) => String(v ?? '').trim().slice(0, max) || normal;
// Answers that are newer than what HQ saved keep their normal score. A question that's been replaced has a new key, so old wording never comes back.
// added and hidden are fragrances Tara added to or took off the website.
export function mergeFinder(base, set, added = [], hidden = []) {
  const Q = set.questions || {}, F = set.scents || {}, keys = base.questions.flatMap(q => q.options.map(o => o[0]));
  const questions = base.questions.map(q => { const x = Q[q.key] || {};
    return { key: q.key, ask: words(x.ask, q.ask, 120), options: q.options.map(([k, t]) => [k, words((x.options || {})[k], t, 60)]) }; });
  const all = [...base.scents, ...added.filter(n => !base.scents.some(s => s.name === n)).map(name => ({ name, about: '', score: {} }))];
  const scents = all.filter(s => !hidden.includes(s.name)).map(s => { const x = F[s.name]; if (!x) return { ...s };
    const score = {}; for (const k of keys) { const n = Math.round(+(x.score && k in x.score ? x.score : s.score)[k]) || 0; if (n > 0) score[k] = Math.min(6, n); }
    return { name: s.name, about: words(x.about, s.about, 200), score, ...(x.skip ? { skip: true } : {}) }; });   // Tara has been over this one, so it's no longer a guess
  return { on: isOn(set, true), questions, scents };
}
