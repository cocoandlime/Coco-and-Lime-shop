// The scent finder's content: scents.json with HQ's changes on top. Used by the website and HQ.
// set is what HQ saved: { on, questions:{key:{ask, options:{key:words}}}, scents:{name:{about, skip, score:{key:0-6}}} }
const words = (v, normal, max) => String(v ?? '').trim().slice(0, max) || normal;
export function mergeFinder(base, set) {
  const Q = set.questions || {}, F = set.scents || {}, keys = base.questions.flatMap(q => q.options.map(o => o[0]));
  const questions = base.questions.map(q => { const x = Q[q.key] || {};
    return { key: q.key, ask: words(x.ask, q.ask, 120), options: q.options.map(([k, t]) => [k, words((x.options || {})[k], t, 60)]) }; });
  const scents = base.scents.map(s => { const x = F[s.name]; if (!x) return { ...s };
    const score = {}; for (const k of keys) { const n = Math.round(+(x.score || s.score)[k]) || 0; if (n > 0) score[k] = Math.min(6, n); }
    return { name: s.name, about: words(x.about, s.about, 200), score, ...(x.skip ? { skip: true } : {}) }; });   // Tara has been over this one, so it's no longer a guess
  return { on: set.on !== false, questions, scents };
}
