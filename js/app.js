// Boot, routing, rendering and event delegation.
import { getData, subscribe, undo } from './store.js';
import { canUndo } from './undo.js';
import { nowTime, todayKey } from './schedule.js';
import { isOpen } from './deadlines.js';
import { currentLanguage, loadLanguage, t, translatePage } from './i18n.js';
import { renderTimerPill, stopTimer } from './timer.js';
import { esc, sharedActions } from './ui/parts.js';
import { dashboardActions, renderDashboard } from './ui/dashboard.js';
import { renderTaskDetail, taskActions, taskChanges, taskForms } from './ui/task.js';
import { planActions } from './ui/planfields.js';
import { renderTasks } from './ui/tasks.js';
import { deadlineActions, deadlineForms, renderDeadlines } from './ui/deadlines.js';
import { calendarActions } from './ui/calendar.js';
import { renderSettings, settingsActions, settingsChanges } from './ui/settings.js';
import { initSheet, refreshSheet, sheetActions } from './ui/sheet.js';
import { selectActions, syncSelect } from './ui/select.js';

const views = {
  dashboard: renderDashboard, tasks: renderTasks, task: renderTaskDetail, deadlines: renderDeadlines, settings: renderSettings,
};
const actions = {
  ...sharedActions, ...dashboardActions, ...taskActions, ...planActions, ...calendarActions, ...deadlineActions, ...settingsActions,
  ...sheetActions, ...selectActions,
  'timer-stop': stopTimer,
  undo,
};
const changes = { ...taskChanges, ...settingsChanges };
const forms = { ...taskForms, ...deadlineForms };
const THEME_COLORS = { dark: '#0a0a0b', light: '#f5f5f3' };

const shownNumbers = new Map();
const shownFills = new Map();
let shownRoute = '';
let shownDay = todayKey();
let shownTime = nowTime();
let toastTimer = null;

function currentRoute() {
  const [, name, id] = location.hash.split('/');
  return { name: views[name] ? name : 'dashboard', id };
}

function render() {
  const { name, id } = currentRoute();
  const view = document.getElementById('view');
  const focusKey = view.contains(document.activeElement) ? document.activeElement.dataset.key : null;

  syncSelect(name);
  view.innerHTML = views[name](id);
  view.dataset.route = name;
  document.querySelectorAll('[data-nav]').forEach((link) => {
    const active = link.dataset.nav === name || (name === 'task' && link.dataset.nav === 'tasks');
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });

  const routeKey = `${name}/${id ?? ''}`;
  if (routeKey !== shownRoute) {
    shownRoute = routeKey;
    window.scrollTo(0, 0);
    view.focus({ preventScroll: true });
  } else if (focusKey) {
    view.querySelector(`[data-key="${focusKey}"]`)?.focus();
  }
  animateChangedNumbers(view);
  animateChangedFills(view);
}

/** Numbers that changed since the last render get a short lift. */
function animateChangedNumbers(root) {
  root.querySelectorAll('[data-num]').forEach((el) => {
    const before = shownNumbers.get(el.dataset.num);
    if (before !== undefined && before !== el.textContent) el.classList.add('bump');
    shownNumbers.set(el.dataset.num, el.textContent);
  });
}

/** Batteries fill from the last level shown; the first time, from empty. */
function animateChangedFills(root) {
  root.querySelectorAll('[data-fill]').forEach((el) => {
    const before = shownFills.get(el.dataset.fill);
    const now = el.style.height;
    if (before !== now) {
      el.style.setProperty('--from', before ?? '0%');
      el.classList.add(before === undefined ? 'is-first' : 'is-rising');
    }
    shownFills.set(el.dataset.fill, now);
  });
}

function showToast(message, withUndo) {
  const toast = document.getElementById('toast');
  toast.innerHTML = `<span>${esc(message)}</span>${withUndo ? `<button data-action="undo">${t('toast.undo')}</button>` : ''}`;
  if (toast.showPopover) { // keeps the toast above an open sheet
    if (toast.matches(':popover-open')) toast.hidePopover();
    toast.showPopover();
  }
  toast.classList.remove('is-visible');
  void toast.offsetWidth; // restart the entrance transition
  toast.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('is-visible'), 5000);
}

function applySettings() {
  const { theme } = getData().settings;
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]').content = THEME_COLORS[theme];
  translatePage();
  document.title = t('app.name');
}

async function onStoreChange(event) {
  const { lang } = getData().settings;
  if (lang !== currentLanguage()) await loadLanguage(lang);
  applySettings();
  render();
  refreshSheet();
  renderTimerPill();
  if (event.message) showToast(event.message, canUndo());
  if (event.undone) showToast(t('toast.undone', { what: event.undone }), canUndo());
  if (event.info) showToast(event.info, false);
}

function onClick(event) {
  const el = event.target.closest('[data-action]');
  if (!el || el.disabled) return;
  const handler = actions[el.dataset.action];
  if (handler && handler(el, event) === true) {
    render();
    refreshSheet();
  }
}

function onSubmit(event) {
  const form = event.target.closest('[data-form]');
  if (!form) return;
  event.preventDefault();
  forms[form.dataset.form]?.(form);
}

function onChange(event) {
  const el = event.target.closest('[data-change]');
  if (el) changes[el.dataset.change]?.(el);
}

function onKey(event) {
  const typing = event.target.closest('input, textarea, select');
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z' && !event.shiftKey && !typing) {
    event.preventDefault();
    undo();
  }
}

/** Re-render when the day changes, and each minute while a deadline is counting down in hours and minutes. */
function watchClock() {
  const check = () => {
    const today = todayKey();
    const newDay = today !== shownDay;
    const newMinute = nowTime() !== shownTime;
    if (!newDay && !newMinute) return;
    shownDay = today;
    shownTime = nowTime();
    const counting = ['dashboard', 'deadlines'].includes(currentRoute().name)
      && getData().deadlines.some((d) => d.time && d.due === today && isOpen(d));
    if (!newDay && !counting) return;
    render();
    refreshSheet();
  };
  setInterval(check, 5000);
  document.addEventListener('visibilitychange', check);
}

function hideSplash() {
  const splash = document.getElementById('splash');
  splash.classList.add('is-done');
  setTimeout(() => splash.remove(), 700);
}

async function boot() {
  await loadLanguage(getData().settings.lang);
  applySettings();
  initSheet();
  subscribe(onStoreChange);
  window.addEventListener('hashchange', render);
  document.addEventListener('click', onClick);
  document.addEventListener('submit', onSubmit);
  document.addEventListener('change', onChange);
  document.addEventListener('keydown', onKey);
  document.getElementById('view').addEventListener('animationend', (e) => e.target.classList.remove('bump'));
  render();
  renderTimerPill();
  watchClock();
  hideSplash();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
}

boot();
