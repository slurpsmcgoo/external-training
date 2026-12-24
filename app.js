// Training log: year, month, week and day views of a plan and the runs in it.
import { $, DAYS, METERS, MI, addDays, addMonths, daysBetween, dow, fmt, h, hms, mean, mmss, monday, n1, now, odds, chance, raceTime, say, sum, timeAt, today } from './lib.js';
import { S, actualMi, detail, disconnect, checkInFor, easyShare, fullWeeks, hasPending, importLog, isSaving, keepConnection, load, lookback, miles, past, planDay, planType, plannedMi, queue, recorded, runsIn, save, sessionsIn, span, syncNow, week, weekOf } from './store.js';
import { curveChart, lineChart, seasonChart, trajectoryChart } from './charts.js';

const VERDICT = {
  on: ['✓', 'On target', 'good'], fast: ['▲', 'Faster than target', 'good'], slow: ['▼', 'Slower than target', 'warn'],
  partial: ['◐', 'Some of it done', 'warn'], none: ['–', 'Workout not found in the run', 'mute'], raced: ['★', 'Raced', 'good'],
};
const TYPE = { easy: 'Easy', quality: 'Workout', long: 'Long run', race: 'Race', rest: 'Rest' };
const raceName = (m) => ({ 5000: '5K', 10000: '10K', 16093.44: '10 miles', 21097.5: 'half marathon', 42195: 'marathon' })[m];
const range = (z) => `${mmss(z.lo)} to ${mmss(z.hi)}/mi`;

// ---- where we are: #week/2027-02-08 -------------------------------------
const view = { tab: 'week', date: null };
function bounds() {
  const first = S.runs[0]?.date;
  return [first && first < S.plan.start ? first : [S.plan.start, today()].sort()[0], S.plan.race.date];
}
const clamp = (d) => { const [a, b] = bounds(); return d < a ? a : d > b ? b : d; };
function readHash() {
  const [tab, date] = location.hash.slice(1).split('/');
  view.tab = VIEWS[tab] ? tab : 'week';
  view.date = clamp(/^\d{4}-\d\d-\d\d$/.test(date || '') && !isNaN(Date.parse(date)) ? date : view.date || today());
}
const link = (tab, date = view.date) => `#${tab}${['fitness', 'guide', 'settings'].includes(tab) ? '' : `/${clamp(date)}`}`;
const go = (tab, date) => { location.hash = link(tab, date); };

// ---- shared pieces -------------------------------------------------------
const tile = (label, value, sub) => h('div', { class: 'tile' }, h('div', { class: 'small soft' }, label), h('div', { class: 'big' }, value), sub && h('div', { class: 'small soft' }, sub));
const verdict = (v, extra) => v && h('span', { class: `verdict ${VERDICT[v][2]}` }, h('span', { 'aria-hidden': 'true' }, VERDICT[v][0]), ` ${VERDICT[v][1]}${extra ? `, ${extra}` : ''}`);
function pager(title, sub, prev, next, isNow, tab) {
  const [a, b] = bounds();
  const arrow = (t, date, ok, label) => (ok ? h('a', { class: 'btn', href: link(tab, date), 'aria-label': label, 'data-dir': t }, t) : h('span', { class: 'btn off', 'aria-hidden': 'true' }, t));
  return h('div', { class: 'pager' }, h('div', { class: 'grow' }, h('h1', {}, title), h('div', { class: 'soft small' }, sub)),
    !isNow && today() >= a && today() <= b && h('a', { class: 'btn', href: link(tab, today()) }, 'Today'),
    tab !== 'year' && [arrow('‹', prev, prev >= a || clamp(prev) !== view.date && tab !== 'day', `Previous ${tab}`), arrow('›', next, next <= b, `Next ${tab}`)]);
}
function sessionNote(date) {
  const s = S.sessions[date];
  if (!s) return null;
  if (s.verdict === 'raced') return verdict('raced', `${raceName(s.meters)} in ${hms(s.sec)} by GPS`);
  return verdict(s.verdict, [s.verdict !== 'none' && `${mmss(s.pace)}/mi`, s.moved && `run on ${fmt(s.date, { weekday: 'long' })}`].filter(Boolean).join(', '));
}
function easyNote(date) {
  if (S.days[date]?.zone || S.days[date]?.type === 'race') return null;
  const r = (S.byDate[date] || []).filter((x) => x.easy);
  if (r.some((x) => x.easy === 'fast')) return h('span', { class: 'verdict warn' }, h('span', { 'aria-hidden': 'true' }, '▲'), ' Faster than easy');
  if (r.some((x) => x.easy === 'hot')) return h('span', { class: 'verdict warn' }, h('span', { 'aria-hidden': 'true' }, '▲'), ' Heart rate above easy');
  return null;
}
const of = (a, p) => [n1(a), h('small', {}, p ? ` of ${n1(p)}` : '')];

// ---- year ----------------------------------------------------------------
function yearView() {
  const weeks = S.plan.weeks, all = weeks.flatMap((w) => span(w.start, 7)), done = all.filter(past), a = actualMi(done), p = plannedMi(done);
  const ses = sessionsIn(all), full = fullWeeks(), close = full.filter((w) => actualMi(span(w.start, 7)) >= 0.9 * plannedMi(span(w.start, 7))).length;
  const last4 = mean(full.slice(-4).map((w) => actualMi(span(w.start, 7)))), longest = S.runs.filter((r) => r.date >= S.plan.start).sort((x, y) => y.mi - x.mi)[0];
  const here = weekOf(view.date), begun = done.length > 0;
  const eff = weeks.map((w) => { const e = runsIn(span(w.start, 7)).map((r) => r.eff).filter(Boolean); return e.length ? [w.n, mean(e)] : null; }).filter(Boolean);
  return [
    pager(S.plan.title, `${weeks.length} weeks, ${fmt(S.plan.start)} to ${fmt(S.plan.race.date, { month: 'short', day: 'numeric', year: 'numeric' })}`, null, null, true, 'year'),
    h('div', { class: 'tiles' },
      begun ? tile('Miles so far', of(a, p), p ? `${Math.round((a / p) * 100)}% of the plan to date` : '') : tile('Planned miles', Math.round(plannedMi(all)).toLocaleString('en-US'), `Starts ${fmt(S.plan.start)}`),
      tile('Weekly average', last4 == null ? '–' : n1(last4), last4 == null ? 'After your first full week' : `Miles, last ${Math.min(4, full.length)} full weeks`),
      tile('Weeks on plan', full.length ? of(close, full.length) : '–', 'At least 90% of the miles'),
      tile('Key sessions', ses.due ? of(ses.hit, ses.due) : '–', 'On target or faster'),
      S.fitness && h('a', { class: 'tilelink', href: '#fitness' }, tile('Marathon shape', hms(S.fitness.races.marathon.sec), 'Estimated today')),
      tile('Longest run', longest ? n1(longest.mi) : '–', longest ? fmt(longest.date) : '')),
    h('section', { class: 'card' }, h('h2', {}, 'Miles by week'),
      seasonChart(weeks.map((w, i) => ({ plan: plannedMi(span(w.start, 7)), run: actualMi(span(w.start, 7)), race: w.race, label: `Week ${w.n}, ${fmt(w.start)}`, month: (i === 0 || w.start.slice(5, 7) !== weeks[i - 1].start.slice(5, 7)) && fmt(w.start, { month: 'short' }) })), here ? here.n - 1 : -1, (i) => go('week', weeks[i].start))),
    eff.length > 2 && h('section', { class: 'card' }, h('h2', {}, 'Easy-run efficiency'), h('p', { class: 'small soft' }, 'Meters covered per heartbeat on easy runs, by week. A rising line usually means better aerobic fitness, though heat and hills pull it down.'),
      lineChart({ xs: eff.map((e) => e[0]), xFmt: (v, long) => (long ? `Week ${v}` : `Wk ${v}`), xTicks: eff.map((e) => e[0]).filter((v, i, x) => i % Math.ceil(x.length / 8) === 0), dots: eff.length < 30, label: 'Meters per heartbeat on easy runs by week', panels: [{ name: 'Meters per beat', ys: eff.map((e) => e[1]), fmt: (v) => v.toFixed(2), minSpan: 0.12, h: 120 }] })),
    h('section', { class: 'card' }, h('h2', {}, 'Races and checkpoints'), h('ul', { class: 'dates' }, all.filter((d) => S.days[d]?.type === 'race').map((d) => h('li', {}, h('a', { href: link('day', d) }, h('span', { class: 'when' }, fmt(d)), h('span', { class: 'grow' }, planDay(d).what, goalFor(d) && h('div', { class: 'small soft' }, goalText(goalFor(d))), S.days[d].optional ? null : sessionNote(d) && h('div', {}, sessionNote(d))), h('span', { class: 'soft small' }, d > today() ? `${daysBetween(today(), d)} days` : '')))))),
    h('details', { class: 'card' }, h('summary', {}, h('h2', {}, 'All weeks')), h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Week'), h('th', { class: 'n' }, 'Plan'), h('th', { class: 'n' }, 'Run'), h('th', {}, 'Key sessions'))),
      h('tbody', {}, weeks.map((w) => { const d = span(w.start, 7); return h('tr', {}, h('td', {}, h('a', { href: link('week', w.start) }, `${w.n}. ${fmt(w.start)}`), h('div', { class: 'small soft' }, w.phase)), h('td', { class: 'n' }, n1(plannedMi(d))), h('td', { class: 'n' }, d.some(recorded) ? n1(actualMi(d)) : ''), h('td', { class: 'small' }, w.main, w.second && h('br'), w.second)); }))))];
}

