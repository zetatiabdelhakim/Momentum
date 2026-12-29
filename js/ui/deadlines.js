// Deadlines: one-shot tasks with a date. The tab (lists, month card, select mode), its sheets and form,
// and the "Due soon" ruler on Today.
import { REPEATS, commit, getData } from '../store.js';
import { addDays, addMonths, eachDay, monthEnd, monthStart, nowTime, todayKey, weekday } from '../schedule.js';
import { isDateKey, isTime } from '../migrate.js';
import {
  daysUntil, deadlineStatus, finishDelta, groupDeadlines, isLate, isOpen, minutesLate, minutesUntil, monogram,
  monthMarks, nextDue, rulerSlots, slotTiles, splitFinished,
} from '../deadlines.js';
import { formatDate, formatTime, t, weekdayNames } from '../i18n.js';
import { formatDuration } from '../format.js';
import { COLORS, colorField, esc, icon, radio, taskVar } from './parts.js';
import { closeSheet, confirmSheet, openSheet, sheetHeader } from './sheet.js';
import {
  endSelect, isLocked, isPicked, isSelecting, pickedIds, selectAttrs, selectBar, selectBox, selectButton, selectedGroup,
  takeSelection,
} from './select.js';

const PICKS = [['today', 0], ['tomorrow', 1], ['plus3', 3], ['plus1w', 7]];
const SCOPE = 'deadlines';

let showOlder = false;
let shownMonth = null;

const find = (id) => getData().deadlines.find((d) => d.id === id);
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

const dateShort = (key) => formatDate(key, { weekday: 'short', day: 'numeric', month: 'short' });
const dateLong = (key) => formatDate(key, { weekday: 'long', day: 'numeric', month: 'long' });
const dateTiny = (key) => formatDate(key, { day: 'numeric', month: 'short' });
/** The date, with its time when it has one: 'Wed, Dec 30 at 18:00'. */
const dueText = ({ due, time }, format) =>
  (time ? t('deadlines.dateAt', { date: format(due), time: formatTime(time) }) : format(due));
const repeatLabel = (deadline) => (deadline.repeat ? t(`deadlines.repeat.${deadline.repeat}`) : '');

/** The named message for one item, the counted one for several. */
const countMessage = (one, many, items, vars = {}) =>
  (items.length === 1 ? t(one, { name: items[0].name, ...vars }) : t(many, { n: items.length, ...vars }));

/** Minutes left for a timed deadline due today (negative once late), or null when days are the right measure. */
const minutesToday = (deadline, today) =>
  (deadline.time && deadline.due === today ? minutesUntil(deadline, nowTime()) : null);

/** "2 days to go", "Today", "1 day late"; on the day of a timed one "2h 40m to go". */
function shortCountdown(deadline, today) {
  const minutes = minutesToday(deadline, today);
  if (minutes === 0) return t('deadlines.now');
  if (minutes !== null) return t(minutes > 0 ? 'deadlines.timeLeft' : 'deadlines.timeLate', { amount: formatDuration(Math.abs(minutes)) });
  const n = daysUntil(deadline.due, today);
  if (n === 0) return t('deadlines.today');
  return n < 0 ? t('deadlines.shortLate', { n: -n }) : t('deadlines.shortLeft', { n });
}

/** "Today", "Tomorrow", "3 days", or "2h 40m" */
function bigCountdown(deadline, today) {
  const minutes = minutesToday(deadline, today);
  if (minutes !== null) return minutes ? formatDuration(Math.abs(minutes)) : t('deadlines.now');
  const n = daysUntil(deadline.due, today);
  if (n === 0) return t('deadlines.today');
  if (n === 1) return t('deadlines.tomorrow');
  return t('deadlines.days', { n: Math.abs(n) });
}

