// Run with: node --test tests/plans.test.mjs
// Day-by-day targets, keeping past targets, quick button amounts, and moving old data to 24ths.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { expectedOn, isScheduled, pastPlans, planOn, targetOn } from '../js/schedule.js';
import { dayLevel, shortDays, taskPercent, todayNeeds, todayStatus } from '../js/stats.js';
import { MAX_QUICK, QUICK_DEFAULTS, QUICK_OPTIONS, STEPS, dayGroups, defaultStep, nudge } from '../js/amounts.js';
import { SCHEMA_VERSION, isValidTask, migrate } from '../js/migrate.js';

const MON = '2026-11-23';
const THU = '2026-11-26';
const FRI = '2026-11-27';
const SAT = '2026-11-28';
const SUN = '2026-11-29';
const task = (more = {}) => ({
  id: 't', name: 'Task', color: 'slate', type: 'time', unit: '', target: 60, schedule: 'daily',
  days: [1, 2, 3, 4, 5, 6, 7], dayTargets: null, quick: null, past: [], createdAt: '2026-01-01',
  pauses: [], remindersOn: true, archived: false, ...more,
});
const varied = (more) => task({ target: 120, days: [1, 2, 3, 4, 5, 6], dayTargets: [60, 60, 60, 60, 60, 120, 0], ...more });
const logs = (...entries) => ({ t: Object.fromEntries(entries.map(([day, value]) => [day, { value, note: '' }])) });

test('day by day: each weekday has its own target, 0 is a day off', () => {
  assert.deepEqual([MON, SAT, SUN].map((d) => expectedOn(varied(), d)), [60, 120, 0]);
  assert.equal(isScheduled(varied(), SUN), false);
  assert.equal(dayLevel(varied(), logs([SAT, 60]), SAT, SUN).ratio, 0.5);
  assert.equal(dayLevel(varied(), logs(), SUN, SUN).kind, 'off');
});

test('day by day: the card, the battery and "behind" use that day\'s target', () => {
  assert.equal(todayStatus(varied(), logs(), SAT).targetToday, 120);
  assert.equal(todayNeeds([varied()], logs([SAT, 60]), SAT).needs[0].percent, 50);
  const status = todayStatus(varied(), logs([MON, 60], ['2026-11-24', 60], ['2026-11-25', 60], [THU, 60], [FRI, 60]), SUN);
  assert.equal(status.deficit, 120);
  assert.deepEqual(status.missedDays, [SAT]); // one whole session, although it is a bigger one
});

const edit = (old, next, today) => ({ ...old, ...next, past: pastPlans(old, { ...old, ...next }, today) });

test('a new daily target counts from today; earlier days keep theirs', () => {
  const changed = edit(task(), { target: 120 }, THU);
  assert.deepEqual([MON, '2026-11-25', THU, FRI].map((d) => targetOn(changed, d)), [60, 60, 120, 120]);
  assert.equal(taskPercent(changed, logs([MON, 60]), MON, MON), 100);
});

test('editing twice on one day keeps one past plan; going back leaves none', () => {
  const twice = edit(edit(task(), { target: 120 }, THU), { target: 90 }, THU);
  assert.equal(twice.past.length, 1);
  assert.deepEqual([targetOn(twice, MON), targetOn(twice, THU)], [60, 90]);
  assert.deepEqual(edit(twice, { target: 60 }, THU).past, []);
});

test('several changes over time all stay', () => {
  const later = edit(edit(task(), { target: 120 }, MON), { days: [6, 7] }, FRI);
  assert.deepEqual(['2026-11-20', THU, FRI, SAT].map((d) => expectedOn(later, d)), [60, 120, 0, 120]);
});

test('changing only the name or colour leaves no past plan', () => {
  assert.deepEqual(edit(task(), { name: 'Other', color: 'rose' }, THU).past, []);
});

test('a task created today has no past to keep', () => {
  assert.deepEqual(edit(task({ createdAt: THU }), { target: 5 }, THU).past, []);
});

