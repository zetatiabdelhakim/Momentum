// Focus timer: one at a time, stored as a start timestamp so it survives reloads.
import { commit, getData, getEntry, setEntry } from './store.js';
import { todayKey } from './schedule.js';
import { formatDuration } from './format.js';
import { t } from './i18n.js';
import { esc, icon } from './ui/parts.js';

let ticker = null;

const pad = (n) => String(n).padStart(2, '0');

export function formatClock(ms) {
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

export function startTimer(task) {
  commit(t('toast.timerStarted', { name: task.name }), (state) => {
    state.timer = { taskId: task.id, startedAt: Date.now() };
  });
}

export function stopTimer() {
  const { timer, tasks } = getData();
  if (!timer) return;
  const task = tasks.find((x) => x.id === timer.taskId);
  const minutes = Math.round((Date.now() - timer.startedAt) / 60000);
  const message = task && minutes
    ? t('toast.timerLogged', { amount: formatDuration(minutes), name: task.name })
    : t('toast.timerShort');
  commit(message, (state) => {
    state.timer = null;
    if (!task || !minutes) return;
    const today = todayKey();
    const entry = getEntry(state, task.id, today);
    setEntry(state, task.id, today, { ...entry, value: entry.value + minutes });
  });
}

/** Keeps the floating pill in sync with the stored timer. */
export function renderTimerPill() {
  const pill = document.getElementById('timer-pill');
  const { timer, tasks } = getData();
  const task = timer && tasks.find((x) => x.id === timer.taskId && !x.archived);
  clearInterval(ticker);
  pill.hidden = !task;
  document.body.classList.toggle('has-timer', Boolean(task));
  if (!task) return;

  pill.style.setProperty('--task', `var(--c-${task.color})`);
  pill.innerHTML = `
    <span class="pill-dot" aria-hidden="true"></span>
    <span class="pill-name">${esc(task.name)}</span>
    <span class="pill-clock num" role="timer"></span>
    <button class="pill-stop" data-action="timer-stop" aria-label="${t('timer.stop')}">${icon('stop')}</button>`;
  const clock = pill.querySelector('.pill-clock');
  const tick = () => { clock.textContent = formatClock(Date.now() - timer.startedAt); };
  tick();
  ticker = setInterval(tick, 1000);
}
