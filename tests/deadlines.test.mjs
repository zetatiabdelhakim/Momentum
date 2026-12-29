// Run with: node --test tests/deadlines.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  daysUntil, deadlineStatus, finishDelta, groupDeadlines, minutesLate, minutesUntil, monogram, monthMarks, nextDue,
  rulerSlots, slotTiles, splitFinished,
} from '../js/deadlines.js';

const TODAY = '2026-12-04';
const dl = (id, due, more = {}) => ({
  id, name: id, color: 'slate', due, createdAt: '2026-11-20', doneOn: null, dropped: false, ...more,
});

test('days until a deadline, across a month end', () => {
  assert.equal(daysUntil('2026-12-04', TODAY), 0);
  assert.equal(daysUntil('2026-12-01', TODAY), -3);
  assert.equal(daysUntil('2027-01-02', '2026-12-30'), 3);
});

test('status: dropped wins, then done, then late or upcoming', () => {
  assert.equal(deadlineStatus(dl('a', '2026-12-01', { dropped: true, doneOn: TODAY }), TODAY), 'dropped');
  assert.equal(deadlineStatus(dl('a', '2026-12-01', { doneOn: TODAY }), TODAY), 'done');
  assert.equal(deadlineStatus(dl('a', '2026-12-03'), TODAY), 'late');
  assert.equal(deadlineStatus(dl('a', TODAY), TODAY), 'upcoming');
});

test('finish delta: early, on the day, late', () => {
  assert.equal(finishDelta(dl('a', '2026-12-06', { doneOn: TODAY })), 2);
  assert.equal(finishDelta(dl('a', TODAY, { doneOn: TODAY })), 0);
  assert.equal(finishDelta(dl('a', '2026-12-03', { doneOn: TODAY })), -1);
});

test('grouping keeps the nearest first and the latest finished first', () => {
  const list = [
    dl('later', '2026-12-20'), dl('soon', '2026-12-05'), dl('old-late', '2026-11-28'), dl('late', '2026-12-02'),
    dl('done-1', '2026-12-01', { doneOn: '2026-11-30' }), dl('done-2', '2026-12-02', { doneOn: '2026-12-03' }),
  ];
  const { late, upcoming, finished } = groupDeadlines(list, TODAY);
  assert.deepEqual(late.map((d) => d.id), ['old-late', 'late']);
  assert.deepEqual(upcoming.map((d) => d.id), ['soon', 'later']);
  assert.deepEqual(finished.map((d) => d.id), ['done-2', 'done-1']);
});

test('ruler: late of any age, today and the next 2 days; nothing done or further away', () => {
  const list = [
    dl('ancient', '2026-10-01'), dl('today', TODAY), dl('plus1', '2026-12-05'), dl('plus2', '2026-12-06'),
    dl('plus3', '2026-12-07'), dl('finished', TODAY, { doneOn: TODAY }),
  ];
  const slots = rulerSlots(list, TODAY);
  assert.deepEqual(slots.map((s) => s.key), ['late', TODAY, '2026-12-05', '2026-12-06']);
  assert.deepEqual(slots.map((s) => s.items.map((d) => d.id)), [['ancient'], ['today'], ['plus1'], ['plus2']]);
  assert.equal(rulerSlots([dl('far', '2026-12-30')], TODAY), null);
  assert.equal(rulerSlots([], TODAY), null);
});

test('slot tiles: up to 4 shown, otherwise 3 and a count', () => {
  const four = ['a', 'b', 'c', 'd'];
  assert.deepEqual(slotTiles(four), { shown: four, more: 0 });
  assert.deepEqual(slotTiles([...four, 'e', 'f']), { shown: ['a', 'b', 'c'], more: 3 });
});

test('monogram: first two letters, upper case', () => {
  assert.equal(monogram('tax papers'), 'TA');
  assert.equal(monogram('é-mail'), 'ÉM');
  assert.equal(monogram('  3D print'), '3D');
  assert.equal(monogram('A'), 'A');
});

