import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkIn } from '../checkin.js';
import { addDays, daysBetween } from '../lib.js';

// Made-up plan: 40, 44, 48, 36 miles, with workouts on Tuesday and Friday and a long run on Sunday.
const START = '2030-01-07';
const plan = { start: START, weeks: [40, 44, 48, 36].map((m, i) => ({ n: i + 1, target: m, days: [4, 6, 5, 4, 6, 3, m - 28].map((mi, j) => ({ mi, what: ['Easy', 'Hills', 'Easy', 'Easy', 'Threshold', 'Easy', 'Long run'][j] })) })) };
const at = (d) => plan.weeks[Math.floor(daysBetween(START, d) / 7)]?.days[daysBetween(START, d) % 7];
function see(t, { cut = {}, runs = [], sore = [], share = 1 } = {}) {
  const monday = addDays(START, Math.floor(daysBetween(START, t) / 7) * 7), ran = (d) => (d >= t ? 0 : cut[d] ?? (at(d)?.mi * share || (d < START ? 15 : 0)));
  return checkIn({ plan, t, monday, runs, miles: ran, longest: ran, recorded: (d) => ran(d) > 0, soreness: (d) => (sore.includes(d) ? 4 : null), type: (d) => ['easy', 'quality', 'easy', 'easy', 'quality', 'easy', 'long'][(daysBetween(START, d) % 7 + 7) % 7], easyMax: 150 });
}
const easy = (t, o) => [3, 2, 1].map((i) => ({ date: addDays(t, -i), hr: 140, easy: 'on', ...o }));

test('a full week means carry on', () => {
  const c = see('2030-01-14');
  assert.equal(c.call, 'on'); assert.deepEqual(c.notes, []); assert.equal(c.key.length, 3); assert.equal(c.last.ran, 40);
});
test('a week more than 10% short is repeated, but not before a lighter week', () => {
  const c = see('2030-01-14', { share: 0.88 });
  assert.equal(c.call, 'hold'); assert.match(c.todo, /12% short.*40 miles.*44/);
  assert.equal(see('2030-01-14', { share: 0.92 }).call, 'on');
  const light = see('2030-01-28', { share: 0.8 });
  assert.equal(light.call, 'on'); assert.match(light.notes[0], /no bigger/);
});
test('a week with no runs at all is a hold', () => {
  const c = see('2030-01-14', { share: 0 });
  assert.equal(c.call, 'hold'); assert.match(c.todo, /No runs came in/);
});
test('three easy runs with a high heart rate drop the second workout', () => {
  const c = see('2030-01-14', { runs: easy('2030-01-14', { hr: 155, easy: 'hot' }) });
  assert.equal(c.call, 'back'); assert.match(c.todo, /Friday easy/); assert.doesNotMatch(c.todo, /warm/);
  assert.equal(see('2030-01-14', { runs: easy('2030-01-14', { hr: 154, easy: 'hot' }) }).call, 'on');
  assert.match(see('2030-01-14', { runs: easy('2030-01-14', { hr: 155, easy: 'hot', wx: { wbgt: 22 } }) }).todo, /warm/);
});
test('soreness for three days beats a short week, and both are said', () => {
  const c = see('2030-01-14', { share: 0.8, sore: ['2030-01-12', '2030-01-13', '2030-01-14'] });
  assert.equal(c.call, 'back'); assert.match(c.todo, /22 miles or less/); assert.match(c.notes.join(' '), /20% short/); assert.doesNotMatch(c.notes.join(' '), /Repeat/);
});
test('a long run far past the recent longest gets a warning', () => {
  const cut = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [addDays('2030-01-14', -i - 1), 8]));
  assert.match(see('2030-01-14', { cut }).notes.join(' '), /Sunday's 16 miles.*\(8\).*About 8/);
});
test('before the plan starts it only counts down', () => {
  const c = see('2030-01-02');
  assert.equal(c.call, 'on'); assert.equal(c.wait, 5); assert.equal(c.next.target, 40);
});
