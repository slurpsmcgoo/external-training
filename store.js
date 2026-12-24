// Reads the plan, log and runs from a private GitHub repo, and saves what you
// type back to log.json. No other server is used.
import { addDays, daysBetween, dow, monday, say, sum, today } from './lib.js';
const API = 'https://api.github.com';
const K = { conn: 'trainlog.conn', pend: 'trainlog.pending' };

const local = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
  del(k) { try { localStorage.removeItem(k); } catch {} },
};
export const S = {
  conn: local.get(K.conn, null), plan: null, log: { version: 1, days: {}, checkpoints: {} }, pend: local.get(K.pend, { days: {}, checkpoints: {} }),
  runs: [], byDate: {}, days: {}, sessions: {}, zones: {}, fitness: null, paces: null, detail: new Map(), sync: null, branch: 'main',
};
export const keepConnection = () => local.set(K.conn, S.conn);
export const disconnect = () => { local.del(K.conn); local.del(K.pend); };

const enc = (s) => { let r = ''; for (const c of new TextEncoder().encode(s)) r += String.fromCharCode(c); return btoa(r); };
const dec = (s) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), (c) => c.charCodeAt(0)));

async function gh(method, path, body) {
  let r;
  try {
    r = await fetch(`${API}/repos/${S.conn.repo}${path}`, {
      method, cache: 'no-store', body: body && JSON.stringify(body),
      headers: { Authorization: `Bearer ${S.conn.token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
    });
  } catch { throw Object.assign(new Error('No connection to GitHub.'), { status: 0 }); }
  if (!r.ok) {
    const m = { 401: 'GitHub did not accept the token. It may have expired.', 403: 'The token does not allow this.', 404: 'GitHub could not find that. Check the repo name and what the token can access.' };
    throw Object.assign(new Error(m[r.status] || `GitHub returned an error (${r.status}).`), { status: r.status });
  }
  return r.status === 204 ? null : r.json();
}
async function readFile(name) {
  const f = await gh('GET', `/contents/${name}`);
  const c = f.content ? f : await gh('GET', `/git/blobs/${f.sha}`); // files over 1 MB
  return { sha: f.sha, data: JSON.parse(dec(c.content)) };
}
const orElse = (d) => (e) => { if (e.status === 404) return { data: d }; throw e; };

// ---- log: the newer edit of each day wins, so two devices can both save ---
function merge(into, from) {
  for (const part of ['days', 'checkpoints'])
    for (const [k, v] of Object.entries(from?.[part] || {}))
      if (v && typeof v === 'object' && (!into[part][k] || (v.at || '') >= (into[part][k].at || ''))) into[part][k] = v;
  return into;
}
const norm = (l) => merge({ version: 1, days: {}, checkpoints: {} }, l);
export const hasPending = () => Object.keys(S.pend.days).length + Object.keys(S.pend.checkpoints).length > 0;

let saveT, saving = false;
export const isSaving = () => saving;
export function queue(part, key, patch) {
  const v = { ...S.log[part][key], ...patch, at: new Date().toISOString() };
  S.log[part][key] = v; S.pend[part][key] = v;
  if (!local.set(K.pend, S.pend)) say('This browser is blocking storage. Keep the page open until it says Saved.');
  clearTimeout(saveT); saveT = setTimeout(save, 1200);
}
export async function save() {
  if (saving || !hasPending() || !S.conn) return;
  saving = true; clearTimeout(saveT); say('Saving', true);
  const sent = JSON.parse(JSON.stringify(S.pend));
  try {
    for (let i = 0; ; i++) {
      const f = await readFile('log.json').catch(orElse({}));
      const next = merge(norm(f.data), sent);
      try { await gh('PUT', '/contents/log.json', { message: 'Update training log', content: enc(JSON.stringify(next, null, 1)), sha: f.sha }); }
      catch (e) { if ((e.status === 409 || e.status === 422) && i < 4) { await new Promise((r) => setTimeout(r, 300 * (i + 1))); continue; } throw e; }
      S.log = merge(next, S.pend); break;
    }
    for (const part of ['days', 'checkpoints']) for (const k in sent[part]) if (S.pend[part][k]?.at === sent[part][k].at) delete S.pend[part][k];
    local.set(K.pend, S.pend); say('Saved');
  } catch (e) { say(`Not saved to GitHub yet. ${e.message} Your entry is kept on this device.`, true); }
  saving = false;
  if (hasPending() && navigator.onLine) saveT = setTimeout(save, 15000);
}
export async function importLog(d) {
  S.pend = merge(S.pend, d); S.log = merge(S.log, d); local.set(K.pend, S.pend); await save();
}

// ---- loading -------------------------------------------------------------
async function loadRuns() {
  history = null;
  const [{ data }, fit, book] = await Promise.all(['data/runs.json', 'data/fitness.json', 'data/paces.json'].map((f, i) => readFile(f).catch(orElse(i ? null : {}))));
  Object.assign(S, { fitness: fit.data, paces: book.data, base: data.base || {}, runs: data.runs || [], sessions: data.sessions || {}, days: data.days || {}, zones: data.zones || {}, byDate: {}, runById: {} });
  for (const r of S.runs) { (S.byDate[r.date] ||= []).push(r); S.runById[r.id] = r; }
}
async function loadSync() {
  try {
    const j = await gh('GET', '/actions/workflows/sync.yml/runs?per_page=1'), r = j.workflow_runs?.[0];
    S.sync = r ? { id: r.id, done: r.status === 'completed', ok: r.conclusion === 'success', at: r.updated_at, url: r.html_url } : null;
  } catch { S.sync = null; }
}
export async function load() {
  const repo = await gh('GET', '');
  S.branch = repo.default_branch; S.isPublic = !repo.private;
  const [p, l] = await Promise.all([readFile('plan.json'), readFile('log.json').catch(orElse({})), loadRuns(), loadSync()]);
  S.plan = p.data; S.log = merge(norm(l.data), S.pend);
}
// What the model said over time: the record kept at each sync, and what today's
// model would have said before the record began.
let history = null;
export function lookback() {
  history ||= Promise.all(['data/predictions.json', 'data/replay.json'].map((f) => readFile(f).catch(orElse({ days: [] })))).then(([a, b]) => ({ log: a.data, re: b.data }), (e) => { history = null; throw e; });
  return history;
}
export function detail(id) {
  if (!S.detail.has(id)) S.detail.set(id, readFile(`data/detail/${id}.json`).then((f) => f.data, (e) => { S.detail.delete(id); if (e.status === 404) return null; throw e; }));
  return S.detail.get(id);
}
export async function syncNow() {
  const before = S.sync?.id;
  await gh('POST', '/actions/workflows/sync.yml/dispatches', { ref: S.branch });
  for (let i = 0; i < 36; i++) {
    await new Promise((r) => setTimeout(r, 5000));
    await loadSync();
    if (S.sync?.id !== before && S.sync?.done) { if (!S.sync.ok) throw new Error('The sync failed. Open it on GitHub to see why.'); await loadRuns(); return true; }
  }
  return false;
}

// ---- numbers -------------------------------------------------------------
const num = (v) => (v === '' || v == null || isNaN(v) ? null : +v);
export const weekOf = (date) => { const i = Math.floor(daysBetween(S.plan.start, date) / 7); return S.plan.weeks[i] || null; };
export const planDay = (date) => weekOf(date)?.days[dow(date)] || null;
export const planType = (date) => { const d = planDay(date); return d ? S.days[date]?.type || (d.mi ? 'easy' : 'rest') : null; };
export const ownMiles = (date) => num(S.log.days[date]?.miles);
export const miles = (date) => ownMiles(date) ?? sum((S.byDate[date] || []).map((r) => r.mi));
export const recorded = (date) => ownMiles(date) != null || !!S.byDate[date];
export const span = (from, n) => Array.from({ length: n }, (_, i) => addDays(from, i));
export const week = (date) => span(monday(date), 7);
export const plannedMi = (dates) => sum(dates.map((d) => planDay(d)?.mi || 0));
export const actualMi = (dates) => sum(dates.map(miles));
export const past = (d) => d < today() || (d === today() && recorded(d));
export const runsIn = (dates) => dates.flatMap((d) => S.byDate[d] || []);

const HIT = ['on', 'fast', 'raced'];
export function sessionsIn(dates) {
  const due = dates.filter((d) => past(d) && (S.days[d]?.zone || (S.days[d]?.type === 'race' && !S.days[d].optional)));
  return { due: due.length, hit: due.filter((d) => HIT.includes(S.sessions[d]?.verdict)).length };
}
export function fullWeeks() { return S.plan.weeks.filter((w) => addDays(w.start, 6) < today() && span(w.start, 7).some(recorded)); }
export function easyShare(dates) {
  const z = runsIn(dates).map((r) => r.low).filter(Boolean), t = sum(z.map((x) => x[1]));
  return t ? sum(z.map((x) => x[0])) / t : null;
}
export function flags(monday0) {
  const out = [], w = weekOf(monday0), prev = w && w.n > 1 && S.plan.weeks[w.n - 2], t = today();
  if (prev && addDays(prev.start, 6) < t) {
    const d = span(prev.start, 7), a = actualMi(d), p = plannedMi(d);
    if (d.some(recorded) && a < 0.9 * p && !prev.race) out.push(`Week ${prev.n} came in at ${Math.round(a)} of ${p} miles. Your plan says to repeat a week missed by more than 10% before stepping up.`);
  }
  if (monday0 === monday(t)) {
    if ([0, 1, 2].every((i) => num(S.log.days[addDays(t, -i)]?.soreness) >= 4)) out.push('You logged soreness of 4 or 5 for three days. If pain is changing your stride, cut miles by at least half.');
    const easy = S.runs.filter((r) => r.easy && r.date <= t).slice(-3);
    if (easy.length === 3 && daysBetween(easy[0].date, t) < 8) {
      if (easy.every((r) => r.easy === 'fast')) out.push('Your last three easy runs were faster than the easy range. Slow down so the volume can work.');
      if (easy.every((r) => S.zones.Easy?.maxHr && r.hr >= S.zones.Easy.maxHr + 5)) out.push('Easy heart rate has been 5 or more bpm high for three runs. Your plan says to drop the second session until it settles.');
    }
  }
  return out;
}
