// Run with: node --test tests/deadlines.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  daysUntil, deadlineStatus, finishDelta, groupDeadlines, monogram, rulerSlots, slotTiles,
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