/** "2 days early", "On the day", "1 day late", or "Dropped". */
function finishText(deadline) {
  if (deadline.dropped) return t('deadlines.dropped');
  const delta = finishDelta(deadline);
  const late = minutesLate(deadline);
  if (late) return t('deadlines.timeLate', { amount: formatDuration(late) });
  if (delta === 0) return t(deadline.time && deadline.doneTime ? 'deadlines.onTime' : 'deadlines.onTheDay');
  return delta > 0 ? t('deadlines.finishedEarly', { n: delta }) : t('deadlines.finishedLate', { n: -delta });
}

const tileLabel = (deadline) => monogram(deadline.name) || deadline.name.trim().charAt(0);

/* ---------- tab ---------- */

export function renderDeadlines() {
  const today = todayKey();
  const { deadlines } = getData();
  const { late, upcoming, finished } = groupDeadlines(deadlines, today, nowTime());
  const [next, ...later] = upcoming;
  const selecting = isSelecting(SCOPE);
  const ids = (list) => list.map((d) => d.id);
  const groups = [['open', ids([...upcoming, ...late])], ['done', ids(shownFinished(finished, today))]];

  return `
    <header class="page-head page-head-split">
      <h1 class="page-title">${t('nav.deadlines')}</h1>
      <div class="head-tools">
        ${deadlines.length ? selectButton(SCOPE, groups) : ''}
        ${selecting ? '' : `<button class="btn btn-primary head-new" data-action="deadline-new">${icon('plus')}<span class="head-new-label">${t('deadlines.new')}</span></button>`}
      </div>
    </header>
    ${deadlines.length ? `
      <div class="dl-layout">
        <div class="dl-col">
          ${next ? nextCard(next, today) : ''}
          ${openSection('overdue', late, today)}
          ${openSection('later', later, today)}
          ${doneSection(finished, today)}
        </div>
        <div class="dl-col dl-side">${monthCard(deadlines, today)}</div>
      </div>
      ${selecting ? selectBar(barActions()) : ''}` : emptyState()}`;
}

function barActions() {
  if (selectedGroup() === 'done') {
    return [
      { action: 'deadlines-undone', label: t('select.notDone') },
      { action: 'deadlines-delete', label: t('select.delete'), danger: true },
    ];
  }
  return [
    { action: 'deadlines-done', label: t('select.markDone') },
    { action: 'deadlines-move', label: t('select.newDate') },
    { action: 'deadlines-delete', label: t('select.delete'), danger: true },
  ];
}

function emptyState() {
  return `
    <section class="card empty">
      <h2>${t('deadlines.emptyTitle')}</h2>
      <p class="muted">${t('deadlines.emptyText')}</p>
      <button class="btn btn-primary" data-action="deadline-new">${icon('plus')}${t('deadlines.new')}</button>
    </section>`;
}

function nextCard(deadline, today) {
  const selecting = isSelecting(SCOPE);
  const attrs = selecting
    ? selectAttrs(deadline.id, 'open', esc(deadline.name))
    : `data-action="deadline-open" data-id="${deadline.id}"`;
  const locked = isLocked(SCOPE, 'open');
  return `
    <section class="card dl-next${isPicked(deadline.id) ? ' is-picked' : ''}${locked ? ' is-locked' : ''}" style="${taskVar(deadline)}" ${locked ? 'inert' : ''}>
      <button class="dl-next-main" ${attrs}>
        ${selecting ? selectBox(deadline.id) : ''}
        <span class="dl-next-body">
          <span class="dl-next-text">
            <span class="eyebrow">${t('deadlines.nextUp')}</span>
            <span class="dl-next-name">${esc(deadline.name)}</span>
            <span class="muted small">${dueText(deadline, dateLong)}${deadline.repeat ? ` · ${repeatLabel(deadline)}` : ''}</span>
          </span>
          <span class="hero hero-m dl-next-count" data-num="dl-next">${bigCountdown(deadline, today)}</span>
        </span>
      </button>
    </section>`;
}

/** A section heading with an optional quiet tool on the right ("Move all", "Clear"). */
const sectionHead = (name, tool = '') => `
  <div class="section-head">
    <h2 class="section-title">${t(`deadlines.${name}`)}</h2>
    ${tool && !isSelecting(SCOPE) ? tool : ''}
  </div>`;

