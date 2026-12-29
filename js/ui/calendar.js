// Month calendar of dots for one task, and the sheet for editing a single day.
import { commit, getData, getEntry, setEntry } from '../store.js';
import {
  addMonths, eachDay, expectedOn, isActive, isScheduled, monthEnd, monthStart, planOn, targetOn,
  weekEnd, weekStart, weekday,
} from '../schedule.js';
import { dayLevel, done, expected, percent, taskPeriodPercents } from '../stats.js';
import { formatDate, t, weekdayNames } from '../i18n.js';
import { formatPercent, formatWithUnit } from '../format.js';
import { dot, esc, icon, percentNum, quickButtons, segLine, signToggle, taskVar } from './parts.js';
import { openSheet, sheetHeader } from './sheet.js';

let shown = { taskId: null, month: null };

export function calendarCard(task, logs, today) {
  if (shown.taskId !== task.id) shown = { taskId: task.id, month: monthStart(today) };
  const { month } = shown;
  const { soFar, whole } = taskPeriodPercents(task, logs, 'month', today, month);
  const isCurrent = month === monthStart(today);
  const blanks = '<span class="cal-blank"></span>'.repeat(weekday(month) - 1);
  const days = eachDay(month, monthEnd(month)).map((day) => dayCell(task, logs, day, today)).join('');
  const heads = weekdayNames('narrow').map((name) => `<span class="cal-head" aria-hidden="true">${name}</span>`).join('');

  return `
    <section class="card calendar" style="${taskVar(task)}">
      <div class="card-head">
        <h2 class="cal-title">${formatDate(month, { month: 'long', year: 'numeric' })}</h2>
        <div class="cal-nav">
          <button class="icon-btn" data-action="cal-move" data-step="-1" data-key="cal-prev"
            ${month <= monthStart(task.createdAt) ? 'disabled' : ''} aria-label="${t('calendar.previous')}">${icon('back')}</button>
          <button class="icon-btn" data-action="cal-move" data-step="1" data-key="cal-next"
            ${isCurrent ? 'disabled' : ''} aria-label="${t('calendar.next')}">${icon('next')}</button>
        </div>
      </div>
      <div class="cal-stats">
        <p class="hero hero-m">${percentNum(soFar, 'cal-sofar')}</p>
        <p class="muted small num">${isCurrent ? t('calendar.soFar') : ''}<br>${t('calendar.whole', { value: formatPercent(whole) })}</p>
      </div>
      <div class="cal-grid">${heads}${blanks}${days}</div>
    </section>`;
}

function dayCell(task, logs, day, today) {
  const level = dayLevel(task, logs, day, today);
  const entry = logs[task.id]?.[day];
  const locked = level.kind === 'before' || level.kind === 'future';
  const label = `${formatDate(day, { weekday: 'long', day: 'numeric', month: 'long' })}${entry ? `, ${formatWithUnit(task, entry.value)}` : ''}`;
  const classes = ['cal-day', `is-${level.kind}`, day === today ? 'is-today' : ''].join(' ');
  return `
    <button class="${classes}" data-action="open-day" data-task="${task.id}" data-date="${day}" data-key="day-${day}"
      ${locked ? 'disabled' : ''} aria-label="${esc(label)}">
      <span class="cal-num num">${Number(day.slice(8))}</span>
      ${dot(level)}
      ${entry?.note ? '<span class="note-mark" aria-hidden="true"></span>' : ''}
    </button>`;
}

/* ---------- day sheet ---------- */

function dayContext(task, logs, date) {
  if (!isActive(task, date)) return { text: t('day.paused'), pct: null };
  if (planOn(task, date).schedule === 'weekly') {
    const from = weekStart(date);
    const to = weekEnd(date);
    const weekDone = done(task, logs, from, to);
    const weekExpected = expected(task, from, to);
    return {
      text: t('day.week', { done: formatWithUnit(task, weekDone), target: formatWithUnit(task, weekExpected) }),
      pct: percent(weekDone, weekExpected),
    };
  }
  if (!isScheduled(task, date)) return { text: t('day.unscheduled'), pct: null };
  return {
    text: t('day.target', { target: formatWithUnit(task, targetOn(task, date)) }),
    pct: percent(logs[task.id]?.[date]?.value ?? 0, expectedOn(task, date)),
  };
}

function daySheet(taskId, date) {
  const { tasks, logs } = getData();
  const task = tasks.find((x) => x.id === taskId);
  if (!task) return '';
  const entry = getEntry(getData(), taskId, date);
  const context = dayContext(task, logs, date);

  return `
    ${sheetHeader(formatDate(date, { weekday: 'long', day: 'numeric', month: 'long' }), esc(task.name))}
    <div class="sheet-body" style="${taskVar(task)}">
      <div class="day-value" data-live="value">
        <p class="hero hero-m num">${formatWithUnit(task, entry.value)}</p>
        <p class="muted small num">${context.text}${context.pct === null ? '' : ` · ${formatPercent(context.pct)}%`}</p>
        ${segLine(context.pct)}
      </div>
      <div class="sheet-quick" data-live="quick">${signToggle('sheet')}${quickButtons(task, date, 'sheet')}</div>
      <label class="field">
        <span class="field-label">${t('day.note')}</span>
        <textarea id="day-note" rows="2" maxlength="140" placeholder="${t('day.notePlaceholder')}">${esc(entry.note)}</textarea>
      </label>
    </div>
    <footer class="sheet-actions">
      <button class="btn btn-primary" data-action="close-sheet">${t('common.done')}</button>
    </footer>`;
}

function saveNote(taskId, date) {
  const field = document.getElementById('day-note');
  const task = getData().tasks.find((x) => x.id === taskId);
  const entry = getEntry(getData(), taskId, date);
  if (!field || !task || field.value.trim() === entry.note) return;
  const note = field.value.trim();
  const message = t('toast.note', { name: task.name, date: formatDate(date, { day: 'numeric', month: 'short' }) });
  commit(message, (state) => setEntry(state, taskId, date, { ...getEntry(state, taskId, date), note }));
}

export function openDaySheet(taskId, date) {
  openSheet(() => daySheet(taskId, date), () => saveNote(taskId, date));
}

export const calendarActions = {
  'cal-move': (el) => {
    shown.month = addMonths(shown.month, Number(el.dataset.step));
    return true;
  },
  'open-day': (el) => openDaySheet(el.dataset.task, el.dataset.date),
};