// ---- month ---------------------------------------------------------------
function monthView() {
  const first = view.date.slice(0, 7) + '-01', next = addMonths(first, 1), dates = span(first, daysBetween(first, next)), from = monday(first);
  const rows = Array.from({ length: Math.ceil((dow(first) + dates.length) / 7) }, (_, i) => week(addDays(from, i * 7))), done = dates.filter(past), ses = sessionsIn(dates), share = easyShare(dates);
  const cell = (d) => {
    const p = planDay(d), t = planType(d), a = recorded(d) ? miles(d) : null, inMonth = d.startsWith(first.slice(0, 7)), v = S.sessions[d]?.verdict;
    const label = `${fmt(d, { weekday: 'long', month: 'long', day: 'numeric' })}. ${p ? `${p.what}, ${p.mi} miles planned` : 'Not in the plan'}${a != null ? `, ${n1(a)} run` : ''}${v ? `. ${VERDICT[v][1]}` : ''}`;
    const inside = [h('span', { class: 'dn' }, String(+d.slice(8))), v && h('span', { class: `mark ${VERDICT[v][2]}` }, VERDICT[v][0]),
      h('span', { class: 'mi' }, a != null ? n1(a) : p?.mi ? n1(p.mi) : ''), p && t !== 'easy' && t !== 'rest' && h('span', { class: 'cwhat' }, p.what)];
    const cls = `cell t-${t || 'out'}${inMonth ? '' : ' dim'}${d === today() ? ' today' : ''}${a != null ? ' ran' : ''}`, [lo, hi] = bounds();
    return d >= lo && d <= hi ? h('a', { class: cls, href: link('day', d), 'aria-label': label }, inside) : h('span', { class: cls }, inside);
  };
  return [
    pager(fmt(first, { month: 'long', year: 'numeric' }), [...new Set(dates.map((d) => weekOf(d)?.phase).filter(Boolean))].join(', then ') || 'Before the plan starts', addDays(first, -1), next, today().startsWith(first.slice(0, 7)), 'month'),
    h('div', { class: 'tiles' },
      done.some(recorded) ? tile('Miles', of(actualMi(done), plannedMi(done)), plannedMi(dates) ? `${n1(plannedMi(dates))} planned for the month` : '') : tile('Planned miles', n1(plannedMi(dates))),
      tile('Key sessions', ses.due ? of(ses.hit, ses.due) : '–', 'On target or faster'),
      tile('Easy time', share == null ? '–' : `${Math.round(share * 100)}%`, `At or under ${S.zones.Easy?.maxHr || 150} bpm`),
      tile('Days run', String(dates.filter((d) => miles(d) > 0).length))),
    h('div', { class: 'cal card' }, DAYS.map((d) => h('div', { class: 'colhead' }, d)), h('div', { class: 'colhead' }, 'Week'),
      rows.map((r) => [r.map(cell), h('a', { class: 'cell wk', href: link('week', r[0]), 'aria-label': `Week of ${fmt(r[0])}: ${n1(actualMi(r))} of ${n1(plannedMi(r))} miles` }, h('span', { class: 'mi' }, r.some(recorded) ? n1(actualMi(r)) : n1(plannedMi(r))), h('span', { class: 'cwhat soft' }, r.some(recorded) ? `of ${n1(plannedMi(r))}` : 'plan'))])),
    h('div', { class: 'key small' }, ['easy', 'quality', 'long', 'race'].map((t) => h('span', {}, h('i', { class: `k-${t}` }), TYPE[t])), h('span', { class: 'soft' }, 'Filled days have been run.'))];
}

