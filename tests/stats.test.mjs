// Run with: node --test tests/stats.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addDays, eachDay, monthEnd, weekId, weekStart, weekday, toKey, fromKey,
} from '../js/schedule.js';
import {
  dayLevel, done, expected, overallPercent, periodPercents, taskPercent,
  needColumns, taskPeriodPercents, todayNeeds, todayStatus, weekDeficit, weeklyReview,
} from '../js/stats.js';
import { formatFraction } from '../js/format.js';

const task = (overrides) => ({
  id: 't', name: 'Task', color: 'slate', type: 'time', unit: '', target: 60,
  schedule: 'daily', days: [1, 2, 3, 4, 5, 6, 7], createdAt: '2026-01-01',
  pauses: [], remindersOn: true, archived: false, ...overrides,
});

const logsFor = (id, entries) => ({ [id]: Object.fromEntries(entries.map(([k, v]) => [k, { value: v, note: '' }])) });
const near = (actual, wanted) => assert.ok(Math.abs(actual - wanted) < 1e-9, `${actual} ≈ ${wanted}`);

test('weeks start on Monday', () => {
  assert.equal(weekday('2026-11-23'), 1); // Monday
  assert.equal(weekday('2026-11-29'), 7); // Sunday
  assert.equal(weekStart('2026-11-29'), '2026-11-23');
  assert.equal(weekStart('2026-11-23'), '2026-11-23');
  assert.equal(weekStart('2027-01-01'), '2026-12-28'); // across a year boundary
});

test('ISO week ids', () => {
  assert.equal(weekId('2026-11-28'), '2026-W48');
  assert.equal(weekId('2027-01-01'), '2026-W53');
  assert.equal(weekId('2026-01-01'), '2026-W01');
});

test('month lengths 28 to 31, including leap years', () => {
  assert.equal(monthEnd('2026-02-10'), '2026-02-28');
  assert.equal(monthEnd('2028-02-10'), '2028-02-29');
  assert.equal(monthEnd('2026-04-10'), '2026-04-30');
  assert.equal(monthEnd('2026-01-10'), '2026-01-31');
  assert.equal(eachDay('2026-02-01', monthEnd('2026-02-01')).length, 28);
});

test('date keys are local and survive DST changes', () => {
  assert.equal(toKey(fromKey('2026-03-29')), '2026-03-29');
  assert.equal(addDays('2026-03-28', 1), '2026-03-29');
  assert.equal(addDays('2026-10-25', 1), '2026-10-26');
  assert.equal(eachDay('2026-03-01', '2026-03-31').length, 31);
});

test('task created mid-month is measured from its creation date', () => {
  const t = task({ createdAt: '2026-11-15' });
  assert.equal(expected(t, '2026-11-01', '2026-11-30'), 16 * 60);
  const logs = logsFor('t', eachDay('2026-11-15', '2026-11-30').map((k) => [k, 60]));
  assert.equal(taskPercent(t, logs, '2026-11-01', '2026-11-30'), 100);
});

test('month view: % so far vs % of the whole month', () => {
  const t = task({ createdAt: '2026-11-01' });
  const logs = logsFor('t', eachDay('2026-11-01', '2026-11-10').map((k) => [k, 60]));
  const result = taskPeriodPercents(t, logs, 'month', '2026-11-10');
  assert.equal(result.soFar, 100);
  near(result.whole, (10 / 30) * 100);
});

test('per-day schedule on chosen weekdays', () => {
  const t = task({ days: [1, 3, 5] }); // Mon, Wed, Fri
  assert.equal(expected(t, '2026-11-23', '2026-11-29'), 3 * 60);
});

test('mid-week pause excludes paused days', () => {
  const t = task({ pauses: [{ from: '2026-11-25', to: '2026-11-27' }] });
  assert.equal(expected(t, '2026-11-23', '2026-11-29'), 4 * 60);
  const open = task({ pauses: [{ from: '2026-11-26', to: null }] });
  assert.equal(expected(open, '2026-11-23', '2026-11-29'), 3 * 60);
  assert.equal(dayLevel(open, {}, '2026-11-27', '2026-11-28').kind, 'paused');
});

test('per-week targets are prorated by active days ÷ 7', () => {
  const weekly = task({ schedule: 'weekly', target: 180 });
  near(expected(weekly, '2026-11-23', '2026-11-29'), 180);
  near(expected(weekly, '2026-11-01', '2026-11-30'), (180 * 30) / 7);
  const createdThursday = task({ schedule: 'weekly', target: 180, createdAt: '2026-11-26' });
  near(expected(createdThursday, '2026-11-23', '2026-11-29'), (180 * 4) / 7);
  const pausedTwoDays = task({ schedule: 'weekly', target: 140, pauses: [{ from: '2026-11-23', to: '2026-11-24' }] });
  near(expected(pausedTwoDays, '2026-11-23', '2026-11-29'), 100);
});

