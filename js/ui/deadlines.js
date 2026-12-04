// Deadlines: one-shot tasks with a date. The tab, its sheets and form, and the "Due soon" ruler on Today.
import { commit, getData } from '../store.js';
import { addDays, todayKey, weekday } from '../schedule.js';
import {
  daysUntil, deadlineStatus, finishDelta, groupDeadlines, isOpen, monogram, rulerSlots, slotTiles,
} from '../deadlines.js';
import { formatDate, t, weekdayNames } from '../i18n.js';
import { COLORS, colorField, esc, icon, taskVar } from './parts.js';
import { closeSheet, confirmSheet, openSheet, sheetHeader } from './sheet.js';

const PICKS = [['today', 0], ['tomorrow', 1], ['plus3', 3], ['plus1w', 7]];

const find = (id) => getData().deadlines.find((d) => d.id === id);
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const isDateKey = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value ?? '');

const dateShort = (key) => formatDate(key, { weekday: 'short', day: 'numeric', month: 'short' });
const dateLong = (key) => formatDate(key, { weekday: 'long', day: 'numeric', month: 'long' });

/** "+2d" when late, "Today", "−3d" ahead. */
function shortCountdown(deadline, today) {
  const n = daysUntil(deadline.due, today);
  if (n === 0) return t('deadlines.today');
  return n < 0 ? t('deadlines.shortLate', { n: -n }) : t('deadlines.shortLeft', { n });
}

/** "Today", "Tomorrow", "3 days" */
function bigCountdown(n) {
  if (n === 0) return t('deadlines.today');
  if (n === 1) return t('deadlines.tomorrow');
  return t('deadlines.days', { n: Math.abs(n) });
}

/** "2 days early", "On the day", "1 day late", or "Dropped". */
function finishText(deadline) {
  if (deadline.dropped) return t('deadlines.dropped');
  const delta = finishDelta(deadline);
  if (delta === 0) return t('deadlines.onTheDay');
  return delta > 0 ? t('deadlines.finishedEarly', { n: delta }) : t('deadlines.finishedLate', { n: -delta });
}

const tileLabel = (deadline) => monogram(deadline.name) || deadline.name.trim().charAt(0);

/* ---------- tab ---------- */

export function renderDeadlines() {
  const today = todayKey();
  const { deadlines } = getData();
  const { late, upcoming, finished } = groupDeadlines(deadlines, today);
  const [next, ...later] = upcoming;

  return `
    <header class="page-head page-head-split">
      <h1 class="page-title">${t('nav.deadlines')}</h1>
      <button class="btn btn-primary" data-action="deadline-new">${icon('plus')}${t('deadlines.new')}</button>
    </header>
    ${deadlines.length ? `
      ${next ? nextCard(next, today) : ''}
      ${section('overdue', late, today)}
      ${section('later', later, today)}
      ${section('done', finished, today)}` : emptyState()}`;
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
  return `
    <section class="card dl-next" style="${taskVar(deadline)}">
      <button class="dl-next-main" data-action="deadline-open" data-id="${deadline.id}">
        <span class="dl-next-text">
          <span class="eyebrow">${t('deadlines.nextUp')}</span>
          <span class="dl-next-name">${esc(deadline.name)}</span>
          <span class="muted small">${dateLong(deadline.due)}</span>
        </span>
        <span class="hero hero-m dl-next-count" data-num="dl-next">${bigCountdown(daysUntil(deadline.due, today))}</span>
      </button>
    </section>`;
}

function section(name, list, today) {
  if (!list.length) return '';
  return `
    <section class="list-section dl-section dl-${name}">
      <h2 class="section-title">${t(`deadlines.${name}`)}</h2>
      <ul class="list card">${list.map((d) => row(d, today)).join('')}</ul>
    </section>`;
}

function row(deadline, today) {
  const status = deadlineStatus(deadline, today);
  const finished = !isOpen(deadline);
  const sub = {
    done: () => t('deadlines.doneOn', { date: dateShort(deadline.doneOn) }),
    dropped: () => t('deadlines.wasDue', { date: dateShort(deadline.due) }),
  }[status]?.() ?? dateShort(deadline.due);
  const far = !finished && daysUntil(deadline.due, today) > 2;
  const mark = { done: icon('check'), dropped: icon('minus') }[status] ?? '';

  return `
    <li class="dl-row is-${status}${far ? ' is-far' : ''}" style="${taskVar(deadline)}">
      <button class="row dl-open" data-action="deadline-open" data-id="${deadline.id}">
        <span class="row-bar" aria-hidden="true"></span>
        <span class="row-text">
          <span class="row-title">${esc(deadline.name)}</span>
          <span class="muted small">${sub}</span>
        </span>
        <span class="dl-count num">${finished ? finishText(deadline) : shortCountdown(deadline, today)}</span>
      </button>
      <button class="dl-check" data-action="deadline-toggle" data-id="${deadline.id}" data-key="dl-check-${deadline.id}"
        aria-pressed="${finished}" aria-label="${t(finished ? 'deadlines.markNotDone' : 'deadlines.markDone')} · ${esc(deadline.name)}">
        <span class="dl-box">${mark}</span>
      </button>
    </li>`;
}

/* ---------- sheet ---------- */

