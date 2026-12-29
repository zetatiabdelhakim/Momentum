// Today: deadlines due soon, a backup reminder, overall progress, the battery row, the week dot matrix, reminders, today's tasks and the weekly review.
import { getData, update } from '../store.js';
import { addDays, eachDay, isActive, toKey, todayKey, weekId, weekStart, weekday } from '../schedule.js';
import { needsBackup } from '../backup.js';
import { daysUntil } from '../deadlines.js';
import { dayLevel, needColumns, percent, periodPercents, todayNeeds, todayStatus, weeklyReview } from '../stats.js';
import { formatDate, t, weekdayNames } from '../i18n.js';
import { formatDuration, formatPercent, formatValue, formatWithUnit } from '../format.js';
import { startTimer } from '../timer.js';
import { dueSoonRuler } from './deadlines.js';
import { battery, dot, dotBar, esc, icon, percentNum, quickButtons, segLine, signToggle, taskVar } from './parts.js';

let period = 'week';

export function renderDashboard() {
  const { tasks, logs } = getData();
  const today = todayKey();
  const active = tasks.filter((task) => !task.archived);
  const forToday = active.filter((task) => isActive(task, today));

  return `
    <header class="page-head">
      <img class="logo" src="icons/icon.svg" alt="">
      <div>
        <p class="eyebrow">${formatDate(today, { weekday: 'long' })}</p>
        <h1 class="page-title">${formatDate(today, { day: 'numeric', month: 'long' })}</h1>
      </div>
    </header>
    ${dueSoonRuler(today)}
    ${backupCard(today)}
    ${active.length ? `
      <div class="dash">
        <div class="dash-col">
          ${overallCard(active, logs, today)}
          ${needsRow(forToday, logs, today)}
          ${weekCard(active, logs, today)}
          ${reviewCard(active, logs, today)}
        </div>
        <div class="dash-col">
          ${reminderCards(forToday, logs, today)}
          ${todaySection(forToday, logs, today)}
        </div>
      </div>` : emptyState()}`;
}

function emptyState() {
  return `
    <section class="card empty">
      <div class="dotbar dotbar-idle" aria-hidden="true">${'<i></i>'.repeat(7)}</div>
      <h2>${t('dashboard.emptyTitle')}</h2>
      <p class="muted">${t('dashboard.emptyText')}</p>
      <button class="btn btn-primary" data-action="new-task">${icon('plus')}${t('tasks.new')}</button>
    </section>`;
}

function overallCard(active, logs, today) {
  const { soFar, whole } = periodPercents(active, logs, period, today);
  const tabs = ['week', 'month', 'year'].map((p) => `
    <button data-action="period" data-period="${p}" aria-pressed="${p === period}" data-key="period-${p}">
      ${t(`period.${p}`)}</button>`).join('');
  return `
    <section class="card overall" style="order:1">
      <div class="card-head">
        <h2 class="eyebrow">${t('dashboard.overall')}</h2>
        <div class="segmented" role="group" aria-label="${t('dashboard.period')}">${tabs}</div>
      </div>
      <p class="hero">${percentNum(soFar, 'overall')}</p>
      ${dotBar(soFar)}
      <p class="muted small num">${t(`dashboard.whole.${period}`, { value: formatPercent(whole) })}</p>
      <p class="caption">${t('dashboard.capCaption')}</p>
    </section>`;
}

/** One battery per task needed today; weekly tasks sit under them as suggestions. Tapping one goes to its card. */
function needsRow(tasks, logs, today) {
  const { needs, optional } = todayNeeds(tasks, logs, today);
  if (!needs.length && !optional.length) return '';
  const cells = needs.map(({ task, percent: value, left }) => `
    <li><button class="need" data-action="show-task" data-task="${task.id}" data-key="need-${task.id}" style="${taskVar(task)}"
      aria-label="${esc(left
        ? t('needs.left', { name: task.name, percent: formatPercent(value), amount: formatWithUnit(task, left) })
        : t('needs.done', { name: task.name }))}">
      ${battery(value, task.id)}
      <span class="need-name">${esc(task.name)}</span>
    </button></li>`).join('');
  const chips = optional.map(({ task, amount }) => `
    <li><button class="need-chip" data-action="show-task" data-task="${task.id}" data-key="need-${task.id}">
      <span class="need-chip-name">${esc(task.name)}</span><span class="num">${formatWithUnit(task, amount)}</span>
    </button></li>`).join('');
  return `
    <section class="needs" style="order:1; --cols:${needColumns(needs.length, 5)}; --cols-wide:${needColumns(needs.length, 7)}" aria-label="${t('needs.title')}">
      ${cells ? `<ul class="need-row">${cells}</ul>` : ''}
      ${chips ? `<div class="need-optional"><span class="muted small">${t('needs.optional')}</span><ul>${chips}</ul></div>` : ''}
    </section>`;
}

