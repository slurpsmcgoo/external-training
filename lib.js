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