function openSection(name, list, today) {
  if (!list.length) return '';
  const locked = isLocked(SCOPE, 'open');
  const tool = name === 'overdue' && list.length > 1
    ? `<button class="btn btn-quiet btn-small section-tool" data-action="deadline-move-late">${t('deadlines.moveAll')}</button>` : '';
  return `
    <section class="list-section dl-section dl-${name}${locked ? ' is-locked' : ''}" ${locked ? 'inert' : ''}>
      ${sectionHead(name, tool)}
      <ul class="list card">${list.map((d) => row(d, today, 'open')).join('')}</ul>
    </section>`;
}

/** The finished rows on screen: the last 30 days, or all of them after "Show older". */
const shownFinished = (finished, today) => (showOlder ? finished : splitFinished(finished, today).recent);

function doneSection(finished, today) {
  if (!finished.length) return '';
  const { older } = splitFinished(finished, today);
  const shown = shownFinished(finished, today);
  const locked = isLocked(SCOPE, 'done');
  const tool = `<button class="btn btn-quiet btn-small section-tool" data-action="deadline-clear">${t('deadlines.clear')}</button>`;
  const toggle = older.length ? `
    <button class="btn btn-quiet btn-small dl-older" data-action="deadline-older" aria-expanded="${showOlder}">
      ${showOlder ? t('deadlines.hideOlder') : t('deadlines.showOlder', { n: older.length })}</button>` : '';
  return `
    <section class="list-section dl-section dl-done${locked ? ' is-locked' : ''}" ${locked ? 'inert' : ''}>
      ${sectionHead('done', tool)}
      ${shown.length ? `<ul class="list card">${shown.map((d) => row(d, today, 'done')).join('')}</ul>` : ''}
      ${toggle}
    </section>`;
}

function row(deadline, today, group) {
  const status = deadlineStatus(deadline, today, nowTime());
  const finished = !isOpen(deadline);
  const sub = {
    done: () => t('deadlines.doneOn', { date: dateShort(deadline.doneOn) }),
    dropped: () => t('deadlines.wasDue', { date: dateShort(deadline.due) }),
  }[status]?.() ?? dueText(deadline, dateShort);
  const far = !finished && daysUntil(deadline.due, today) > 2;
  const mark = { done: icon('check'), dropped: icon('minus') }[status] ?? '';
  const repeat = deadline.repeat && !finished
    ? `<span class="dl-repeat" title="${repeatLabel(deadline)}">${icon('repeat')}${repeatLabel(deadline)}</span>` : '';
  const text = `
    <span class="row-bar" aria-hidden="true"></span>
    <span class="row-text">
      <span class="row-title">${esc(deadline.name)}</span>
      <span class="muted small dl-sub">${sub}${repeat}</span>
    </span>
    <span class="dl-count num">${finished ? finishText(deadline) : shortCountdown(deadline, today)}</span>`;

  if (isSelecting(SCOPE)) {
    return `
      <li class="dl-row is-${status}${far ? ' is-far' : ''}${isPicked(deadline.id) ? ' is-picked' : ''}" style="${taskVar(deadline)}">
        <button class="row dl-open select-row" ${selectAttrs(deadline.id, group, esc(deadline.name))}>${selectBox(deadline.id)}${text}</button>
      </li>`;
  }
  return `
    <li class="dl-row is-${status}${far ? ' is-far' : ''}" style="${taskVar(deadline)}">
      <button class="row dl-open" data-action="deadline-open" data-id="${deadline.id}">${text}</button>
      <button class="dl-check" data-action="deadline-toggle" data-id="${deadline.id}" data-key="dl-check-${deadline.id}"
        aria-pressed="${finished}" aria-label="${t(finished ? 'deadlines.markNotDone' : 'deadlines.markDone')} · ${esc(deadline.name)}">
        <span class="dl-box">${mark}</span>
      </button>
    </li>`;
}

/* ---------- month card ---------- */

