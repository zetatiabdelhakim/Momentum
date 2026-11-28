// Turning stored integers (minutes or twelfths) into readable values.
import { formatNumber, t } from './i18n.js';

const NBSP = ' ';
const TWELFTHS = ['', '1⁄12', '⅙', '¼', '⅓', '5⁄12', '½', '7⁄12', '⅔', '¾', '⅚', '11⁄12'];

export const QUICK_AMOUNTS = {
  time: [10, 25, 30, 45, 60, 180], // minutes
  fraction: [3, 4, 6, 12, 24, 48], // twelfths: ¼ ⅓ ½ 1 2 4
};

/** 21 → '1 ¾' */
export function formatFraction(twelfths) {
  const whole = Math.floor(twelfths / 12);
  const rest = twelfths % 12;
  if (!rest) return String(whole);
  return whole ? `${whole}${NBSP}${TWELFTHS[rest]}` : TWELFTHS[rest];
}

/** 70 → '1h 10m' */
export function formatDuration(minutes) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (!h) return t('duration.m', { m });
  return m ? t('duration.hm', { h, m }) : t('duration.h', { h });
}

/** Values from stats may be fractional (per-week shares): round up so suggestions are never short. */
export const formatValue = (task, value) =>
  task.type === 'time' ? formatDuration(Math.ceil(value - 1e-9)) : formatFraction(Math.ceil(value - 1e-9));

/** '1 ½ chapters' — the unit is typed in the singular and pluralised by the language's rules. */
export function formatWithUnit(task, value) {
  const amount = formatValue(task, value);
  if (task.type !== 'fraction' || !task.unit) return amount;
  return t('unit', { n: Math.ceil(value - 1e-9) / 12, amount, unit: task.unit });
}

/** Compact labels for the quick buttons, in every language: '10m', '1h', '½'. */
export function formatQuickAmount(task, value) {
  if (task.type === 'fraction') return formatFraction(value);
  return value % 60 ? t('durationShort.m', { m: value }) : t('durationShort.h', { h: value / 60 });
}

export const formatPercent = (value) => (value === null ? '—' : formatNumber(Math.round(value)));
