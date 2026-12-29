// Local calendar helpers and the per-day schedule rules.
// Dates are always local 'YYYY-MM-DD' keys, never UTC, so string comparison sorts them.

const pad = (n) => String(n).padStart(2, '0');

export const toKey = (date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

export function fromKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export const todayKey = () => toKey(new Date());

/** The local time as 'HH:MM', which sorts like a clock. */
export function nowTime() {
  const now = new Date();
  return `${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

export function addDays(key, n) {
  const date = fromKey(key);
  date.setDate(date.getDate() + n);
  return toKey(date);
}

/** 1 = Monday … 7 = Sunday */
export const weekday = (key) => ((fromKey(key).getDay() + 6) % 7) + 1;

export const weekStart = (key) => addDays(key, 1 - weekday(key));
export const weekEnd = (key) => addDays(weekStart(key), 6);
export const monthStart = (key) => `${key.slice(0, 7)}-01`;
export const yearStart = (key) => `${key.slice(0, 4)}-01-01`;
export const yearEnd = (key) => `${key.slice(0, 4)}-12-31`;

export function monthEnd(key) {
  const [y, m] = key.split('-').map(Number);
  return toKey(new Date(y, m, 0)); // day 0 of next month = last day of this one
}

export const addMonths = (key, n) => {
  const [y, m] = key.split('-').map(Number);
  return toKey(new Date(y, m - 1 + n, 1));
};

export function eachDay(from, to) {
  const days = [];
  for (let key = from; key <= to; key = addDays(key, 1)) days.push(key);
  return days;
}

/** ISO week id, e.g. '2026-W48' (weeks start Monday; week 1 holds the year's first Thursday). */
export function weekId(key) {
  const thursday = addDays(weekStart(key), 3);
  const jan1 = new Date(Number(thursday.slice(0, 4)), 0, 1);
  const dayOfYear = Math.round((fromKey(thursday) - jan1) / 864e5) + 1;
  return `${thursday.slice(0, 4)}-W${pad(Math.floor((dayOfYear - 1) / 7) + 1)}`;
}

export const isPaused = (task, key) =>
  task.pauses.some((p) => p.from <= key && (!p.to || key <= p.to));

export const currentPause = (task, key) =>
  task.pauses.find((p) => p.from <= key && (!p.to || key <= p.to)) ?? null;

export const isActive = (task, key) => key >= task.createdAt && !isPaused(task, key);

/**
 * A plan is what a task asks for: { schedule, target, days, dayTargets }.
 * The task itself holds the current one; `task.past` holds older ones, oldest first, each valid through `until`.
 */
export const planOn = (task, key) => task.past?.find((plan) => key <= plan.until) ?? task;

/** A per-day task's target on one date, 0 on days off. `dayTargets` (Monday first) overrides the single target. */
export function targetOn(task, key) {
  const plan = planOn(task, key);
  if (plan.dayTargets) return plan.dayTargets[weekday(key) - 1];
  return plan.days.includes(weekday(key)) ? plan.target : 0;
}

export const isScheduled = (task, key) =>
  planOn(task, key).schedule === 'weekly' || targetOn(task, key) > 0;

const planOf = ({ schedule, target, days, dayTargets = null }) => ({ schedule, target, days, dayTargets });
const samePlan = (a, b) => JSON.stringify(planOf(a)) === JSON.stringify(planOf(b));

/**
 * The past plans to store when `task` is changed to `next` today, so finished days keep the target they had.
 * A new per-day plan counts from today; a new weekly goal from this Monday, so the week is never half old, half new.
 */
export function pastPlans(task, next, today) {
  const until = addDays(next.schedule === 'weekly' ? weekStart(today) : today, -1);
  if (until < task.createdAt) return [];
  const past = (task.past ?? []).filter((plan) => plan.until < until);
  const old = planOn(task, until);
  return samePlan(old, next) ? past : [...past, { until, ...planOf(old) }];
}

/** The amount a task asks for on one day. Per-week targets spread evenly: target ÷ 7 per active day. */
export function expectedOn(task, key) {
  if (!isActive(task, key)) return 0;
  const plan = planOn(task, key);
  return plan.schedule === 'weekly' ? plan.target / 7 : targetOn(task, key);
}
