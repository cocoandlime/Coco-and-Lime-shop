// Leaves that move in a light breeze. Each drawing is redrawn on a small canvas in the same place as the still one, and
// every stem bends from where it's attached: the tips travel furthest, and no two stems keep the same time.
// Only loaded when "Gentle movement" is on and the device doesn't ask for less movement (see move() in app.js).
const num = s => s.match(/-?\d*\.?\d+/g).map(Number), rnd = i => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
const art = {};
async function load(url) {
  const doc = new DOMParser().parseFromString(await (await fetch(url)).text(), 'image/svg+xml'), [, , W, H] = num(doc.documentElement.getAttribute('viewBox')), groups = [];
  const read = (el, m) => {
    const g = { m, parts: [], stems: [] }; groups.push(g);
    const line = p => {   // stems come in pieces that get thinner; a piece that carries on from the last one is the same stem
      const n = num(p.getAttribute('d')), pts = []; for (let i = 0; i < n.length; i += 2) pts.push([n[i], n[i + 1]]);
      let s = g.stems.at(-1); const end = s && s.pts.at(-1);
      if (!end || Math.hypot(end[0] - pts[0][0], end[1] - pts[0][1]) > .2) g.stems.push(s = { pts: [pts[0]], color: p.parentNode.getAttribute('stroke') });
      const from = s.pts.length - 1; for (const q of pts.slice(1)) if (Math.hypot(q[0] - s.pts.at(-1)[0], q[1] - s.pts.at(-1)[1]) > .01) s.pts.push(q);
      g.parts.push({ s, from, to: s.pts.length - 1, w: +p.getAttribute('stroke-width') });
    };
    let leaf = null;
    for (const c of el.children) {
      if (c.tagName === 'g' && c.hasAttribute('transform')) {
        const t = c.getAttribute('transform'), tr = num(t.match(/translate\(([^)]*)/)[1]), sc = /scale/.test(t) ? num(t.match(/scale\(([^)]*)/)[1]) : [1, 1];
        read(c, [sc[0], sc[1], tr[0], tr[1]]);
      } else if (c.tagName === 'g') { for (const p of c.children) line(p); }
      else if (c.hasAttribute('stroke')) { const [x, y] = num(c.getAttribute('d')); g.parts.push(leaf = { x, y, stalk: new Path2D(c.getAttribute('d')), ink: c.getAttribute('stroke'), halves: [] }); }
      else if (!leaf) g.parts.push({ still: new Path2D(c.getAttribute('d')), fill: c.getAttribute('fill') });   // a knot where two stems meet
      else leaf.halves.push([c.getAttribute('fill'), new Path2D(c.getAttribute('d'))]);
    }
    for (const s of g.stems) {
      s.at = [0]; for (let i = 1; i < s.pts.length; i++) s.at.push(s.at[i - 1] + Math.hypot(s.pts[i][0] - s.pts[i - 1][0], s.pts[i][1] - s.pts[i - 1][1]));
      s.len = s.at.at(-1); const a = s.pts[0], b = s.pts.at(-1), d = Math.hypot(b[0] - a[0], b[1] - a[1]); s.dir = [(b[0] - a[0]) / d, (b[1] - a[1]) / d];
    }
    for (const l of g.parts) if (l.halves) {   // which stem each leaf grows from, and where along it
      let best = 1e9;
      g.stems.forEach((s, k) => { for (let i = 0; i < s.pts.length - 1; i++) {
        const [x, y] = s.pts[i], dx = s.pts[i + 1][0] - x, dy = s.pts[i + 1][1] - y, u = Math.max(0, Math.min(1, ((l.x - x) * dx + (l.y - y) * dy) / (dx * dx + dy * dy))), d = Math.hypot(x + u * dx - l.x, y + u * dy - l.y);
        if (d < best) { best = d; l.stem = k; l.i = i; l.u = u; }
      } });
    }
  };
  read(doc.documentElement, [1, 1, 0, 0]);
  return { W, H, groups: groups.filter(g => g.parts.length) };
}

// The breeze: a few slow waves that never quite repeat, with lulls in between. Positive blows to the right.
const wave = (t, a, b, c) => .5 * Math.sin(a * t) + .3 * Math.sin(b * t + 1.3) + .2 * Math.sin(c * t + 4.1);
const gust = t => { const g = Math.max(0, .35 + wave(t, .37, .59, .23)); return .3 + .7 * Math.min(1, g * g * 1.6); };
const wind = t => { const g = gust(t); return [g * (.35 + 1.1 * wave(t, .83, 1.57, 2.3)), g * (.15 + 1.5 * wave(t + 9, 1.03, 1.81, 2.7))]; };