function weekCard(active, logs, today) {
  const days = eachDay(weekStart(today), addDays(weekStart(today), 6));
  const narrow = weekdayNames('narrow');
  const long = weekdayNames('long');
  const head = days.map((day, i) =>
    `<span class="mx-day${day === today ? ' is-today' : ''}" title="${long[i]}">${narrow[i]}</span>`).join('');
  const rows = active.map((task) => `
    <div class="mx-row" style="${taskVar(task)}">
      <a class="mx-name" href="#/task/${task.id}">${esc(task.name)}</a>
      ${days.map((day) => `<span class="mx-cell${day === today ? ' is-today' : ''}">${dot(dayLevel(task, logs, day, today))}</span>`).join('')}
    </div>`).join('');

  return `
    <section class="card week-card" style="order:4">
      <div class="card-head">
        <h2 class="eyebrow">${t('dashboard.thisWeek')}</h2>
        <span class="muted small">${formatDate(days[0], { day: 'numeric', month: 'short' })} – ${formatDate(days[6], { day: 'numeric', month: 'short' })}</span>
      </div>
      <div class="matrix" aria-hidden="true">
        <div class="mx-row mx-head"><span></span>${head}</div>
        ${rows}
      </div>
    </section>`;
}

/** A quiet nudge when there has been no backup for a while; "Later" hides it for a week. */
function backupCard(today) {
  const { settings, tasks, deadlines } = getData();
  const firstUse = [...tasks, ...deadlines].map((item) => item.createdAt).filter(Boolean).sort()[0] ?? null;
  if (!needsBackup(settings, firstUse, today)) return '';
  const text = settings.lastBackup
    ? t('backupCard.since', { n: daysUntil(today, toKey(new Date(settings.lastBackup))) })
    : t('backupCard.never');
  return `
    <section class="reminder backup-card" aria-label="${t('backupCard.title')}">
      <span class="reminder-tick" aria-hidden="true"></span>
      <p><strong>${t('backupCard.title')}</strong> <span class="muted">${text}</span></p>
      <div class="backup-card-tools">
        <button class="btn btn-small" data-action="backup-download">${t('backupCard.action')}</button>
        <button class="icon-btn" data-action="backup-later" aria-label="${t('backupCard.later')}" title="${t('backupCard.later')}">${icon('close')}</button>
      </div>
    </section>`;
}

function behindText(task, status, prefix) {
  if (!status.deficit) return '';
  if (status.missedDays) {
    const names = weekdayNames('short');
    const days = status.missedDays.map((day) => names[weekday(day) - 1]).join(', ');
    return t(`${prefix}.sessions`, { n: status.missedDays.length, days });
  }
  return t(`${prefix}.amount`, { amount: formatValue(task, status.deficit) });
}

function reminderCards(tasks, logs, today) {
  const { settings, dismissed } = getData();
  if (!settings.remindersEnabled) return '';
  const hidden = dismissed[weekId(today)] ?? [];
  const cards = tasks
    .filter((task) => task.remindersOn && !hidden.includes(task.id))
    .map((task) => ({ task, status: todayStatus(task, logs, today) }))
    .filter(({ status }) => status.deficit > 0)
    .map(({ task, status }) => `
      <div class="reminder" style="${taskVar(task)}">
        <span class="reminder-tick" aria-hidden="true"></span>
        <p><a href="#/task/${task.id}"><strong>${esc(task.name)}</strong></a>
          <span class="muted">${behindText(task, status, 'reminder')}</span></p>
        <button class="icon-btn" data-action="dismiss-reminder" data-task="${task.id}"
          aria-label="${t('dashboard.dismiss')}">${icon('close')}</button>
      </div>`);
  return cards.length ? `<section class="reminders" style="order:2" aria-label="${t('dashboard.reminders')}">${cards.join('')}</section>` : '';
}

function todaySection(tasks, logs, today) {
  const cards = tasks
    .map((task) => ({ task, status: todayStatus(task, logs, today) }))
    .map((row) => ({ ...row, good: isAllGood(row.task, row.status) }))
    .sort((a, b) => a.good - b.good)
    .map(({ task, status, good }) => taskCard(task, status, good, today));
  return `
    <section class="today" style="order:3">
      <h2 class="section-title">${t('dashboard.today')}</h2>
      <div class="task-grid">${cards.join('') || `<p class="muted">${t('dashboard.allPaused')}</p>`}</div>
    </section>`;
}

