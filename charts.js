// SVG charts. Each has a hover or focus readout, and a table elsewhere on the
// page holds the same numbers.
import { chance, daysBetween, fmt, h, hms, odds, svg, n1, timeAt } from './lib.js';

const width = (max) => Math.min(document.documentElement.clientWidth - 32, max);
const ticks = (lo, hi, n) => {
  const raw = (hi - lo) / n, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map((k) => k * p).find((s) => s >= raw), out = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(+v.toFixed(6));
  return out;
};

// Miles per week: the plan as a pale column, what was run in front of it.
export function seasonChart(weeks, picked, onPick, names) {
  const W = width(896), H = 210, L = 30, base = 178, slot = (W - L) / weeks.length, bw = Math.min(24, slot - 2);
  const top = Math.max(100, ...weeks.map((w) => Math.max(w.plan, w.run))), y = (m) => base - (m / top) * 150;
  const g = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart season', role: 'img', 'aria-label': names ? `Miles by week: ${names.join(' and ')}. The table of all weeks below has the same numbers.` : 'Miles by week, planned and run. The table of all weeks below has the same numbers.' });
  for (const v of [0, 25, 50, 75, 100, 125].filter((x) => x <= Math.max(100, top))) g.append(svg('line', { x1: L, x2: W, y1: y(v), y2: y(v), class: 'grid' }), svg('text', { x: L - 6, y: y(v) + 4, 'text-anchor': 'end' }, String(v)));
  const bar = (x, m, c) => { const t = y(m), r = Math.min(4, bw / 2, base - t); return svg('path', { class: c, d: `M${x} ${base}V${t + r}q0 ${-r} ${r} ${-r}h${bw - 2 * r}q${r} 0 ${r} ${r}V${base}z` }); };
  let shown = 0, lastX = -99;
  weeks.forEach((w, i) => {
    const x = L + i * slot + (slot - bw) / 2;
    g.append(bar(x, w.plan, 'planbar'));
    if (w.run > 0) g.append(bar(x, w.run, 'runbar'));
    if (w.race) g.append(svg('circle', { class: 'racedot', cx: x + bw / 2, cy: y(Math.max(w.plan, w.run)) - 9, r: 4 }));
    if (i === picked) g.append(svg('path', { class: 'pick', d: `M${x + bw / 2 - 5} ${base + 9}l5 -6l5 6z` }));
    if (w.month && x - lastX > 34) { g.append(svg('text', { x, y: H - 5 }, w.month)); lastX = x; shown++; }
  });
  const read = h('span', { class: 'read soft' });
  const at = (e) => { const b = g.getBoundingClientRect(); return Math.min(Math.max(Math.floor((((e.clientX - b.left) / b.width) * W - L) / slot), 0), weeks.length - 1); };
  g.addEventListener('click', (e) => onPick(at(e)));
  g.addEventListener('pointermove', (e) => { const w = weeks[at(e)]; read.textContent = names ? `${w.label}: ${n1(w.run)} and ${n1(w.plan)} mi` : `${w.label}: ${w.run ? `${n1(w.run)} of ` : ''}${n1(w.plan)} mi`; });
  g.addEventListener('pointerleave', () => (read.textContent = ''));
  return h('figure', {}, g, h('div', { class: 'key small' }, h('span', {}, h('i', { class: 'k-run' }), names?.[0] || 'Run'), h('span', {}, h('i', { class: 'k-plan' }), names?.[1] || 'Planned'), h('span', {}, h('i', { class: 'k-race' }), 'Race'), read));
}

