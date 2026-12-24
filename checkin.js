// The Monday check-in: how last week went, and whether to carry on, hold or
// back off, by the plan's own rules. Pure, so it can be tested with made-up data.
import { addDays, daysBetween, dow, fmt, n1, sum } from './lib.js';

const dayName = (d) => fmt(d, { weekday: 'long' });
const LONG = 1.1; // a run this much past the longest in 30 days carries more injury risk (Frandsen 2025, 5,205 runners)

// x: { plan, t (the day it is seen from), monday, miles(date), recorded(date), longest(date), runs, soreness(date), type(date), easyMax }
export function checkIn(x) {
  const { plan, t, monday: d0 } = x, at = (d) => plan.weeks[Math.floor(daysBetween(plan.start, d) / 7)];
  const day = (d) => at(d)?.days[dow(d)], dates = (d) => Array.from({ length: 7 }, (_, i) => addDays(d, i));
  const w = at(d0), prev = at(addDays(d0, -7)), last = dates(addDays(d0, -7)), week = dates(d0), planned = (a) => sum(a.map((d) => day(d)?.mi || 0));
  const ran = sum(last.map(x.miles)), due = planned(last), now = planned(week), notes = [];
  let call = 'on', todo = null;
  const set = (c, s) => { if (['on', 'hold', 'back'].indexOf(c) > ['on', 'hold', 'back'].indexOf(call)) { if (todo) notes.push(todo); call = c; todo = s; } else notes.push(s); };

  if (prev && !prev.race && ran < 0.9 * due) {
    const none = !last.some(x.recorded), short = none ? `No runs came in for week ${prev.n}.` : `Week ${prev.n} was ${Math.round((1 - ran / due) * 100)}% short.`;
    if (now > due) set('hold', `${short} Repeat its ${n1(due)} miles this week instead of stepping up to ${n1(now)}.${none ? ' If you did run, sync your watch first.' : ''}`);
    else notes.push(`${short} This week is no bigger, so there's nothing to repeat.`);
  }
  const easy = x.runs.filter((r) => r.easy && r.date <= t).slice(-3), recent = easy.length === 3 && daysBetween(easy[0].date, t) < 8;
  if (recent && x.easyMax && easy.every((r) => r.hr >= x.easyMax + 5)) {
    const left = week.filter((d) => d >= t && !x.recorded(d) && x.type(d) === 'quality'), second = week.filter((d) => x.type(d) === 'quality').length > 1 && left.at(-1);
    set('back', `Heart rate was 5 or more bpm high on your last three easy runs. ${second ? `Run ${dayName(second)} easy instead of the workout, and keep` : 'Keep'} the miles easy until it settles.${easy.some((r) => r.wx?.wbgt > 18) ? ' It was warm, which may explain some of it.' : ''}`);
  }
  if ([0, 1, 2].every((i) => x.soreness(addDays(t, -i)) >= 4)) {
    if (todo) { notes.push(todo.replace(/ Repeat its .*? stepping up to [\d.]+\./, '')); todo = null; call = 'on'; } // sore beats repeating the miles
    set('back', `You logged soreness of 4 or 5 three days running. If it's pain, cut this week to ${n1(Math.round(now / 2))} miles or less, and see a clinician if it persists.`);
  }
  if (recent && easy.every((r) => r.easy === 'fast')) notes.push('Your last three easy runs were faster than your easy range. Slow down so the miles can work.');

  // One run far past the longest in 30 days. Planned runs still to come count too.
  const far = (d) => Math.max(0, ...Array.from({ length: 30 }, (_, i) => addDays(d, -i - 1)).map((b) => (b < t ? x.longest(b) : x.type(b) === 'long' ? day(b)?.mi || 0 : 0)));
  for (const d of week) {
    const mi = day(d)?.mi, top = far(d);
    if (d >= t && !x.recorded(d) && x.type(d) === 'long' && mi > LONG * top && top) notes.push(`${dayName(d)}'s ${n1(mi)} miles is a big step from your longest run of the last 30 days (${n1(top)}). About ${n1(Math.floor(top * LONG))} is safer.`);
  }
  const key = week.filter((d) => day(d) && ['quality', 'race', 'long'].includes(x.type(d))).map((d) => ({ date: d, mi: day(d).mi, what: day(d).what, done: x.recorded(d) }));
  return { call, todo, notes, key, now, last: { n: prev?.n, ran, due, from: last[0] }, wait: w ? 0 : daysBetween(t, plan.start), next: plan.weeks[0] };
}
