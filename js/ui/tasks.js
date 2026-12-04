// Tasks list: active, paused and archived, with select mode for acting on several at once.
import { getData } from '../store.js';
import { addDays, eachDay, isPaused, todayKey, weekStart } from '../schedule.js';
import { dayLevel } from '../stats.js';
import { t } from '../i18n.js';
import { dot, esc, icon, taskVar } from './parts.js';
import { pauseText, scheduleText } from './task.js';
import {
  isLocked, isPicked, isSelecting, selectAttrs, selectBar, selectBox, selectButton, selectedGroup,
} from './select.js';

const SCOPE = 'tasks';
const BAR_ACTIONS = {
  active: [['tasks-pause', 'select.pause'], ['tasks-archive', 'select.archive']],
  paused: [['tasks-resume', 'select.resume'], ['tasks-archive', 'select.archive']],
  archived: [['tasks-restore', 'select.restore'], ['tasks-delete', 'select.delete', true]],
};

export function renderTasks() {
  const { tasks, logs } = getData();
  const today = todayKey();
  const archived = tasks.filter((task) => task.archived);
  const paused = tasks.filter((task) => !task.archived && isPaused(task, today));
  const active = tasks.filter((task) => !task.archived && !isPaused(task, today));
  const selecting = isSelecting(SCOPE);
  const section = (group, list, rowOf, empty = '') => {
    const locked = isLocked(SCOPE, group);
    if (!list.length && !empty) return '';
    return `
      <section class="list-section${locked ? ' is-locked' : ''}" ${locked ? 'inert' : ''}>
        <h2 class="section-title">${t(`tasks.${group}`)}</h2>
        ${list.length ? `<ul class="list card">${list.map(rowOf).join('')}</ul>` : `<p class="muted">${empty}</p>`}
      </section>`;
  };
  const groups = [['active', active], ['paused', paused], ['archived', archived]]
    .map(([group, list]) => [group, list.map((task) => task.id)]);
  const actions = (BAR_ACTIONS[selectedGroup()] ?? []).map(([action, label, danger]) => ({ action, label: t(label), danger }));

  return `
    <header class="page-head page-head-split">
      <h1 class="page-title">${t('nav.tasks')}</h1>
      <div class="head-tools">
        ${tasks.length ? selectButton(SCOPE, groups) : ''}
        ${selecting ? '' : `<button class="btn btn-primary head-new" data-action="new-task">${icon('plus')}<span class="head-new-label">${t('tasks.new')}</span></button>`}
      </div>
    </header>
    ${section('active', active, (task) => taskRow(task, logs, today, 'active'), t('tasks.noActive'))}
    ${section('paused', paused, (task) => taskRow(task, logs, today, 'paused'))}
    ${section('archived', archived, archivedRow)}
    ${selecting ? selectBar(actions) : ''}`;
}

function taskRow(task, logs, today, group) {
  const week = eachDay(weekStart(today), addDays(weekStart(today), 6));
  const note = pauseText(task, today);
  const inner = `
    <span class="row-bar" aria-hidden="true"></span>
    <span class="row-text">
      <span class="row-title">${esc(task.name)}</span>
      <span class="muted small">${note || scheduleText(task)}</span>
    </span>
    <span class="mini-week" aria-hidden="true">${week.map((day) => dot(dayLevel(task, logs, day, today))).join('')}</span>`;
  if (isSelecting(SCOPE)) {
    return `
      <li style="${taskVar(task)}"${isPicked(task.id) ? ' class="is-picked"' : ''}>
        <button class="row select-row" ${selectAttrs(task.id, group, esc(task.name))}>${selectBox(task.id)}${inner}</button>
      </li>`;
  }
  return `
    <li style="${taskVar(task)}">
      <a class="row" href="#/task/${task.id}">${inner}${icon('next')}</a>
    </li>`;
}

function archivedRow(task) {
  if (isSelecting(SCOPE)) {
    return `
      <li style="${taskVar(task)}"${isPicked(task.id) ? ' class="is-picked"' : ''}>
        <button class="row select-row" ${selectAttrs(task.id, 'archived', esc(task.name))}>${selectBox(task.id)}
          <span class="row-bar" aria-hidden="true"></span>
          <span class="row-text">
            <span class="row-title">${esc(task.name)}</span>
            <span class="muted small">${scheduleText(task)}</span>
          </span>
        </button>
      </li>`;
  }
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
