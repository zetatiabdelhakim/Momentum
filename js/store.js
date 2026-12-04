// App state, persisted to localStorage. Every user change goes through commit() so it can be undone.
import { pushUndo, popUndo } from './undo.js';
import { addDays, todayKey, weekId } from './schedule.js';

const STORAGE_KEY = 'momentum';
export const SCHEMA_VERSION = 1;

const freshState = () => ({
  version: SCHEMA_VERSION,
  settings: { theme: 'dark', lang: 'en', remindersEnabled: true, lastBackup: null, backupSnoozed: null },
  tasks: [],
  logs: {},
  deadlines: [],
  dismissed: {},
  timer: null,
});

export const REPEATS = ['week', 'month', 'year'];

/** Fills in the fields older deadlines (and older backups) don't have. */
export const normalizeDeadline = (d) => ({
  color: 'slate', createdAt: d.due, note: '', repeatDay: null, spawned: null,
  ...d,
  doneOn: d.doneOn ?? null, dropped: Boolean(d.dropped), repeat: d.repeat ?? null,
});

let data = load();
const listeners = new Set();

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!saved) return freshState();
    const state = { ...freshState(), ...saved, settings: { ...freshState().settings, ...saved.settings } };
    state.deadlines = state.deadlines.map(normalizeDeadline);
    return dropOldDismissals(state);
  } catch {
    return freshState();
  }
}

/** Dismissed reminders only matter for this week (and last week's review on Monday). */
function dropOldDismissals(state) {
  const today = todayKey();
  const keep = [weekId(today), weekId(addDays(today, -7))];
  state.dismissed = Object.fromEntries(Object.entries(state.dismissed).filter(([id]) => keep.includes(id)));
  return state;
}

const save = () => localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
const emit = (event) => listeners.forEach((fn) => fn(event));
const undoableSnapshot = () => JSON.stringify({ tasks: data.tasks, logs: data.logs, deadlines: data.deadlines, timer: data.timer });

export const getData = () => data;
export const subscribe = (fn) => listeners.add(fn);

/** An undoable change. `message` is shown in the toast. */
export function commit(message, mutate) {
  pushUndo({ message, snapshot: undoableSnapshot() });
  mutate(data);
  save();
  emit({ message });
}

/** A change that is not part of undo history (settings, dismissals). */
export function update(mutate, info = '') {
  mutate(data);
  save();
  emit({ info });
}

/** A message with no data change (shown as a toast). */
export const notify = (info) => emit({ info });

export function undo() {
  const entry = popUndo();
  if (!entry) return;
  Object.assign(data, JSON.parse(entry.snapshot));
  save();
  emit({ undone: entry.message });
}

/* ---------- log helpers (used inside commit callbacks) ---------- */

export const getEntry = (state, taskId, key) => state.logs[taskId]?.[key] ?? { value: 0, note: '' };

export function setEntry(state, taskId, key, entry) {
  const taskLogs = (state.logs[taskId] ??= {});
  if (!entry.value && !entry.note) delete taskLogs[key];
  else taskLogs[key] = { value: entry.value, note: entry.note ?? '' };
}

/* ---------- backup ---------- */

export function exportState() {
  const { timer, ...rest } = data;
  return { ...rest, exportedAt: new Date().toISOString() };
}

const isDateKey = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);

function isValidTask(task) {
  return task && typeof task.id === 'string' && typeof task.name === 'string'
    && ['time', 'fraction'].includes(task.type) && ['daily', 'weekly'].includes(task.schedule)
    && Number.isFinite(task.target) && task.target > 0
    && Array.isArray(task.days) && Array.isArray(task.pauses) && isDateKey(task.createdAt);
}

const isValidDeadline = (d) => d && typeof d.id === 'string' && typeof d.name === 'string' && isDateKey(d.due)
  && (d.doneOn == null || isDateKey(d.doneOn))
  && (d.repeat == null || REPEATS.includes(d.repeat)) && (d.note == null || typeof d.note === 'string');

/** Returns { state, summary } for a valid backup, or null. */
export function parseBackup(text) {
  let backup;
  try { backup = JSON.parse(text); } catch { return null; }
  if (!backup || backup.version !== SCHEMA_VERSION || !Array.isArray(backup.tasks)) return null;
  if (!backup.tasks.every(isValidTask) || typeof backup.logs !== 'object' || !backup.logs) return null;
  const deadlines = backup.deadlines ?? []; // backups made before deadlines existed have none
  if (!Array.isArray(deadlines) || !deadlines.every(isValidDeadline)) return null;

  const dates = [
    ...backup.tasks.map((t) => t.createdAt),
    ...Object.values(backup.logs).flatMap((taskLogs) => Object.keys(taskLogs)),
  ].filter(isDateKey).sort();

  const state = {
    ...freshState(),
    settings: { ...data.settings, ...backup.settings }, // a file without settings keeps the current ones
    tasks: backup.tasks,
    logs: backup.logs,
    deadlines: deadlines.map(normalizeDeadline),
    dismissed: backup.dismissed ?? {},
  };
  return { state, summary: { tasks: backup.tasks.length, deadlines: deadlines.length, from: dates[0], to: dates.at(-1) } };
}

export function replaceState(message, next) {
  commit(message, (state) => Object.assign(state, next, { timer: null }));
}
