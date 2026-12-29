// Two parts of the task form: the day-by-day target editor and the quick button picker.
// What is chosen lives in `draft` until the form is saved.
import { MAX_QUICK, ONE, QUICK_DEFAULTS, QUICK_OPTIONS, STEPS, defaultStep, nudge } from '../amounts.js';
import { t, weekdayNames } from '../i18n.js';
import { formatQuickAmount, formatWithUnit } from '../format.js';

const FALLBACK = { time: 60, fraction: ONE }; // when the target is still empty

let draft = null; // { type, dayTargets: seven amounts | null, day: 0–6, step, quick: { time, fraction }, open, message }

/** Call before opening the form; `task` is null for a new one. */
export function startDraft(task) {
  const type = task?.type ?? 'time';
  draft = {
    type,
    dayTargets: task?.dayTargets ? [...task.dayTargets] : null,
    day: 0,
    quick: { ...QUICK_DEFAULTS, ...(task?.quick ? { [type]: task.quick } : {}) },
    open: false,
    message: '',
  };
  if (draft.dayTargets) startDays();
}

/** Picks the biggest day and a step that suits it. */
function startDays() {
  const top = Math.max(...draft.dayTargets);
  Object.assign(draft, { day: draft.dayTargets.indexOf(top), step: defaultStep(draft.type, top) });
}

const amountText = (amount) => (amount ? formatQuickAmount(draft, amount) : t('form.dayOff'));

/* ---------- day by day ---------- */

/** 'Mon' → 'Mo', 'lun.' → 'Lu' */
export function twoLetters(name) {
  const letters = name.replace(/[^\p{L}]/gu, '');
  return letters.charAt(0).toLocaleUpperCase() + letters.charAt(1);
}

export function dayEditor(unit = '') {
  if (!draft.dayTargets) return '';
  const { dayTargets, day } = draft;
  const long = weekdayNames('long');
  const top = Math.max(...dayTargets, 1);
  const total = dayTargets.reduce((a, b) => a + b, 0);
  const bars = weekdayNames('short').map((name, i) => `
    <button type="button" class="day-bar${dayTargets[i] ? '' : ' is-off'}" data-action="plan-day" data-day="${i}"
      aria-pressed="${i === day}" aria-label="${long[i]}, ${amountText(dayTargets[i])}">
      <span class="day-amount num">${amountText(dayTargets[i])}</span>
      <span class="day-track"><i style="height:${((dayTargets[i] / top) * 100).toFixed(1)}%"></i></span>
      <span class="day-name">${twoLetters(name)}</span>
    </button>`).join('');
  const steps = STEPS[draft.type].map((amount) => `
    <button type="button" class="chip" data-action="plan-step-size" data-step="${amount}" aria-pressed="${amount === draft.step}">
      ${formatQuickAmount(draft, amount)}</button>`).join('');
  const change = formatQuickAmount(draft, draft.step);
  return `
    <div class="day-bars">${bars}</div>
    <div class="stepper">
      <button type="button" data-action="plan-step" data-sign="-1" aria-label="− ${change}">−</button>
      <p aria-live="polite"><span class="muted small">${long[day]}</span>
        <strong class="num">${dayTargets[day] ? formatWithUnit({ type: draft.type, unit }, dayTargets[day]) : t('form.dayOff')}</strong></p>
      <button type="button" data-action="plan-step" data-sign="1" aria-label="+ ${change}">+</button>
    </div>
    <div class="step-sizes is-${draft.type}" role="group" aria-label="${t('form.step')}">
      <span class="muted small" aria-hidden="true">${t('form.step')}</span>${steps}
    </div>
    <p class="hint num day-total">${total ? t('form.weekTotal', { amount: formatWithUnit({ type: draft.type, unit }, total) }) : t('form.errorDays')}</p>`;
}

/** Updates the editor in place, so the bars glide to their new height and the pressed button keeps focus. */
function paintDays(form) {
  const box = form.querySelector('[data-part="days"]');
  const fresh = document.createElement('div');
  fresh.innerHTML = dayEditor(form.elements.unit.value.trim());
  if (!box.childElementCount || !fresh.childElementCount || box.dataset.type !== draft.type) {
    box.dataset.type = draft.type;
    box.replaceChildren(...fresh.childNodes);
    return;
  }
  const next = fresh.querySelectorAll('.day-bar');
  box.querySelectorAll('.day-bar').forEach((bar, i) => {
    bar.className = next[i].className;
    bar.setAttribute('aria-pressed', next[i].getAttribute('aria-pressed'));
    bar.setAttribute('aria-label', next[i].getAttribute('aria-label'));
    bar.querySelector('.day-amount').textContent = next[i].querySelector('.day-amount').textContent;
    bar.querySelector('i').style.height = next[i].querySelector('i').style.height;
  });
  for (const [selector, name] of [['.step-sizes button', 'aria-pressed'], ['.stepper button', 'aria-label']]) {
    const now = fresh.querySelectorAll(selector);
    box.querySelectorAll(selector).forEach((el, i) => el.setAttribute(name, now[i].getAttribute(name)));
  }
  box.querySelector('.stepper p').innerHTML = fresh.querySelector('.stepper p').innerHTML;
  box.querySelector('.day-total').textContent = fresh.querySelector('.day-total').textContent;
}

