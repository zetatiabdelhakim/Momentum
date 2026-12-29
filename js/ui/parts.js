// Small markup pieces shared by the views: dots, segmented lines, quick buttons, icons.
import { commit, getData, getEntry, setEntry } from '../store.js';
import { todayKey } from '../schedule.js';
import { formatDate, t } from '../i18n.js';
import { quickAmounts } from '../amounts.js';
import { formatPercent, formatQuickAmount, formatValue } from '../format.js';

export const COLORS = [
  'slate', 'ocean', 'teal', 'sage', 'moss', 'sand', 'ochre', 'clay', 'rose', 'plum', 'lavender', 'stone',
];

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (text) => String(text).replace(/[&<>"']/g, (c) => ESCAPES[c]);

export const taskVar = (task) => `--task: var(--c-${task.color})`;

const ICONS = {
  back: '<path d="M10 3 5 8l5 5"/>',
  next: '<path d="m6 3 5 5-5 5"/>',
  close: '<path d="m4 4 8 8M12 4l-8 8"/>',
  play: '<path d="M5 3.5v9l7.5-4.5z" fill="currentColor"/>',
  stop: '<rect x="4" y="4" width="8" height="8" rx="1.5" fill="currentColor"/>',
  plus: '<path d="M8 3v10M3 8h10"/>',
  check: '<path d="m3.5 8.5 3 3 6-7"/>',
  minus: '<path d="M4 8h8"/>',
  select: '<rect x="2.5" y="2.5" width="11" height="11" rx="3"/><path d="m5.5 8.2 1.7 1.7 3.3-3.8"/>',
  repeat: '<path d="M3 7.5V7a3 3 0 0 1 3-3h6.5M10.5 2 12.5 4l-2 2M13 8.5V9a3 3 0 0 1-3 3H3.5M5.5 14l-2-2 2-2"/>',
};

export const icon = (name) =>
  `<svg class="icon" viewBox="0 0 16 16" aria-hidden="true">${ICONS[name]}</svg>`;

/** One option of a .segmented-radio group. */
export const radio = (name, value, label, checked, disabled = false) => `
  <label><input type="radio" name="${name}" value="${value}" ${checked ? 'checked' : ''} ${disabled ? 'disabled' : ''}><span>${label}</span></label>`;

/** The 12 round colour swatches used by the task and deadline forms. */
export const colorField = (selected) => `
  <fieldset class="field">
    <legend class="field-label">${t('form.color')}</legend>
    <div class="swatches">
      ${COLORS.map((color) => `
        <label class="swatch-option" style="--task: var(--c-${color})" title="${t(`colors.${color}`)}">
          <input type="radio" name="color" value="${color}" ${color === selected ? 'checked' : ''} aria-label="${t(`colors.${color}`)}">
          <span aria-hidden="true"></span>
        </label>`).join('')}
    </div>
  </fieldset>`;

/** One progress dot. `level` comes from stats.dayLevel(). */
export function dot({ kind, ratio }, label = '') {
  const classes = ['dot', `dot-${kind}`];
  if (kind === 'day' && ratio <= 0) classes.push('is-empty');
  if (ratio >= 1) classes.push('is-full');
  const title = label ? ` title="${esc(label)}"` : '';
  return `<span class="${classes.join(' ')}" style="--level:${Math.min(ratio, 1).toFixed(2)}"${title}></span>`;
}

/** A row of dots that fills up, used for the big overall number. */
export function dotBar(value, count = 28) {
  const filled = value === null ? 0 : Math.round((Math.min(value, 100) / 100) * count);
  const dots = Array.from({ length: count }, (_, i) => `<i class="${i < filled ? 'on' : ''}"></i>`).join('');
  return `<div class="dotbar" aria-hidden="true">${dots}</div>`;
}

/** A thin segmented line. Values over 100% fill every segment and gain a soft accent tip. */
export function segLine(value, count = 12) {
  const filled = value === null ? 0 : Math.round((Math.min(value, 100) / 100) * count);
  const segments = Array.from({ length: count }, (_, i) => `<i class="${i < filled ? 'on' : ''}"></i>`).join('');
  return `<div class="segline${value > 100 ? ' is-over' : ''}" aria-hidden="true">${segments}</div>`;
}

/** A battery whose liquid rises to `value` (0 to 100). `key` lets the app animate from the last level shown. */
export function battery(value, key) {
  const full = value >= 100;
  const wave = value > 0 && !full
    ? '<svg viewBox="0 0 80 6" preserveAspectRatio="none"><path d="M0 3Q10 0 20 3T40 3T60 3T80 3V6H0Z"/></svg>' : '';
  return `
    <span class="battery${full ? ' is-full' : ''}" aria-hidden="true">
      <span class="battery-in"><span class="liquid" data-fill="${key}" style="height:${value.toFixed(1)}%">${wave}</span></span>
      <span class="battery-text num">${full ? icon('check') : `${formatPercent(value)}<span class="pct-sign">%</span>`}</span>
    </span>`;
}

/** '67%' with a quieter percent sign. `key` lets the app animate the number when it changes. */
export function percentNum(value, key, extraClass = '') {
  const sign = value === null ? '' : '<span class="pct-sign">%</span>';
  return `<span class="num ${extraClass}" data-num="${key}">${formatPercent(value)}${sign}</span>`;
}

/* ---------- quick add / subtract ---------- */

const subtracting = new Set();

/** The ± button that flips a set of quick buttons between adding and subtracting. */
export function signToggle(scope) {
  return `
    <button class="chip chip-sign" data-action="toggle-sign" data-scope="${scope}" data-key="s-${scope}"
      aria-pressed="${subtracting.has(scope)}" aria-label="${t('quick.toggle')}" title="${t('quick.toggle')}">±</button>`;
}

/** The task's one-tap amounts (1 to 6). In subtract mode they read "−10m". */
export function quickButtons(task, date, scope) {
  const minus = subtracting.has(scope);
  const amounts = quickAmounts(task);
  const chips = amounts.map((amount) => `
    <button class="chip" data-action="quick" data-task="${task.id}" data-date="${date}"
      data-amount="${minus ? -amount : amount}" data-key="q-${scope}-${amount}">
      ${minus ? '−' : ''}${formatQuickAmount(task, amount)}</button>`).join('');
  return `<div class="quick is-${task.type}${minus ? ' is-minus' : ''}" style="--n:${amounts.length}">${chips}</div>`;
}

function logAmount(taskId, date, amount) {
  const task = getData().tasks.find((x) => x.id === taskId);
  const entry = getEntry(getData(), taskId, date);
  const change = Math.max(0, entry.value + amount) - entry.value;
  if (!task || !change) return;

  const signed = `${change > 0 ? '+' : '−'}${formatValue(task, Math.abs(change))}`;
  const message = date === todayKey()
    ? t('toast.logged', { amount: signed, name: task.name })
    : t('toast.loggedOn', { amount: signed, name: task.name, date: formatDate(date, { day: 'numeric', month: 'short' }) });
  commit(message, (state) => setEntry(state, taskId, date, { ...entry, value: entry.value + change }));
}

export const sharedActions = {
  quick: (el) => logAmount(el.dataset.task, el.dataset.date, Number(el.dataset.amount)),
  'toggle-sign': (el) => {
    const { scope } = el.dataset;
    if (!subtracting.delete(scope)) subtracting.add(scope);
    return true; // re-render
  },
};