// Lines that share an x axis, stacked one above another with one crosshair.
// panels: [{ name, ys, fmt, flip, band: [lo, hi], cls, h }]; spans: [[x0, x1]]
export function lineChart({ xs, xFmt, xTicks, panels, spans = [], dots, label }) {
  const W = width(896), L = 44, R = 10, x0 = xs[0], x1 = xs.at(-1), X = (v) => L + ((v - x0) / (x1 - x0 || 1)) * (W - L - R);
  let top = 0; const parts = [], marks = [];
  const defsH = panels.reduce((a, p) => a + p.h + 26, 0) + 18;
  const g = svg('svg', { viewBox: `0 0 ${W} ${defsH}`, class: 'chart', role: 'img', 'aria-label': label });
  for (const p of panels) {
    const ok = p.ys.filter((v) => v != null), pad = (Math.max(...ok) - Math.min(...ok)) * 0.08 || 1;
    let lo = Math.min(...ok) - pad, hi = Math.max(...ok) + pad;
    if (p.minSpan && hi - lo < p.minSpan) { const m = (hi + lo) / 2; lo = m - p.minSpan / 2; hi = m + p.minSpan / 2; }
    if (p.band) { lo = Math.min(lo, p.band[0] - pad); hi = Math.max(hi, p.band[1] + pad); }
    const t0 = top + 20, Y = (v) => { const f = (v - lo) / (hi - lo); return t0 + (p.flip ? f : 1 - f) * p.h; };
    parts.push(svg('text', { x: 0, y: top + 11, class: 'ptitle' }, p.name));
    for (const [a, b] of spans) parts.push(svg('rect', { class: 'span', x: X(a), width: Math.max(1, X(b) - X(a)), y: t0, height: p.h }));
    if (p.band) parts.push(svg('rect', { class: 'band', x: L, width: W - L - R, y: Math.min(Y(p.band[0]), Y(p.band[1])), height: Math.abs(Y(p.band[0]) - Y(p.band[1])) }));
    for (const v of p.ticks || ticks(lo, hi, 3)) if (v >= lo && v <= hi) parts.push(svg('line', { class: 'grid', x1: L, x2: W - R, y1: Y(v), y2: Y(v) }), svg('text', { x: L - 6, y: Y(v) + 4, 'text-anchor': 'end' }, p.fmt(v)));
    let d = '', pen = false;
    p.ys.forEach((v, i) => { if (v == null) { pen = false; return; } d += `${pen ? 'L' : 'M'}${X(xs[i]).toFixed(1)} ${Y(v).toFixed(1)}`; pen = true; });
    parts.push(svg('path', { class: `line ${p.cls || ''}`, d }));
    if (dots) p.ys.forEach((v, i) => v != null && parts.push(svg('circle', { class: `dot ${p.cls || ''}`, cx: X(xs[i]), cy: Y(v), r: 4 })));
    marks.push({ p, Y }); top += p.h + 26;
  }
  g.append(...parts);
  for (const v of xTicks || ticks(x0, x1, W < 500 ? 4 : 8)) if (v >= x0 && v <= x1) g.append(svg('text', { x: X(v), y: defsH - 4, 'text-anchor': v === x0 ? 'start' : v === x1 ? 'end' : 'middle' }, xFmt(v)));
  const cross = svg('line', { class: 'cross', y1: 18, y2: defsH - 20, visibility: 'hidden' });
  const pts = marks.map(({ p }) => svg('circle', { class: `dot ${p.cls || ''}`, r: 4, visibility: 'hidden' }));
  g.append(cross, ...pts);
  const read = h('div', { class: 'read soft small' }, '\u00a0');
  g.addEventListener('pointermove', (e) => {
    const b = g.getBoundingClientRect(), v = x0 + ((((e.clientX - b.left) / b.width) * W - L) / (W - L - R)) * (x1 - x0);
    let i = 0; xs.forEach((x, k) => { if (Math.abs(x - v) < Math.abs(xs[i] - v)) i = k; });
    cross.setAttribute('x1', X(xs[i])); cross.setAttribute('x2', X(xs[i])); cross.setAttribute('visibility', 'visible');
    marks.forEach(({ p, Y }, k) => { const y = p.ys[i]; pts[k].setAttribute('visibility', y == null ? 'hidden' : 'visible'); if (y != null) { pts[k].setAttribute('cx', X(xs[i])); pts[k].setAttribute('cy', Y(y)); } });
    read.textContent = [xFmt(xs[i], true), ...marks.map(({ p }) => (p.ys[i] == null ? null : `${p.name.toLowerCase()} ${p.fmt(p.ys[i])}`))].filter(Boolean).join(', ');
  });
  g.addEventListener('pointerleave', () => { for (const m of [cross, ...pts]) m.setAttribute('visibility', 'hidden'); read.textContent = '\u00a0'; });
  return h('figure', {}, g, read);
}

