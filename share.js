// The page anyone can open. It reads one small file, public.json, and nothing else.
import { $, DAYS, METERS, MI, addDays, chance, daysBetween, fmt, h, hms, mmss, monday, n1, odds, sum, today } from './lib.js';
import { curveChart, seasonChart, trajectoryChart } from './charts.js';

const K = { '5K': '5K', '10K': '10K', '10 mi': '10 miles', half: 'Half marathon', marathon: 'Marathon' };
const long = (d) => fmt(d, { month: 'short', day: 'numeric', year: 'numeric' });
const tile = (label, value, sub) => h('div', { class: 'tile' }, h('div', { class: 'small soft' }, label), h('div', { class: 'big' }, value), h('div', { class: 'small soft' }, sub));
const planned = (w) => sum((w.days || []).map((d) => d[0]));
let data, open;

function weekCard() {
  const w = data.weeks[open], move = (n) => () => { open += n; draw(); $('#week').scrollIntoView({ block: 'nearest' }); };
  return h('section', { class: 'card', id: 'week' }, h('div', { class: 'pager' }, h('div', { class: 'grow' }, h('h2', {}, `Week ${w.n}`), h('div', { class: 'soft small' }, `${fmt(w.start)} to ${fmt(addDays(w.start, 6))}, ${w.phase.toLowerCase()}. ${w.run != null ? `${n1(w.run)} of ` : ''}${n1(planned(w))} miles`)),
    h('button', { onclick: move(-1), disabled: open === 0, 'aria-label': 'Previous week' }, '‹'), h('button', { onclick: move(1), disabled: open === data.weeks.length - 1, 'aria-label': 'Next week' }, '›')),
    h('table', {}, h('tbody', {}, w.days.map(([mi, what], i) => h('tr', {}, h('td', {}, h('b', {}, DAYS[i]), h('div', { class: 'small soft' }, fmt(addDays(w.start, i)))), h('td', {}, what), h('td', { class: 'n' }, mi ? `${n1(mi)} mi` : ''))))));
}
function draw() {
  const p = data.predictions, goal = p?.target.at(-1), end = p?.ahead.at(-1), now = p?.races.marathon, t = today(), left = daysBetween(t, data.race), m = METERS.marathon;
  const weeks = [...data.before.map((w) => ({ ...w, plan: 0, label: `Week of ${fmt(w.start)}` })), ...data.weeks.map((w) => ({ ...w, plan: planned(w), label: `Week ${w.n}, ${fmt(w.start)}` }))], skip = data.before.length;
  $('#app').replaceChildren(
    h('header', { class: 'top' }, h('h1', {}, data.title), h('span', { class: 'soft' }, left > 0 ? `${left} days to go` : long(data.race))),
    h('main', {}, h('p', { class: 'soft small' }, `A ${data.weeks.length}-week marathon plan, and where the training is heading. Updated ${long(data.updated)}.`),
      p && end && h('div', { class: 'tiles' }, tile('Marathon shape today', hms(now.sec), `80% range ${hms(now.lo)} to ${hms(now.hi)}`), tile('Projected for CIM', hms(end.sec), `80% range ${hms(end.lo)} to ${hms(end.hi)}`), tile('Goal', hms(goal.marathon), `${odds(chance(end, m, goal.marathon))} chance on this path`)),
      p && end && h('section', { class: 'card' }, h('h2', {}, 'Path to the goal'), trajectoryChart({ target: p.target, actual: p.actual, ahead: p.ahead, hits: [], from: [p.actual[0]?.date || data.updated, p.target[0].date].sort()[0], to: data.race, who: 'Estimated' }), h('p', { class: 'small soft' }, 'The line is estimated from training and past races. The shaded part simulates the season ahead, allowing for missed miles and interruptions.')),
      p && end && h('section', { class: 'card' }, h('h2', {}, 'Likely finish times'), curveChart({ curves: [{ name: 'If the race were today', key: 'k-run', ...now }, { name: 'At CIM', cls: 'later', key: 'k-later', ...end }], meters: m, marks: [{ sec: goal.marathon, label: `Goal ${hms(goal.marathon)}` }] })),
      p && h('section', { class: 'card' }, h('h2', {}, 'Race predictions today'), h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Race'), h('th', { class: 'n' }, 'Time'), h('th', { class: 'n' }, 'Pace'), h('th', { class: 'n' }, '80% range'))), h('tbody', {}, Object.entries(p.races).map(([k, r]) => h('tr', {}, h('td', {}, K[k]), h('td', { class: 'n' }, h('b', {}, hms(r.sec))), h('td', { class: 'n' }, mmss(r.sec / (METERS[k] / MI))), h('td', { class: 'n' }, `${hms(r.lo)} to ${hms(r.hi)}`)))))),
      h('section', { class: 'card' }, h('h2', {}, 'Miles by week'), seasonChart(weeks.map((w, i) => ({ plan: w.plan, run: w.run || 0, race: w.race, label: w.label, month: (i === 0 || w.start.slice(5, 7) !== weeks[i - 1].start.slice(5, 7)) && fmt(w.start, { month: 'short' }) })), open + skip, (i) => { if (i >= skip) { open = i - skip; draw(); } }), h('p', { class: 'small soft' }, 'Choose a week to see its days.')),
      weekCard(),
      h('details', { class: 'card' }, h('summary', {}, h('h2', {}, 'All weeks')), h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Week'), h('th', {}, 'Phase'), h('th', { class: 'n' }, 'Plan'), h('th', { class: 'n' }, 'Run'))), h('tbody', {}, weeks.map((w) => h('tr', {}, h('td', {}, w.label), h('td', {}, w.phase || 'Before the plan'), h('td', { class: 'n' }, w.plan ? n1(w.plan) : ''), h('td', { class: 'n' }, w.run != null ? n1(w.run) : ''))))))));
}
try {
  const r = await fetch('public.json', { cache: 'no-cache' }); if (!r.ok) throw new Error();
  data = await r.json(); const i = data.weeks.findIndex((w) => w.start === monday(today())); open = i < 0 ? (today() > data.race ? data.weeks.length - 1 : 0) : i; draw();
  let w = innerWidth; addEventListener('resize', () => { if (innerWidth !== w) { w = innerWidth; draw(); } });
} catch { $('#app').replaceChildren(h('p', { class: 'wait' }, 'The training data could not be loaded. Try again in a minute.')); }