const live = []; let clock = 20, last = 0, running = false;
function place(host, pseudo) {
  const cs = getComputedStyle(host, pseudo); if (cs.display === 'none' || cs.content === 'none' || !/url\(/.test(cs.backgroundImage)) return null;
  const url = cs.backgroundImage.match(/url\("?([^")]+)/)[1], w = parseFloat(cs.width), h = parseFloat(cs.height), css = { zIndex: cs.zIndex };
  if (!(w > 0) || !(h > 0)) return null;
  if (!pseudo) { css.left = 0; css.top = 0; }
  else if (cs.position === 'absolute') { const near = (a, b) => parseFloat(cs[a]) <= parseFloat(cs[b]) ? a : b, x = near('left', 'right'), y = near('top', 'bottom'); css[x] = cs[x]; css[y] = cs[y]; css.transform = cs.transform; css.transformOrigin = cs.transformOrigin; }
  else { css.left = cs.marginLeft; css.bottom = 0; }
  return { url, w, h, css };
}
async function grow(host, pseudo, calm) {
  const p = place(host, pseudo); if (!p) return;
  const a = await (art[p.url] ||= load(p.url)), k = Math.min(p.w / a.W, p.h / a.H) , ox = pseudo ? 0 : (p.w - a.W * k) / 2, oy = pseudo ? 0 : (p.h - a.H * k) / 2;
  // room to swing, except on the side the stems come in from
  const pad = { l: 30, r: 30, t: 24, b: 30 }; for (const g of a.groups) for (const s of g.stems) { const x = g.m[2] + g.m[0] * s.pts[0][0], y = g.m[3] + g.m[1] * s.pts[0][1]; if (x < 0) pad.l = 0; if (x > a.W) pad.r = 0; if (y < 0) pad.t = 0; }
  const c = document.createElement('canvas'), dpr = Math.min(2, devicePixelRatio || 1), cw = p.w + pad.l + pad.r, ch = p.h + pad.t + pad.b;
  c.width = Math.round(cw * dpr); c.height = Math.round(ch * dpr); c.className = 'leafart'; c.setAttribute('aria-hidden', 'true');
  const m = new DOMMatrix(p.css.transform && p.css.transform !== 'none' ? p.css.transform : undefined), box = document.createElement('span');
  box.className = 'leafbox'; box.setAttribute('aria-hidden', 'true'); Object.assign(box.style, p.css, { width: p.w + 'px', height: p.h + 'px' });
  for (const s of ['left', 'right', 'top', 'bottom']) if (typeof box.style[s] === 'string' && p.css[s] === 0) box.style[s] = '0';
  Object.assign(c.style, { left: -pad.l + 'px', top: -pad.t + 'px', width: cw + 'px', height: ch + 'px' }); box.append(c);
  const plant = { host, pseudo, box, c, x: c.getContext('2d'), dpr, k, ox: ox + pad.l, oy: oy + pad.t, seen: false, groups: a.groups.map((g, gi) => ({ g, sway: g.stems.map((s, i) => {
    const px = s.len * k, id = gi * 31 + i * 7 + live.length * 3, sx = Math.sign(m.a * g.m[0]) || 1, sy = Math.sign(m.d * g.m[1]) || 1;
    const reach = (8 + px * .035) * calm, T = Math.min(5.2, 2.3 + px / 260) * (.86 + .3 * rnd(id));
    // the wind as this stem feels it: across a hanging stem, up and down on a level one. Mirrored drawings feel it mirrored.
    return { amp: Math.min(.34, 2 * reach / px), w: 2 * Math.PI / T, wx: -s.dir[1] * sx, wy: s.dir[0] * sy, late: .7 * rnd(id + 1), a: 0, va: 0, b: 0, vb: 0, pts: s.pts.map(q => [q[0], q[1], 0]) };
  }) })) };
  if (pseudo !== '::before' && pseudo !== '::after' || getComputedStyle(host).position === 'static') host.style.position = 'relative';
  draw(plant); host.append(box); host.classList.add(pseudo ? 'grown-' + pseudo.slice(2) : 'grown'); live.push(plant); eyes.observe(c);
}
const eyes = new IntersectionObserver(es => { for (const e of es) { const p = live.find(p => p.c === e.target); if (p) { p.seen = e.isIntersecting; p.left = e.boundingClientRect.left; } } if (!running && live.some(p => p.seen)) { running = true; last = 0; requestAnimationFrame(tick); } }, { rootMargin: '40px' });