test('per-task % is never capped, overall caps each task at 100%', () => {
  const a = task({ id: 'a', target: 180 });
  const b = task({ id: 'b', target: 60 });
  const logs = { ...logsFor('a', [['2026-11-23', 240]]), ...logsFor('b', [['2026-11-23', 30]]) };
  near(taskPercent(a, logs, '2026-11-23', '2026-11-23'), (240 / 180) * 100);
  const triple = logsFor('b', [['2026-11-23', 180]]);
  assert.equal(taskPercent(b, triple, '2026-11-23', '2026-11-23'), 300);
  assert.equal(overallPercent([a, b], logs, '2026-11-23', '2026-11-23'), 75); // (100 + 50) / 2
});

test('archived tasks leave the overall %', () => {
  const a = task({ id: 'a' });
  const b = task({ id: 'b', archived: true });
  const logs = logsFor('a', [['2026-11-23', 60]]);
  assert.equal(overallPercent([a, b], logs, '2026-11-23', '2026-11-23'), 100);
});

test('editing a past day after its week ended recalculates week, month and year', () => {
  const t = task({ days: [1, 2, 3, 4, 5], createdAt: '2026-11-01' });
  const logs = logsFor('t', eachDay('2026-11-02', '2026-11-05').map((k) => [k, 60])); // missed Fri 6th
  const today = '2026-11-28';
  assert.equal(taskPercent(t, logs, '2026-11-02', '2026-11-08'), 80);
  const before = taskPeriodPercents(t, logs, 'month', today).soFar;
  logs.t['2026-11-06'] = { value: 120, note: 'made up' }; // weeks later
  assert.equal(taskPercent(t, logs, '2026-11-02', '2026-11-08'), 120);
  assert.ok(taskPeriodPercents(t, logs, 'month', today).soFar > before);
  assert.ok(taskPeriodPercents(t, logs, 'year', today).soFar > 0);
});

test('logging on an unscheduled day counts toward the week', () => {
  const t = task({ days: [1, 3, 5] });
  const logs = logsFor('t', [['2026-11-24', 60], ['2026-11-23', 60]]); // Mon + Tue (unscheduled)
  near(taskPercent(t, logs, '2026-11-23', '2026-11-29'), (120 / 180) * 100);
});

test('behind this week, cleared by making up later in the week', () => {
  const t = task({ days: [1, 3, 5] });
  const today = '2026-11-26'; // Thursday
  const logs = logsFor('t', [['2026-11-25', 60]]); // missed Monday
  assert.equal(weekDeficit(t, logs, today), 60);
  assert.deepEqual(todayStatus(t, logs, today).missedDays, ['2026-11-23']);
  logs.t['2026-11-26'] = { value: 60, note: '' }; // Thursday is unscheduled: all of it is surplus
  assert.equal(weekDeficit(t, logs, today), 0);
});

test("today's log covers today's share before paying back past days", () => {
  const t = task(); // every day, 1h
  const today = '2026-11-24'; // Tuesday
  const logs = logsFor('t', [['2026-11-24', 60]]); // missed Monday, did today
  assert.equal(weekDeficit(t, logs, today), 60);
  logs.t['2026-11-24'].value = 120;
  assert.equal(weekDeficit(t, logs, today), 0);
  assert.equal(weekDeficit(t, {}, '2026-11-23'), 0); // nothing owed on Monday
});

test('per-week task: left this week and suggested share for today', () => {
  const t = task({ schedule: 'weekly', target: 180 });
  const logs = logsFor('t', [['2026-11-23', 60]]);
  const status = todayStatus(t, logs, '2026-11-26'); // Thu: 4 days left incl. today
  near(status.left, 120);
  near(status.suggestToday, 30);
  logs.t['2026-11-26'] = { value: 20, note: '' }; // logging today shrinks today's suggestion only
  const after = todayStatus(t, logs, '2026-11-26');
  near(after.left, 100);
  near(after.suggestToday, 10);
});

test('fractions are exact in 24ths: ⅓ + ⅓ + ⅓ = 1', () => {
  const t = task({ type: 'fraction', target: 24 });
  const logs = logsFor('t', [['2026-11-23', 8 + 8 + 8]]);
  assert.equal(done(t, logs, '2026-11-23', '2026-11-23'), 24);
  assert.equal(taskPercent(t, logs, '2026-11-23', '2026-11-23'), 100);
  assert.equal(formatFraction(8 + 8 + 8), '1');
  assert.equal(formatFraction(24 + 18), '1 ¾');
  assert.equal(formatFraction(48 + 8), '2 ⅓');
  assert.equal(formatFraction(6), '¼');
  assert.equal(formatFraction(3), '⅛');
  assert.equal(formatFraction(21), '⅞');
  assert.equal(formatFraction(7), '7⁄24');
});