// Marathon shape over time: the target path, what training shows, and where it
// leads. Faster is higher.
export function trajectoryChart({ target, life, actual, ahead, hits, from, to, who = 'You' }) {
  const W = width(896), H = W < 500 ? 280 : 340, L = 44, R = 12, T = 12, B = H - 24, days = daysBetween(from, to), X = (d) => L + (daysBetween(from, d) / days) * (W - L - R);
  const all = [...target.flatMap((x) => [x.marathon, x.a, x.b]), life, ...actual.map((x) => x.sec), ...ahead.flatMap((x) => [x.q[0], x.q[3]]), ...hits.map((x) => x.at)].filter(Boolean), lo = Math.floor(Math.min(...all) / 300) * 300, hi = Math.ceil(Math.max(...all) / 300) * 300, Y = (s) => T + ((s - lo) / (hi - lo)) * (B - T);
  const g = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img', 'aria-label': 'Estimated marathon time by date: target, actual and projected. The tables below have the same numbers.' });
  for (let s = lo; s <= hi; s += (hi - lo) > 2400 ? 600 : 300) g.append(svg('line', { class: 'grid', x1: L, x2: W - R, y1: Y(s), y2: Y(s) }), svg('text', { x: L - 6, y: Y(s) + 4, 'text-anchor': 'end' }, hms(s).slice(0, 4)));
  let lastX = -99; for (let d = from.slice(0, 7) + '-01'; d <= to;) { const x = X(d); if (x >= L && x - lastX > 40 && x < W - 24) { g.append(svg('text', { x, y: H - 5 }, fmt(d, { month: 'short' }))); lastX = x; } const n = new Date(d + 'T00:00:00Z'); n.setUTCMonth(n.getUTCMonth() + 1); d = n.toISOString().slice(0, 10); }
  const path = (pts) => pts.map(([d, s], i) => `${i ? 'L' : 'M'}${X(d).toFixed(1)} ${Y(s).toFixed(1)}`).join('');
  for (const [a, b] of [[(x) => x.q[0], (x) => x.q[3]], [(x) => x.lo, (x) => x.hi], [(x) => x.q[1], (x) => x.q[2]]]) // 95%, 80% and 50%, darker toward the middle
    g.append(svg('path', { class: 'fan', d: path(ahead.map((x) => [x.date, a(x)])) + path([...ahead].reverse().map((x) => [x.date, b(x)])).replace('M', 'L') + 'z' }));
  g.append(svg('path', { class: 'line goal', d: path(target.map((x) => [x.date, x.marathon])) }), svg('path', { class: 'line lead', d: path(ahead.map((x) => [x.date, x.sec])) }));
  if (actual.length > 1) g.append(svg('path', { class: 'line', d: path(actual.map((x) => [x.date, x.sec])) }));
  if (life) g.append(svg('path', { class: 'line life', d: path([[from, life], [to, life]]) }));
  for (const x of target.slice(1)) for (const [t, v] of x.a ? [['A', x.a], ['B', x.b], ['C', x.marathon]] : []) g.append(svg('text', { class: 'abc', x: Math.min(X(x.date), W - R - 5), y: Y(v) + 4, 'text-anchor': 'middle' }, t));
  if (!target.at(-1)?.a) for (const x of target.slice(1)) g.append(svg('circle', { class: 'dot goal', cx: X(x.date), cy: Y(x.marathon), r: 4 }));
  for (const x of hits) { const near = actual.reduce((a, b) => (Math.abs(daysBetween(b.date, x.date)) < Math.abs(daysBetween(a.date, x.date)) ? b : a), actual[0]); if (x.at || near) g.append(svg('circle', { class: 'racedot', cx: X(x.date), cy: Y(x.at || near.sec), r: 5 })); }
  const cross = svg('line', { class: 'cross', y1: T, y2: B, visibility: 'hidden' }), read = h('div', { class: 'read soft small' }, '\u00a0');
  g.append(cross);
  const pick = (list, day) => { for (let i = 1; i < list.length; i++) { const a = daysBetween(from, list[i - 1].date), b = daysBetween(from, list[i].date); if (day >= a && day <= b) { const f = (day - a) / (b - a || 1), v = (k) => list[i - 1][k] + f * (list[i][k] - list[i - 1][k]); return { v }; } } return null; };
  g.addEventListener('pointermove', (e) => {
    const b = g.getBoundingClientRect(), x = ((e.clientX - b.left) / b.width) * W, day = Math.max(0, Math.min(days, Math.round(((x - L) / (W - L - R)) * days)));
    const px = L + (day / days) * (W - L - R), t = pick(target, day), a = pick(actual, day), p = !a && pick(ahead, day), date = new Date(Date.parse(from + 'T00:00:00Z') + day * 864e5).toISOString().slice(0, 10);
    cross.setAttribute('x1', px); cross.setAttribute('x2', px); cross.setAttribute('visibility', 'visible');
    read.textContent = [fmt(date), a && `${who.toLowerCase()} ${hms(a.v('sec'))}`, p && `projected ${hms(p.v('sec'))} (80% range ${hms(p.v('lo'))} to ${hms(p.v('hi'))})`, t && `${target.at(-1).a ? 'C goals' : 'race goals'} ${hms(t.v('marathon'))}`].filter(Boolean).join(', ');
  });
  g.addEventListener('pointerleave', () => { cross.setAttribute('visibility', 'hidden'); read.textContent = '\u00a0'; });
  return h('figure', {}, g, h('div', { class: 'key small' }, actual.length > 0 && h('span', {}, h('i', { class: 'k-run' }), who), h('span', {}, h('i', { class: 'k-lead' }), 'Projected: 50%, 80% and 95% ranges'), target.length > 0 && h('span', {}, h('i', { class: 'k-goal' }), target.at(-1).a ? 'Path to C goals, with A and B' : 'Path to race goals'), life && h('span', {}, h('i', { class: 'k-life' }), `Lifetime goal ${hms(life)}`), hits.length > 0 && h('span', {}, h('i', { class: 'k-race' }), 'Race')), read);
}