/** The single target as typed in the form. */
function typedTarget(form) {
  const f = new FormData(form);
  return Math.round(draft.type === 'time'
    ? Number(f.get('hours')) * 60 + Number(f.get('minutes'))
    : Number(f.get('whole')) * ONE + Number(f.get('part')));
}

/* ---------- quick buttons ---------- */

export function quickField() {
  const chosen = draft.quick[draft.type];
  const { open } = draft;
  const chip = (amount) => {
    const on = chosen.includes(amount);
    return `<button type="button" class="chip${!on && chosen.length === MAX_QUICK ? ' is-waiting' : ''}" data-action="plan-quick"
      data-amount="${amount}" data-key="pq-${amount}" aria-pressed="${on}">${formatQuickAmount(draft, amount)}</button>`;
  };
  return `
    <div class="quick-head">
      <span class="field-label" id="quick-label">${t('form.quick')}</span>
      <button type="button" class="btn btn-quiet btn-small" data-action="plan-quick-open" data-key="pq-open" aria-expanded="${open}">
        ${t(open ? 'common.done' : 'form.quickChange')}</button>
    </div>
    <div class="quick is-${draft.type}" style="--n:${chosen.length}" aria-hidden="true">
      ${chosen.map((amount) => `<span class="chip">${formatQuickAmount(draft, amount)}</span>`).join('')}
    </div>
    ${open ? `
      <div class="quick-options is-${draft.type}" role="group" aria-labelledby="quick-label">${QUICK_OPTIONS[draft.type].map(chip).join('')}</div>
      <p class="hint" aria-live="polite">${draft.message || t('form.quickHint', { n: chosen.length, max: MAX_QUICK })}</p>` : ''}`;
}

function paintQuick(form) {
  const box = form.querySelector('[data-part="quick"]');
  const { key } = box.contains(document.activeElement) ? document.activeElement.dataset : {};
  box.innerHTML = quickField();
  if (key) box.querySelector(`[data-key="${key}"]`)?.focus({ preventScroll: true });
}

function toggleQuick(amount) {
  const chosen = draft.quick[draft.type];
  draft.message = '';
  if (chosen.includes(amount)) {
    if (chosen.length === 1) draft.message = t('form.quickMin');
    else draft.quick[draft.type] = chosen.filter((a) => a !== amount);
  } else if (chosen.length === MAX_QUICK) draft.message = t('form.quickMax', { max: MAX_QUICK });
  else draft.quick[draft.type] = [...chosen, amount].sort((a, b) => a - b);
}

/* ---------- used by the form ---------- */

/** Runs on every change in the form: follows the chosen type and colour, and fills the day editor the first time. */
export function syncPlan(form) {
  const f = new FormData(form);
  form.style.setProperty('--task', `var(--c-${f.get('color')})`);
  const type = f.get('type') ?? draft.type; // disabled radios are not submitted
  if (type !== draft.type) Object.assign(draft, { type, dayTargets: null, message: '' });
  if (f.get('varies') === '1' && !draft.dayTargets) {
    const days = f.getAll('days').map(Number);
    const amount = typedTarget(form) || FALLBACK[type];
    draft.dayTargets = Array.from({ length: 7 }, (_, i) => (days.includes(i + 1) ? amount : 0));
    startDays();
  }
  paintDays(form);
  paintQuick(form);
}

/** { target, days, dayTargets, quick } to store. Day-by-day targets that are all equal become one target. */
export function readPlan(form) {
  const f = new FormData(form);
  const chosen = draft.quick[draft.type];
  const quick = String(chosen) === String(QUICK_DEFAULTS[draft.type]) ? null : chosen;
  const daily = f.get('schedule') === 'daily';
  if (!daily || f.get('varies') !== '1') {
    return { target: typedTarget(form), days: daily ? f.getAll('days').map(Number) : [1, 2, 3, 4, 5, 6, 7], dayTargets: null, quick };
  }
  const days = [1, 2, 3, 4, 5, 6, 7].filter((d) => draft.dayTargets[d - 1]);
  const amounts = days.map((d) => draft.dayTargets[d - 1]);
  const same = new Set(amounts).size <= 1;
  return { target: Math.max(...amounts, 1), days, dayTargets: same ? null : [...draft.dayTargets], quick };
}

export const planActions = {
  'plan-day': (el) => { draft.day = Number(el.dataset.day); paintDays(el.form); },
  'plan-step': (el) => {
    draft.dayTargets[draft.day] = nudge(draft.type, draft.dayTargets[draft.day], Number(el.dataset.sign) * draft.step);
    paintDays(el.form);
  },
  'plan-step-size': (el) => { draft.step = Number(el.dataset.step); paintDays(el.form); },
  'plan-quick-open': (el) => {
    const { form } = el; // painting replaces the button
    Object.assign(draft, { open: !draft.open, message: '' });
    paintQuick(form);
  },
  'plan-quick': (el) => {
    const { form } = el;
    toggleQuick(Number(el.dataset.amount));
    paintQuick(form);
  },
};
