// Turning stored integers (minutes or 24ths) into readable values.
import { ONE } from './amounts.js';
import { formatNumber, t } from './i18n.js';

const NBSP = ' ';
/** Every 24th of 1. The odd ones only come from sums such as ⅛ + ⅙. */
const PARTS = ['', '1⁄24', '1⁄12', '⅛', '⅙', '5⁄24', '¼', '7⁄24', '⅓', '⅜', '5⁄12', '11⁄24', '½', '13⁄24', '7⁄12', '⅝', '⅔',
  '17⁄24', '¾', '19⁄24', '⅚', '⅞', '11⁄12', '23⁄24'];

/** 42 → '1 ¾' */
export function formatFraction(value) {
  const whole = Math.floor(value / ONE);
  const rest = value % ONE;
  if (!rest) return String(whole);
  return whole ? `${whole}${NBSP}${PARTS[rest]}` : PARTS[rest];
}

/** 70 → '1h 10m' */
export function formatDuration(minutes) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (!h) return t('duration.m', { m });
  return m ? t('duration.hm', { h, m }) : t('duration.h', { h });
}

/**
 * Values from stats may be uneven (per-week shares): round up so suggestions are never short,
 * to a whole minute or to a 12th, which reads better than a 24th.
 */
function rounded(task, value) {
  const exact = Math.round(value);
  if (Math.abs(value - exact) < 1e-6) return exact;
  return task.type === 'time' ? Math.ceil(value) : Math.ceil(value / 2) * 2;
}

export const formatValue = (task, value) =>
  (task.type === 'time' ? formatDuration : formatFraction)(rounded(task, value));

/** '1 ½ chapters' — the unit is typed in the singular and pluralised by the language's rules. */
export function formatWithUnit(task, value) {
  const amount = formatValue(task, value);
  if (task.type !== 'fraction' || !task.unit) return amount;
  return t('unit', { n: rounded(task, value) / ONE, amount, unit: task.unit });
}

/** Compact labels for the quick buttons, in every language: '10m', '1h', '1h30', '½'. */
export function formatQuickAmount(task, value) {
  if (task.type === 'fraction') return formatFraction(value);
  const h = Math.floor(value / 60);
  const m = value % 60;
  if (!h) return t('durationShort.m', { m });
  return m ? t('durationShort.hm', { h, m }) : t('durationShort.h', { h });
}

export const formatPercent = (value) => (value === null ? '—' : formatNumber(Math.round(value)));
