// Task detail, the create/edit form, pausing, archiving and deleting.
import { commit, getData } from '../store.js';
import { addDays, currentPause, eachDay, pastPlans, todayKey, weekEnd, weekStart } from '../schedule.js';
import { ONE, dayGroups } from '../amounts.js';
import { dayLevel, done, expected, taskPercent } from '../stats.js';
import { formatDate, t, weekdayNames } from '../i18n.js';
import { formatFraction, formatValue, formatWithUnit } from '../format.js';
import { COLORS, colorField, esc, icon, percentNum, radio, taskVar } from './parts.js';
import { calendarCard } from './calendar.js';
import { dayEditor, quickField, readPlan, startDraft, syncPlan, twoLetters } from './planfields.js';
import { closeSheet, confirmSheet, openSheet, sheetHeader } from './sheet.js';
import { endSelect, pickedIds, takeSelection } from './select.js';

const ALL_DAYS = [1, 2, 3, 4, 5, 6, 7];
const FRACTION_PARTS = [0, 3, 6, 8, 12, 16, 18]; // 24ths: —, ⅛, ¼, ⅓, ½, ⅔, ¾

/** The usual parts, plus the task's own when it is a less common one (day-by-day steps can reach any). */
const partOptions = (part) => [...new Set([...FRACTION_PARTS, part])].sort((a, b) => a - b);

const findTask = (id) => getData().tasks.find((task) => task.id === id);
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

/** [1, 2, 3, 4, 5] → 'Mon–Fri', [2, 6] → 'Tue, Sat' */
function dayRange(days, names) {
  const inRow = days.length > 2 && days.at(-1) - days[0] === days.length - 1;
  return inRow ? `${names[days[0] - 1]}–${names[days.at(-1) - 1]}` : days.map((d) => names[d - 1]).join(', ');
}

/** '1h Mon–Fri · 2h Sat', or the smallest and largest day when there are many different ones. */
function variedText(task, names) {
  const groups = dayGroups(task.dayTargets);
  if (groups.length <= 2) return groups.map(({ amount, days }) => `${formatWithUnit(task, amount)} ${dayRange(days, names)}`).join(' · ');
  const amounts = groups.map(({ amount }) => amount);
  return t('schedule.varies', {
    from: formatValue(task, Math.min(...amounts)),
    to: formatWithUnit(task, Math.max(...amounts)),
    total: formatWithUnit(task, task.dayTargets.reduce((a, b) => a + b, 0)),
  });
}

export function scheduleText(task) {
  const amount = formatWithUnit(task, task.target);
  if (task.schedule === 'weekly') return t('schedule.perWeek', { amount });
  const names = weekdayNames('short');
  if (task.dayTargets) return variedText(task, names);
  const days = task.days.length === 7 ? t('schedule.everyDay') : task.days.map((d) => names[d - 1]).join(', ');
  return `${t('schedule.perDay', { amount })} · ${days}`;
}

export function pauseText(task, today) {
  const pause = currentPause(task, today);
  if (!pause) return '';
  return pause.to
    ? t('task.pausedUntil', { date: formatDate(addDays(pause.to, 1), { day: 'numeric', month: 'long' }) })
    : t('task.paused');
}

/* ---------- detail ---------- */

export function renderTaskDetail(id) {
  const task = findTask(id);
  if (!task) return `<p class="muted">${t('task.missing')}</p><a class="btn" href="#/tasks">${t('nav.tasks')}</a>`;
  const { logs } = getData();
  const today = todayKey();
  const status = task.archived ? t('task.archived') : pauseText(task, today);

  return `
    <a class="back-link" href="#/tasks">${icon('back')}${t('nav.tasks')}</a>
    <header class="detail-head" style="${taskVar(task)}">
      <span class="detail-bar" aria-hidden="true"></span>
      <div>
        <h1 class="page-title">${esc(task.name)}</h1>
        <p class="muted">${scheduleText(task)}</p>
        ${status ? `<p class="badge">${status}</p>` : ''}
      </div>
    </header>
    <div class="detail-grid">
      ${weekLine(task, logs, today)}
      ${calendarCard(task, logs, today)}
      ${detailActions(task, today)}
    </div>`;
}

