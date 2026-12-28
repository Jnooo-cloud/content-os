'use strict';
const $ = s => document.querySelector(s);
const PF = { instagram: 'Instagram', tiktok: 'TikTok', youtube: 'YouTube', linkedin: 'LinkedIn' };
/* LinkedIn counts impressions, the others views. The two are never added up. */
const unit = pf => pf === 'linkedin' ? 'impressions' : 'views', Unit = pf => pf === 'linkedin' ? 'Impressions' : 'Views';
const METRICS = ['views', 'likes', 'comments', 'shares', 'saves'];
const store = { get(k, d) { try { return JSON.parse(localStorage[k]) ?? d; } catch { return d; } }, set(k, v) { try { localStorage[k] = JSON.stringify(v); } catch {} } };
let D = null, range = store.get('range', 30);
const F = { tag: null, score: 0, pf: 'all', kind: 'all', days: 0, sort: 'published', dir: -1, q: '', view: store.get('view', 'grid') };

/* DOM helpers: text always goes in as text nodes, never as HTML */
function put(el, attrs, kids) {
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style') for (const [p, x] of Object.entries(v)) el.style.setProperty(p, x);
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(9).filter(x => x != null && x !== false));
  return el;
}
const h = (t, a, ...k) => put(document.createElement(t), a, k);
const s = (t, a, ...k) => put(document.createElementNS('http://www.w3.org/2000/svg', t), a, k);
const icon = d => s('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' }, d.split('|').map(p => s('path', { d: p })));
const I = { inbox: 'M4 5h16v14H4z|M4 13h4.5l1.5 2.5h4L15.5 13H20', text: 'M5 4h14v16H5z|M8.5 8.5h7M8.5 12h7M8.5 15.5h4', works: 'M5 20V11M12 20V4M19 20v-6', hooks: 'M12 4v10a4 4 0 0 1-8 0|M12 4l-3 3M12 4l3 3|M17 9h4M17 14h4M17 19h4', home: 'M4 13h6V4H4zM14 20h6v-9h-6zM4 20h6v-3H4zM14 7h6V4h-6z', film: 'M4 5h16v14H4z|M10 9.5v5l4.5-2.5z', sync: 'M20 11a8 8 0 0 0-14.5-4L3 9.5|M3 4.5v5h5|M4 13a8 8 0 0 0 14.5 4l2.5-2.5|M21 19.5v-5h-5', theme: 'M12 3a9 9 0 1 0 9 9 7 7 0 0 1-9-9z', x: 'M6 6l12 12M18 6L6 18',
  likes: 'M12 20S4 15 4 9.3A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 8 2.3C20 15 12 20 12 20z', comments: 'M4 5h16v11H10l-4 4v-4H4z', shares: 'M21 3L10 14|M21 3l-7 18-4-7-7-4z', saves: 'M6 4h12v16l-6-4.5L6 20z' };

const num = n => n == null ? '–' : Math.round(n).toLocaleString('en-US');
const short = n => n == null ? '–' : n >= 1e6 ? (n / 1e6).toFixed(1).replace('.0', '') + 'M' : n >= 1e4 ? (n / 1e3).toFixed(n >= 1e5 ? 0 : 1).replace('.0', '') + 'K' : num(n);
const x = n => n == null ? '–' : (n >= 10 ? Math.round(n) : n.toFixed(1)) + 'x';
const day = (d, y) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(y && { year: 'numeric' }), timeZone: 'UTC' });
const back = n => new Date(Date.parse(D.today) - n * 864e5).toISOString().slice(0, 10);
const color = p => `var(--${p})`;

/* Dot-matrix numbers */
const GLYPH = {
  0: ['01110','10001','10001','10001','10001','10001','01110'], 1: ['00100','01100','00100','00100','00100','00100','01110'],
  2: ['01110','10001','00001','00110','01000','10000','11111'], 3: ['01110','10001','00001','00110','00001','10001','01110'],
  4: ['00010','00110','01010','10010','11111','00010','00010'], 5: ['11111','10000','11110','00001','00001','10001','01110'],
  6: ['01110','10000','10000','11110','10001','10001','01110'], 7: ['11111','00001','00010','00100','00100','01000','01000'],
  8: ['01110','10001','10001','01110','10001','10001','01110'], 9: ['01110','10001','10001','01111','00001','00001','01110'],
  '.': ['0','0','0','0','0','0','1'], ',': ['00','00','00','00','00','01','10'], '–': ['000','000','000','111','000','000','000'],
  K: ['10001','10010','10100','11000','10100','10010','10001'], M: ['10001','11011','10101','10101','10001','10001','10001'],
  x: ['00000','00000','10001','01010','00100','01010','10001'],
};
function dots(text, height) {
  let cx = 0; const c = [];
  for (const ch of text) {
    const g = GLYPH[ch]; if (!g) continue;
    g.forEach((row, y) => [...row].forEach((on, i) => on === '1' && c.push(s('circle', { cx: cx + i + .5, cy: y + .5, r: .38 }))));
    cx += g[0].length + 1;
  }
  return s('svg', { class: 'dots', viewBox: `0 0 ${cx - 1} 7`, height, width: height / 7 * (cx - 1), role: 'img', 'aria-label': text }, c);
}

/* Tooltip */
function tip(e, title, rows) {
  const t = $('.tip');
  t.replaceChildren(h('div', { class: 't' }, title), ...rows.map(r => h('div', {}, r.c && h('i', { style: { '--c': r.c } }), h('b', {}, r.v), h('span', {}, r.l))));
  t.hidden = false;
  const box = e.currentTarget.getBoundingClientRect();
  const px = e.clientX ?? box.x + box.width / 2, py = e.clientY ?? box.y;
  t.style.left = Math.max(8, Math.min(innerWidth - t.offsetWidth - 8, px + 14)) + 'px';
  t.style.top = Math.max(8, py - t.offsetHeight - 12) + 'px';
}
const untip = () => { $('.tip').hidden = true; };

/* Charts draw at real pixel width and redraw when the container changes */
const ro = new ResizeObserver(es => es.forEach(e => { const w = Math.round(e.contentRect.width); if (w && w !== e.target._w) { e.target._w = w; e.target.replaceChildren(e.target._draw(w)); } }));
function plot(height, draw) { const el = h('div', { class: 'plot', style: { height: height + 'px' } }); el._draw = draw; ro.observe(el); return el; }
function nice(max) { if (max <= 4) return 4; const p = 10 ** Math.floor(Math.log10(max)); return [1, 2, 4, 5, 10].map(m => m * p).find(v => v >= max); }
const yAxis = (w, L, ticks, y) => ticks.map(v => [s('line', { class: 'gridline', x1: L, x2: w, y1: y(v), y2: y(v) }), s('text', { x: L - 8, y: y(v) + 4, 'text-anchor': 'end' }, short(v))]);

