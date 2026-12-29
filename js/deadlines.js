// Pure maths for one-shot deadlines. Every function takes `today` explicitly so it is easy to test.
import { addDays, fromKey } from './schedule.js';

const DAY_MS = 86400000;

/** Whole days from `today` to `due`; negative once the deadline has passed. */
export const daysUntil = (due, today) => Math.round((fromKey(due) - fromKey(today)) / DAY_MS);

const toMinutes = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

/** Minutes from `now` to a timed deadline that is due today; negative once it has passed. */
export const minutesUntil = (deadline, now) => toMinutes(deadline.time) - toMinutes(now);

/** An all-day deadline is late the next day; a timed one as soon as its time has come. */
export const isLate = (deadline, today, now = '00:00') =>
  deadline.due < today || (deadline.due === today && Boolean(deadline.time) && deadline.time <= now);

/** 'dropped' | 'done' | 'late' | 'upcoming' */
export function deadlineStatus(deadline, today, now) {
  if (deadline.dropped) return 'dropped';
  if (deadline.doneOn) return 'done';
  return isLate(deadline, today, now) ? 'late' : 'upcoming';
}

export const isOpen = (deadline) => !deadline.dropped && !deadline.doneOn;

/** How many days before the deadline it was finished (negative = after). */
export const finishDelta = (deadline) => daysUntil(deadline.due, deadline.doneOn);

/** Minutes past its time when a timed deadline was finished on its own day, else 0. */
export function minutesLate({ due, time, doneOn, doneTime }) {
  return time && doneTime && doneOn === due ? Math.max(0, toMinutes(doneTime) - toMinutes(time)) : 0;
}

const ALL_DAY = '24:00'; // sorts after every time of the same day
const byDue = (a, b) => a.due.localeCompare(b.due)
  || (a.time ?? ALL_DAY).localeCompare(b.time ?? ALL_DAY) || a.name.localeCompare(b.name);

export function groupDeadlines(list, today, now) {
  const open = list.filter(isOpen).sort(byDue);
  return {
    late: open.filter((d) => isLate(d, today, now)),
    upcoming: open.filter((d) => !isLate(d, today, now)),
    finished: list.filter((d) => !isOpen(d)).sort((a, b) => b.doneOn.localeCompare(a.doneOn) || byDue(a, b)),
  };
}

/** The Today ruler: late, today and the next 2 days. null when there is nothing to show. */
export function rulerSlots(list, today, now) {
  const open = list.filter(isOpen).sort(byDue);
  const days = [today, addDays(today, 1), addDays(today, 2)];
  const late = open.filter((d) => isLate(d, today, now));
  const slots = [
    { key: 'late', items: late },
    ...days.map((key) => ({ key, items: open.filter((d) => d.due === key && !late.includes(d)) })),
  ];
  return slots.some((slot) => slot.items.length) ? slots : null;
}

/** A square holds 4 tiles; with more, the last spot becomes a "+N" count. */
export function slotTiles(items, max = 4) {
  if (items.length <= max) return { shown: items, more: 0 };
  return { shown: items.slice(0, max - 1), more: items.length - (max - 1) };
}

/** Finished deadlines from the last `days` days, and the older ones (both keep their order). */
export function splitFinished(finished, today, days = 30) {
  const since = addDays(today, -days);
  return { recent: finished.filter((d) => d.doneOn >= since), older: finished.filter((d) => d.doneOn < since) };
}

const pad = (n) => String(n).padStart(2, '0');
const daysInMonth = (year, month) => new Date(year, month, 0).getDate(); // month is 1–12

/**
 * The next date of a repeating deadline. `day` is the day of the month it was set on, so a deadline
 * on the 31st falls on the 28th in February and goes back to the 31st in March.
 */
export function nextDue(due, repeat, day = Number(due.slice(8))) {
  if (repeat === 'week') return addDays(due, 7);
  let year = Number(due.slice(0, 4));
  let month = Number(due.slice(5, 7));
  if (repeat === 'year') year += 1;
  else if (month === 12) { year += 1; month = 1; } else month += 1;
  return `${year}-${pad(month)}-${pad(Math.min(day, daysInMonth(year, month)))}`;
}

/** Deadlines of one month, grouped by due day: Map<dayKey, deadline[]>. */
export function monthMarks(list, month) {
  const marks = new Map();
  [...list].sort(byDue).filter((d) => d.due.startsWith(month.slice(0, 7))).forEach((d) => {
    if (!marks.has(d.due)) marks.set(d.due, []);
    marks.get(d.due).push(d);
  });
  return marks;
}

/** 'tax papers' → 'TA' */
export const monogram = (name) => [...name.replace(/[^\p{L}\p{N}]/gu, '')].slice(0, 2).join('').toLocaleUpperCase();
