// Tasks list: active, paused and archived.
import { getData } from '../store.js';
import { addDays, eachDay, isPaused, todayKey, weekStart } from '../schedule.js';
import { dayLevel } from '../stats.js';
import { t } from '../i18n.js';
import { dot, esc, icon, taskVar } from './parts.js';
import { pauseText, scheduleText } from './task.js';

export function renderTasks() {
  const { tasks, logs } = getData();
  const today = todayKey();
  const archived = tasks.filter((task) => task.archived);
  const paused = tasks.filter((task) => !task.archived && isPaused(task, today));
  const active = tasks.filter((task) => !task.archived && !isPaused(task, today));
  const row = (task) => taskRow(task, logs, today);

  return `
    <header class="page-head page-head-split">
      <h1 class="page-title">${t('nav.tasks')}</h1>
      <button class="btn btn-primary" data-action="new-task">${icon('plus')}${t('tasks.new')}</button>
    </header>
    <section class="list-section">
      <h2 class="section-title">${t('tasks.active')}</h2>
      ${active.length ? `<ul class="list card">${active.map(row).join('')}</ul>` : `<p class="muted">${t('tasks.noActive')}</p>`}
    </section>
    ${paused.length ? `
      <section class="list-section">
        <h2 class="section-title">${t('tasks.paused')}</h2>
        <ul class="list card">${paused.map(row).join('')}</ul>
      </section>` : ''}
    ${archived.length ? `
      <section class="list-section">
        <h2 class="section-title">${t('tasks.archived')}</h2>
        <ul class="list card">${archived.map((task) => archivedRow(task)).join('')}</ul>
      </section>` : ''}`;
}

function taskRow(task, logs, today) {
  const week = eachDay(weekStart(today), addDays(weekStart(today), 6));
  const note = pauseText(task, today);
  return `
    <li style="${taskVar(task)}">
      <a class="row" href="#/task/${task.id}">
        <span class="row-bar" aria-hidden="true"></span>
        <span class="row-text">
          <span class="row-title">${esc(task.name)}</span>
          <span class="muted small">${note || scheduleText(task)}</span>
        </span>
        <span class="mini-week" aria-hidden="true">${week.map((day) => dot(dayLevel(task, logs, day, today))).join('')}</span>
        ${icon('next')}
      </a>
    </li>`;
}

function archivedRow(task) {
  return `
    <li style="${taskVar(task)}">
      <div class="row">
        <span class="row-bar" aria-hidden="true"></span>
        <a class="row-text" href="#/task/${task.id}">
          <span class="row-title">${esc(task.name)}</span>
          <span class="muted small">${scheduleText(task)}</span>
        </a>
        <button class="btn btn-small" data-action="restore" data-task="${task.id}">${t('task.restore')}</button>
        <button class="btn btn-small btn-danger" data-action="delete" data-task="${task.id}">${t('task.delete')}</button>
      </div>
    </li>`;
}