function deadlineSheet(id) {
  const deadline = find(id);
  if (!deadline) return '';
  const today = todayKey();
  const status = deadlineStatus(deadline, today);
  const n = daysUntil(deadline.due, today);

  let count = bigCountdown(n);
  let caption = n > 1 ? t('deadlines.left') : '';
  if (status === 'late') {
    count = t('deadlines.days', { n: -n });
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

  return `
    ${sheetHeader(esc(deadline.name), t('deadlines.due', { date: dateLong(deadline.due) }))}
    <div class="sheet-body" data-live="deadline">
      <div class="dl-sheet-top is-${status}" style="${taskVar(deadline)}">
        <span class="detail-bar" aria-hidden="true"></span>
        <div>
          <p class="hero hero-m">${count}</p>
          ${caption ? `<p class="muted small">${caption}</p>` : ''}
        </div>
      </div>
      <div class="dl-sheet-actions">${main}</div>
      <div class="dl-sheet-links">
        ${button('deadline-edit', t('deadlines.edit'), 'btn-quiet btn-small')}
        ${button('deadline-delete', t('deadlines.delete'), 'btn-quiet btn-small btn-danger')}
      </div>
    </div>`;
}

const pickChips = (picks) => `
  <div class="dl-picks" style="--picks:${picks.length}">
    ${picks.map(([name, days]) => `
      <button type="button" class="chip" data-action="deadline-pick" data-days="${days}" aria-pressed="false">
        ${t(`deadlines.pick.${name}`)}</button>`).join('')}
  </div>`;

function moveSheet(id) {
  const deadline = find(id);
  if (!deadline) return '';
  const today = todayKey();
  return `
    <form data-form="deadline-move" data-id="${id}" novalidate>
      ${sheetHeader(t('deadlines.moveTitle', { name: esc(deadline.name) }))}
      <div class="sheet-body">
        <div class="field">
          ${pickChips(PICKS.slice(1))}
          <input type="date" name="due" min="${today}" value="${addDays(today, 1)}" aria-label="${t('deadlines.newDate')}">
        </div>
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
    name: '', color: COLORS[(getData().deadlines.length + 7) % COLORS.length], due: addDays(todayKey(), 1),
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
  const fields = { name: f.get('name').trim(), color: f.get('color'), due: f.get('due') };
  const error = !fields.name ? t('deadlines.errorName') : !isDateKey(fields.due) ? t('deadlines.errorDate') : '';
  if (error) {
    form.querySelector('.form-error').textContent = error;
    return;
  }
  const id = form.dataset.id;
  closeSheet();
  commit(t(id ? 'toast.deadlineUpdated' : 'toast.deadlineCreated', { name: fields.name }), (state) => {
    if (id) Object.assign(state.deadlines.find((d) => d.id === id), fields);
    else state.deadlines.push({ id: newId(), ...fields, createdAt: todayKey(), doneOn: null, dropped: false });
  });
}

function saveMove(form) {
  const due = new FormData(form).get('due');
  if (!isDateKey(due)) {
    form.querySelector('.form-error').textContent = t('deadlines.errorDate');
    return;
  }
  closeSheet();
  setDeadline(form.dataset.id, 'toast.deadlineMoved', (d) => Object.assign(d, { due, doneOn: null, dropped: false }),
    { date: formatDate(due, { day: 'numeric', month: 'short' }) });
}

/* ---------- Today: "Due soon" ruler ---------- */

export function dueSoonRuler(today) {
  const slots = rulerSlots(getData().deadlines, today);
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

/* ---------- actions ---------- */

function setDeadline(id, message, change, vars = {}) {
  const deadline = find(id);
  if (!deadline) return;
  commit(t(message, { name: deadline.name, ...vars }), (state) => change(state.deadlines.find((d) => d.id === id)));
}

const markDone = (id) => setDeadline(id, 'toast.deadlineDone', (d) => { d.doneOn = todayKey(); d.dropped = false; });
const markNotDone = (id) => setDeadline(id, 'toast.deadlineUndone', (d) => { d.doneOn = null; d.dropped = false; });

export const deadlineActions = {
  'deadline-new': () => openSheet(() => deadlineForm(null)),
  'deadline-open': (el) => openSheet(() => deadlineSheet(el.dataset.id)),
  'deadline-edit': (el) => openSheet(() => deadlineForm(el.dataset.id)),
  'deadline-move': (el) => openSheet(() => moveSheet(el.dataset.id)),
  'deadline-toggle': (el) => (isOpen(find(el.dataset.id)) ? markDone : markNotDone)(el.dataset.id),
  'deadline-done': (el) => { closeSheet(); markDone(el.dataset.id); },
  'deadline-undone': (el) => { closeSheet(); markNotDone(el.dataset.id); },
  'deadline-drop': (el) => {
    closeSheet();
    setDeadline(el.dataset.id, 'toast.deadlineDropped', (d) => { d.dropped = true; d.doneOn = todayKey(); });
  },
  'deadline-delete': (el) => {
    const deadline = find(el.dataset.id);
    confirmSheet({
      title: t('deadlines.deleteTitle', { name: deadline.name }),
      body: t('deadlines.deleteBody'),
      confirmLabel: t('deadlines.delete'),
      danger: true,
      onConfirm: () => commit(t('toast.deadlineDeleted', { name: deadline.name }), (state) => {
        state.deadlines = state.deadlines.filter((d) => d.id !== deadline.id);
      }),
    });
  },
  /** A quick date chip fills the date field next to it; nothing is saved until the form is. */
  'deadline-pick': (el) => {
    const field = el.closest('.field');
    field.querySelector('input[type="date"]').value = addDays(todayKey(), Number(el.dataset.days));
    field.querySelectorAll('[data-action="deadline-pick"]').forEach((chip) => chip.setAttribute('aria-pressed', chip === el));
  },
};

export const deadlineForms = { deadline: saveDeadline, 'deadline-move': saveMove };