function monthCard(deadlines, today) {
  const current = monthStart(today);
  const dues = deadlines.map((d) => monthStart(d.due)).sort();
  const first = dues[0] < current ? dues[0] : current;
  const last = dues.at(-1) > addMonths(current, 1) ? dues.at(-1) : addMonths(current, 1);
  if (!shownMonth || shownMonth < first || shownMonth > last) shownMonth = current;
  const month = shownMonth;

  const marks = monthMarks(deadlines, month);
  const heads = weekdayNames('narrow').map((name) => `<span class="cal-head" aria-hidden="true">${name}</span>`).join('');
  const blanks = '<span class="cal-blank"></span>'.repeat(weekday(month) - 1);
  const days = eachDay(month, monthEnd(month)).map((day) => monthDay(day, marks.get(day) ?? [], today)).join('');
  const locked = isSelecting(SCOPE);

  return `
    <section class="card calendar dl-month${locked ? ' is-locked' : ''}" ${locked ? 'inert' : ''}>
      <div class="card-head">
        <h2 class="cal-title">${formatDate(month, { month: 'long', year: 'numeric' })}</h2>
        <div class="cal-nav">
          <button class="icon-btn" data-action="deadline-month" data-step="-1" data-key="dl-month-prev"
            ${month <= first ? 'disabled' : ''} aria-label="${t('calendar.previous')}">${icon('back')}</button>
          <button class="icon-btn" data-action="deadline-month" data-step="1" data-key="dl-month-next"
            ${month >= last ? 'disabled' : ''} aria-label="${t('calendar.next')}">${icon('next')}</button>
        </div>
      </div>
      <div class="cal-grid">${heads}${blanks}${days}</div>
    </section>`;
}

function monthDay(day, items, today) {
  const label = `${dateLong(day)}${items.length ? `, ${t('deadlines.dayCount', { n: items.length })}` : ''}`;
  const shown = items.slice(0, items.length > 3 ? 2 : 3);
  const marks = shown.map((d) => `<i class="${isOpen(d) ? '' : 'is-finished'}" style="${taskVar(d)}"></i>`).join('')
    + (items.length > 3 ? `<i class="is-more">+${items.length - 2}</i>` : '');
  const late = items.some((d) => isOpen(d) && isLate(d, today, nowTime()));
  const classes = ['cal-day', 'dl-day', day === today ? 'is-today' : '', day < today ? 'is-past' : '', late ? 'is-late' : ''].join(' ');
  return `
    <button class="${classes}" data-action="deadline-day" data-date="${day}" data-key="dl-day-${day}"
      ${items.length ? '' : 'disabled'} aria-label="${esc(label)}">
      <span class="cal-num num">${Number(day.slice(8))}</span>
      ${items.length ? `<span class="dl-marks" aria-hidden="true">${marks}</span>` : ''}
    </button>`;
}

function daySheet(day) {
  const today = todayKey();
  const items = [...monthMarks(getData().deadlines, day).get(day) ?? []];
  if (!items.length) return '';
  return `
    ${sheetHeader(dateLong(day), t('deadlines.dayCount', { n: items.length }))}
    <div class="sheet-body" data-live="day">
      <ul class="list card dl-day-list">${items.map((d) => row(d, today, isOpen(d) ? 'open' : 'done')).join('')}</ul>
    </div>`;
}

/* ---------- sheet ---------- */