function step(p, dt) {
  for (const { sway } of p.groups) for (const s of sway) {
    const [x, y] = wind(clock - s.late - (p.left || 0) / 500), push = Math.tanh(x * s.wx + y * s.wy);   // gusts cross the page from the left
    s.va += (s.w * s.w * (push - s.a) - .5 * s.w * s.va) * dt; s.a += s.va * dt;
    const w = s.w * 2.1; s.vb += (w * w * (push - s.a * .6 - s.b) - .42 * w * s.vb) * dt; s.b += s.vb * dt;   // the tip whips a little after the rest
  }
}
function draw(p) {
  const { x: ctx, k, dpr } = p, S = k * dpr, g0 = gust(clock); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, p.c.width, p.c.height); ctx.lineCap = ctx.lineJoin = 'round';
  for (const { g, sway } of p.groups) {
    const [mx, my, tx, ty] = g.m, X = p.ox * dpr + S * tx, Y = p.oy * dpr + S * ty;
    g.stems.forEach((s, i) => {
      const w = sway[i], out = w.pts;
      for (let j = 1; j < s.pts.length; j++) {
        const t = s.at[j] / s.len, th = w.amp * (w.a * t + .5 * w.b * t * t), c = Math.cos(th), n = Math.sin(th), dx = s.pts[j][0] - s.pts[j - 1][0], dy = s.pts[j][1] - s.pts[j - 1][1];
        out[j][0] = out[j - 1][0] + dx * c - dy * n; out[j][1] = out[j - 1][1] + dx * n + dy * c; out[j][2] = th;
      }
    });
    g.parts.forEach((l, i) => {
      if (l.still) { ctx.setTransform(S * mx, 0, 0, S * my, X, Y); ctx.fillStyle = l.fill || '#76845f'; ctx.fill(l.still); return; }
      if (!l.halves) {
        const o = sway[g.stems.indexOf(l.s)].pts; ctx.setTransform(S * mx, 0, 0, S * my, X, Y); ctx.strokeStyle = l.s.color; ctx.lineWidth = l.w; ctx.beginPath(); ctx.moveTo(o[l.from][0], o[l.from][1]);
        for (let j = l.from + 1; j <= l.to; j++) ctx.lineTo(o[j][0], o[j][1]); ctx.stroke(); return;
      }
      const w = sway[l.stem], A = w.pts[l.i], B = w.pts[l.i + 1], px = A[0] + (B[0] - A[0]) * l.u, py = A[1] + (B[1] - A[1]) * l.u, t = (g.stems[l.stem].at[l.i]) / g.stems[l.stem].len;
      const shake = live.includes(p) ? .11 * g0 * (.35 + .65 * t) * Math.sin(clock * (2.6 + 2.2 * rnd(i)) + 6.3 * rnd(i + 99)) : 0, th = B[2] + shake, c = Math.cos(th), n = Math.sin(th);
      ctx.setTransform(S * mx * c, S * my * n, -S * mx * n, S * my * c, X + S * mx * (px - l.x * c + l.y * n), Y + S * my * (py - l.x * n - l.y * c));
      ctx.strokeStyle = l.ink; ctx.lineWidth = 1.3; ctx.stroke(l.stalk); for (const [f, h] of l.halves) { ctx.fillStyle = f; ctx.fill(h); }
    });
  }
}
function tick(now) {
  const on = live.filter(p => p.seen); if (!on.length) { running = false; return; }
  requestAnimationFrame(tick); if (now - last < 30) return;   // about 30 pictures a second is plenty for something this slow, and easy on a phone
  const gap = Math.min(.1, last ? (now - last) / 1000 : .033); last = now;
  for (let n = Math.ceil(gap / .017), i = 0; i < n; i++) { clock += gap / n; for (const p of on) step(p, gap / n); }
  for (const p of on) draw(p);
}
async function plantAll() {
  for (const p of live.splice(0)) { eyes.unobserve(p.c); p.box.remove(); p.host.classList.remove('grown', 'grown-before', 'grown-after'); }
  const all = (q, ps, calm = 1) => [...document.querySelectorAll(q)].map(h => grow(h, ps, calm).catch(() => {}));   // if one can't be drawn, its still picture stays
  await Promise.all([...all('main', '::before'), ...all('main', '::after'), ...all('.edge', '::after'), ...all('.vines', '::before'), ...all('footer.site', '::before'), ...all('footer.site', '::after'), ...all('.sprig', '::after', .8), ...all('.vine', null, .9)]);
}
let width = innerWidth, wait, busy = null;
export const breeze = () => busy ||= plantAll();
addEventListener('resize', () => { if (innerWidth === width) return; width = innerWidth; clearTimeout(wait); wait = setTimeout(() => { busy = Promise.resolve(busy).then(plantAll); }, 250); });
