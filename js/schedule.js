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

export const isScheduled = (task, key) =>
  task.schedule === 'weekly' || task.days.includes(weekday(key));

/** The amount a task asks for on one day. Per-week targets spread evenly: target ÷ 7 per active day. */
export function expectedOn(task, key) {
  if (!isActive(task, key)) return 0;
  if (task.schedule === 'weekly') return task.target / 7;
  return isScheduled(task, key) ? task.target : 0;
}