function deadlineSheet(id) {
  const deadline = find(id);
  if (!deadline) return '';
  const today = todayKey();
  const status = deadlineStatus(deadline, today, nowTime());
  const n = daysUntil(deadline.due, today);
  const minutes = minutesToday(deadline, today);

  let count = bigCountdown(deadline, today);
  let caption = n > 1 ? t('deadlines.left') : '';
  if (status === 'upcoming' && minutes) caption = t('deadlines.timeLeftCaption');
  if (status === 'late') {
    if (minutes === null) count = t('deadlines.days', { n: -n });
    caption = t('deadlines.pastDeadline');
  } else if (status === 'done' || status === 'dropped') {
    count = finishText(deadline);
    caption = status === 'done' ? t('deadlines.doneOn', { date: dateLong(deadline.doneOn) }) : '';
  }

  const button = (action, label, extra = '') =>
    `<button class="btn ${extra}" data-action="${action}" data-id="${deadline.id}">${label}</button>`;
  const main = {
    upcoming: button('deadline-done', t('deadlines.markDone'), 'btn-primary is-wide'),
    late: `${button('deadline-done', t('deadlines.markDone'), 'btn-primary is-wide')}
      ${button('deadline-move', t('deadlines.newDate'))}${button('deadline-drop', t('deadlines.drop'))}`,
  }[status] ?? button('deadline-undone', t('deadlines.markNotDone'), 'is-wide');
  const subtitle = `${t('deadlines.due', { date: dueText(deadline, dateLong) })}${deadline.repeat ? ` · ${repeatLabel(deadline)}` : ''}`;

  return `
    ${sheetHeader(esc(deadline.name), subtitle)}
    <div class="sheet-body" data-live="deadline">
      <div class="dl-sheet-top is-${status}" style="${taskVar(deadline)}">
        <span class="detail-bar" aria-hidden="true"></span>
        <div>
          <p class="hero hero-m">${count}</p>
          ${caption ? `<p class="muted small">${caption}</p>` : ''}
        </div>
      </div>
      ${deadline.note ? `<p class="dl-note">${esc(deadline.note)}</p>` : ''}
      <div class="dl-sheet-actions">${main}</div>
      <div class="dl-sheet-links">
        ${button('deadline-edit', t('deadlines.edit'), 'btn-quiet btn-small')}
        ${button('deadline-delete', t('deadlines.delete'), 'btn-quiet btn-small btn-danger')}
      </div>
    </div>`;
}

/** All day, or at a time. The time field shows only for the second. */
const timeField = (time) => `
  <fieldset class="field time-field">
    <legend class="field-label">${t('deadlines.time')}</legend>
    <div class="segmented segmented-radio">
      ${radio('timed', '0', t('deadlines.allDay'), !time)}
      ${radio('timed', '1', t('deadlines.atTime'), Boolean(time))}
    </div>
    <input type="time" name="time" value="${time ?? '18:00'}" aria-label="${t('deadlines.time')}">
  </fieldset>`;

/** The chosen time, null for all day, or undefined when it is missing. */
function readTime(f) {
  if (f.get('timed') !== '1') return null;
  const time = f.get('time')?.slice(0, 5);
  return isTime(time) ? time : undefined;
}

const pickChips = (picks) => `
  <div class="dl-picks" style="--picks:${picks.length}">
    ${picks.map(([name, days]) => `
      <button type="button" class="chip" data-action="deadline-pick" data-days="${days}" aria-pressed="false">
        ${t(`deadlines.pick.${name}`)}</button>`).join('')}
  </div>`;

/** New date for one deadline or several (select mode, "Move all"). */
function moveSheet(ids) {
  const items = ids.map(find).filter(Boolean);
  if (!items.length) return '';
  const today = todayKey();
  const title = items.length === 1
    ? t('deadlines.moveTitle', { name: esc(items[0].name) })
    : t('deadlines.moveTitleMany', { n: items.length });
  return `
    <form data-form="deadline-move" data-ids="${items.map((d) => d.id).join(',')}" novalidate>
      ${sheetHeader(title)}
      <div class="sheet-body">
        <div class="field">
          ${pickChips(PICKS.slice(1))}
          <input type="date" name="due" min="${today}" value="${addDays(today, 1)}" aria-label="${t('deadlines.newDate')}">
        </div>
        ${items.length === 1 ? timeField(items[0].time) : ''}
        <p class="form-error" role="alert"></p>
      </div>
      <footer class="sheet-actions">
        <button type="button" class="btn" data-action="close-sheet">${t('common.cancel')}</button>
        <button type="submit" class="btn btn-primary">${t('common.save')}</button>
      </footer>
    </form>`;
}

/* ---------- create / edit form ---------- */