function weekLine(task, logs, today) {
  const from = weekStart(today);
  const to = weekEnd(today);
  const names = weekdayNames('narrow');
  const segments = eachDay(from, to).map((day, i) => {
    const { kind, ratio } = dayLevel(task, logs, day, today);
    return `<span class="wk-seg is-${kind}${ratio >= 1 ? ' is-full' : ''}${ratio <= 0 ? ' is-empty' : ''}${day === today ? ' is-today' : ''}"
      style="--level:${Math.min(ratio, 1).toFixed(2)}"><i></i><span class="micro">${names[i]}</span></span>`;
  }).join('');

  return `
    <section class="card" style="${taskVar(task)}">
      <div class="card-head"><h2 class="eyebrow">${t('dashboard.thisWeek')}</h2></div>
      <p class="hero hero-m">${percentNum(taskPercent(task, logs, from, to), `wk-${task.id}`)}</p>
      <p class="muted small num">${t('task.weekDone', { done: formatWithUnit(task, done(task, logs, from, to)), target: formatWithUnit(task, expected(task, from, to)) })}</p>
      <div class="wk-line" aria-hidden="true">${segments}</div>
    </section>`;
}

function detailActions(task, today) {
  if (task.archived) {
    return `
      <section class="card actions">
        <button class="btn" data-action="restore" data-task="${task.id}">${t('task.restore')}</button>
        <button class="btn btn-danger" data-action="delete" data-task="${task.id}">${t('task.delete')}</button>
      </section>`;
  }
  const paused = Boolean(currentPause(task, today));
  return `
    <section class="card actions">
      <button class="btn" data-action="edit-task" data-task="${task.id}">${t('task.edit')}</button>
      <button class="btn" data-action="${paused ? 'resume' : 'pause'}" data-task="${task.id}" data-key="pause">
        ${t(paused ? 'task.resume' : 'task.pause')}</button>
      <label class="switch-row">
        <span>${t('task.reminders')}</span>
        <input type="checkbox" class="switch" role="switch" data-change="task-reminders" data-task="${task.id}"
          ${task.remindersOn ? 'checked' : ''}>
      </label>
      <button class="btn btn-quiet" data-action="archive" data-task="${task.id}">${t('task.archive')}</button>
    </section>`;
}

/* ---------- create / edit form ---------- */

function taskForm(id) {
  const task = id ? findTask(id) : null;
  if (id && !task) return '';
  const value = task ?? {
    name: '', color: COLORS[getData().tasks.length % COLORS.length], type: 'time', unit: '',
    target: 60, schedule: 'daily', days: ALL_DAYS, dayTargets: null, remindersOn: true,
  };
  const varies = Boolean(value.dayTargets);
  const hasPast = Boolean(task && task.createdAt < todayKey());
  const typeLocked = Boolean(task && Object.keys(getData().logs[task.id] ?? {}).length);
  const isTime = value.type === 'time';
  const dayLabels = weekdayNames('short').map(twoLetters);
  const longNames = weekdayNames('long');

  return `
    <form class="task-form" data-form="task" data-id="${id ?? ''}" style="${taskVar(value)}" novalidate>
      ${sheetHeader(t(task ? 'form.editTitle' : 'form.newTitle'))}
      <div class="sheet-body" data-change="task-form">
        <label class="field">
          <span class="field-label">${t('form.name')}</span>
          <input name="name" maxlength="40" required value="${esc(value.name)}" placeholder="${t('form.namePlaceholder')}" ${task ? '' : 'data-autofocus'}>
        </label>

        ${colorField(value.color)}

        <fieldset class="field">
          <legend class="field-label">${t('form.type')}</legend>
          <div class="segmented segmented-radio">
            ${radio('type', 'time', t('form.time'), isTime, typeLocked)}
            ${radio('type', 'fraction', t('form.fraction'), !isTime, typeLocked)}
          </div>
          ${typeLocked ? `<p class="hint">${t('form.typeLocked')}</p>` : ''}
        </fieldset>

        <fieldset class="field">
          <legend class="field-label">${t('form.schedule')}</legend>
          <div class="segmented segmented-radio">
            ${radio('schedule', 'daily', t('form.perDay'), value.schedule === 'daily')}
            ${radio('schedule', 'weekly', t('form.perWeek'), value.schedule === 'weekly')}
          </div>
          <p class="hint only-weekly">${t('form.weeklyHint')}</p>
        </fieldset>

        <fieldset class="field">
          <legend class="field-label">${t('form.target')}</legend>
          <div class="segmented segmented-radio only-daily">
            ${radio('varies', '0', t('form.sameTarget'), !varies)}
            ${radio('varies', '1', t('form.dayByDay'), varies)}
          </div>
          <div class="inline-fields only-time only-same">
            <label class="unit-input"><input type="number" name="hours" min="0" max="24" inputmode="numeric"
              value="${isTime ? Math.floor(value.target / 60) : 1}"><span>${t('form.hours')}</span></label>
            <label class="unit-input"><input type="number" name="minutes" min="0" max="59" step="5" inputmode="numeric"
              value="${isTime ? value.target % 60 : 0}"><span>${t('form.minutes')}</span></label>
          </div>
          <div class="inline-fields only-fraction">
            <input type="number" name="whole" min="0" max="99" inputmode="numeric" aria-label="${t('form.whole')}"
              value="${isTime ? 1 : Math.floor(value.target / ONE)}" class="only-same">
            <select name="part" class="only-same" aria-label="${t('form.part')}">
              ${partOptions(isTime ? 0 : value.target % ONE).map((p) => `<option value="${p}" ${!isTime && value.target % ONE === p ? 'selected' : ''}>${p ? formatFraction(p) : '—'}</option>`).join('')}
            </select>
            <input name="unit" maxlength="20" value="${esc(value.unit)}" placeholder="${t('form.unitPlaceholder')}" aria-label="${t('form.unit')}">
          </div>
          <div class="weekdays only-daily only-same">
            ${ALL_DAYS.map((d) => `
              <label title="${longNames[d - 1]}"><input type="checkbox" name="days" value="${d}" ${value.days.includes(d) ? 'checked' : ''}
                aria-label="${longNames[d - 1]}"><span>${dayLabels[d - 1]}</span></label>`).join('')}
          </div>
          <div class="day-editor only-daily only-varies" data-part="days" data-type="${value.type}">${dayEditor(value.unit)}</div>
          ${hasPast ? `<p class="hint only-daily">${t('form.fromToday')}</p><p class="hint only-weekly">${t('form.fromThisWeek')}</p>` : ''}
        </fieldset>

        <div class="field" data-part="quick">${quickField()}</div>

        <label class="switch-row">
          <span>${t('task.reminders')}</span>
          <input type="checkbox" class="switch" role="switch" name="remindersOn" ${value.remindersOn ? 'checked' : ''}>
        </label>
        <p class="form-error" role="alert"></p>
      </div>
      <footer class="sheet-actions">
        <button type="button" class="btn" data-action="close-sheet">${t('common.cancel')}</button>
        <button type="submit" class="btn btn-primary">${t(task ? 'common.save' : 'form.create')}</button>
      </footer>
    </form>`;
}

