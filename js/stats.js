// Pure progress maths. Every function takes `today` explicitly so it is easy to test.
import {
  addDays, eachDay, expectedOn, isActive, isScheduled, monthEnd, monthStart, planOn, targetOn,
  weekEnd, weekId, weekStart, weekday, yearEnd, yearStart,
} from './schedule.js';

const EPSILON = 0.01; // absorbs float noise from per-week targets divided by 7

export const sum = (values) => values.reduce((a, b) => a + b, 0);

export const logValue = (logs, task, key) => logs[task.id]?.[key]?.value ?? 0;

export const expected = (task, from, to) =>
  sum(eachDay(from, to).map((key) => expectedOn(task, key)));

/** Everything logged in the range counts, even on unscheduled days. */
export const done = (task, logs, from, to) =>
  sum(Object.entries(logs[task.id] ?? {})
    .filter(([key]) => key >= from && key <= to)
    .map(([, entry]) => entry.value));

/** Uncapped percentage, or null when nothing was expected. */
export const percent = (doneAmount, expectedAmount) =>
  expectedAmount > EPSILON ? (doneAmount / expectedAmount) * 100 : null;

export const taskPercent = (task, logs, from, to) =>
  percent(done(task, logs, from, to), expected(task, from, to));

/** Each task counts up to 100%, with equal weight, so one overachiever can't hide a neglected task. */
export function overallPercent(tasks, logs, from, to) {
  const values = tasks
    .filter((task) => !task.archived)
    .map((task) => taskPercent(task, logs, from, to))
    .filter((value) => value !== null);
  return values.length ? sum(values.map((v) => Math.min(v, 100))) / values.length : null;
}

const PERIODS = {
  week: [weekStart, weekEnd],
  month: [monthStart, monthEnd],
  year: [yearStart, yearEnd],
};

/** { from, to } for the whole period around `today`. */
export function periodRange(period, today) {
  const [start, end] = PERIODS[period];
  return { from: start(today), to: end(today) };
}

/** Big number: progress so far (expected up to today). Small number: progress over the whole period. */
export function periodPercents(tasks, logs, period, today) {
  const { from, to } = periodRange(period, today);
  return {
    soFar: overallPercent(tasks, logs, from, today),
    whole: overallPercent(tasks, logs, from, to),
  };
}

export function taskPeriodPercents(task, logs, period, today, anchor = today) {
  const { from, to } = periodRange(period, anchor);
  const soFarEnd = today < to ? today : to;
  return {
    soFar: today < from ? null : taskPercent(task, logs, from, soFarEnd),
    whole: taskPercent(task, logs, from, to),
  };
}

/**
 * How far behind the task is this week, as of today.
 * Past days owe their expected amount; today's log first covers today's own share,
 * and only the surplus pays back earlier days. Making up later in the week clears it.
 */
export function weekDeficit(task, logs, today) {
  const start = weekStart(today);
  if (start === today) return 0;
  // Days from before a switch to "per day" belonged to a weekly goal, so they owe nothing.
  const days = eachDay(start, addDays(today, -1)).filter((key) => planOn(task, key).schedule === 'daily');
  const owed = sum(days.map((key) => expectedOn(task, key) - logValue(logs, task, key)));
  const surplusToday = Math.max(0, logValue(logs, task, today) - expectedOn(task, today));
  const deficit = owed - surplusToday;
  return deficit > EPSILON ? deficit : 0;
}

/** Past scheduled days this week that fell short of the target (per-day tasks only). */
export function shortDays(task, logs, today) {
  if (task.schedule !== 'daily') return [];
  return eachDay(weekStart(today), addDays(today, -1))
    .filter((key) => planOn(task, key).schedule === 'daily' && logValue(logs, task, key) < expectedOn(task, key));
}