const isAllGood = (task, s) => !s.deficit
  && (task.schedule === 'daily' ? !s.scheduledToday || s.doneToday >= s.targetToday : !s.suggestToday);

function taskCard(task, s, good, today) {
  const daily = task.schedule === 'daily';
  const showToday = daily && s.scheduledToday;
  const pct = showToday ? percent(s.doneToday, s.targetToday) : s.weekPercent;
  const behind = behindText(task, s, 'behind');

  let main;
  let sub = '';
  if (showToday) {
    main = `${formatValue(task, s.doneToday)} <span class="of">/ ${formatValue(task, s.targetToday)}</span>`;
  } else if (daily) {
    main = t('card.restDay');
  } else {
    main = s.left ? t('card.left', { amount: formatValue(task, s.left) }) : t('card.weekDone');
    if (s.suggestToday) sub = t('card.suggest', { amount: formatValue(task, s.suggestToday) });
  }

  return `
    <article class="task-card${good ? ' is-good' : ''}" id="card-${task.id}" tabindex="-1" style="${taskVar(task)}">
      <div class="tc-head">
        <a class="tc-name" href="#/task/${task.id}"><span class="swatch" aria-hidden="true"></span>${esc(task.name)}</a>
        <div class="tc-pct">${percentNum(pct, `tc-${task.id}`)}
          <span class="micro">${t(showToday ? 'card.today' : 'card.week')}</span></div>
      </div>
      <div class="tc-body">
        <div class="tc-status">
          <p class="tc-main num">${main}</p>
          ${sub ? `<p class="muted small num">${sub}</p>` : ''}
          ${good ? `<p class="good">${icon('check')}${t('card.allGood')}</p>` : ''}
          ${behind ? `<p class="behind">${behind}</p>` : ''}
        </div>
        <div class="tc-tools">${signToggle(task.id)}${task.type === 'time' ? timerButton(task) : ''}</div>
      </div>
      ${segLine(pct)}
      ${quickButtons(task, today, task.id)}
    </article>`;
}

function timerButton(task) {
  const { timer } = getData();
  const busy = Boolean(timer);
  return `
    <button class="icon-btn play" data-action="timer-start" data-task="${task.id}" data-key="play-${task.id}"
      ${busy ? 'disabled' : ''} aria-label="${t('timer.start', { name: task.name })}"
      title="${t(busy ? 'timer.busy' : 'timer.startShort')}">${icon('play')}</button>`;
}

function reviewCard(active, logs, today) {
  const review = weeklyReview(active, logs, today);
  if (!review || getData().dismissed[review.weekId]?.includes('review')) return '';
  const row = (label, { task, percent: value }) => `
    <div class="review-row" style="${taskVar(task)}">
      <dt class="muted">${label}</dt>
      <dd><span class="swatch" aria-hidden="true"></span>${esc(task.name)}<span class="num">${formatPercent(value)}%</span></dd>
    </div>`;

  return `
    <section class="card review" style="order:5">
      <div class="card-head">
        <h2 class="eyebrow">${t('review.title')}</h2>
        <button class="icon-btn" data-action="dismiss-review" data-week="${review.weekId}"
          aria-label="${t('dashboard.dismiss')}">${icon('close')}</button>
      </div>
      <p class="muted small">${formatDate(review.from, { day: 'numeric', month: 'short' })} – ${formatDate(review.to, { day: 'numeric', month: 'short' })}</p>
      <p class="hero hero-m">${percentNum(review.overall, 'review')}</p>
      <dl class="review-list">
        ${row(t('review.best'), review.best)}
        ${review.weakest ? row(t('review.weakest'), review.weakest) : ''}
        <div class="review-row"><dt class="muted">${t('review.time')}</dt><dd class="num">${formatDuration(review.minutes)}</dd></div>
      </dl>
    </section>`;
}

export const dashboardActions = {
  period: (el) => { period = el.dataset.period; return true; },
  'show-task': (el) => {
    const card = document.getElementById(`card-${el.dataset.task}`);
    if (!card) return;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    card.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'center' });
    card.focus({ preventScroll: true });
    card.classList.remove('is-found');
    void card.offsetWidth; // restart the highlight
    card.classList.add('is-found');
  },
  'timer-start': (el) => startTimer(getData().tasks.find((task) => task.id === el.dataset.task)),
  'dismiss-reminder': (el) => update((state) => {
    const id = weekId(todayKey());
    state.dismissed[id] = [...(state.dismissed[id] ?? []), el.dataset.task];
  }),
  'dismiss-review': (el) => update((state) => {
    const id = el.dataset.week;
    state.dismissed[id] = [...(state.dismissed[id] ?? []), 'review'];
  }),
};