function bars(days, pfs, before = null, height = 220) {
  return plot(height, w => {
    const L = 44, B = 24, T = 8, H = height - B - T, old = before && before.length === days.length ? before.map(d => pfs.reduce((a, p) => a + d[p].views, 0)) : null, max = nice(Math.max(...days.map(d => pfs.reduce((a, p) => a + d[p].views, 0)), ...(old || [])));
    const step = (w - L) / days.length, bw = Math.min(28, Math.max(2, step * .68)), y = v => T + H - v / max * H, every = Math.ceil(days.length / Math.max(2, Math.floor((w - L) / 70)));
    return s('svg', { width: w, height, role: 'group', 'aria-label': 'Views per day' },
      yAxis(w, L, [0, max / 2, max], y),
      days.map((d, i) => {
        const cx = L + step * i + step / 2; let sum = 0; const parts = [];
        const live = pfs.filter(p => d[p].views > 0);
        live.forEach((p, k) => {
          const y0 = y(sum); sum += d[p].views; const top = k === live.length - 1, hh = Math.max(.5, y0 - y(sum) - (k ? 2 : 0)), r = top ? Math.min(4, bw / 2, hh) : 0, yy = y(sum), l = cx - bw / 2;
          parts.push(s('path', { fill: color(p), d: `M${l} ${yy + hh}V${yy + r}q0 ${-r} ${r} ${-r}h${bw - 2 * r}q${r} 0 ${r} ${r}V${yy + hh}z` }));
        });
        const show = e => tip(e, day(d.date), [...(pfs.length > 1 ? [{ v: num(sum), l: 'total views' }] : []), ...pfs.map(p => ({ c: color(p), v: num(d[p].views), l: PF[p] })), ...(old ? [{ c: 'var(--mute)', v: num(old[i]), l: `on ${day(before[i].date)}` }] : [])]);
        return [parts, i % every === 0 && s('text', { x: Math.max(L + 14, Math.min(w - 20, cx)), y: height - 5, 'text-anchor': 'middle' }, day(d.date)),
          s('rect', { class: 'hit', x: L + step * i, y: T, width: step, height: H, tabindex: 0, 'aria-label': `${day(d.date)}: ${num(sum)} ${unit(pfs[0])}`, onpointermove: show, onfocus: show, onpointerleave: untip, onblur: untip })];
      }),
      old && s('path', { class: 'before', d: old.map((v, i) => `${i ? 'L' : 'M'}${(L + step * i + step / 2).toFixed(1)} ${y(v).toFixed(1)}`).join('') }));
  });
}
function gains(list, c, height = 180) {
  return plot(height, w => {
    const L = 44, B = 24, T = 8, H = height - B - T, hi = nice(Math.max(1, ...list.map(d => d[1]))), low = Math.min(0, ...list.map(d => d[1])), lo = low ? -nice(-low) : 0;
    const step = (w - L) / list.length, bw = Math.min(24, Math.max(2, step * .68)), y = v => T + H - (v - lo) / (hi - lo) * H, every = Math.ceil(list.length / Math.max(2, Math.floor((w - L) / 70)));
    return s('svg', { width: w, height, role: 'group', 'aria-label': 'Followers gained per day' }, yAxis(w, L, [...new Set([lo, 0, hi])], y),
      list.map(([d, v], i) => { const cx = L + step * i + step / 2, show = e => tip(e, day(d), [{ c, v: (v > 0 ? '+' : v < 0 ? '−' : '') + num(Math.abs(v)), l: 'followers' }]);
        return [v !== 0 && s('rect', { x: cx - bw / 2, width: bw, y: Math.min(y(0), y(v)), height: Math.max(1, Math.abs(y(v) - y(0))), rx: Math.min(3, bw / 2), fill: c, opacity: v < 0 ? .45 : 1 }), i % every === 0 && s('text', { x: Math.max(L + 14, Math.min(w - 20, cx)), y: height - 5, 'text-anchor': 'middle' }, day(d)),
          s('rect', { class: 'hit', x: L + step * i, y: T, width: step, height: H, tabindex: 0, 'aria-label': `${day(d)}: ${v} followers`, onpointermove: show, onfocus: show, onpointerleave: untip, onblur: untip })]; }));
  });
}
function line(pts, c, label, { height = 180, zero = false, mini = false } = {}) {
  return plot(height, w => {
    const L = mini ? 2 : 48, B = mini ? 3 : 24, T = 8, R = mini ? 4 : 12, H = height - B - T, vs = pts.map(p => p[1]);
    let lo = zero ? 0 : Math.min(...vs), hi = Math.max(...vs);
    if (zero) hi = nice(hi); else { const pad = Math.max(1, Math.ceil((hi - lo) * .12)); lo = Math.max(0, lo - pad); hi += pad; }
    const X = i => L + (pts.length < 2 ? .5 : i / (pts.length - 1)) * (w - L - R), y = v => T + H - (v - lo) / (hi - lo || 1) * H;
    const path = pts.map((p, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${y(p[1]).toFixed(1)}`).join(''), end = pts.length - 1;
    const cross = s('line', { stroke: 'var(--line2)', y1: T, y2: T + H, visibility: 'hidden' }), dot = s('circle', { r: 4, fill: c, visibility: 'hidden' });
    const at = i => { cross.setAttribute('x1', X(i)); cross.setAttribute('x2', X(i)); dot.setAttribute('cx', X(i)); dot.setAttribute('cy', y(pts[i][1])); for (const el of [cross, dot]) el.setAttribute('visibility', 'visible'); };
    const move = e => { const b = e.currentTarget.getBoundingClientRect(), i = Math.max(0, Math.min(end, Math.round((e.clientX - b.x) / b.width * end))); at(i); tip(e, day(pts[i][0]), [{ c, v: num(pts[i][1]), l: label }]); };
    const mid = Math.round((lo + hi) / 2);
    return s('svg', { width: w, height, role: 'img', 'aria-label': `${label}: ${num(vs[0])} on ${day(pts[0][0])}, ${num(vs[end])} on ${day(pts[end][0])}` },
      !mini && yAxis(w, L, [lo, mid, hi], y),
      s('path', { d: `${path}L${X(end)} ${T + H}L${X(0)} ${T + H}z`, fill: c, opacity: .1 }), s('path', { d: path, fill: 'none', stroke: c, 'stroke-width': 2, 'stroke-linejoin': 'round' }),
      s('circle', { cx: X(end), cy: y(vs[end]), r: mini ? 2.5 : 4, fill: c }),
      !mini && [s('text', { x: L, y: height - 5 }, day(pts[0][0])), end > 0 && s('text', { x: w - R, y: height - 5, 'text-anchor': 'end' }, day(pts[end][0]))],
      cross, dot, !mini && s('rect', { class: 'plain', fill: 'transparent', x: L, y: 0, width: w - L - R, height, onpointermove: move, onpointerleave: () => { untip(); cross.setAttribute('visibility', 'hidden'); dot.setAttribute('visibility', 'hidden'); } }));
  });
}

/* Numbers */
function period(pfs, n) {
  const from = back(n - 1), before = back(2 * n - 1), z = () => Object.fromEntries([...METRICS, 'posts'].map(m => [m, 0]));
  const now = z(), prev = z(), like = z();
  // Only channels tracked through both periods are compared.
  const full = pfs.filter(p => D.accounts.some(a => a.platform === p && a.since < before));
  for (const d of D.daily) { const t = d.date >= from ? now : d.date >= before ? prev : null; if (t) for (const p of pfs) for (const m of METRICS) { if (t === now || full.includes(p)) t[m] += d[p][m]; if (t === now && full.includes(p)) like[m] += d[p][m]; } }
  for (const p of D.posts) if (pfs.includes(p.platform)) { const d = p.published.slice(0, 10); if (d >= from) now.posts++; else if (d >= before) prev.posts++; }
  like.posts = now.posts;
  // Someone taking back a like or share counts as minus one that day.
  for (const t of [now, prev, like]) for (const m of METRICS) t[m] = Math.max(0, t[m]);
  for (const t of [now, prev, like]) t.rate = t.views ? (t.likes + t.comments) / t.views * 100 : null;
  const out = pfs.filter(p => !full.includes(p)).map(p => PF[p]);
  return { now, prev, like, reports: m => pfs.includes('linkedin') || D.posts.some(p => pfs.includes(p.platform) && p[m] != null), note: full.length && out.length ? `, without ${out.join(' and ')}` : '', late: D.accounts.filter(a => pfs.includes(a.platform) && a.since >= from), days: D.daily.filter(d => d.date >= from), before: full.length === pfs.length ? D.daily.filter(d => d.date >= before && d.date < from) : null };
}
function followers(accs, n) {
  let gain = 0, since = null;
  for (const a of accs) { if (!a.history.length) continue; const start = back(n), first = a.history.filter(q => q[0] <= start).pop() || a.history[0]; if (first[0] > start) since = since && since > first[0] ? since : first[0]; gain += a.followers - first[1]; }
  return { total: accs.reduce((t, a) => t + a.followers, 0), gain, since, empty: accs.every(a => !a.history.length) };
}
function delta(t, m, points) {
  const now = t.like[m], prev = t.prev[m], note = m === 'posts' ? '' : t.note;
  if (!prev || now == null) return h('span', { class: 'delta' }, 'No earlier period to compare');
  const d = points ? now - prev : (now - prev) / prev * 100, up = d >= 0;
  const text = points ? `${Math.abs(d).toFixed(1)} pts` : d > 999 ? `${(now / prev).toFixed(0)}x as much` : `${Math.abs(d).toFixed(0)}%`;
  return h('span', { class: 'delta' }, h('b', { class: up ? 'up' : 'down' }, `${up ? '↑' : '↓'} ${text}`), ` vs the ${range} days before${note}`);
}

/* Pieces */
let ci = 0;
const card = (cls, ...k) => h('section', { class: 'glass card ' + cls, style: { '--i': ci++ } }, ...k);
const pills = (opts, cur, pick, label) => h('div', { class: 'pills', role: 'group', 'aria-label': label }, opts.map(([v, l]) => h('button', { type: 'button', 'aria-pressed': String(v === cur), onclick: () => pick(v) }, l)));
const rangePills = () => pills([[7, '7 d'], [30, '30 d'], [90, '90 d']], range, v => { range = v; store.set('range', v); render(); }, 'Period');
const head = (title, sub, right) => h('div', { class: 'head' }, h('div', {}, h('h1', {}, title), h('p', { class: 'sub' }, sub)), right);
const legend = pfs => h('div', { class: 'legend' }, pfs.map(p => h('span', {}, h('i', { class: 'key', style: { '--c': color(p) } }), PF[p])));
const tile = (label, value, foot, size = 's3') => card(size + ' tile', h('span', {}, label), h('span', { class: 'big' }, value), foot);
const img = (p, cls) => { const i = p.thumb ? h('img', { src: '/thumb/' + p.id, alt: '', loading: 'lazy', class: cls }) : h('span', { class: 'ph' }); i.addEventListener('error', () => i.replaceWith(h('span', { class: 'ph' }))); return i; };
const kindName = p => p.kind === 'trial' ? 'Trial reel' : p.kind === 'carousel' ? 'Carousel' : p.kind === 'long' ? 'Long video' : p.trial === 'graduated' ? 'Graduated trial' : null;
const badge = (p, cls = '') => h('span', { class: `badge ${p.outlier >= 3 ? 'hot' : ''} ${cls}`, title: p.thin ? `Outlier score, based on only ${p.baselineN} ${p.kind === 'post' ? 'posts' : 'videos'}` : 'Outlier score' }, p.outlier == null ? 'No score yet' : (p.thin ? '~' : '') + x(p.outlier));
const counts = p => h('div', { class: 'counts' }, METRICS.slice(1).filter(m => p[m] != null).map(m => h('span', { title: `${num(p[m])} ${m}`, 'aria-label': `${num(p[m])} ${m}` }, icon(I[m]), short(p[m]))));

function post(p) {
  return h('button', { type: 'button', class: 'glass post', onclick: () => detail(p) },
    h('div', { class: 'pic' }, img(p), badge(p), h('span', { class: 'badge r' }, h('i', { class: 'key', style: { '--c': color(p.platform) } }), PF[p.platform]),
      (p.young || kindName(p)) && h('span', { class: 'badge b' }, [kindName(p), p.young && 'Still running'].filter(Boolean).join(' · '))),
    h('div', { class: 't' }, p.title), h('div', { class: 'm' }, h('span', {}, h('b', {}, short(p.views)), ' ' + unit(p.platform)), h('span', {}, day(p.published))), counts(p));
}
const isPost = p => p.kind === 'post';
function written(p) {
  return h('button', { type: 'button', class: 'glass post text', onclick: () => detail(p) }, h('div', { class: 'tags' }, badge(p), p.young && h('span', { class: 'badge' }, 'Still running')),
    h('div', { class: 'body' }, p.caption || p.title), p.thumb && h('div', { class: 'pic' }, img(p)), h('div', { class: 'm' }, h('span', {}, h('b', {}, short(p.views)), ' ' + unit(p.platform)), h('span', {}, day(p.published))), counts(p));
}
const COLS = [['title', 'Video'], ['published', 'Posted'], ['views', 'Views'], ['outlier', 'Outlier'], ['likes', 'Likes'], ['comments', 'Comments'], ['shares', 'Shares'], ['saves', 'Saves'], ['engagement', 'Engagement'], ['watch', 'Avg. watch'], ['skip', 'Skip rate']];
const cell = { published: p => day(p.published, true), outlier: p => p.outlier == null ? '–' : badge(p), engagement: p => p.engagement == null ? '–' : p.engagement.toFixed(1) + '%', watch: p => p.watch ? p.watch.toFixed(1) + ' s' : '–', skip: p => p.skip ? Math.round(p.skip) + '%' : '–' };
function table(list, st, redraw) {
  const text = list.length > 0 && list.every(isPost), cols = !text ? COLS : COLS.filter(([k]) => k !== 'watch' && k !== 'skip').map(([k, l]) => [k, k === 'title' ? 'Post' : k === 'views' ? 'Impressions' : l]);
  return h('div', { class: 'glass card s12' }, h('div', { class: 'scroll' }, h('table', {},
    h('thead', {}, h('tr', {}, cols.map(([k, l]) => h('th', { 'aria-sort': st.sort === k && (st.dir < 0 ? 'descending' : 'ascending') }, h('button', { type: 'button', onclick: () => { st.dir = st.sort === k ? -st.dir : -1; st.sort = k; redraw(); } }, l, st.sort === k ? (st.dir < 0 ? ' ↓' : ' ↑') : ''))))),
    h('tbody', {}, list.map(p => h('tr', { class: 'row', onclick: () => detail(p) }, cols.map(([k]) => h('td', {}, k === 'title'
      ? h('button', { type: 'button', class: 'vt', title: p.title }, (!isPost(p) || p.thumb) && img(p), h('i', { class: 'key', style: { '--c': color(p.platform) }, title: PF[p.platform] }), h('span', {}, p.title))
      : cell[k] ? cell[k](p) : num(p[k]))))))))); 
}
const sorted = (list, st) => [...list].sort((a, b) => { const u = a[st.sort], v = b[st.sort]; if (u == null || v == null) return (u == null) - (v == null); return (typeof u === 'string' ? u.localeCompare(v) : u - v) * st.dir; });
function viewsCard(t, pfs, cls) {
  const days = t.days;
  return card(cls, h('div', { class: 'card-h' }, h('h2', {}, `${Unit(pfs[0])} per day`), pfs.length > 1 ? legend(pfs) : h('span', {}, 'Counted on the day they came in')), bars(days, pfs, t.before), t.before?.length === days.length && h('p', { class: 'small' }, `The dashed line is the ${range} days before.`),
    t.late.length > 0 && h('p', { class: 'small' }, t.late.map(a => `${PF[a.platform]} counts from ${day(a.since)}, when it was connected.`).join(' ')),
    h('details', {}, h('summary', {}, 'Show as table'), h('div', { class: 'scroll' }, h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Day'), pfs.map(p => h('th', {}, PF[p])))), h('tbody', {}, [...days].reverse().map(d => h('tr', {}, h('td', {}, day(d.date)), pfs.map(p => h('td', {}, num(d[p].views))))))))));
}
const hero = (t, label = 'Views') => card('s4 hero', h('span', {}, `${label} · last ${range} days`), dots(short(t.now.views), 62), delta(t, 'views'));
const gainText = f => f.empty ? h('span', { class: 'delta' }, 'Growth shows once a few days are tracked') : h('span', { class: 'delta' }, h('b', { class: f.gain >= 0 ? 'up' : 'down' }, `${f.gain >= 0 ? '+' : '−'}${num(Math.abs(f.gain))}`), f.since ? ` since ${day(f.since)}, when tracking started` : ` in ${range} days`);
const tiles = (t, f, li) => [tile('Followers', num(f.total), gainText(f), 's4'), tile('Engagement rate', t.now.rate == null ? '–' : t.now.rate.toFixed(1) + '%', delta(t, 'rate', true), 's4'), tile(li ? 'Posts through Zernio' : 'Posts', num(t.now.posts), h('span', { class: 'delta' }, `${(t.now.posts / range * 7).toFixed(1).replace('.0', '')} a week · `, delta(t, 'posts')), 's4'),
  ...['likes', 'comments', 'shares', 'saves'].filter(m => t.reports(m)).map(m => tile([icon(I[m]), m[0].toUpperCase() + m.slice(1)], num(t.now[m]), delta(t, m)))];

/* Pages */
function overview() {
  if (!D.accounts.length) return [head('Overview', 'No channels yet'), h('div', { class: 'glass card connect' }, h('h2', {}, 'Connect your first channel'), h('p', {}, 'Connect Instagram, TikTok, YouTube or LinkedIn in Zernio, then press the sync button at the top right.'), h('a', { class: 'btn', href: 'https://zernio.com/', target: '_blank', rel: 'noreferrer' }, 'Open Zernio'))];
  const pfs = Object.keys(PF).filter(p => p !== 'linkedin' && D.accounts.some(a => a.platform === p)), li = D.accounts.some(a => a.platform === 'linkedin'), t = period(pfs, range), from = back(range - 1);
  const top = D.posts.filter(p => !isPost(p) && p.published.slice(0, 10) >= from && p.outlier != null).sort((a, b) => b.outlier - a.outlier).slice(0, 5);
  return [head('Overview', li ? 'All video channels together. LinkedIn counts impressions, so it has its own card' : 'All channels together', rangePills()), h('div', { class: 'grid' }, hero(t), viewsCard(t, pfs, 's8'), tiles(t, followers(D.accounts.filter(a => a.platform !== 'linkedin'), range)),
    D.accounts.map(a => { const c = period([a.platform], range), f = followers([a], range);
      return h('a', { class: `glass card ${li ? 's3' : 's4'}`, href: '#/channel/' + a.id, style: { '--i': ci++ } }, h('div', { class: 'card-h' }, h('h2', { class: 'name' }, h('i', { class: 'key', style: { '--c': color(a.platform) } }), PF[a.platform]), h('span', {}, a.platform === 'linkedin' ? 'Personal profile' : '@' + a.username)),
        h('div', { class: 'chan-n' }, h('div', {}, h('div', { class: 'big' }, short(c.now.views)), h('span', { class: 'small' }, unit(a.platform))), h('div', {}, h('div', { class: 'big' }, num(a.followers)), h('span', { class: 'small' }, 'followers'))),
        line(c.days.map(d => [d.date, d[a.platform].views]), color(a.platform), unit(a.platform), { height: 56, zero: true, mini: true }), h('div', { style: { 'margin-top': '12px' } }, gainText(f))); }),
    race(D.accounts.find(a => a.platform !== 'linkedin') || D.accounts[0]), card('s12', h('div', { class: 'card-h' }, h('h2', {}, 'Top outliers'), h('span', {}, `Posted in the last ${range} days`)), top.length ? h('div', { class: 'posts' }, top.map(post)) : h('p', { class: 'empty' }, 'No scored videos in this period.')))];
}
/* New videos against each other at the same age */
function race(a) {
  const box = h('div', {}, h('p', { class: 'small' }, 'Comparing your newest videos…'));
  fetch('/api/race/' + a.id).then(r => r.ok ? r.json() : Promise.reject()).then(r => {
    if (!r) return box.replaceChildren(h('p', { class: 'empty' }, 'Needs at least three posts.'));
    const rows = r.rows.map(q => ({ ...q, p: D.posts.find(p => p.id === q.id) })).filter(q => q.p), newest = rows[0], list = [...rows].sort((u, v) => v.views - u.views), max = Math.max(1, list[0].views), place = list.indexOf(newest) + 1;
    box.replaceChildren(h('p', { class: 'lead' }, `Your newest ${r.kind === 'trial' ? 'trial reel' : r.kind === 'post' ? 'post' : 'video'} is `, h('b', {}, `number ${place} of ${list.length}`), r.age ? ` after ${r.age} full day${r.age > 1 ? 's' : ''}.` : ' on the day it was posted. It is still early.'),
      h('div', { class: 'race' }, list.map(q => h('button', { type: 'button', class: q === newest ? 'on' : '', onclick: () => detail(q.p) }, isPost(q.p) && !q.p.thumb ? h('span', { class: 'ph txt' }, icon(I.text)) : img(q.p), h('span', { class: 'nm' }, h('span', {}, q.p.title), h('i', { style: { width: q.views / max * 100 + '%', '--c': color(a.platform) } })), h('b', {}, short(q.views)), h('span', { class: 'small' }, q === newest ? 'Newest' : day(q.p.published))))));
  }).catch(() => box.replaceChildren(h('p', { class: 'small' }, 'Could not load this comparison.')));
  return card('s12', h('div', { class: 'card-h' }, h('h2', {}, `Newest ${a.platform === 'linkedin' ? 'posts' : 'videos'} at the same age, ${PF[a.platform]}`), h('span', {}, Unit(a.platform) + ' each one had by then')), box);
}

/* What works: the building blocks of each video, judged by outlier score */
const AXES = { topic: ['Topic', 'What the video is about'], structure: ['Format', 'How the words are organized'], hookType: ['Hook', 'How the first line pulls people in'], layout: ['Visual layout', 'How it is shot'], cta: ['Ending', 'What it asks people to do'] };
const tagOf = (axis, k) => (D.taxonomy[axis] || []).find(q => q.key === k) || { name: k, what: '' };
const median = v => { if (!v.length) return null; const a = [...v].sort((p, q) => p - q), m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
const INSIGHTS_OFF = 'Sorting videos is turned off. The README explains how to turn it on in config.json.';
const W = { pf: 'all', days: 0 };
/* Cross-posts of one video count once, with the median of their scores */
function unique(list) {
  const m = new Map(); for (const p of list) if (p.insight) m.set(p.video, [...(m.get(p.video) || []), p]);
  return [...m.values()].map(ps => { const main = ps.find(p => p.platform === 'instagram') || ps[0]; return { ps, main, tags: main.insight, score: median(ps.filter(p => p.outlier >= .02 && !p.young).map(p => p.outlier)), talk: median(ps.filter(p => p.views >= 100).map(p => p.comments / p.views * 1000)), skip: median(ps.filter(p => p.skip).map(p => p.skip)) }; });
}
const VERDICT = { working: 'Working', promising: 'One hit', flat: 'Average', early: 'Too early', dead: 'Not working' };
const verdict = (n, m, best) => n >= 3 ? (m >= 1.5 ? 'working' : m < .8 ? 'dead' : 'flat') : best >= 3 ? 'promising' : 'early';
function groups(axis, vids) {
  const g = {}; for (const v of vids) if (v.tags[axis]) (g[v.tags[axis]] ||= []).push(v);
  return Object.entries(g).map(([key, vs]) => { const sc = vs.map(v => v.score), m = median(sc), n = vs.length; return { key, n, m, hits: sc.filter(q => q >= 3).length, talk: median(vs.map(v => v.talk).filter(q => q != null)), rank: (n * m + 2) / (n + 2), v: verdict(n, m, Math.max(...sc)) }; }).sort((a, b) => b.rank - a.rank);
}
function works() {
  const list = D.posts.filter(p => (W.pf === 'all' || p.platform === W.pf) && (!W.days || p.published.slice(0, 10) >= back(W.days - 1))), vids = unique(list).filter(v => v.score != null);
  const again = (k, v) => { W[k] = v; render(); };
  const top = [head('What works', 'The building blocks of your videos, ranked by outlier score', h('div', { class: 'filters flat' }, pills([['all', 'All'], ...D.accounts.filter(a => a.platform !== 'linkedin').map(a => [a.platform, PF[a.platform]])], W.pf, v => again('pf', v), 'Channel'), pills([[0, 'All time'], [90, '90 d'], [30, '30 d']], W.days, v => again('days', v), 'Posted')))];
  if (!vids.length) return [...top, h('p', { class: 'glass card empty' }, D.studying ? 'Your videos are being transcribed and sorted right now. This fills in on its own.' : !D.insightsOn ? INSIGHTS_OFF : 'No scored videos here yet.')];
  const all = Object.fromEntries(Object.keys(AXES).map(a => [a, groups(a, vids)])), best = a => all[a].find(r => r.v === 'working' && r.n >= 5);
  const parts = ['topic', 'structure', 'hookType'].map(a => [a, best(a)]).filter(q => q[1]);
  const open = (axis, key) => { Object.assign(F, { tag: { axis, key }, pf: W.pf, days: W.days, kind: 'all', score: 0, q: '', sort: 'outlier', dir: -1 }); location.hash = '#/videos'; };
  const axisCard = (axis, cls) => { const rows = all[axis], cap = Math.max(3, Math.min(8, ...[Math.max(...rows.map(r => r.m))]));
    return card(cls, h('div', { class: 'card-h' }, h('h2', {}, AXES[axis][0]), h('span', {}, AXES[axis][1])), h('div', { class: 'rows' },
      h('div', { class: 'rh' }, h('span', {}, ''), h('span', {}, 'Median score'), h('span', { class: 'n' }, 'Videos'), h('span', { class: 'n' }, 'Hit 3x'), h('span', { class: 'n c' }, 'Comments / 1K'), h('span', {}, '')),
      rows.map(r => h('button', { type: 'button', class: 'r ' + r.v, title: 'Show these videos', onclick: () => open(axis, r.key) }, h('span', { class: 'w' }, h('b', {}, tagOf(axis, r.key).name), h('small', {}, tagOf(axis, r.key).what)),
        h('span', { class: 'meter' }, h('span', { class: 'track' }, h('i', { style: { width: Math.min(r.m, cap) / cap * 100 + '%' } }), h('u', { style: { left: 100 / cap + '%' } })), h('b', {}, x(r.m))), h('span', { class: 'n' }, r.n), h('span', { class: 'n' }, r.hits || '–'), h('span', { class: 'n c' }, r.talk == null ? '–' : r.talk < 10 ? r.talk.toFixed(1) : Math.round(r.talk)), h('span', { class: 'v' }, VERDICT[r.v])))));
  };
  return [...top, h('div', { class: 'grid' },
    card('s12 formula', h('span', { class: 'small' }, `Your strongest blocks right now, from ${vids.length} videos`), parts.length ? h('div', { class: 'blocks' }, parts.map(([a, r]) => h('button', { type: 'button', onclick: () => open(a, r.key) }, h('span', { class: 'small' }, AXES[a][0]), h('b', {}, tagOf(a, r.key).name), h('span', { class: 'small' }, `${x(r.m)} median · ${r.n} videos`)))) : h('p', { class: 'lead' }, 'Nothing has worked at least 5 times in this selection yet. Try a longer period.'),
      h('p', { class: 'small' }, 'Each block is ranked on its own. It has not been tested that they win together.')),
    axisCard('topic', 's12'), axisCard('structure', 's12'), axisCard('hookType', 's12'), axisCard('layout', 's12'), axisCard('cta', 's12')),
    h('p', { class: 'small foot' }, '1x is what your channel normally gets, bars stop at 8x. Working: median 1.5x or more over at least 3 videos. Not working: under 0.8x over at least 3. One hit: fewer than 3 videos, one of them at 3x or more. Cross-posts of the same video count once, and videos that were practically never shown are left out.')];
}

/* Hook library */
const H = { type: 'all', q: '', formula: false, sort: 'score', dir: -1 };
function hooks() {
  const all = unique(D.posts).filter(v => v.tags.hook), out = h('div', {}), mid = median(all.map(v => v.skip).filter(Boolean));
  const HC = [['hook', 'Hook'], ['type', 'Type'], ['score', 'Outlier'], ['skip', 'Skip rate'], ['views', 'Views'], ['date', 'Posted']];
  const val = (v, k) => k === 'hook' ? (H.formula ? v.tags.formula : v.tags.hook) : k === 'type' ? tagOf('hookType', v.tags.hookType).name : k === 'views' ? v.main.views : k === 'date' ? v.main.published : v[k];
  const draw = () => { const q = H.q.toLowerCase(), list = all.filter(v => (H.type === 'all' || v.tags.hookType === H.type) && (!q || v.tags.hook.toLowerCase().includes(q))).sort((a, b) => { const u = val(a, H.sort), w = val(b, H.sort); if (u == null || w == null) return (u == null) - (w == null); return (typeof u === 'string' ? u.localeCompare(w) : u - w) * H.dir; });
    out.replaceChildren(list.length ? h('div', { class: 'glass card' }, h('div', { class: 'scroll' }, h('table', { class: 'hooks' }, h('thead', {}, h('tr', {}, HC.map(([k, l]) => h('th', { 'aria-sort': H.sort === k && (H.dir < 0 ? 'descending' : 'ascending') }, h('button', { type: 'button', onclick: () => { H.dir = H.sort === k ? -H.dir : -1; H.sort = k; draw(); } }, l, H.sort === k ? (H.dir < 0 ? ' ↓' : ' ↑') : ''))))),
      h('tbody', {}, list.map(v => h('tr', { class: 'row', onclick: () => detail(v.main) }, h('td', {}, h('button', { type: 'button', class: 'hk' }, val(v, 'hook'))), h('td', {}, val(v, 'type')), h('td', {}, v.score == null ? '–' : h('span', { class: 'badge ' + (v.score >= 3 ? 'hot' : '') }, x(v.score))), h('td', { class: v.skip && mid && v.skip < mid - 5 ? 'up' : v.skip > mid + 5 ? 'down' : '' }, v.skip ? Math.round(v.skip) + '%' : '–'), h('td', {}, num(v.main.views)), h('td', {}, day(v.main.published)))))))) : h('p', { class: 'empty' }, 'No hook matches this.')); };
  if (!all.length) return [head('Hooks', 'The opening lines of your videos'), h('p', { class: 'glass card empty' }, D.insightsOn ? 'No hooks yet. They show up once your videos are sorted.' : INSIGHTS_OFF)];
  const page = [head('Hooks', `${all.length} opening lines${mid ? `. On Instagram, typically ${Math.round(mid)}% swipe away in the first 3 seconds` : ''}`, pills([[false, 'As spoken'], [true, 'As formula']], H.formula, v => { H.formula = v; render(); }, 'Wording')),
    h('div', { class: 'filters' }, h('select', { class: 'field', 'aria-label': 'Hook type', onchange: e => { H.type = e.target.value; draw(); } }, [['all', 'All hook types'], ...(D.taxonomy.hookType || []).filter(k => all.some(v => v.tags.hookType === k.key)).map(k => [k.key, k.name])].map(([v, l]) => h('option', { value: v, selected: v === H.type }, l))), h('input', { class: 'field right', type: 'search', placeholder: 'Search hooks', 'aria-label': 'Search hooks', value: H.q, oninput: e => { H.q = e.target.value; draw(); } })), out];
  draw(); return page;
}
const chanSort = { sort: 'published', dir: -1 };
function channel(id) {
  const a = D.accounts.find(q => q.id === id); if (!a) return overview();
  const t = period([a.platform], range), f = followers([a], range), hist = a.history.filter(q => q[0] >= back(range)), list = D.posts.filter(p => p.account === id);
  return [head(PF[a.platform], a.platform === 'linkedin' ? `${a.username}, all your posts together. LinkedIn can be up to two days behind` : '@' + a.username, rangePills()), h('div', { class: 'grid' }, hero(t, Unit(a.platform)), viewsCard(t, [a.platform], 's8'), tiles(t, f, a.platform === 'linkedin'),
    race(a),
    card('s6', h('div', { class: 'card-h' }, h('h2', {}, 'Followers'), h('span', {}, 'Axis does not start at zero')), hist.length > 1 ? line(hist, color(a.platform), 'followers') : h('p', { class: 'empty' }, 'Not enough follower history yet.')),
    card('s6', h('div', { class: 'card-h' }, h('h2', {}, 'Followers gained per day')), hist.length > 2 ? gains(hist.slice(1).map((q, i) => [q[0], q[1] - hist[i][1]]), color(a.platform)) : h('p', { class: 'empty' }, 'Not enough follower history yet.'))),
    h('div', { class: 'head', style: { margin: '36px 0 16px' } }, h('h2', {}, `All ${list.length} posts`)), table(sorted(list, chanSort), chanSort, render)];
}
const SORTS = [['published', 'Newest'], ['outlier', 'Outlier score'], ['views', 'Views'], ['likes', 'Likes'], ['comments', 'Comments'], ['shares', 'Shares'], ['saves', 'Saves'], ['engagement', 'Engagement rate'], ['watch', 'Avg. watch time']];
function videos() {
  const out = h('div', {}), select = (key, label, opts) => h('select', { class: 'field', 'aria-label': label, onchange: e => { F[key] = key === 'days' || key === 'score' ? +e.target.value : e.target.value; if (key === 'sort') F.dir = -1; draw(); } }, opts.map(([v, l]) => h('option', { value: v, selected: String(F[key]) === String(v) }, l)));
  const count = h('p', { class: 'sub' }), vids = D.posts.filter(p => !isPost(p));
  const other = F.tag && F.tag.axis !== 'topic', topicPick = other
    ? h('button', { type: 'button', class: 'field chip', title: 'Remove this filter', onclick: () => { F.tag = null; render(); } }, `${AXES[F.tag.axis][0]}: ${tagOf(F.tag.axis, F.tag.key).name}`, icon(I.x))
    : h('select', { class: 'field', 'aria-label': 'Topic', onchange: e => { F.tag = e.target.value ? { axis: 'topic', key: e.target.value } : null; draw(); } }, [['', 'All topics'], ...(D.taxonomy.topic || []).map(k => [k.key, k.name])].map(([v, l]) => h('option', { value: v, selected: v === (F.tag?.key || '') }, l)));
  function draw() {
    const q = F.q.toLowerCase(), list = sorted(D.posts.filter(p => !isPost(p) && (F.pf === 'all' || p.platform === F.pf) && (F.kind === 'all' || p.kind === F.kind) && (!F.tag || p.insight?.[F.tag.axis] === F.tag.key) && (!F.score || p.outlier >= F.score) && (!F.days || p.published.slice(0, 10) >= back(F.days - 1)) && (!q || (p.caption + ' ' + (p.insight?.hook || '') + ' ' + (p.insight?.subject || '')).toLowerCase().includes(q))), F);
    count.textContent = `${list.length} of ${vids.length} videos and carousels${vids.length ? ` since ${day(vids.at(-1).published, true)}` : ''}`;
    out.replaceChildren(!list.length ? h('p', { class: 'empty' }, 'Nothing matches these filters.') : F.view === 'grid' ? h('div', { class: 'posts' }, list.map(post)) : table(list, F, draw));
  }
  const again = (k, v) => { F[k] = v; if (k === 'view') store.set('view', v); render(); };
  const page = [h('div', { class: 'head' }, h('div', {}, h('h1', {}, 'Videos'), count), pills([['grid', 'Grid'], ['table', 'Table']], F.view, v => again('view', v), 'Layout')),
    h('div', { class: 'filters' }, pills([['all', 'All'], ...D.accounts.filter(a => a.platform !== 'linkedin').map(a => [a.platform, PF[a.platform]])], F.pf, v => again('pf', v), 'Channel'), select('days', 'Posted', [[0, 'All time'], [7, 'Last 7 days'], [30, 'Last 30 days'], [90, 'Last 90 days']]),
      select('kind', 'Type', [['all', 'All types'], ['video', 'Videos'], ['trial', 'Trial reels'], ['long', 'Long videos'], ['carousel', 'Carousels']]), select('score', 'Outlier score', [[0, 'Any score'], [1, '1x and up'], [3, '3x and up'], [5, '5x and up']]), select('sort', 'Sort by', SORTS), topicPick, h('input', { class: 'field right', type: 'search', placeholder: 'Search', 'aria-label': 'Search captions, hooks and subjects', value: F.q, oninput: e => { F.q = e.target.value; draw(); } })), out];
  draw(); return page;
}

/* Written posts */
const T = { days: 0, score: 0, q: '', sort: 'published', dir: -1, view: store.get('postView', 'grid') };
function connect() {
  return h('div', { class: 'glass card s12 connect' }, h('h2', {}, 'LinkedIn is not connected yet'), h('p', {}, 'Connect your personal profile once in Zernio. It shows up here after the next sync.'),
    h('ol', {}, h('li', {}, 'Open Zernio, go to Connections and choose New connection, then LinkedIn.'), h('li', {}, 'Sign in and pick your personal profile, not a company page.'), h('li', {}, 'Come back and press the sync button at the top right.')),
    h('p', { class: 'small' }, 'For personal profiles, LinkedIn only shares numbers of posts you publish through Zernio. Posts written directly on LinkedIn have to be imported in Zernio by link, and those come without their text.'),
    h('a', { class: 'btn', href: 'https://zernio.com/', target: '_blank', rel: 'noreferrer' }, 'Open Zernio'));
}
function posts() {
  const all = D.posts.filter(isPost), acc = D.accounts.find(a => a.platform === 'linkedin');
  if (!acc) return [head('Posts', 'Your written posts on LinkedIn'), connect()];
  const out = h('div', {}), count = h('p', { class: 'sub' }), again = (k, v) => { T[k] = v; if (k === 'view') store.set('postView', v); render(); };
  const select = (key, label, opts) => h('select', { class: 'field', 'aria-label': label, onchange: e => { T[key] = key === 'sort' ? e.target.value : +e.target.value; if (key === 'sort') T.dir = -1; draw(); } }, opts.map(([v, l]) => h('option', { value: v, selected: String(T[key]) === String(v) }, l)));
  function draw() {
    const q = T.q.toLowerCase(), list = sorted(all.filter(p => (!T.score || p.outlier >= T.score) && (!T.days || p.published.slice(0, 10) >= back(T.days - 1)) && (!q || p.caption.toLowerCase().includes(q))), T);
    count.textContent = `${list.length} of ${all.length} written posts on LinkedIn`;
    out.replaceChildren(!all.length ? h('p', { class: 'empty' }, 'LinkedIn is connected, but there are no posts yet. Publish one through Zernio, or import one there by link.') : !list.length ? h('p', { class: 'empty' }, 'Nothing matches these filters.') : T.view === 'grid' ? h('div', { class: 'posts wide' }, list.map(written)) : table(list, T, draw));
  }
  const page = [h('div', { class: 'head' }, h('div', {}, h('h1', {}, 'Posts'), count), pills([['grid', 'Grid'], ['table', 'Table']], T.view, v => again('view', v), 'Layout')),
    h('div', { class: 'filters' }, select('days', 'Posted', [[0, 'All time'], [7, 'Last 7 days'], [30, 'Last 30 days'], [90, 'Last 90 days']]), select('score', 'Outlier score', [[0, 'Any score'], [1, '1x and up'], [3, '3x and up'], [5, '5x and up']]),
      select('sort', 'Sort by', SORTS.filter(([k]) => k !== 'watch').map(([k, l]) => [k, k === 'views' ? 'Impressions' : l])), h('a', { class: 'field chip', href: '#/channel/' + acc.id }, 'LinkedIn numbers'), h('input', { class: 'field right', type: 'search', placeholder: 'Search', 'aria-label': 'Search posts', value: T.q, oninput: e => { T.q = e.target.value; draw(); } })), out];
  draw(); return page;
}

/* Where people drop off, with the sentence that was spoken at that second */
const clock = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`, pct = v => Math.round(v * 100) + '%';
const saidAt = (words, t) => (words.find(w => t >= w[0] && t < w[1]) || words.filter(w => w[0] <= t).pop() || [])[2];
function dropChart(curves, words) {
  return plot(210, w => {
    const L = 44, B = 24, T = 8, R = 8, H = 210 - B - T, end = Math.max(...curves.flatMap(c => c.points.map(q => q[0]))), top = Math.max(1, ...curves.flatMap(c => c.points.map(q => q[1]))), X = t => L + t / end * (w - L - R), y = v => T + H - v / top * H;
    const cross = s('line', { stroke: 'var(--line2)', y1: T, y2: T + H, visibility: 'hidden' });
    const near = (c, t) => c.points.reduce((a, q) => Math.abs(q[0] - t) < Math.abs(a[0] - t) ? q : a);
    const move = e => { const b = e.currentTarget.getBoundingClientRect(), t = Math.max(0, Math.min(end, (e.clientX - b.x) / b.width * end)); for (const k of ['x1', 'x2']) cross.setAttribute(k, X(t)); cross.setAttribute('visibility', 'visible');
      tip(e, clock(t), [...curves.map(c => ({ c: color(c.platform), v: pct(near(c, t)[1]), l: `still watching on ${PF[c.platform]}` })), ...(words.length ? [{ v: '', l: `“${saidAt(words, t) || ''}”` }] : [])]); };
    return s('svg', { width: w, height: 210, role: 'img', 'aria-label': 'Share of people still watching over the length of the video' },
      [0, .5, 1].map(v => [s('line', { class: 'gridline', x1: L, x2: w, y1: y(v), y2: y(v) }), s('text', { x: L - 8, y: y(v) + 4, 'text-anchor': 'end' }, pct(v))]),
      curves.map(c => s('path', { d: c.points.map((q, i) => `${i ? 'L' : 'M'}${X(q[0]).toFixed(1)} ${y(q[1]).toFixed(1)}`).join(''), fill: 'none', stroke: color(c.platform), 'stroke-width': 2, 'stroke-linejoin': 'round' })),
      s('text', { x: L, y: 205 }, '0:00'), s('text', { x: w - R, y: 205, 'text-anchor': 'end' }, clock(end)), cross,
      s('rect', { fill: 'transparent', x: L, y: 0, width: w - L - R, height: 210, onpointermove: move, onpointerleave: () => { untip(); cross.setAttribute('visibility', 'hidden'); } }));
  });
}
function dropOff(p, curves, words) {
  const c = curves.find(q => q.own) || curves[0], facts = [], say = (l, v) => facts.push(h('li', {}, h('b', {}, l), v));
  if (p.skip) say(`${100 - Math.round(p.skip)}%`, ' stayed past the first 3 seconds on Instagram');
  if (p.watch) say(`${p.watch.toFixed(1)} s`, ` watched on average${p.seconds ? `, ${pct(p.watch / p.seconds)} of the video` : ''}`);
  if (c) {
    const half = c.points.find(q => q[1] < .5), last = c.points.at(-1);
    if (half) say(clock(half[0]), ` is where less than half were left on ${PF[c.platform]}`);
    // Steepest loss after the opening, as a share of the people still there. The last tenth is people leaving at the end.
    const steps = c.points.slice(1).map((q, i) => ({ t: c.points[i][0], to: q[0], loss: (c.points[i][1] - q[1]) / (c.points[i][1] || 1) / (q[0] - c.points[i][0] || 1), was: c.points[i][1], is: q[1] })).filter(q => q.t >= 5 && q.t < last[0] * .9).sort((a, b) => b.loss - a.loss)[0];
    if (steps && steps.was > steps.is) say(`${clock(steps.t)} to ${clock(steps.to)}`, [` was the biggest drop after the opening, from ${pct(steps.was)} to ${pct(steps.is)}`, saidAt(words, steps.t) && h('q', {}, saidAt(words, steps.t))]);
    if (last[0]) say(pct(last[1]), ' were still there at the end');
  }
  const notes = [p.platform === 'instagram' && (curves.length ? `Instagram does not hand out its curve. This is the same video on ${curves.map(q => PF[q.platform]).join(' and ')}.` : 'Instagram does not hand out its curve, and this video has none from TikTok or YouTube.'),
    p.platform !== 'instagram' && !curves.length && `${PF[p.platform]} has no curve for this video. It needs some views and one to three days.`, c && c.views < 300 && `Only ${num(c.views)} views, so read it as rough.`, curves.some(q => q.platform === 'youtube') && 'YouTube can go over 100% when people rewatch.'].filter(Boolean);
  return [h('div', { class: 'card-h' }, h('h2', {}, 'Where people drop off'), curves.length > 1 ? legend(curves.map(q => q.platform)) : curves.length ? h('span', {}, PF[c.platform]) : null), curves.length > 0 && dropChart(curves, words), facts.length > 0 && h('ul', { class: 'facts' }, facts), notes.length > 0 && h('p', { class: 'small' }, notes.join(' '))].filter(Boolean);
}

/* Video detail */
function detail(p) {
  const old = $('dialog'); untip(); document.body.append($('.tip')); old?.remove();
  const curve = h('div', { class: 'box' }, h('p', { class: 'small' }, 'Loading growth…')), sibs = D.posts.filter(q => q.video === p.video && q.id !== p.id);
  const drop = h('div', { class: 'box' }, h('p', { class: 'small' }, 'Loading drop-off…'));
  const group = { trial: 'trial reels', carousel: 'carousels', long: 'long videos', video: 'videos', post: 'posts' }[p.kind];
  const why = p.outlier == null ? `Needs at least 3 ${group} on this channel in the 90 days before it.` : `${num(p.views)} ${unit(p.platform)} against a median of ${num(p.baseline)} across ${p.baselineN} ${group} on ${PF[p.platform]} in the 90 days before it.${p.thin ? ' That is a small base, so read it as a rough score.' : ''}${p.young ? ' It is under 3 days old, so this can still move.' : ''}`;
  const stat = (l, v) => h('div', {}, h('b', {}, v), h('span', {}, l));
  const dlg = h('dialog', { 'aria-label': p.title, onclick: e => { if (e.target === dlg) dlg.close(); }, onclose: () => { untip(); document.body.append($('.tip')); dlg.remove(); } }, h('div', { class: 'dw' },
    h('div', { class: 'dw-h' }, (!isPost(p) || p.thumb) && h('div', { class: 'pic' }, img(p)), h('div', {}, h('h2', {}, p.title), h('div', { class: 'tags' }, h('span', { class: 'badge' }, h('i', { class: 'key', style: { '--c': color(p.platform) } }), PF[p.platform]), h('span', { class: 'badge' }, day(p.published, true)), kindName(p) && h('span', { class: 'badge' }, kindName(p)))),
      h('button', { type: 'button', class: 'icon close', 'aria-label': 'Close', onclick: () => dlg.close() }, icon(I.x))),
    h('div', { class: 'box score' }, dots(x(p.outlier), 38), h('p', {}, why)),
    h('div', { class: 'stats' }, stat(Unit(p.platform), num(p.views)), stat('Likes', num(p.likes)), stat('Comments', num(p.comments)), stat('Shares', num(p.shares)), stat('Saves', num(p.saves)), stat('Engagement', cell.engagement(p)), !isPost(p) && [stat('Avg. watch', cell.watch(p)), stat('Skip rate', cell.skip(p))]),
    ['video', 'trial'].includes(p.kind) && drop, curve, p.unavailable && h('p', { class: 'small' }, 'The platform no longer returns numbers for this post. These are the last ones saved.'),
    p.insight && h('div', { class: 'built' }, h('h2', {}, 'How it is built'), h('p', { class: 'quote' }, p.insight.hook || 'No spoken hook'), p.insight.angle && h('p', { class: 'small' }, p.insight.angle),
      h('dl', {}, Object.keys(AXES).filter(a => p.insight[a]).map(a => [h('dt', {}, AXES[a][0]), h('dd', {}, tagOf(a, p.insight[a]).name)])), p.heard && h('details', { ontoggle: e => { const b = e.target; if (b.open && !b._got) { b._got = 1; fetch('/api/transcript/' + p.id).then(r => r.json()).then(t => b.append(h('p', { class: 'caption' }, t.map(q => q[2]).join(' ')))).catch(() => { b._got = 0; }); } } }, h('summary', {}, 'Transcript'))),
    sibs.length > 0 && h('div', {}, h('h2', {}, 'Same video elsewhere'), sibs.map(q => h('button', { type: 'button', class: 'sib', onclick: () => detail(q) }, h('span', { class: 'name' }, h('i', { class: 'key', style: { '--c': color(q.platform) } }), PF[q.platform]), h('span', { class: 'name' }, `${num(q.views)} ${unit(q.platform)}`, badge(q))))),
    p.caption && h('div', {}, h('h2', { style: { 'margin-bottom': '6px' } }, isPost(p) ? 'Post' : 'Caption'), h('p', { class: 'caption' }, p.caption)),
    p.url && h('a', { class: 'btn', href: p.url, target: '_blank', rel: 'noreferrer' }, `Open on ${PF[p.platform]}`)));
  document.body.append(dlg); dlg.append($('.tip')); dlg.showModal();
  const get = u => fetch(u + p.id).then(r => r.ok ? r.json() : Promise.reject());
  if (['video', 'trial'].includes(p.kind)) Promise.all([get('/api/retention/'), get('/api/transcript/').catch(() => [])]).then(([c, t]) => drop.replaceChildren(...dropOff(p, c, t))).catch(() => drop.replaceChildren(h('p', { class: 'small' }, 'Could not load the drop-off curve.')));
  fetch('/api/timeline/' + p.id).then(r => r.ok ? r.json() : Promise.reject()).then(t => curve.replaceChildren(h('div', { class: 'card-h' }, h('h2', {}, 'Growth'), h('span', {}, `Total ${unit(p.platform)} by day`)), t.length > 1 ? line(t, color(p.platform), unit(p.platform), { height: 170, zero: true }) : h('p', { class: 'small' }, 'The curve starts once there are two days of data.')))
    .catch(() => curve.replaceChildren(h('p', { class: 'small' }, 'Could not load the growth curve.')));
}

/* Shell */
function render() {
  if (!D) return;
  const [, page, id] = location.hash.split('/'), a = D.accounts.find(q => q.id === id), name = page === 'inbox' ? 'Inbox' : page === 'videos' ? 'Videos' : page === 'posts' ? 'Posts' : id === 'linkedin' ? 'LinkedIn' : page === 'works' ? 'What works' : page === 'hooks' ? 'Hooks' : a ? PF[a.platform] : 'Overview'; ci = 0; untip();
  const link = (href, on, ic, label, n) => h('a', { href, 'aria-current': on && 'page' }, ic, label, n != null && h('span', { class: 'n' }, n));
  $('nav').replaceChildren(...[link('#/', name === 'Overview', icon(I.home), 'Overview'), link('#/inbox', name === 'Inbox', icon(I.inbox), 'Inbox', newCount()), link('#/videos', name === 'Videos', icon(I.film), 'Videos', D.posts.filter(p => !isPost(p)).length), link('#/posts', name === 'Posts', icon(I.text), 'Posts', D.posts.filter(isPost).length), link('#/works', name === 'What works', icon(I.works), 'What works'), link('#/hooks', name === 'Hooks', icon(I.hooks), 'Hooks'), h('div', { class: 'cap' }, 'Channels'), ...D.accounts.map(q => link('#/channel/' + q.id, a === q, h('i', { class: 'key', style: { '--c': color(q.platform) } }), PF[q.platform], short(q.followers))), !D.accounts.some(q => q.platform === 'linkedin') && link('#/channel/linkedin', id === 'linkedin', h('i', { class: 'key', style: { '--c': color('linkedin') } }), 'LinkedIn', 'Connect')].filter(Boolean));
  $('.crumb').replaceChildren('Content OS / ', h('b', {}, name));
  $('.synced').textContent = 'Synced ' + new Date(D.fetched).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  $('main').replaceChildren(...[D.stale && h('p', { class: 'glass note' }, D.stale), page === 'inbox' ? inbox() : page === 'videos' ? videos() : page === 'posts' ? posts() : id === 'linkedin' ? [head('LinkedIn', 'Your personal profile'), connect()] : page === 'works' ? works() : page === 'hooks' ? hooks() : a ? channel(id) : overview()].flat().filter(Boolean));
}
function setup(why) {
  return h('div', { class: 'glass card connect' }, h('h1', {}, why === 'refused' ? 'Zernio did not accept the key' : 'Connect Zernio'),
    h('p', {}, why === 'refused' ? 'The key in your Keychain is wrong or was revoked. Save a new one.' : 'Content OS reads your numbers through Zernio. It needs your API key once and keeps it in the macOS Keychain.'),
    h('ol', {}, h('li', {}, 'Create an API key in Zernio and copy it.'), h('li', {}, 'Run this in the Terminal. It reads the key from the clipboard, so the key does not end up in your history.', h('pre', {}, 'security add-generic-password -U -a "$USER" -s zernio-api-key -w "$(pbpaste)"')), h('li', {}, 'Press the sync button at the top right.')),
    h('a', { class: 'btn', href: 'https://zernio.com/', target: '_blank', rel: 'noreferrer' }, 'Open Zernio'));
}
async function load(fresh) {
  $('.sync').classList.add('busy');
  try { const r = await fetch('/api/data' + (fresh ? '?fresh=1' : '')); if (r.status === 428) { D = null; $('main').replaceChildren(setup((await r.json()).setup)); $('.sync').classList.remove('busy'); return; } if (!r.ok) throw 0; D = await r.json(); $('.side-foot').textContent = D.demo ? 'Demo with made-up numbers' : 'Runs on this Mac, via Zernio'; if (!document.querySelector('dialog, .inbox')) render(); loadInbox(fresh); }
  catch { if (D) $('.synced').textContent = 'Sync failed'; else $('main').replaceChildren(h('p', { class: 'loading' }, 'Could not reach Zernio. Check your connection, then press the sync button.')); }
  $('.sync').classList.remove('busy');
}
document.documentElement.dataset.theme = store.get('theme', 'dark');
$('.brand').append(dots('0', 18), 'Content OS');
$('.side-foot').append('Runs on this Mac, via Zernio');
$('.top-actions').append(h('span', { class: 'synced' }), h('button', { type: 'button', class: 'icon sync', 'aria-label': 'Sync now', title: 'Sync now', onclick: () => load(true) }, icon(I.sync)), h('button', { type: 'button', class: 'icon', 'aria-label': 'Switch light and dark', title: 'Light or dark', onclick: () => { const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = t; store.set('theme', t); } }, icon(I.theme)));
addEventListener('hashchange', () => { document.querySelector('dialog')?.close(); render(); scrollTo(0, 0); $('main').focus({ preventScroll: true }); });
setInterval(() => { if (!document.hidden) load(); }, 15 * 60e3);
load();