test('next due: weekly, monthly keeps its day, yearly on 29 Feb', () => {
  assert.equal(nextDue('2026-12-04', 'week'), '2026-12-11');
  assert.equal(nextDue('2027-01-31', 'month', 31), '2027-02-28');
  assert.equal(nextDue('2027-02-28', 'month', 31), '2027-03-31');
  assert.equal(nextDue('2026-12-15', 'month', 15), '2027-01-15');
  assert.equal(nextDue('2028-02-29', 'year', 29), '2029-02-28');
  assert.equal(nextDue('2029-02-28', 'year', 29), '2030-02-28');
  assert.equal(nextDue('2026-03-10', 'year'), '2027-03-10');
});

test('finished split: the last 30 days, then older', () => {
  const list = [
    dl('fresh', '2026-12-01', { doneOn: '2026-12-03' }),
    dl('edge', '2026-11-04', { doneOn: '2026-11-04' }),
    dl('old', '2026-11-01', { doneOn: '2026-11-03' }),
  ];
  const { recent, older } = splitFinished(list, TODAY);
  assert.deepEqual(recent.map((d) => d.id), ['fresh', 'edge']);
  assert.deepEqual(older.map((d) => d.id), ['old']);
});

test('month marks: grouped by due day, only that month', () => {
  const list = [dl('a', '2026-12-04'), dl('b', '2026-12-04'), dl('c', '2026-12-20'), dl('d', '2027-01-02')];
  const marks = monthMarks(list, '2026-12-01');
  assert.deepEqual([...marks.keys()], ['2026-12-04', '2026-12-20']);
  assert.deepEqual(marks.get('2026-12-04').map((d) => d.id), ['a', 'b']);
});

/* ---------- deadlines with a time ---------- */

test('a timed deadline is late once its time has passed; an all-day one lasts the whole day', () => {
  const timed = dl('a', TODAY, { time: '18:00' });
  assert.equal(deadlineStatus(timed, TODAY, '17:59'), 'upcoming');
  assert.equal(deadlineStatus(timed, TODAY, '18:00'), 'late');
  assert.equal(deadlineStatus(dl('b', TODAY), TODAY, '23:59'), 'upcoming');
  assert.equal(deadlineStatus(dl('c', '2026-12-05', { time: '08:00' }), TODAY, '23:59'), 'upcoming');
  assert.equal(deadlineStatus({ ...timed, doneOn: TODAY }, TODAY, '19:00'), 'done');
});

test('minutes until, and how late it was finished on the day', () => {
  const timed = dl('a', TODAY, { time: '18:00' });
  assert.equal(minutesUntil(timed, '15:20'), 160);
  assert.equal(minutesUntil(timed, '19:30'), -90);
  assert.equal(minutesLate({ ...timed, doneOn: TODAY, doneTime: '18:45' }), 45);
  assert.equal(minutesLate({ ...timed, doneOn: TODAY, doneTime: '17:00' }), 0);
  assert.equal(minutesLate({ ...timed, doneOn: '2026-12-05', doneTime: '19:00' }), 0); // counted in days instead
  assert.equal(minutesLate(dl('b', TODAY, { doneOn: TODAY })), 0);
});

test('timed deadlines sort by time, before all-day ones, and move to late on the ruler', () => {
  const list = [dl('all-day', TODAY), dl('evening', TODAY, { time: '20:00' }), dl('morning', TODAY, { time: '09:00' })];
  const { late, upcoming } = groupDeadlines(list, TODAY, '12:00');
  assert.deepEqual([late, upcoming].map((g) => g.map((d) => d.id)), [['morning'], ['evening', 'all-day']]);
  const slots = rulerSlots(list, TODAY, '12:00');
  assert.deepEqual(slots.slice(0, 2).map((s) => s.items.map((d) => d.id)), [['morning'], ['evening', 'all-day']]);
});