// ---- week ----------------------------------------------------------------
const CALL = { on: ['✓', 'Carry on', 'good'], hold: ['◐', 'Hold', 'warn'], back: ['▼', 'Back off', 'warn'] };
function checkCard(d0) {
  if (d0 > today()) return null;
  const c = checkInFor(d0), [mark, word, tone] = CALL[c.call], old = addDays(d0, 6) < today(), ses = sessionsIn(week(c.last.from)), share = easyShare(week(c.last.from)), left = c.key.filter((k) => !k.done && k.date >= today());
  if (old && c.wait) return null;
  return h('section', { class: 'card' }, h('div', { class: 'checkhead' }, h('h2', {}, 'Monday check-in'), !c.wait && h('span', { class: `verdict ${tone}` }, h('span', { 'aria-hidden': 'true' }, mark), ` ${word}`)),
    c.todo && h('p', { class: 'note' }, c.todo), c.notes.map((n) => h('p', {}, n)),
    h('p', { class: c.todo || c.notes.length ? 'small' : null }, h('b', {}, 'Last week: '), [c.last.due ? `${n1(c.last.ran)} of ${n1(c.last.due)} miles` : `${n1(c.last.ran)} miles`, ses.due && `${ses.hit} of ${ses.due} key sessions on target`, share != null && `${Math.round(share * 100)}% easy`].filter(Boolean).join(', '), '.'),
    c.wait ? h('p', {}, `The plan starts in ${c.wait} ${c.wait === 1 ? 'day' : 'days'} with a ${n1(c.next.target)}-mile week.`)
      : !old && left.length > 0 && h('p', { class: c.todo || c.notes.length ? 'small' : null }, h('b', {}, 'Still to come: '), left.map((k) => `${fmt(k.date, { weekday: 'long' })}, ${k.what}${k.what.startsWith('Long run') ? ` (${n1(k.mi)} miles)` : ''}`).join('; '), '.'));
}
function weekView() {
  const d0 = monday(view.date), dates = week(d0), w = weekOf(d0), done = dates.some(recorded), a = actualMi(dates), p = plannedMi(dates), ses = sessionsIn(dates), share = easyShare(dates), runs = runsIn(dates);
  const top = Math.max(1, ...dates.map((d) => Math.max(miles(d), planDay(d)?.mi || 0)));
  return [
    pager(w ? `Week ${w.n}` : `Week of ${fmt(d0)}`, `${fmt(d0)} to ${fmt(addDays(d0, 6))}, ${w ? w.phase.toLowerCase() : 'before the plan starts'}`, addDays(d0, -1), addDays(d0, 7), d0 === monday(today()), 'week'),
    checkCard(d0), w?.note && h('p', {}, w.note),
    h('div', { class: 'tiles' },
      done || !p ? tile('Miles', of(a, p), p && a < p ? `${n1(p - a)} to go` : '') : tile('Planned miles', n1(p)),
      tile('Time', runs.length ? hms(sum(runs.map((r) => r.sec))).replace(/:\d\d$/, '') : '–', runs.length ? 'Hours and minutes' : ''),
      tile('Key sessions', ses.due ? of(ses.hit, ses.due) : '–', 'On target or faster'),
      tile('Easy time', share == null ? '–' : `${Math.round(share * 100)}%`, `At or under ${S.zones.Easy?.maxHr || 150} bpm`)),
    h('div', { class: 'card list' }, dates.map((d) => {
      const x = planDay(d), t = planType(d), m = miles(d), ran = recorded(d), z = S.days[d], [lo, hi] = bounds();
      const row = [h('span', { class: 'd' }, DAYS[dow(d)], h('span', {}, fmt(d))),
        h('span', { class: 'what' }, h('span', { class: 'name' }, x?.what || (ran ? 'Run' : 'No plan')), z?.zone && h('span', { class: 'soft small' }, ` ${range(z)}`), h('span', { class: 'notes small' }, sessionNote(d), easyNote(d)),
          h('span', { class: `meter t-${t || 'easy'}`, 'aria-hidden': 'true', vars: { '--pw': `${((x?.mi || 0) / top) * 100}%`, '--rw': `${(m / top) * 100}%` } }, h('i'), ran && h('b'))),
        h('span', { class: 'm' }, ran ? [h('b', {}, n1(m)), x && h('span', { class: 'soft small' }, ` of ${n1(x.mi)}`)] : x ? h('span', { class: 'soft' }, `${n1(x.mi)} mi`) : '')];
      return d >= lo && d <= hi ? h('a', { class: `row-day${d === today() ? ' today' : ''}`, href: link('day', d) }, row) : h('div', { class: 'row-day' }, row);
    })),
    w && h('p', { class: 'soft small' }, 'Daily miles are a suggested split. A session still counts if you move it to another day of the week.'), syncLine()];
}