function readForm(form) {
  const f = new FormData(form);
  const existing = findTask(form.dataset.id);
  const type = f.get('type') ?? existing.type; // disabled radios are not submitted
  return {
    name: f.get('name').trim(),
    color: f.get('color'),
    type,
    unit: type === 'fraction' ? f.get('unit').trim() : '',
    schedule: f.get('schedule'),
    ...readPlan(form),
    remindersOn: f.has('remindersOn'),
  };
}

function formError(fields) {
  if (!fields.name) return t('form.errorName');
  if (!(fields.target > 0)) return t('form.errorTarget');
  if (!fields.days.length) return t('form.errorDays');
  return '';
}

function saveTask(form) {
  const fields = readForm(form);
  const error = formError(fields);
  if (error) {
    form.querySelector('.form-error').textContent = error;
    return;
  }
  const id = form.dataset.id;
  closeSheet();
  commit(t(id ? 'toast.taskUpdated' : 'toast.taskCreated', { name: fields.name }), (state) => {
    if (!id) {
      state.tasks.push({ id: newId(), ...fields, past: [], createdAt: todayKey(), pauses: [], archived: false });
      return;
    }
    const task = state.tasks.find((x) => x.id === id);
    // The type can only change while nothing is logged, and then there is no past worth keeping.
    const past = task.type === fields.type ? pastPlans(task, { ...task, ...fields }, todayKey()) : [];
    Object.assign(task, fields, { past });
  });
}

/* ---------- pause ---------- */

/** Pause one task, or several from select mode. */
function pauseForm(ids) {
  const tasks = ids.map(findTask).filter(Boolean);
  if (!tasks.length) return '';
  const tomorrow = addDays(todayKey(), 1);
  const title = tasks.length === 1 ? t('pause.title', { name: esc(tasks[0].name) }) : t('pause.titleMany', { n: tasks.length });
  return `
    <form data-form="pause" data-ids="${tasks.map((task) => task.id).join(',')}">
      ${sheetHeader(title)}
      <div class="sheet-body">
        <label class="choice"><input type="radio" name="until" value="open" checked><span>${t('pause.untilResume')}</span></label>
        <label class="choice"><input type="radio" name="until" value="date"><span>${t('pause.resumeOn')}</span>
          <input type="date" name="resumeOn" min="${tomorrow}" value="${addDays(tomorrow, 6)}" aria-label="${t('pause.resumeOn')}"></label>
        <p class="hint">${t('pause.hint')}</p>
      </div>
      <footer class="sheet-actions">
        <button type="button" class="btn" data-action="close-sheet">${t('common.cancel')}</button>
        <button type="submit" class="btn btn-primary">${t('task.pause')}</button>
      </footer>
    </form>`;
}

