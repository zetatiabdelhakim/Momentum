// UI text lives in lang/<code>.json. Dates, weekdays and numbers come from Intl.
import { addDays, fromKey } from './schedule.js';

/** To add a language: drop lang/<code>.json next to the others and add its code here. */
export const LANGUAGES = ['en', 'fr'];

let lang = 'en';
let strings = {};

export async function loadLanguage(code) {
  const safe = LANGUAGES.includes(code) ? code : 'en';
  const response = await fetch(`lang/${safe}.json`);
  strings = await response.json();
  lang = safe;
  document.documentElement.lang = safe;
}

export const currentLanguage = () => lang;

/** t('reminder.sessions', { n: 2 }) — objects with one/other keys are plural forms. */
export function t(key, vars = {}) {
  let text = key.split('.').reduce((node, part) => node?.[part], strings);
  if (text && typeof text === 'object') {
    text = text[new Intl.PluralRules(lang).select(vars.n ?? 0)] ?? text.other;
  }
  if (typeof text !== 'string') return key;
  return text.replace(/\{(\w+)\}/g, (_, name) => vars[name] ?? '');
}

/** Fills elements marked with data-i18n (text) or data-i18n-label (aria-label). */
export function translatePage(root = document) {
  root.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  root.querySelectorAll('[data-i18n-label]').forEach((el) => el.setAttribute('aria-label', t(el.dataset.i18nLabel)));
}

export const formatDate = (key, options) => new Intl.DateTimeFormat(lang, options).format(fromKey(key));

/** '18:00' → '6:00 PM' or '18:00', following the clock the device uses. */
export function formatTime(time) {
  const { hour12 } = new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions();
  const [h, m] = time.split(':').map(Number);
  return new Intl.DateTimeFormat(lang, { hour: 'numeric', minute: '2-digit', hour12 }).format(new Date(2024, 0, 1, h, m));
}

export const formatNumber = (n) => new Intl.NumberFormat(lang, { maximumFractionDigits: 0 }).format(n);

/** Monday-first weekday names: style is 'narrow', 'short' or 'long'. */
export const weekdayNames = (style) =>
  Array.from({ length: 7 }, (_, i) => formatDate(addDays('2024-01-01', i), { weekday: style }));

export function languageName(code) {
  const name = new Intl.DisplayNames([code], { type: 'language' }).of(code);
  return name.charAt(0).toLocaleUpperCase(code) + name.slice(1);
}