test('weekly review appears on Sunday and Monday only', () => {
  const t = task();
  const logs = logsFor('t', eachDay('2026-11-23', '2026-11-29').map((k) => [k, 60]));
  assert.equal(weeklyReview([t], logs, '2026-11-28'), null); // Saturday
  assert.equal(weeklyReview([t], logs, '2026-11-29').overall, 100); // Sunday: this week
  assert.equal(weeklyReview([t], logs, '2026-11-30').weekId, '2026-W48'); // Monday: last week
  assert.equal(weeklyReview([t], logs, '2026-11-30').minutes, 420);
});

test('overall period percents', () => {
  const t = task({ createdAt: '2026-11-23' });
  const logs = logsFor('t', [['2026-11-23', 60], ['2026-11-24', 60]]);
  const week = periodPercents([t], logs, 'week', '2026-11-24');
  assert.equal(week.soFar, 100);
  near(week.whole, (2 / 7) * 100);
});

test('weekly task: never behind, suggestion kept', () => {
  const t = task({ schedule: 'weekly', target: 180 });
  const status = todayStatus(t, {}, '2026-11-26'); // Thursday, nothing logged Mon–Wed
  assert.equal(status.deficit, 0);
  near(status.suggestToday, 45); // 180 left over 4 days
});

test('weekly task: an empty past day is a neutral off dot', () => {
  const t = task({ schedule: 'weekly', target: 140 });
  assert.equal(dayLevel(t, {}, '2026-11-24', '2026-11-26').kind, 'off');
  assert.equal(dayLevel(t, logsFor('t', [['2026-11-24', 30]]), '2026-11-24', '2026-11-26').kind, 'day');
});

/* ---------- Today: the battery row ---------- */

const MON = '2026-11-23';
const SAT = '2026-11-28';
const SUN = '2026-11-29';
const weekly = (overrides) => task({ id: 'w', schedule: 'weekly', target: 180, ...overrides });

test('needs: daily tasks scheduled today, with how full they are', () => {
  const rest = task({ id: 'rest', days: [2] });
  const { needs, optional } = todayNeeds([task(), rest], logsFor('t', [[MON, 15]]), MON);
  assert.deepEqual(needs.map((n) => [n.task.id, n.percent, n.left]), [['t', 25, 45]]);
  assert.deepEqual(optional, []);
});

test('needs: a finished daily task stays, full, and never above 100', () => {
  const { needs } = todayNeeds([task()], logsFor('t', [[MON, 90]]), MON);
  assert.deepEqual([needs[0].percent, needs[0].left], [100, 0]);
});

test('needs: a weekly task is only a suggestion until Sunday', () => {
  const logs = logsFor('w', [['2026-11-24', 90]]);
  const saturday = todayNeeds([weekly()], logs, SAT);
  assert.deepEqual(saturday.needs, []);
  assert.equal(saturday.optional.length, 1);
  near(saturday.optional[0].amount, 45);

  const sunday = todayNeeds([weekly()], logs, SUN);
  assert.deepEqual(sunday.optional, []);
  near(sunday.needs[0].percent, 50);
  near(sunday.needs[0].left, 90);
});

test('needs: the suggestion goes away once today’s share is logged', () => {
  const { optional } = todayNeeds([weekly()], logsFor('w', [[SAT, 90]]), SAT);
  assert.deepEqual(optional, []);
});

test('needs: on Sunday a week finished earlier is left out, one finished today stays full', () => {
  assert.deepEqual(todayNeeds([weekly()], logsFor('w', [[SAT, 180]]), SUN).needs, []);
  const { needs } = todayNeeds([weekly()], logsFor('w', [[SAT, 100], [SUN, 80]]), SUN);
  assert.deepEqual([needs[0].percent, needs[0].left], [100, 0]);
});

test('needs: paused tasks are left out', () => {
  const paused = { pauses: [{ from: SAT, to: null }] };
  assert.deepEqual(todayNeeds([task(paused), weekly(paused)], {}, SUN), { needs: [], optional: [] });
});

test('battery columns: one row while it fits, then balanced rows', () => {
  assert.deepEqual([1, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((n) => needColumns(n, 5)), [1, 4, 5, 3, 4, 4, 5, 5, 4, 4]);
  assert.equal(needColumns(8, 8), 8);
});