function deadlineForm(id) {
  const deadline = id ? find(id) : null;
  if (id && !deadline) return '';
  const value = deadline ?? {
    name: '', color: COLORS[(getData().deadlines.length + 7) % COLORS.length], due: addDays(todayKey(), 1), time: null, note: '', repeat: null,
  };
  return `
    <form class="deadline-form" data-form="deadline" data-id="${id ?? ''}" novalidate>
      ${sheetHeader(t(deadline ? 'deadlines.editTitle' : 'deadlines.newTitle'))}
      <div class="sheet-body">
        <label class="field">
          <span class="field-label">${t('form.name')}</span>
          <input name="name" maxlength="40" required value="${esc(value.name)}" placeholder="${t('deadlines.namePlaceholder')}" ${deadline ? '' : 'data-autofocus'}>
        </label>
        ${colorField(value.color)}
        <div class="field">
          <span class="field-label" id="dl-date-label">${t('deadlines.date')}</span>
          ${pickChips(PICKS)}
          <input type="date" name="due" value="${value.due}" aria-labelledby="dl-date-label">
        </div>
        ${timeField(value.time)}
        <fieldset class="field">
          <legend class="field-label">${t('deadlines.repeats')}</legend>
          <div class="segmented segmented-radio dl-repeats">
            ${radio('repeat', 'none', t('deadlines.repeat.none'), !value.repeat)}
            ${REPEATS.map((r) => radio('repeat', r, t(`deadlines.repeat.${r}`), value.repeat === r)).join('')}
          </div>
        </fieldset>
        <label class="field">
          <span class="field-label">${t('deadlines.note')}</span>
          <textarea name="note" rows="2" maxlength="140" placeholder="${t('deadlines.notePlaceholder')}">${esc(value.note ?? '')}</textarea>
        </label>
        <p class="form-error" role="alert"></p>
      </div>
      <footer class="sheet-actions">
        <button type="button" class="btn" data-action="close-sheet">${t('common.cancel')}</button>
        <button type="submit" class="btn btn-primary">${t(deadline ? 'common.save' : 'form.create')}</button>
      </footer>
    </form>`;
}

function saveDeadline(form) {
  const f = new FormData(form);
  const repeat = REPEATS.includes(f.get('repeat')) ? f.get('repeat') : null;
  const due = f.get('due');
  const time = readTime(f);
  const fields = {
    name: f.get('name').trim(), color: f.get('color'), due, time, note: (f.get('note') ?? '').trim(), repeat,
    repeatDay: repeat && repeat !== 'week' && isDateKey(due) ? Number(due.slice(8)) : null,
  };
  const error = (!fields.name && t('deadlines.errorName')) || (!isDateKey(due) && t('deadlines.errorDate'))
    || (time === undefined && t('deadlines.errorTime'));
  if (error) {
    form.querySelector('.form-error').textContent = error;
    return;
  }
  const id = form.dataset.id;
  closeSheet();
  commit(t(id ? 'toast.deadlineUpdated' : 'toast.deadlineCreated', { name: fields.name }), (state) => {
    if (id) Object.assign(state.deadlines.find((d) => d.id === id), fields);
    else state.deadlines.push({ id: newId(), ...fields, createdAt: todayKey(), doneOn: null, doneTime: null, dropped: false, spawned: null });
  });
}

function saveMove(form) {
  const f = new FormData(form);
  const due = f.get('due');
  const time = readTime(f);
  if (!isDateKey(due) || time === undefined) {
    form.querySelector('.form-error').textContent = t(isDateKey(due) ? 'deadlines.errorTime' : 'deadlines.errorDate');
    return;
  }
  const items = form.dataset.ids.split(',').map(find).filter(Boolean);
  closeSheet();
  endSelect();
  if (!items.length) return;
  const ids = items.map((d) => d.id);
  commit(countMessage('toast.deadlineMoved', 'toast.deadlinesMoved', items, { date: dateTiny(due) }), (state) => {
    state.deadlines.filter((d) => ids.includes(d.id)).forEach((d) => {
      reopen(state, d, due);
      if (ids.length === 1) d.time = time; // several keep their own times
    });
  });
}