/** Everything a task card needs to describe today. */
export function todayStatus(task, logs, today) {
  const from = weekStart(today);
  const to = weekEnd(today);
  const weekExpected = expected(task, from, to);
  const weekDone = done(task, logs, from, to);
  // A weekly goal can be met on any day, so it is never "behind"; only the suggestion guides it.
  const deficit = task.schedule === 'daily' ? weekDeficit(task, logs, today) : 0;
  const missed = shortDays(task, logs, today);
  const wholeSessions = missed.length > 0 && Math.abs(deficit - sum(missed.map((key) => expectedOn(task, key)))) < EPSILON;
  const doneToday = logValue(logs, task, today);
  const left = Math.max(0, weekExpected - weekDone);
  // Today's fair share of what was left this morning, minus what is already logged today.
  const leftThisMorning = Math.max(0, weekExpected - (weekDone - doneToday));
  const daysLeft = eachDay(today, to).filter((key) => isActive(task, key)).length;
  const suggest = daysLeft ? leftThisMorning / daysLeft - doneToday : 0;

  return {
    scheduledToday: task.schedule === 'daily' && isScheduled(task, today) && isActive(task, today),
    targetToday: task.schedule === 'daily' ? targetOn(task, today) : 0,
    doneToday,
    weekDone,
    weekExpected,
    weekPercent: percent(weekDone, weekExpected),
    left: left > EPSILON ? left : 0,
    suggestToday: suggest > EPSILON ? suggest : 0,
    deficit,
    missedDays: wholeSessions ? missed : null,
  };
}

/**
 * The battery row on Today.
 * needs: daily tasks scheduled today, plus on Sunday the weekly goals still open that morning.
 * optional: on the other days, weekly tasks with a suggested amount for today.
 * Finished needs stay at 100 so the row shows the day filling up.
 */
export function todayNeeds(tasks, logs, today) {
  const needs = [];
  const optional = [];
  tasks.filter((task) => !task.archived && isActive(task, today)).forEach((task) => {
    const s = todayStatus(task, logs, today);
    if (task.schedule === 'daily') {
      if (s.scheduledToday) needs.push(need(task, s.doneToday, s.targetToday));
    } else if (today !== weekEnd(today)) {
      if (s.suggestToday) optional.push({ task, amount: s.suggestToday });
    } else if (s.weekExpected - (s.weekDone - s.doneToday) > EPSILON) {
      needs.push(need(task, s.weekDone, s.weekExpected));
    }
  });
  return { needs, optional };
}

function need(task, doneAmount, target) {
  const left = target - doneAmount;
  if (left <= EPSILON) return { task, percent: 100, left: 0 };
  // Never rounds up to "100%" while something is left.
  return { task, percent: Math.min(99, percent(doneAmount, target)), left };
}

/** Columns for `count` batteries with at most `max` per row: 6 becomes 3 + 3, not 5 + 1. */
export const needColumns = (count, max) => (count <= max ? count : Math.ceil(count / Math.ceil(count / max)));

/**
 * How full one day's dot is.
 * kind: 'before' (pre-creation), 'paused', 'future', 'off' (unscheduled or weekly, nothing logged), 'day'.
 * ratio: logged ÷ that day's share (per-week tasks use target ÷ 7), uncapped.
 */
export function dayLevel(task, logs, key, today) {
  if (key < task.createdAt) return { kind: 'before', ratio: 0 };
  const value = logValue(logs, task, key);
  const plan = planOn(task, key);
  const weekly = plan.schedule === 'weekly';
  const share = weekly ? plan.target / 7 : targetOn(task, key) || plan.target;
  if (!isActive(task, key)) return { kind: 'paused', ratio: value / share };
  if (key > today) return { kind: 'future', ratio: 0 };
  // An empty day on a weekly task is not a miss: the week can still be met.
  if ((weekly || !isScheduled(task, key)) && !value) return { kind: 'off', ratio: 0 };
  return { kind: 'day', ratio: value / share };
}

/** Shown on Sunday (this week) and on Monday (the week just finished). */
export function weeklyReview(tasks, logs, today) {
  const day = weekday(today);
  if (day !== 7 && day !== 1) return null;
  const anchor = day === 7 ? today : addDays(today, -1);
  const from = weekStart(anchor);
  const to = weekEnd(anchor);
  const active = tasks.filter((task) => !task.archived);
  const ranked = active
    .map((task) => ({ task, percent: taskPercent(task, logs, from, to) }))
    .filter((row) => row.percent !== null)
    .sort((a, b) => b.percent - a.percent);
  if (!ranked.length) return null;

  return {
    weekId: weekId(from),
    from,
    to,
    overall: overallPercent(active, logs, from, to),
    best: ranked[0],
    weakest: ranked.length > 1 ? ranked.at(-1) : null,
    minutes: sum(active.filter((t) => t.type === 'time').map((t) => done(t, logs, from, to))),
  };
}