// ---- day -----------------------------------------------------------------
function field(date, key, label, o) {
  const v = S.log.days[date]?.[key] ?? '';
  const set = (e) => {
    let x = e.target.value;
    if (x !== '' && !o.text) { if (!e.target.checkValidity()) return e.target.reportValidity(); x = +x; }
    queue('days', date, { [key]: x === '' ? null : x });
    if (key === 'miles') $('.tiles')?.replaceWith(dayTiles(date));
  };
  if (o.choices) return h('label', {}, label, h('select', { onchange: set }, h('option', { value: '' }, 'Not set'), o.choices.map(([a, b]) => h('option', { value: a, selected: String(v) === String(a) }, b))));
  if (o.text) return h('label', { class: 'wide' }, label, h('textarea', { onchange: set, maxlength: 1000, value: v }));
  return h('label', {}, label, h('input', { type: 'number', inputmode: 'decimal', step: 'any', min: 0, max: o.max, placeholder: o.hint, value: v, onchange: set }));
}
function dayTiles(date) {
  const p = planDay(date), rs = S.byDate[date] || [], mi = sum(rs.map((r) => r.mi)), sec = sum(rs.map((r) => r.sec)), hr = rs.filter((r) => r.hr);
  return h('div', { class: 'tiles' },
    recorded(date) ? tile('Miles', of(miles(date), p?.mi)) : tile('Planned miles', p ? n1(p.mi) : '–'),
    rs.length > 0 && [tile('Time', hms(sec)), tile('Pace', mi ? mmss(sec / mi) : '–', 'Per mile'), hr.length > 0 && tile('Heart rate', String(Math.round(sum(hr.map((r) => r.hr * r.sec)) / sum(hr.map((r) => r.sec)))), 'Average bpm')]);
}
function planCard(date) {
  const p = planDay(date), z = S.days[date], s = S.sessions[date];
  if (!p) return null;
  const easy = S.zones.Easy, reps = s?.reps?.length && s.verdict !== 'none' ? s.reps : null;
  const check = S.plan.checkpoints.find((c) => c.week === weekOf(date).n && z?.type === 'race');
  return h('section', { class: `card plan t-${planType(date)}` }, h('div', { class: 'small soft' }, TYPE[planType(date)]), h('h2', {}, p.what),
    z?.zone ? h('p', {}, `Target ${range(z)}. `, S.zones[z.zone]?.derived && h('span', { class: 'soft small' }, 'Scaled from your 5K effort, since the plan does not list this pace.'))
      : z?.type !== 'race' && z?.type !== 'rest' && easy && !z?.hills ? h('p', {}, `Easy pace ${range(z?.lo ? z : easy)}${easy.maxHr ? `, under about ${easy.maxHr} bpm` : ''}.`) : null,
    goalFor(date) && h('p', {}, h('b', {}, 'Goals: '), goalText(goalFor(date))), check?.goal && h('p', {}, check.goal), h('div', {}, sessionNote(date), easyNote(date)),
    reps && h('table', { class: 'reps' }, h('thead', {}, h('tr', {}, h('th', {}, reps.length > 1 ? 'Rep' : 'Block'), h('th', { class: 'n' }, 'Distance'), h('th', { class: 'n' }, 'Time'), h('th', { class: 'n' }, 'Pace'), h('th', { class: 'n' }, 'Heart rate'))),
      h('tbody', {}, reps.map((r, i) => h('tr', {}, h('td', {}, String(i + 1)), h('td', { class: 'n' }, z.by === 'dist' && z.size < 1600 || z.size === 2000 ? `${r.m} m` : `${(r.m / MI).toFixed(2)} mi`), h('td', { class: 'n' }, hms(r.sec)), h('td', { class: 'n' }, mmss(r.pace)), h('td', { class: 'n' }, r.hr || '–'))))),
    reps && h('p', { class: 'soft small' }, 'These are the fastest stretches of the planned length in the recording, so they can differ a little from your watch laps.'));
}
// Pace from raw samples is noisy, so average it over about a minute.
function smoothPace(s) {
  let a = 0, b = 0;
  return s.t.map((t) => { while (s.t[a] < t - 30) a++; while (b < s.t.length - 1 && s.t[b] < t + 30) b++; const dm = s.d[b] - s.d[a]; const p = dm > 20 ? (s.t[b] - s.t[a]) / (dm / MI) : null; return p && p < 900 ? p : null; });
}
function splits(s) {
  const out = []; let i0 = 0, t0 = 0, d0 = 0;
  for (let i = 1; i < s.d.length; i++) {
    const end = d0 + MI, last = i === s.d.length - 1;
    if (s.d[i] < end && !last) continue;
    const d = Math.min(s.d[i], end), f = (d - s.d[i - 1]) / (s.d[i] - s.d[i - 1] || 1), t = s.t[i - 1] + f * (s.t[i] - s.t[i - 1]);
    if (d - d0 > 80) out.push({ mi: (d - d0) / MI, pace: (t - t0) / ((d - d0) / MI), hr: mean(s.hr.slice(i0, i).filter(Boolean)), ft: s.alt[i] != null && s.alt[i0] != null ? s.alt[i] - s.alt[i0] : null });
    i0 = i; t0 = t; d0 = d;
  }
  return out;
}
function runCard(r, date) {
  const box = h('div', {}, h('p', { class: 'soft small' }, 'Loading the recording')), ses = Object.values(S.sessions).find((s) => s.runId === r.id && s.reps?.length && s.verdict !== 'none');
  detail(r.id).then((s) => {
    if (!s?.t) return box.replaceChildren(h('p', { class: 'soft small' }, 'No recording for this run yet.'));
    const step = Math.ceil(s.t.length / 500), pick = (a) => a.filter((_, i) => i % step === 0), pace = pick(smoothPace(s)), hr = pick(s.hr), at = (t) => { const i = s.t.findIndex((x) => x >= t); return s.d[i < 0 ? s.d.length - 1 : i] / MI; };
    const seen = pace.filter(Boolean).sort((a, b) => a - b), slow = seen[Math.floor(seen.length * 0.98)], fast = seen[0], gap = slow - fast > 120 ? 60 : 30, t = [];
    for (let v = Math.ceil((fast - 60) / gap) * gap; v < slow + 60; v += gap) t.push(v);
    const panels = [{ name: 'Pace per mile', ys: pace.map((v) => v && Math.min(v, slow)), fmt: mmss, flip: true, h: 130, minSpan: 90, ticks: t, band: ses ? [ses.lo, ses.hi] : null }];
    if (hr.some(Boolean)) panels.push({ name: 'Heart rate', ys: hr, fmt: (v) => String(Math.round(v)), minSpan: 30, h: 90, cls: 'hr' });
    box.replaceChildren(lineChart({ xs: pick(s.d).map((d) => d / MI), xFmt: (v, long) => `${long ? v.toFixed(2) : n1(v)} mi`, panels, spans: ses ? ses.reps.map((x) => [at(x.at), at(x.at + x.sec)]) : [], label: 'Pace and heart rate over the run. The mile splits below have the same data as a table.' }),
      ses ? h('p', { class: 'soft small' }, 'Shaded columns are the work. The shaded row is the target pace.') : '',
      h('details', {}, h('summary', {}, 'Mile splits'), h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Mile'), h('th', { class: 'n' }, 'Pace'), h('th', { class: 'n' }, 'Heart rate'), h('th', { class: 'n' }, 'Climb'))),
        h('tbody', {}, splits(s).map((x, i) => h('tr', {}, h('td', {}, x.mi > 0.99 ? String(i + 1) : `${i + 1} (${x.mi.toFixed(2)})`), h('td', { class: 'n' }, mmss(x.pace)), h('td', { class: 'n' }, x.hr ? String(Math.round(x.hr)) : '–'), h('td', { class: 'n' }, x.ft == null ? '–' : `${x.ft > 0 ? '+' : ''}${x.ft} ft`)))))));
  }).catch((e) => box.replaceChildren(h('p', { class: 'note' }, `The recording could not be loaded. ${e.message}`)));
  const facts = [r.drift != null && `Heart rate drift ${r.drift}%${r.drift <= 5 ? ', steady' : ', fading'}`, r.ft && `${r.ft} ft of climbing`, r.cad && `${r.cad} steps a minute`, r.maxHr && `max heart rate ${r.maxHr}`].filter(Boolean);
  return h('section', { class: 'card' }, h('div', { class: 'runhead' }, h('h2', {}, r.name), h('a', { class: 'small', href: `https://connect.garmin.com/modern/activity/${encodeURIComponent(r.id)}`, target: '_blank', rel: 'noopener noreferrer' }, 'Open in Garmin')),
    h('p', { class: 'small' }, `${r.mi} mi in ${hms(r.sec)}${r.time ? `, started ${r.time}` : ''}`), facts.length > 0 && h('p', { class: 'small soft' }, facts.join(', ')), box);
}
function dayView() {
  const d = view.date, w = weekOf(d), rs = S.byDate[d] || [];
  return [
    pager(fmt(d, { weekday: 'short', month: 'long', day: 'numeric' }), w ? h('a', { href: link('week', d) }, `Week ${w.n}, ${w.phase.toLowerCase()}`) : 'Before the plan starts', addDays(d, -1), addDays(d, 1), d === today(), 'day'),
    dayTiles(d), planCard(d), rs.map((r) => runCard(r, d)),
    d <= today() && h('section', { class: 'card' }, h('h2', {}, 'Your log'), h('div', { class: 'fields' },
      field(d, 'miles', 'Miles, if not on Garmin', { max: 200, hint: rs.length ? 'From Garmin' : '' }), field(d, 'sleep', 'Sleep (hours)', { max: 24 }),
      field(d, 'soreness', 'Soreness', { choices: [[0, '0 None'], [1, '1'], [2, '2'], [3, '3 Moderate'], [4, '4'], [5, '5 Severe']] }),
      field(d, 'effort', 'Effort', { choices: Array.from({ length: 10 }, (_, k) => [k + 1, k === 0 ? '1 Very easy' : k === 9 ? '10 All out' : String(k + 1)]) })), field(d, 'notes', 'Notes', { text: true }))];
}

// ---- fitness -------------------------------------------------------------
const K = { '5K': '5K', '10K': '10K', '10 mi': '10 miles', half: 'Half marathon', marathon: 'Marathon' };
const pct = (x) => `${(x * 100).toFixed(1)}%`;
const longDate = (d) => fmt(d, { month: 'short', day: 'numeric', year: 'numeric' });
const miss = (r) => `${r.model > r.sec ? '+' : ''}${pct(r.model / r.sec - 1)}`;

// The spread of likely finish times, for any distance.
// A, B and C goals for a milestone race, from the model.
const goalFor = (date) => S.fitness?.goals?.find((g) => g.date === date);
const goalText = (g) => ['a', 'b', 'c'].map((x) => `${x.toUpperCase()} ${hms(g[x])}`).join(', ');
const reached = (g) => (g.got == null ? '' : ['a', 'b', 'c'].find((x) => g.got <= g[x])?.toUpperCase() || 'Short of C');
function goalsCard(f) {
  return h('section', { class: 'card' }, h('h2', {}, 'Goals'), h('table', { class: 'tight' }, h('thead', {}, h('tr', {}, h('th', {}, 'Race'), ['A', 'B', 'C'].map((x) => h('th', { class: 'n' }, x)))), h('tbody', {}, f.goals.map((g) => h('tr', {}, h('td', {}, g.name, h('div', { class: 'small soft' }, fmt(g.date)), g.got != null && h('div', { class: 'small' }, `Ran ${hms(g.got)}: ${reached(g)}`)), ['a', 'b', 'c'].map((x) => h('td', { class: 'n' }, hms(g[x])))))
    , h('tr', {}, h('td', {}, 'Lifetime goal'), h('td', { class: 'n', colspan: 3 }, h('b', {}, hms(f.life)))))),
    h('p', { class: 'small soft' }, `The model gives you a 10% chance of beating A, 25% for B and 50% for C, allowing for missed miles and interruptions. ${f.fixed ? 'They are fixed until your next milestone race, then set again from your fitness at that point.' : `They move with your fitness until the plan starts on ${fmt(S.plan.start)}. After that they stay fixed, and are set again after each milestone race.`}`));
}
function oddsCard(f, end, goal) {
  const box = h('div'), pick = h('select', { onchange: () => draw() }, Object.keys(K).reverse().map((k) => h('option', { value: k }, K[k])));
  const draw = () => {
    const k = pick.value, m = METERS[k], now = f.races[k], big = k === 'marathon', curves = [{ name: 'If you raced today', key: 'k-run', ...now }, big && { name: `At ${goal.name}`, cls: 'later', key: 'k-later', ...end }].filter(Boolean);
    box.replaceChildren(curveChart({ curves, meters: m, marks: big ? [{ sec: goal.marathon, label: `Lifetime goal ${hms(goal.marathon)}` }] : [] }),
      big ? h('p', {}, 'Chance of ', h('b', {}, `${hms(goal.marathon)} or faster`), ': ', h('b', {}, odds(chance(now, m, goal.marathon))), ' if you raced today, ', h('b', {}, odds(chance(end, m, goal.marathon))), ` at ${goal.name}.`) : '');
  };
  draw();
  return h('section', { class: 'card' }, h('h2', {}, 'Likely finish times'), h('label', {}, 'Race', pick), box,
    h('p', { class: 'small soft' }, `The curve comes from the model: how unsure it is of your fitness, plus how much races vary from day to day, checked against your past races.${f.test.in80 != null ? ` ${f.test.in80} of ${f.test.races.length} landed inside its 80% range, and ${f.test.in50} inside its 50% range.` : ''} The curve for ${goal.name} comes from ${f.whatIf?.length ? 'hundreds of simulated seasons' : 'the season ahead'}.`));
}