function savePause(form) {
  const f = new FormData(form);
  const tasks = form.dataset.ids.split(',').map(findTask).filter(Boolean);
  const ids = tasks.map((task) => task.id);
  const today = todayKey();
  const resumeOn = f.get('resumeOn');
  const to = f.get('until') === 'date' && resumeOn > today ? addDays(resumeOn, -1) : null;
  closeSheet();
  endSelect();
  if (!tasks.length) return;
  commit(countMessage('toast.paused', 'toast.tasksPaused', tasks), (state) => {
    state.tasks.filter((task) => ids.includes(task.id)).forEach((task) => task.pauses.push({ from: today, to }));
  });
}

/* ---------- actions ---------- */

function setTask(id, message, change) {
  commit(t(message, { name: findTask(id).name }), (state) => change(state.tasks.find((task) => task.id === id), state));
}

/** The named message for one task, the counted one for several. */
const countMessage = (one, many, tasks) =>
  (tasks.length === 1 ? t(one, { name: tasks[0].name }) : t(many, { n: tasks.length }));

function resumeTask(task) {
  const today = todayKey();
  const pause = currentPause(task, today);
  if (!pause) return;
  if (pause.from === today) task.pauses.splice(task.pauses.indexOf(pause), 1);
  else pause.to = addDays(today, -1);
}

function archiveTask(task, state) {
  task.archived = true;
  if (state.timer?.taskId === task.id) state.timer = null;
}

/** Applies `change` to each task in one undoable step. */
function setTasks(tasks, one, many, change) {
  const ids = tasks.map((task) => task.id);
  commit(countMessage(one, many, tasks), (state) => {
    state.tasks.filter((task) => ids.includes(task.id)).forEach((task) => change(task, state));
  });
}

function deleteTasks(tasks) {
  const ids = tasks.map((task) => task.id);
  const one = tasks.length === 1;
  confirmSheet({
    title: one ? t('task.deleteTitle', { name: tasks[0].name }) : t('task.deleteManyTitle', { n: tasks.length }),
    body: t(one ? 'task.deleteBody' : 'task.deleteManyBody'),
    confirmLabel: t('task.delete'),
    danger: true,
    onConfirm: () => {
      endSelect();
      commit(countMessage('toast.deleted', 'toast.tasksDeleted', tasks), (state) => {
        state.tasks = state.tasks.filter((task) => !ids.includes(task.id));
        ids.forEach((id) => delete state.logs[id]);
        if (ids.includes(state.timer?.taskId)) state.timer = null;
      });
      if (location.hash.startsWith('#/task/')) location.hash = '#/tasks';
    },
  });
}

/** The picked tasks (select mode ends). */
const picked = () => takeSelection(getData().tasks).map(findTask);

export const taskActions = {
  'new-task': () => { startDraft(null); openSheet(() => taskForm(null)); },
  'edit-task': (el) => { startDraft(findTask(el.dataset.task)); openSheet(() => taskForm(el.dataset.task)); },
  pause: (el) => openSheet(() => pauseForm([el.dataset.task])),
  resume: (el) => setTask(el.dataset.task, 'toast.resumed', resumeTask),
  archive: (el) => setTask(el.dataset.task, 'toast.archived', archiveTask),
  restore: (el) => setTask(el.dataset.task, 'toast.restored', (task) => { task.archived = false; }),
  delete: (el) => deleteTasks([findTask(el.dataset.task)]),

  /* select mode on the Tasks tab */
  // Pause and Delete keep select mode on until the sheet is confirmed, so cancelling keeps the picks.
  'tasks-pause': () => {
    const ids = pickedIds(getData().tasks);
    openSheet(() => pauseForm(ids));
  },
  'tasks-resume': () => setTasks(picked(), 'toast.resumed', 'toast.tasksResumed', resumeTask),
  'tasks-archive': () => setTasks(picked(), 'toast.archived', 'toast.tasksArchived', archiveTask),
  'tasks-restore': () => setTasks(picked(), 'toast.restored', 'toast.tasksRestored', (task) => { task.archived = false; }),
  'tasks-delete': () => deleteTasks(pickedIds(getData().tasks).map(findTask)),
};

export const taskForms = { task: saveTask, pause: savePause };

export const taskChanges = {
  'task-form': (el) => syncPlan(el.closest('form')),
  'task-reminders': (el) => setTask(el.dataset.task, el.checked ? 'toast.remindersOn' : 'toast.remindersOff',
    (task) => { task.remindersOn = el.checked; }),
};
