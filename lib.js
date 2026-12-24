// Small helpers for the DOM, dates and numbers.
export const now = () => new Date();
export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const MI = 1609.344;
export const $ = (s) => document.querySelector(s);

// Outside text only ever goes in as text nodes, never as HTML.
export function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else if (k === 'value') e.value = v;
    else if (k === 'vars') for (const [a, b] of Object.entries(v)) e.style.setProperty(a, b);
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat(3).filter((x) => x != null && x !== false));
  return e;
}
export function svg(tag, a = {}, ...kids) {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const k in a) if (a[k] != null) e.setAttribute(k, a[k]);
  e.append(...kids.flat().filter((x) => x != null && x !== false));
  return e;
}

const utc = (iso) => Date.parse(iso + 'T00:00:00Z');
export const addDays = (iso, n) => new Date(utc(iso) + n * 864e5).toISOString().slice(0, 10);
export const daysBetween = (a, b) => Math.round((utc(b) - utc(a)) / 864e5);
export const dow = (iso) => (new Date(utc(iso)).getUTCDay() + 6) % 7; // Monday is 0
export const monday = (iso) => addDays(iso, -dow(iso));
export const today = () => { const d = now(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const fmt = (iso, o = { month: 'short', day: 'numeric' }) => new Date(utc(iso)).toLocaleDateString('en-US', { ...o, timeZone: 'UTC' });
export const addMonths = (iso, n) => { const d = new Date(utc(iso.slice(0, 7) + '-01')); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 10); };

export const n1 = (x) => String(Math.round(x * 10) / 10);
export const mmss = (s) => { s = Math.round(s); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export const hms = (s) => { s = Math.round(s); return s < 3600 ? mmss(s) : `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
export const sum = (a) => a.reduce((x, y) => x + y, 0);
export const mean = (a) => (a.length ? sum(a) / a.length : null);

let timer;
export function say(msg, hold) {
  clearTimeout(timer); $('#status').textContent = msg;
  if (!hold) timer = setTimeout(() => ($('#status').textContent = ''), 3500);
}

// Race formulas from Daniels and Gilbert, and the normal curve, matching the
// model in the data repo. Predictions arrive as a VDOT mean and spread.
export const METERS = { '5K': 5000, '10K': 10000, '10 mi': 16093.44, half: 21097.5, marathon: 42195 };
export function vdot(meters, sec) {
  const min = sec / 60, v = meters / min;
  return (-4.6 + 0.182258 * v + 0.000104 * v * v) / (0.8 + 0.1894393 * Math.exp(-0.012778 * min) + 0.2989558 * Math.exp(-0.1932605 * min));
}
export function raceTime(f, meters) {
  let lo = meters / 500 * 60, hi = meters / 100 * 60;
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (vdot(meters, m) > f) lo = m; else hi = m; }
  return hi;
}
const cdf = (z) => { const t = 1 / (1 + 0.2316419 * Math.abs(z)), p = 0.3989422804 * Math.exp((-z * z) / 2) * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429)))); return z > 0 ? 1 - p : p; };
// Chance of this time or faster. A forecast is one bell curve, or a mix of
// several as [middle, spread, weight].
const beat = ({ f, sd, mix }, x) => (mix ? mix.reduce((a, [m, s, w]) => a + w * (1 - cdf((x - m) / s)), 0) / mix.reduce((a, b) => a + b[2], 0) : 1 - cdf((x - f) / sd));
export const chance = (c, meters, sec) => beat(c, vdot(meters, sec));
// The time that a share p of outcomes beat.
export function timeAt(c, meters, p) { let lo = 10, hi = 110; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (beat(c, m) > p) lo = m; else hi = m; } return raceTime(lo, meters); }
export const odds = (p) => (p < 0.01 ? 'under 1%' : p > 0.99 ? 'over 99%' : `${Math.round(p * 100)}%`);