// Where the uncertainty about race day comes from, as shares of the variance.
const PARTS = { race: 'How the race itself goes', drift: 'Changes your training does not explain', response: 'What the training is worth to you', now: 'How fit you are today', done: 'How much of the plan you run', gaps: 'Interruptions such as injury' };
// Which assumptions about the season the projection makes. Kept until the page reloads.
const on = { done: true, gaps: true };
const aheadOf = (f) => (on.done && on.gaps ? f.ahead : f.cases?.[on.done ? 'done' : on.gaps ? 'gaps' : 'none'] || f.ahead);
function assumeBox(f) {
  if (!f.cases) return null;
  const box = (k, text, sub) => h('label', { class: 'toggle' }, h('input', { type: 'checkbox', id: `assume-${k}`, checked: on[k], onchange: (e) => { on[k] = e.target.checked; draw(); $(`#assume-${k}`)?.focus(); } }), h('span', {}, text, h('span', { class: 'small soft' }, sub)));
  return h('fieldset', {}, h('legend', { class: 'small soft' }, 'Allow for'),
    box('done', 'Missed miles', f.done.weeks ? `About ${Math.round(f.done.p * 100)}% of the plan gets run, going by your ${f.done.weeks} full weeks so far` : `About ${Math.round(f.done.p * 100)}% of the plan gets run, a guess until there are weeks to learn from`),
    box('gaps', 'Interruptions like past ones', `About ${Math.round(f.gaps.perYear)} a year, when mileage falls by half or more for a week or longer`));
}
function partsCard(f, goal) {
  const parts = Object.entries(f.parts).filter(([k]) => on[k] !== false), all = sum(parts.map((x) => x[1]));
  return h('section', { class: 'card' }, h('h2', {}, `What makes ${goal.name} uncertain`), h('table', {}, h('tbody', {}, parts.sort((a, b) => b[1] - a[1]).map(([k, v]) => h('tr', {}, h('td', {}, PARTS[k], h('span', { class: 'meter t-easy' }, h('b', { vars: { '--rw': `${(100 * v) / all}%` } }))), h('td', { class: 'n' }, `${Math.round((100 * v) / all)}%`))))));
}

// The same season at other mileages. It never changes the plan.
function whatIfCard(f, goal) {
  const cls = ['', 'later', 'q', 'r'], key = ['k-run', 'k-later', 'k-quality', 'k-race'], rows = f.whatIf, name = (w) => (w.planned ? `Your plan (${w.average})` : `${w.average} miles`), m = METERS.marathon;
  return h('section', { class: 'card' }, h('h2', {}, 'What if you ran more?'), h('p', { class: 'small soft' }, 'Your plan scaled up or down to average this many miles a week, always allowing for missed miles and interruptions. The plan itself does not change.'),
    curveChart({ curves: rows.map((w, i) => ({ name: name(w), cls: cls[i], key: key[i], mix: w.mix })), meters: m, marks: [{ sec: goal.marathon, label: `Lifetime goal ${hms(goal.marathon)}` }] }),
    h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Weekly average'), h('th', { class: 'n' }, goal.name), h('th', { class: 'n' }, '80% range'), h('th', { class: 'n' }, `Chance of ${hms(goal.marathon)}`))), h('tbody', {}, rows.map((w) => h('tr', {}, h('td', {}, name(w)), h('td', { class: 'n' }, h('b', {}, hms(w.sec))), h('td', { class: 'n' }, `${hms(w.lo)} to ${hms(w.hi)}`), h('td', { class: 'n' }, odds(w.chance)))))),
    h('p', { class: 'small soft' }, 'Read the higher rows as the model’s assumptions, not evidence: your history has nothing close to them. It also assumes higher mileage brings no more injuries, which is probably too kind.'));
}

// A theoretical plan built for the lifetime goal, beside the real one.
let idealWeek = 39;
function idealCard(f) {
  const d = f.ideal; if (!d) return null;
  const { mine, best } = d, total = (w) => sum(w.map((x) => x[0])), box = h('div', {}), life = hms(f.life);
  const row = (name, of, sub) => h('tr', {}, h('td', {}, name, sub && h('div', { class: 'small soft' }, sub)), h('td', { class: 'n' }, of(mine)), h('td', { class: 'n' }, h('b', {}, of(best))));
  const draw = () => {
    const w = d.weeks[idealWeek], start = S.plan.weeks[idealWeek].start;
    box.replaceChildren(seasonChart(d.weeks.map((x, i) => ({ plan: total(x), run: sum(S.plan.weeks[i].days.map((y) => y.mi)), race: S.plan.weeks[i].race, label: `Week ${i + 1}`, month: (i === 0 || S.plan.weeks[i].start.slice(5, 7) !== S.plan.weeks[i - 1].start.slice(5, 7)) && fmt(S.plan.weeks[i].start, { month: 'short' }) })), idealWeek, (i) => { idealWeek = i; draw(); }, ['Your plan', 'Theoretical plan']),
      h('h3', {}, `Week ${idealWeek + 1}: ${n1(total(w))} miles`), h('p', { class: 'small soft' }, 'Pick another week in the chart. The longer easy days would be split into two runs.'),
      h('table', { class: 'tight' }, h('tbody', {}, w.map(([mi, what], i) => h('tr', {}, h('td', {}, DAYS[i], h('div', { class: 'small soft' }, fmt(addDays(start, i)))), h('td', {}, what), h('td', { class: 'n' }, n1(mi)))))));
  };
  draw();
  return h('section', { class: 'card' }, h('h2', {}, `What would ${life} take?`),
    h('p', {}, 'A theoretical plan with as much training as looks reasonable, if your body could handle all of it. It would give you a ', h('b', {}, `${odds(best.full.chance)} chance`), ` of ${life} at CIM. Your own plan would give ${odds(mine.full.chance)}, also with every mile run.`),
    h('table', { class: 'tight wrap' }, h('thead', {}, h('tr', {}, h('th', {}, ''), h('th', { class: 'n' }, 'Your plan'), h('th', { class: 'n' }, 'Theoretical'))), h('tbody', {},
      row('Average week', (x) => `${x.average} mi`), row('Biggest week', (x) => `${x.peak} mi`), row('Time running', (x) => `${x.hours} h`, 'Average week'), row('Marathon pace or faster', (x) => `${x.hard} min`, 'Average week'),
      row('CIM, all of it run', (x) => hms(x.full.sec)), row(`Chance of ${life}`, (x) => odds(x.full.chance), 'All of it run'), row('Other versions of the model', (x) => (odds(x.full.from) === odds(x.full.to) ? odds(x.full.to) : `${odds(x.full.from)} to ${odds(x.full.to)}`), 'Fit your past races about as well'), row('With usual misses', (x) => odds(x.usual.chance), 'Missed miles and interruptions'))),
    box,
    h('details', {}, h('summary', {}, 'All 48 weeks'), h('table', { class: 'tight' }, h('thead', {}, h('tr', {}, h('th', {}, 'Week'), h('th', { class: 'n' }, 'Your plan'), h('th', { class: 'n' }, 'Theoretical'))), h('tbody', {}, d.weeks.map((x, i) => h('tr', {}, h('td', {}, `${i + 1}`, h('span', { class: 'small soft' }, `  ${fmt(S.plan.weeks[i].start)}`)), h('td', { class: 'n' }, n1(sum(S.plan.weeks[i].days.map((y) => y.mi)))), h('td', { class: 'n' }, n1(total(x)))))))),
    h('p', { class: 'small soft' }, 'This is not a recommendation. It is well beyond anything in your history, so the gain from the extra work is mostly assumed. The odds come from miles alone: workouts didn’t improve forecasts of your past races, so they get no separate credit. The limits come from men who ran 2:22 or faster to qualify for the 2004 US Olympic Trials: about 90 miles a week, peaking near 120.'));
}