test('a weekly goal changes from this Monday, so the week stays whole', () => {
  const changed = edit(task({ schedule: 'weekly', target: 70 }), { target: 140 }, THU);
  assert.equal(expectedOn(changed, '2026-11-22'), 10);
  assert.equal(expectedOn(changed, MON), 20);
  assert.equal(planOn(changed, '2026-11-22').target, 70);
});

test('going from per week to per day does not make earlier days "behind"', () => {
  const changed = edit(task({ schedule: 'weekly', target: 420 }), { schedule: 'daily', target: 60 }, THU);
  assert.equal(todayStatus(changed, logs(), FRI).deficit, 60); // Thursday only
  assert.deepEqual(shortDays(changed, logs(), FRI), [THU]);
});

test('quick amounts: the defaults are in the list, within the maximum', () => {
  for (const type of ['time', 'fraction']) {
    assert.ok(QUICK_DEFAULTS[type].every((a) => QUICK_OPTIONS[type].includes(a)));
    assert.ok(QUICK_DEFAULTS[type].length <= MAX_QUICK);
    assert.deepEqual([...QUICK_OPTIONS[type]].sort((a, b) => a - b), QUICK_OPTIONS[type]);
  }
});

test('stepper: moves by exactly the chosen step, and stops at the ends', () => {
  assert.deepEqual([nudge('time', 50, 15), nudge('time', 50, -15), nudge('time', 10, -15)], [65, 35, 0]);
  assert.deepEqual([nudge('time', 1430, 60), nudge('fraction', 99 * 24, 24)], [1440, 99 * 24]);
  assert.equal(nudge('fraction', 24, 3), 27);
});

test('stepper: the first step fits the size of the target and is one of the choices', () => {
  assert.deepEqual([defaultStep('time', 10), defaultStep('time', 60)], [5, 15]);
  assert.deepEqual([defaultStep('fraction', 12), defaultStep('fraction', 48)], [3, 12]);
  assert.ok([5, 15].every((s) => STEPS.time.includes(s)) && [3, 12].every((s) => STEPS.fraction.includes(s)));
});

test('days with the same target are grouped for the summary text', () => {
  assert.deepEqual(dayGroups([60, 60, 60, 60, 60, 120, 0]), [{ amount: 60, days: [1, 2, 3, 4, 5] }, { amount: 120, days: [6] }]);
});

test('version 1 data: twelfths become 24ths, minutes stay', () => {
  const old = {
    version: 1,
    tasks: [task({ id: 'f', type: 'fraction', target: 6 }), task({ id: 'm' })].map(({ past, quick, dayTargets, ...t }) => t),
    logs: { f: { [MON]: { value: 9, note: 'hi' } }, m: { [MON]: { value: 45, note: '' } }, gone: {} },
  };
  const before = JSON.stringify(old);
  const next = migrate(old);
  assert.equal(next.version, SCHEMA_VERSION);
  assert.deepEqual(next.tasks.map((t) => t.target), [12, 60]);
  assert.deepEqual(next.logs.f[MON], { value: 18, note: 'hi' });
  assert.equal(next.logs.m[MON].value, 45);
  assert.deepEqual([next.tasks[0].past, next.tasks[0].quick, next.tasks[0].dayTargets], [[], null, null]);
  assert.equal(JSON.stringify(old), before); // the input is left alone
  assert.deepEqual(migrate(next), next); // running it again changes nothing
});

test('backup checks: the new task fields', () => {
  assert.equal(isValidTask(varied()), true);
  assert.equal(isValidTask(task({ quick: [6, 12] })), true);
  for (const bad of [
    { dayTargets: [60, 60] }, { dayTargets: [0, 0, 0, 0, 0, 0, 0] }, { quick: [] }, { quick: [1, 2, 3, 4, 5, 6, 7] },
    { quick: ['<b>'] }, { past: [{ until: 'soon', schedule: 'daily', target: 1, days: [1] }] },
  ]) assert.equal(isValidTask(task(bad)), false, JSON.stringify(bad));
});
