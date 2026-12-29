// The saved data's version: bringing older data up to date, and checking tasks from a backup. Pure.
import { MAX_QUICK } from './amounts.js';

export const SCHEMA_VERSION = 2;

/** Fills in the fields older tasks don't have. */
export const normalizeTask = (task) => ({ dayTargets: null, quick: null, past: [], ...task });

/** Version 1 stored fractions in 12ths; version 2 uses 24ths, so that ⅛ is exact. Returns a new state. */
export function migrate(state) {
  if (state.version !== 1) return { ...state, tasks: state.tasks.map(normalizeTask) };
  const fractions = new Set(state.tasks.filter((task) => task.type === 'fraction').map((task) => task.id));
  const double = (entries) => Object.fromEntries(
    Object.entries(entries).map(([day, entry]) => [day, { ...entry, value: entry.value * 2 }]),
  );
  return {
    ...state,
    version: SCHEMA_VERSION,
    tasks: state.tasks.map((task) => normalizeTask(fractions.has(task.id) ? { ...task, target: task.target * 2 } : task)),
    logs: Object.fromEntries(Object.entries(state.logs).map(([id, days]) => [id, fractions.has(id) ? double(days) : days])),
  };
}

/* ---------- checks for imported files ---------- */

export const isDateKey = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
export const isTime = (value) => typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
const isAmount = (value) => Number.isFinite(value) && value > 0;

const isValidDayTargets = (list) => list == null
  || (Array.isArray(list) && list.length === 7 && list.every((n) => n === 0 || isAmount(n)) && list.some(isAmount));

const isValidQuick = (list) => list == null
  || (Array.isArray(list) && list.length > 0 && list.length <= MAX_QUICK && list.every(isAmount));

const isValidPlan = (plan) => Boolean(plan) && ['daily', 'weekly'].includes(plan.schedule)
  && isAmount(plan.target) && Array.isArray(plan.days) && isValidDayTargets(plan.dayTargets);

export function isValidTask(task) {
  return isValidPlan(task) && typeof task.id === 'string' && typeof task.name === 'string'
    && ['time', 'fraction'].includes(task.type) && isValidQuick(task.quick)
    && Array.isArray(task.pauses) && isDateKey(task.createdAt)
    && (task.past == null || (Array.isArray(task.past) && task.past.every((p) => isValidPlan(p) && isDateKey(p.until))));
}