// What the model said on a past date, and how the next race turned out.
function lookbackCard(f) {
  const box = h('div', {}, h('p', { class: 'soft' }, 'Loading')), races = f.test.races, input = h('input', { type: 'date', max: today(), value: races.length ? addDays(races.at(-1).date, -1) : today(), onchange: () => show() });
  const show = async () => {
    let past; try { past = await lookback(); } catch (e) { box.replaceChildren(h('p', {}, e.message)); return; }
    const d = input.value, on = (x) => x.days.filter((e) => e.date <= d).at(-1), saved = on(past.log), e = saved || on(past.re);
    if (!d || !e) { box.replaceChildren(h('p', {}, past.re.days.length ? `The model needs 80 runs first. Pick a date from ${longDate(past.re.days[0].date)}.` : 'Nothing was recorded by this date.')); return; }
    const id = e.model || past.re.model, made = past.log.models?.[id], of = (x) => (x === 'marathon' ? e.marathon : e.short), l = e.learned, m = METERS.marathon;
    const from = on(past.re), later = (from?.later || []).filter((r) => r.date >= d), q = (f, sd, z) => raceTime(f + z * sd, m), one = (s) => ({ sec: s });
    const path = (from?.path || []).map(([date, f, sd]) => ({ date, sec: q(f, sd, 0), lo: q(f, sd, 1.2816), hi: q(f, sd, -1.2816), q: [1.96, 0.6745, -0.6745, -1.96].map((z) => q(f, sd, z)) }));
    const hits = later.map((r) => ({ date: r.date, at: raceTime(r.k === 'marathon' ? r.got : r.got - from.learned.fade, m) }));
    const table = h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Race'), h('th', { class: 'n' }, 'You ran'), h('th', { class: 'n' }, 'Forecast'), h('th', { class: 'n' }, 'Miss'), h('th', { class: 'n' }, 'Chance'))), h('tbody', {}, later.map((r) => h('tr', {}, h('td', {}, K[r.k], h('div', { class: 'small soft' }, longDate(r.date))), h('td', { class: 'n' }, hms(r.sec)), h('td', { class: 'n' }, hms(r.sec * (1 + r.miss))), h('td', { class: 'n' }, `${r.miss > 0 ? '+' : ''}${pct(r.miss)}`), h('td', { class: 'n' }, odds(r.chance))))));
    box.replaceChildren(
      h('p', {}, saved ? h('b', {}, `Recorded ${longDate(e.date)}`) : h('b', {}, `Reconstructed for ${longDate(e.date)}`), saved ? '. This is what the model said then.' : ". The record hadn't started, so this is what today's model says using only the runs before that date."),
      h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'If you raced then'), h('th', { class: 'n' }, 'It said'), h('th', { class: 'n' }, '80% range'))), h('tbody', {}, Object.keys(K).map((x) => { const [mid, s] = of(x); return h('tr', {}, h('td', {}, K[x]), h('td', { class: 'n' }, h('b', {}, hms(raceTime(mid, METERS[x])))), h('td', { class: 'n' }, `${hms(raceTime(mid + 1.2816 * s, METERS[x]))} to ${hms(raceTime(mid - 1.2816 * s, METERS[x]))}`)); }))),
      ...(e.goal ? [h('p', {}, `It projected ${hms(raceTime(e.goal.f, m))} for ${longDate(e.goal.date)}.`)] : []),
      ...(path.length > 1 ? [h('h2', { class: 'gap' }, 'The year that followed'), h('p', { class: 'small soft' }, `What today's model forecasts from ${longDate(from.date)}, given the miles you went on to run but none of the results. Shorter races are shown as marathon equivalents.`),
        trajectoryChart({ target: [], actual: [], ahead: path, hits, from: path[0].date, to: path.at(-1).date }), later.length ? table : h('p', { class: 'soft' }, 'No races in that year.')] : [h('p', { class: 'soft' }, 'Not enough time has passed since then to compare.')]),
      h('details', {}, h('summary', {}, 'Model and parameters'), h('table', {}, h('tbody', {}, [
        ['Model version', id], made?.commit && ['Code', made.commit.slice(0, 7)], ['Used runs up to', longDate(e.asOf)], e.runs && ['Runs', `${e.runs}, ${e.weather} with weather`],
        ['Fitness (VDOT)', e.short[0].toFixed(1)], ['Marathon shortfall', `${l.fade.toFixed(2)} VDOT`], ['Heart rate offset', `${l.offset.toFixed(2)} VDOT`], ['Max heart rate', `${l.maxHr} bpm`], ['Spread against past races', `${l.spread.toFixed(2)} times`],
        ['Heart rate line', l.heartRate.join(', ')], l.perMile != null && ['Gain per extra weekly mile', `${l.perMile.toFixed(3)} VDOT`], l.season && ['Gain per extra weekly mile', `${l.season[1].gain.toFixed(3)} ± ${l.season[1].sd.toFixed(3)} VDOT`], l.season && ['Extra gain if held for a year', `${l.season[1].slow.toFixed(3)} ± ${l.season[1].slowSd.toFixed(3)} VDOT`], l.done && ['Share of the plan run', pct(l.done.p)], l.gaps && ['Interruptions a year', l.gaps.perYear.toFixed(1)], ['Weekly pace scale', e.pace?.toFixed(4)],
      ].filter((x) => x && x[1] != null).map(([a, b]) => h('tr', {}, h('td', {}, a), h('td', { class: 'n' }, b)))))));
  };
  show();
  return { card: h('section', { class: 'card', id: 'lookback' }, h('h2', {}, 'Look back'), h('label', {}, 'What did the model say on', input), box), go: (d) => { input.value = d; show(); $('#lookback').scrollIntoView({ block: 'start' }); } };
}
function fitnessView() {
  const f = S.fitness;
  if (!f?.races.marathon.sd || !f.parts || !f.ahead.length || !f.goals) return [h('h1', {}, 'Fitness'), h('p', { class: 'soft' }, 'The estimate appears after the next Garmin sync.')];
  const now = f.races.marathon, ahead = aheadOf(f), end = ahead.at(-1), goal = { name: f.target.at(-1).name, date: f.target.at(-1).date, marathon: f.life }, t = today(), i = f.target.findIndex((x) => x.date > t), a = f.target[i - 1], b = f.target[i], next = f.goals.find((g) => g.date >= t);
  const due = i > 0 && f.fixed ? a.marathon + (daysBetween(a.date, t) / daysBetween(a.date, b.date)) * (b.marathon - a.marathon) : null, gap = Math.round(now.sec - due);
  const scale = Object.values(S.paces?.weeks || {}).at(-1)?.scale || 1, names = Object.keys(S.base).filter((n) => S.zones[n]);
  const back = lookbackCard(f);
  return [h('h1', {}, 'Fitness'), h('p', { class: 'soft small' }, `From your runs up to ${fmt(f.asOf)}`),
    h('div', { class: 'tiles' }, tile('Marathon shape today', hms(now.sec), `80% range ${hms(now.lo)} to ${hms(now.hi)}`),
      next && tile(`Next: ${next.name}`, hms(next.c), `C goal, ${fmt(next.date)}. B ${hms(next.b)}, A ${hms(next.a)}`),
      tile(`Projected for ${goal.name}`, hms(end.sec), `80% range ${hms(end.lo)} to ${hms(end.hi)}`), tile('Lifetime goal', hms(goal.marathon), `${odds(chance(end, METERS.marathon, goal.marathon))} chance on this path`)),
    h('section', { class: 'card' }, h('h2', {}, `Path to ${goal.name}`), due && h('p', {}, Math.abs(gap) < 15 ? 'You are right on the path to your C goals.' : `You are ${mmss(Math.abs(gap))} ${gap < 0 ? 'ahead of' : 'behind'} the path to your C goals.`), assumeBox(f), trajectoryChart({ target: f.target, life: f.life, actual: f.actual, ahead, hits: f.hits, from: f.actual[0].date < f.target[0].date ? f.actual[0].date : f.target[0].date, to: goal.date }),
      h('p', { class: 'small soft' }, `The projection simulates hundreds of versions of your season${on.done && on.gaps ? '' : on.done || on.gaps ? '. One assumption is switched off, so this is kinder than your history' : '. With both assumptions switched off, this is your plan run perfectly'}. Race-day variation and how much you gain from training always count. You haven't trained a year at this mileage before, so the later months rest partly on assumptions.`)),
    goalsCard(f), oddsCard(f, end, goal), partsCard(f, goal), whatIfCard(f, goal), idealCard(f),
    h('section', { class: 'card' }, h('h2', {}, 'Race predictions today'), h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Race'), h('th', { class: 'n' }, 'Time'), h('th', { class: 'n' }, 'Pace'), h('th', { class: 'n' }, '80% range'))),
      h('tbody', {}, Object.entries(f.races).map(([k, r]) => h('tr', {}, h('td', {}, K[k]), h('td', { class: 'n' }, h('b', {}, hms(r.sec))), h('td', { class: 'n' }, mmss(r.sec / (METERS[k] / MI))), h('td', { class: 'n' }, `${hms(r.lo)} to ${hms(r.hi)}`))))), h('p', { class: 'small soft' }, 'For a flat course in cool weather.')),
    h('section', { class: 'card' }, h('h2', {}, 'Training paces this week'), h('p', { class: 'small soft' }, scale === 1 ? 'These are the paces in your plan. They move each Monday as your fitness changes, by at most 1% a week. Going more than 3% faster takes an all-out effort to back it up.' : `${pct(Math.abs(1 - scale))} ${scale < 1 ? 'faster' : 'slower'} than the plan started with. They move each Monday, by at most 1% a week.`),
      h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Pace'), h('th', { class: 'n' }, 'Now'), h('th', { class: 'n' }, 'In the plan'))), h('tbody', {}, names.map((n) => h('tr', {}, h('td', {}, n), h('td', { class: 'n' }, h('b', {}, `${mmss(S.zones[n].lo)} to ${mmss(S.zones[n].hi)}`)), h('td', { class: 'n soft' }, `${mmss(S.base[n].lo)} to ${mmss(S.base[n].hi)}`)))))),
    back.card,
    h('section', { class: 'card' }, h('h2', {}, 'How far ahead can it see?'), h('p', { class: 'small soft' }, 'Past races forecast from earlier dates, given the miles you then ran.'),
      h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Weeks ahead'), h('th', { class: 'n' }, 'Average miss'), h('th', { class: 'n' }, 'If it assumed no change'), h('th', { class: 'n' }, 'Inside 80% range'))), h('tbody', {}, f.lead.map((x) => h('tr', {}, h('td', {}, String(x.weeks)), h('td', { class: 'n' }, h('b', {}, pct(x.miss))), h('td', { class: 'n' }, pct(x.still)), h('td', { class: 'n' }, `${x.in80} of ${x.n}`)))))),
    h('details', { class: 'card' }, h('summary', {}, h('h2', {}, 'How good is this?')), f.test.model ? h('p', {}, `Each past race was predicted the day before, from only the runs before it. Over ${f.test.races.length} races the average miss was ${pct(f.test.model)}. Scaling your previous race missed by ${pct(f.test.last)}.`) : h('p', {}, 'There are not enough past races to test it yet.'),
      h('table', { class: 'tight' }, h('thead', {}, h('tr', {}, h('th', {}, 'Race'), h('th', { class: 'n' }, 'Actual'), h('th', { class: 'n' }, 'Day before'), h('th', { class: 'n' }, 'Miss'), h('th', { class: 'n' }, 'Chance'))), h('tbody', {}, [...f.test.races].reverse().map((r) => h('tr', {}, h('td', {}, K[r.k], h('div', { class: 'small' }, h('button', { class: 'plain', onclick: () => back.go(addDays(r.date, -1)) }, longDate(r.date))), h('div', { class: 'small soft' }, r.said ? 'Recorded before the race' : 'Reconstructed')), h('td', { class: 'n' }, hms(r.sec)), h('td', { class: 'n' }, hms(r.model), r.miles && h('div', { class: 'small soft' }, 'Miles only', h('br'), hms(r.miles))), h('td', { class: 'n' }, miss(r)), h('td', { class: 'n' }, odds(r.chance)))))),
      f.test.races.some((r) => r.miles) && h('p', { class: 'small soft' }, `The day-before estimate knows your recent races and heart rate. "Miles only" hides that race and uses just the miles you ran, so compare those with the ${goal.name} projection: ${hms(f.ahead.at(-1).sec)}${f.cases ? `, or ${hms(f.cases.none.at(-1).sec)} if you run the whole plan` : ''}.`),
      h('p', { class: 'small soft' }, 'Chance is what the model gave for that time or faster. Over many races these should spread evenly from 0 to 100%. Reconstructed rows use only earlier runs, but the model was designed after those races, so recorded rows are the fairer test.'),
      h('p', { class: 'small soft' }, `Fitness is measured as VDOT, from Daniels and Gilbert's race formulas (yours is ${f.vdot}). Hills use Minetti's energy cost of slopes. Heat uses wet bulb globe temperature, known so far for ${f.withWeather} of ${f.runs} runs. A Kalman filter combines races with pace and heart rate on ordinary runs. Race times here come from your watch, so they can differ a little from official results.`))];
}

// ---- guide and settings --------------------------------------------------
function guideView() {
  const derived = Object.values(S.zones).filter((z) => z.derived);
  return [h('h1', {}, 'Guide'),
    h('section', { class: 'card' }, h('h2', {}, 'Paces'), h('table', {}, h('tbody', {}, S.plan.paces.map(([a, b, c]) => h('tr', {}, h('td', {}, h('b', {}, a), h('br'), S.zones[a] ? `${mmss(S.zones[a].lo)} to ${mmss(S.zones[a].hi)}` : b), h('td', { class: 'small' }, c))), derived.map((z) => h('tr', {}, h('td', {}, h('b', {}, z.name), h('br'), `${mmss(z.lo)} to ${mmss(z.hi)}`), h('td', { class: 'small' }, 'Scaled from your 5K effort.')))))),
    h('section', { class: 'card' }, h('h2', {}, 'Checkpoints'), S.plan.checkpoints.map((c) => {
      const v = S.log.checkpoints[c.id] || {}, w = S.plan.weeks[c.week - 1], g = S.fitness?.goals?.find((x) => x.date >= w.start && x.date <= addDays(w.start, 6)), cim = !g && S.fitness?.goals?.at(-1);
      return h('div', { class: 'check' }, h('b', {}, c.name), h('a', { href: link('week', S.plan.weeks[c.week - 1].start) }, `Week ${c.week}`), h('div', { class: 'small' }, g && `${goalText(g)}. `, c.goal, cim && ` ${['a', 'b', 'c'].map((x) => `${x.toUpperCase()} ${mmss(cim[x] / (METERS.marathon / MI))}`).join(', ')} a mile.`), h('div', { class: 'fields' },
        h('label', {}, 'Result', h('input', { maxlength: 60, value: v.result ?? '', onchange: (e) => queue('checkpoints', c.id, { result: e.target.value }) })),
        h('label', {}, 'Outcome', h('select', { onchange: (e) => queue('checkpoints', c.id, { outcome: e.target.value }) }, [['', 'Not yet'], ['hit', 'Hit'], ['missed', 'Missed']].map(([a, b]) => h('option', { value: a, selected: (v.outcome || '') === a }, b))))));
    })),
    h('section', { class: 'card' }, h('h2', {}, 'When to adjust'), h('table', {}, h('tbody', {}, S.plan.rules.map(([a, b]) => h('tr', {}, h('td', {}, a), h('td', { class: 'small' }, b))))))];
}
function syncLine() {
  const s = S.sync, when = s && new Date(s.at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const msg = !s ? 'No Garmin sync yet.' : !s.done ? 'A Garmin sync is running.' : s.ok ? `Garmin synced ${when}.` : `The last Garmin sync failed, ${when}.`;
  return h('div', { class: 'row' }, h('span', { class: 'soft small' }, msg, ' ', s && !s.ok && s.done && h('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer' }, 'See why')), h('button', { onclick: async (e) => {
    e.currentTarget.disabled = true; say('Syncing with Garmin. This takes about a minute.', true);
    try { say((await syncNow()) ? 'Garmin is up to date' : 'Still running. Check back in a few minutes.'); } catch (x) { say(x.status === 403 ? 'The token needs the Actions permission to do this. Scheduled syncs still run.' : x.message); }
    if (!document.activeElement?.closest('.fields')) draw();
  } }, 'Sync now'));
}
function settingsView() {
  return [h('h1', {}, 'Settings'), S.isPublic && h('p', { class: 'note' }, 'Your data repo is public. Make it private in its GitHub settings.'),
    h('section', { class: 'card' }, h('h2', {}, 'Garmin'), syncLine(), h('p', { class: 'small' }, 'Runs sync every three hours. If syncing stops, your Garmin API key may have expired. Create a new one and update the GARMIN_API_KEY secret in your data repo.')),
    h('section', { class: 'card' }, h('h2', {}, 'Your log'), h('div', { class: 'row' }, h('button', { onclick: () => {
      const u = URL.createObjectURL(new Blob([JSON.stringify(S.log, null, 1)], { type: 'application/json' }));
      h('a', { href: u, download: `training-log-${today()}.json` }).click(); setTimeout(() => URL.revokeObjectURL(u), 5000);
    } }, 'Export log')), h('label', {}, 'Import a log export', h('input', { type: 'file', accept: '.json,application/json', onchange: async (e) => {
      try { const d = JSON.parse(await e.target.files[0].text()); if (!d.days || typeof d.days !== 'object') throw 0; await importLog(d); draw(); } catch { say('That file is not a training log export.'); }
    } }))),
    h('section', { class: 'card' }, h('h2', {}, 'This device'), h('p', { class: 'small' }, `Connected to ${S.conn.repo}. Disconnecting removes the token from this browser. Your log stays on GitHub.`),
      h('button', { onclick: () => { if (hasPending() && !confirm('Some entries have not been saved to GitHub. Disconnect and lose them?')) return; disconnect(); location.reload(); } }, 'Disconnect this device'))];
}

// ---- page ----------------------------------------------------------------
const VIEWS = { year: ['Year', yearView], month: ['Month', monthView], week: ['Week', weekView], day: ['Day', dayView], fitness: ['Fitness', fitnessView], guide: ['Guide', guideView], settings: ['Settings', settingsView] };
function draw() {
  const left = daysBetween(today(), S.plan.race.date);
  document.title = `${VIEWS[view.tab][0]} - ${S.plan.title}`;
  $('#app').replaceChildren(h('header', { class: 'top' }, h('b', {}, S.plan.title), h('span', { class: 'soft' }, left > 0 ? `${left} days to go` : left === 0 ? 'Race day' : 'Finished')),
    h('nav', { 'aria-label': 'Views' }, Object.entries(VIEWS).map(([k, [t]]) => h('a', { href: link(k), 'aria-current': view.tab === k && 'page' }, t))),
    h('main', {}, VIEWS[view.tab][1]().flat(2).filter((x) => x != null && x !== false)));
}
function setupView(err) {
  const repo = h('input', { placeholder: 'username/internal-training', autocapitalize: 'none', autocomplete: 'off', spellcheck: 'false', value: S.conn?.repo || '' }), token = h('input', { type: 'password', autocomplete: 'off' }), btn = h('button', { class: 'main' }, 'Connect');
  btn.addEventListener('click', async () => {
    const r = repo.value.trim().replace(/^https:\/\/github\.com\//, '').replace(/\/$|\.git$/g, '');
    if (!/^[\w.-]+\/[\w.-]+$/.test(r)) return say('Enter the repo as username/repo.');
    const t = token.value.trim() || S.conn?.token; if (!t) return say('Enter your GitHub token.');
    btn.disabled = true; S.conn = { repo: r, token: t };
    try { await load(); keepConnection(); start(); } catch (e) { say(e.message, true); btn.disabled = false; }
  });
  $('#app').replaceChildren(h('main', { class: 'setup' }, h('h1', {}, 'Open your training log'), err && h('p', { class: 'note' }, err),
    h('p', {}, 'Your plan and runs live in a private GitHub repo. Connect this device once and it will stay connected.'), h('label', {}, 'Private data repo', repo), h('label', {}, 'GitHub token', token),
    h('p', { class: 'soft small' }, 'Use a fine-grained token limited to that one repo. It is stored in this browser and sent only to GitHub.'), btn));
}
let seen = 0;
function start() { seen = +now(); readHash(); draw(); say(''); save(); }

addEventListener('hashchange', () => { if (!S.plan) return; const tab = view.tab; readHash(); draw(); if (tab !== view.tab) scrollTo(0, 0); });
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName)) return;
  const a = { ArrowLeft: '‹', ArrowRight: '›' }[e.key]; if (a) $(`a[data-dir="${a}"]`)?.click();
});
let rw = innerWidth;
addEventListener('resize', () => { if (S.plan && innerWidth !== rw && !document.activeElement?.closest('.fields')) { rw = innerWidth; draw(); } });
addEventListener('online', save);
addEventListener('beforeunload', (e) => { if (isSaving()) e.preventDefault(); });
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState === 'hidden') return save();
  if (S.plan && +now() - seen > 6e5 && !document.activeElement?.closest('.fields')) { seen = +now(); try { await load(); draw(); } catch {} }
});
if (!S.conn) setupView();
else { try { await load(); start(); } catch (e) { setupView(e.message); } }