/* ---------- Today: "Due soon" ruler ---------- */

export function dueSoonRuler(today) {
  const slots = rulerSlots(getData().deadlines, today, nowTime());
  if (!slots) return '';
  const names = weekdayNames('short');
  const label = (key) => {
    if (key === 'late') return t('deadlines.slotLate');
    return key === today ? t('deadlines.today') : names[weekday(key) - 1];
  };
  const tile = (d) => `<button class="ruler-tile" style="${taskVar(d)}" data-action="deadline-open" data-id="${d.id}"
    title="${esc(d.name)}" aria-label="${esc(d.name)} · ${shortCountdown(d, today)}">${esc(tileLabel(d))}</button>`;

  const cells = slots.map(({ key, items }) => {
    const { shown, more } = slotTiles(items);
    const extra = more ? `<a class="ruler-tile ruler-more" href="#/deadlines" aria-label="${t('deadlines.more', { n: more })}">+${more}</a>` : '';
    return `
      <div class="ruler-slot${key === 'late' ? ' is-late' : ''}${key === today ? ' is-today' : ''}">
        <span class="ruler-label">${label(key)}</span>
        <div class="ruler-box">${shown.map(tile).join('')}${extra}</div>
      </div>`;
  }).join('');

  return `
    <section class="due-soon" aria-label="${t('deadlines.dueSoon')}">
      <h2 class="section-title">${t('deadlines.dueSoon')}</h2>
      <div class="ruler">${cells}</div>
    </section>`;
}

/* ---------- changes (always inside commit) ---------- */

/** Done or dropped. A repeating deadline creates its next one, once. */
function finish(state, deadline, dropped = false) {
  const today = todayKey();
  deadline.doneOn = today;
  deadline.doneTime = nowTime();
  deadline.dropped = dropped;
  if (!deadline.repeat || deadline.spawned) return null;
  const next = {
    id: newId(), name: deadline.name, color: deadline.color, note: deadline.note ?? '',
    repeat: deadline.repeat, repeatDay: deadline.repeatDay, time: deadline.time ?? null, doneTime: null,
    due: nextDue(deadline.due, deadline.repeat, deadline.repeatDay || undefined),
    createdAt: today, doneOn: null, dropped: false, spawned: null,
  };
  state.deadlines.push(next);
  deadline.spawned = next.id;
  return next;
}

/** Back on the list (optionally with a new date). The next one it created goes away if it is still open. */
function reopen(state, deadline, due = deadline.due) {
  const wasFinished = !isOpen(deadline);
  Object.assign(deadline, { due, doneOn: null, doneTime: null, dropped: false });
  if (!wasFinished || !deadline.spawned) return;
  const next = state.deadlines.find((d) => d.id === deadline.spawned);
  if (next && isOpen(next)) state.deadlines.splice(state.deadlines.indexOf(next), 1);
  deadline.spawned = null;
}

function markDone(id) {
  const deadline = find(id);
  if (!deadline) return;
  const due = deadline.repeat && !deadline.spawned ? nextDue(deadline.due, deadline.repeat, deadline.repeatDay || undefined) : null;
  const message = due
    ? t('toast.deadlineDoneNext', { name: deadline.name, date: dateTiny(due) })
    : t('toast.deadlineDone', { name: deadline.name });
  commit(message, (state) => finish(state, state.deadlines.find((d) => d.id === id)));
}

function markNotDone(id) {
  const deadline = find(id);
  if (!deadline) return;
  commit(t('toast.deadlineUndone', { name: deadline.name }), (state) => reopen(state, state.deadlines.find((d) => d.id === id)));
}

function deleteDeadlines(items) {
  const ids = items.map((d) => d.id);
  const one = items.length === 1;
  confirmSheet({
    title: one ? t('deadlines.deleteTitle', { name: items[0].name }) : t('deadlines.deleteManyTitle', { n: items.length }),
    body: t(one ? 'deadlines.deleteBody' : 'deadlines.deleteManyBody'),
    confirmLabel: t('deadlines.delete'),
    danger: true,
    onConfirm: () => {
      endSelect();
      commit(countMessage('toast.deadlineDeleted', 'toast.deadlinesDeleted', items), (state) => {
        state.deadlines = state.deadlines.filter((d) => !ids.includes(d.id));
      });
    },
  });
}