// Predicted finish times as probability curves. Area under a curve is chance.
// curves: [{ name, cls, f, sd }]; marks: [{ sec, label }]
export function curveChart({ curves, meters, marks = [] }) {
  const W = width(896), H = W < 500 ? 200 : 230, R = 8, L = 8, T = 34, B = H - 24, ends = curves.flatMap((c) => [timeAt(c, meters, 0.005), timeAt(c, meters, 0.995)]).concat(marks.map((m) => m.sec));
  const pad = (Math.max(...ends) - Math.min(...ends)) * 0.02, lo = Math.min(...ends) - pad, hi = Math.max(...ends) + pad, X = (s) => L + ((s - lo) / (hi - lo)) * (W - L - R), N = 160;
  const pts = curves.map((c) => Array.from({ length: N + 1 }, (_, i) => { const s = lo + ((hi - lo) * i) / N, e = (hi - lo) / 2000; return [s, (chance(c, meters, s + e) - chance(c, meters, s - e)) / (2 * e)]; }));
  const top = Math.max(...pts.flat().map((p) => p[1])), Y = (d) => B - (d / top) * (B - T);
  const g = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img', 'aria-label': `Probability of finish times. ${curves.map((c) => `${c.name}: middle ${hms(timeAt(c, meters, 0.5))}, 80% range ${hms(timeAt(c, meters, 0.1))} to ${hms(timeAt(c, meters, 0.9))}.`).join(' ')}` });
  const step = [10, 15, 30, 60, 120, 300, 600, 1200].find((s) => (hi - lo) / s <= (W < 500 ? 5 : 9)) || 1800;
  for (let s = Math.ceil(lo / step) * step; s <= hi; s += step) if (X(s) > 22 && X(s) < W - 22) g.append(svg('text', { x: X(s), y: H - 6, 'text-anchor': 'middle' }, hms(s)));
  curves.forEach((c, i) => {
    const d = pts[i].map(([s, v], j) => `${j ? 'L' : 'M'}${X(s).toFixed(1)} ${Y(v).toFixed(1)}`).join('');
    if (curves.length < 3) g.append(svg('path', { class: `area ${c.cls || ''}`, d: `${d}L${X(hi)} ${B}L${X(lo)} ${B}z` }));
    g.append(svg('path', { class: `line ${c.cls || ''}`, d }));
  });
  g.append(svg('line', { class: 'grid', x1: L, x2: W - R, y1: B, y2: B }));
  marks.forEach((m, i) => { const x = X(m.sec), end = x > W - 110; g.append(svg('line', { class: 'markline', x1: x, x2: x, y1: 14 + i * 14, y2: B }), svg('text', { class: 'ptitle', x: x + (end ? -5 : 5), y: 12 + i * 14, 'text-anchor': end ? 'end' : 'start' }, m.label)); });
  const cross = svg('line', { class: 'cross', y1: T, y2: B, visibility: 'hidden' }), rest = 'Point at the chart for the chance of any time.', read = h('div', { class: 'read soft small' }, rest); g.append(cross);
  g.addEventListener('pointermove', (e) => {
    const b = g.getBoundingClientRect(), s = Math.max(lo, Math.min(hi, lo + ((((e.clientX - b.left) / b.width) * W - L) / (W - L - R)) * (hi - lo)));
    cross.setAttribute('x1', X(s)); cross.setAttribute('x2', X(s)); cross.setAttribute('visibility', 'visible');
    read.textContent = `${hms(s)} or faster: ${curves.map((c) => (curves.length > 1 ? `${c.name} ` : '') + odds(chance(c, meters, s))).join(', ')}`;
  });
  g.addEventListener('pointerleave', () => { cross.setAttribute('visibility', 'hidden'); read.textContent = rest; });
  return h('figure', {}, g, curves.length > 1 && h('div', { class: 'key small' }, curves.map((c) => h('span', {}, h('i', { class: c.key }), c.name))), read);
}
