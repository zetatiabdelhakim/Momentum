// The amounts a person can choose: quick buttons, and the step of − and + in the day-by-day editor. Pure.
// Time is stored in minutes, fractions in 24ths (⅛ = 3, ⅓ = 8, ½ = 12, 1 = 24), so sums stay exact.

export const ONE = 24;
export const MAX_QUICK = 6;

/** What a quick button can hold, smallest first. */
export const QUICK_OPTIONS = {
  time: [5, 10, 15, 20, 25, 30, 45, 60, 90, 120, 180, 240],
  fraction: [3, 4, 6, 8, 9, 12, 15, 16, 18, 21, 24, 36, 48, 72, 96, 120, 240, 480], // ⅛ ⅙ ¼ ⅓ ⅜ ½ ⅝ ⅔ ¾ ⅞ 1 1½ 2 3 4 5 10 20
};

export const QUICK_DEFAULTS = {
  time: [10, 25, 30, 45, 60, 180],
  fraction: [6, 8, 12, 24, 48, 96],
};

export const quickAmounts = (task) => task.quick ?? QUICK_DEFAULTS[task.type];

/** How much one tap on − or + can change a day's target. */
export const STEPS = {
  time: [5, 10, 15, 30, 60],
  fraction: [3, 6, 8, 12, 24], // ⅛ ¼ ⅓ ½ 1
};

const MOST = { time: 24 * 60, fraction: 99 * ONE };

/** `value` changed by `change`, never below 0 (a day off) or above a full day. */
export const nudge = (type, value, change) => Math.min(MOST[type], Math.max(0, value + change));

/** The step to start with: small targets need small steps. */
export function defaultStep(type, target) {
  if (type === 'time') return target < 30 ? 5 : 15;
  return target < ONE ? 3 : 12;
}

/** Seven day targets → [{ amount, days: [1…7] }] in week order, without days off. */
export function dayGroups(dayTargets) {
  const groups = new Map();
  dayTargets.forEach((amount, i) => {
    if (amount) groups.set(amount, [...(groups.get(amount) ?? []), i + 1]);
  });
  return [...groups].map(([amount, days]) => ({ amount, days }));
}