/** The picked deadlines (select mode ends). */
const picked = () => takeSelection(getData().deadlines).map(find);

/* ---------- actions ---------- */

export const deadlineActions = {
  'deadline-new': () => openSheet(() => deadlineForm(null)),
  'deadline-open': (el) => openSheet(() => deadlineSheet(el.dataset.id)),
  'deadline-edit': (el) => openSheet(() => deadlineForm(el.dataset.id)),
  'deadline-move': (el) => openSheet(() => moveSheet([el.dataset.id])),
  'deadline-toggle': (el) => (isOpen(find(el.dataset.id)) ? markDone : markNotDone)(el.dataset.id),
  'deadline-done': (el) => { closeSheet(); markDone(el.dataset.id); },
  'deadline-undone': (el) => { closeSheet(); markNotDone(el.dataset.id); },
  'deadline-drop': (el) => {
    closeSheet();
    const deadline = find(el.dataset.id);
    commit(t('toast.deadlineDropped', { name: deadline.name }), (state) => finish(state, state.deadlines.find((d) => d.id === deadline.id), true));
  },
  'deadline-delete': (el) => deleteDeadlines([find(el.dataset.id)]),
  /** A quick date chip fills the date field next to it; nothing is saved until the form is. */
  'deadline-pick': (el) => {
    const field = el.closest('.field');
    field.querySelector('input[type="date"]').value = addDays(todayKey(), Number(el.dataset.days));
    field.querySelectorAll('[data-action="deadline-pick"]').forEach((chip) => chip.setAttribute('aria-pressed', chip === el));
  },
  'deadline-older': () => { showOlder = !showOlder; return true; },
  'deadline-month': (el) => { shownMonth = addMonths(shownMonth, Number(el.dataset.step)); return true; },
  'deadline-day': (el) => {
    const items = monthMarks(getData().deadlines, el.dataset.date).get(el.dataset.date) ?? [];
    if (items.length === 1) openSheet(() => deadlineSheet(items[0].id));
    else openSheet(() => daySheet(el.dataset.date));
  },
  'deadline-move-late': () => {
    const { late } = groupDeadlines(getData().deadlines, todayKey(), nowTime());
    openSheet(() => moveSheet(late.map((d) => d.id)));
  },
  'deadline-clear': () => {
    const finished = getData().deadlines.filter((d) => !isOpen(d));
    confirmSheet({
      title: t('deadlines.clearTitle'),
      body: t('deadlines.clearBody', { n: finished.length }),
      confirmLabel: t('deadlines.clear'),
      danger: true,
      onConfirm: () => commit(t('toast.deadlinesCleared', { n: finished.length }), (state) => {
        state.deadlines = state.deadlines.filter(isOpen);
      }),
    });
  },

  /* select mode */
  'deadlines-done': () => {
    const items = picked();
    commit(countMessage('toast.deadlineDone', 'toast.deadlinesDone', items), (state) => {
      items.forEach(({ id }) => finish(state, state.deadlines.find((d) => d.id === id)));
    });
  },
  'deadlines-undone': () => {
    const items = picked();
    commit(countMessage('toast.deadlineUndone', 'toast.deadlinesUndone', items), (state) => {
      items.forEach(({ id }) => reopen(state, state.deadlines.find((d) => d.id === id)));
    });
  },
  // These two keep select mode on until the sheet is confirmed, so cancelling keeps the picks.
  'deadlines-move': () => {
    const ids = pickedIds(getData().deadlines);
    openSheet(() => moveSheet(ids));
  },
  'deadlines-delete': () => deleteDeadlines(pickedIds(getData().deadlines).map(find)),
};

export const deadlineForms = { deadline: saveDeadline, 'deadline-move': saveMove };
