// Writes two demo backups to demo/, dated around today so every scenario shows up right away.
// Usage: node tools/make-demo-data.mjs   then import a file from Settings → Import backup.
// Amounts below are written the version 1 way (fractions in 12ths) and brought up to date by migrate().
// The files carry no settings, so importing keeps your theme and language. Both include deadlines.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { migrate } from '../js/migrate.js';
import { addDays, addMonths, eachDay, todayKey, weekStart, weekday } from '../js/schedule.js';

const today = todayKey();
const ago = (n) => addDays(today, -n);
const yesterday = ago(1);
const thisWeek = weekStart(today);
const pastDaysThisWeek = eachDay(thisWeek, yesterday); // empty on a Monday
const midMonth = Number(today.slice(8)) > 15 ? `${today.slice(0, 8)}15` : `${addMonths(today, -1).slice(0, 8)}15`;

// Seeded random numbers, so the files come out the same for a given day.
let seed = 20261128;
function random() {
  seed = (seed + 0x6d2b79f5) | 0;
  let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
}
const chance = (p) => random() < p;
const pick = (list) => list[Math.floor(random() * list.length)];

const EVERY_DAY = [1, 2, 3, 4, 5, 6, 7];
const WEEKDAYS = [1, 2, 3, 4, 5];

const task = (id, fields) => ({
  id, unit: '', days: EVERY_DAY, pauses: [], remindersOn: true, archived: false, ...fields,
});

/** Logs `amount()` on each day from `from` to `to` where `when(day)` is true. */
function fill(from, to, when, amount) {
  const logs = {};
  for (const day of eachDay(from, to)) if (when(day)) logs[day] = { value: amount(), note: '' };
  return logs;
}

const on = (days) => (day) => days.includes(weekday(day));
const often = (days, p) => (day) => days.includes(weekday(day)) && chance(p);

function setDay(logs, day, value, note = '') {
  if (value || note) logs[day] = { value, note };
  else delete logs[day];
}

/* ---------- 1. Steady: a routine that mostly works ---------- */

const deadline = (id, name, color, due, more = {}) => ({
  id: `dl-${id}`, name, color, due, createdAt: ago(20), doneOn: null, dropped: false,
  note: '', repeat: null, repeatDay: null, spawned: null, ...more,
});
const monthly = (due) => ({ repeat: 'month', repeatDay: Number(due.slice(8)) });

function steady() {
  const tasks = [
    // Twice as long at the weekend, with four quick buttons of its own.
    task('piano', { name: 'Piano', color: 'slate', type: 'time', target: 60, dayTargets: [30, 30, 30, 30, 30, 60, 60], quick: [10, 15, 30, 60], schedule: 'daily', createdAt: ago(120) }),
    task('reading', { name: 'Reading', color: 'sand', type: 'fraction', unit: 'chapter', target: 12, schedule: 'daily', days: WEEKDAYS, createdAt: ago(110) }),
    task('running', { name: 'Running', color: 'sage', type: 'time', target: 150, schedule: 'weekly', createdAt: ago(100) }),
    task('writing', { name: 'Writing', color: 'lavender', type: 'fraction', unit: 'page', target: 60, schedule: 'weekly', createdAt: ago(90) }),
    task('meditation', { name: 'Meditation', color: 'teal', type: 'time', target: 10, schedule: 'daily', createdAt: midMonth }),
    task('spanish', { name: 'Spanish', color: 'rose', type: 'time', target: 20, schedule: 'daily', days: [1, 3, 5], createdAt: ago(150), archived: true }),
  ];

  const logs = {
    piano: fill(ago(120), today, () => chance(0.9), () => pick([30, 30, 30, 35, 45, 60, 25])),
    reading: fill(ago(110), yesterday, (d) => (weekday(d) <= 5 ? chance(0.9) : chance(0.15)), () => pick([12, 12, 12, 18, 24, 9, 8])),
    running: fill(ago(100), yesterday, often([2, 4, 6], 0.9), () => pick([45, 50, 55, 60])),
    writing: fill(ago(90), yesterday, () => chance(0.5), () => pick([12, 18, 24, 8, 6])),
    meditation: fill(midMonth, today, () => chance(0.95), () => pick([10, 10, 12, 15])),
    spanish: fill(ago(150), ago(60), often([1, 3, 5], 0.8), () => pick([20, 25, 15])),
  };

  setDay(logs.piano, ago(9), 90, 'Recital prep');
  setDay(logs.piano, ago(23), 0, 'Travelling, no piano');
  setDay(logs.reading, ago(15), 36, 'Finished the book on the train');
  setDay(logs.running, ago(30), 75, 'Long run, 12 km');

  // This week is on track, so the dashboard shows the calm "All good" state.
  const atLeast = (taskLogs, day, value) => setDay(taskLogs, day, Math.max(value, taskLogs[day]?.value ?? 0));
  pastDaysThisWeek.forEach((day, i) => {
    atLeast(logs.piano, day, 30);
    if (weekday(day) <= 5) atLeast(logs.reading, day, 12);
    if (day >= midMonth) atLeast(logs.meditation, day, 10);
    setDay(logs.running, day, i % 2 ? 60 : 0);
    setDay(logs.writing, day, i % 2 ? 0 : 24);
  });
  const deadlines = [
    deadline('rent', 'Pay rent', 'ocean', today, { ...monthly(today), time: '18:00' }),
    deadline('gift', 'Gift for Sara', 'lavender', addDays(today, 2)),
    deadline('passport', 'Renew passport', 'stone', addDays(today, 9), { note: 'Bring the old passport + 2 photos' }),
    deadline('dentist', 'Book dentist', 'sage', addDays(today, 1), { doneOn: ago(1) }),
  ];
  return { version: 1, tasks, logs, deadlines, dismissed: {} };
}

/* ---------- 2. Catch-up: every edge case at once ---------- */

function catchUp() {
  const coding = pastDaysThisWeek.length >= 2 ? pastDaysThisWeek.at(-2) : today; // created this week
  const yogaPause = addDays(weekStart(ago(14)), 2); // Wednesday two weeks ago

  const tasks = [
    // Two whole sessions missed this week → "Behind: 2 sessions (Mon, Wed)" + a reminder card.
    task('guitar', { name: 'Guitar', color: 'clay', type: 'time', target: 45, schedule: 'daily', days: [1, 2, 3, 4, 5, 6], createdAt: ago(140) }),
    // Only part of each day done → "Behind: ¾ this week".
    task('reading', { name: 'Reading', color: 'ochre', type: 'fraction', unit: 'chapter', target: 6, schedule: 'daily', createdAt: ago(80) }),
    // Per-week target well behind pace this week; one past week at 166%.
    task('gym', { name: 'Gym', color: 'ocean', type: 'time', target: 180, schedule: 'weekly', createdAt: ago(100) }),
    // Paused until resumed (shows in the Paused section, hatched days in its calendar).
    task('drawing', { name: 'Drawing', color: 'plum', type: 'time', target: 60, schedule: 'daily', createdAt: ago(90), pauses: [{ from: ago(5), to: null }] }),
    // Paused until a date: "Paused · resumes …".
    task('japanese', { name: 'Japanese', color: 'rose', type: 'time', target: 20, schedule: 'daily', days: WEEKDAYS, createdAt: ago(60), pauses: [{ from: ago(2), to: addDays(today, 5) }] }),
    // A finished mid-week pause two weeks ago, reminders off, behind this week (card says so, no reminder card).
    task('yoga', { name: 'Yoga', color: 'teal', type: 'time', target: 30, schedule: 'daily', createdAt: ago(70), remindersOn: false, pauses: [{ from: yogaPause, to: addDays(yogaPause, 2) }] }),
    // Created this week (prorated) with a 300% first day.
    task('coding', { name: 'Side project', color: 'moss', type: 'time', target: 120, schedule: 'daily', days: WEEKDAYS, createdAt: coding }),
    // Created today, nothing logged yet.
    task('stretching', { name: 'Stretching', color: 'stone', type: 'time', target: 10, schedule: 'daily', createdAt: today }),
    // Archived with history.
    task('journal', { name: 'Journal', color: 'lavender', type: 'fraction', unit: 'page', target: 12, schedule: 'daily', createdAt: ago(200), archived: true }),
  ];

  const guitar = fill(ago(140), ago(71), often([1, 2, 3, 4, 5, 6], 0.85), () => pick([45, 45, 30, 60, 50]));
  Object.assign(guitar, fill(ago(56), ago(7), often([1, 2, 3, 4, 5, 6], 0.8), () => pick([45, 45, 30, 60])));
  setDay(guitar, ago(70), 0, 'Holiday — two weeks off'); // the gap: nothing logged from 70 to 57 days ago
  const scheduledThisWeek = pastDaysThisWeek.filter(on([1, 2, 3, 4, 5, 6]));
  scheduledThisWeek.forEach((day, i) => setDay(guitar, day, i === 0 || i === 2 ? 0 : 45));
  if (scheduledThisWeek[0]) setDay(guitar, scheduledThisWeek[0], 0, 'Sick');

  const reading = fill(ago(80), ago(7), () => chance(0.8), () => pick([6, 6, 3, 9, 12, 4]));
  pastDaysThisWeek.forEach((day) => setDay(reading, day, 3));

  const gym = fill(ago(100), ago(7), often([1, 3, 5], 0.75), () => pick([45, 60, 75, 90]));
  for (const day of eachDay(weekStart(ago(21)), addDays(weekStart(ago(21)), 4))) setDay(gym, day, 60); // 5h week
  if (pastDaysThisWeek[0]) setDay(gym, pastDaysThisWeek[0], 30);

  const drawing = fill(ago(90), ago(6), () => chance(0.7), () => pick([60, 45, 90, 30]));
  setDay(drawing, ago(5), 0, 'Pausing for exams');

  const japanese = fill(ago(60), ago(3), often(WEEKDAYS, 0.85), () => pick([20, 20, 25, 15]));

  const yoga = fill(ago(70), ago(7), (d) => !(d >= yogaPause && d <= addDays(yogaPause, 2)) && chance(0.8), () => pick([30, 30, 20, 45]));
  pastDaysThisWeek.forEach((day, i) => setDay(yoga, day, i % 3 === 1 ? 0 : 30));

  const codingLogs = {};
  if (coding < today) {
    setDay(codingLogs, coding, 360, 'Weekend energy on a weekday');
    setDay(codingLogs, addDays(coding, 1), 60);
  }

  const journal = fill(ago(200), ago(100), () => chance(0.7), () => pick([12, 12, 6, 18]));

  return {
    version: 1,
    tasks,
    logs: { guitar, reading, gym, drawing, japanese, yoga, coding: codingLogs, journal },
    // Late twice, five due today (so the ruler shows "+2"), one each of done early, done late, on the day, dropped.
    deadlines: [
      deadline('tax', 'Tax papers', 'clay', ago(1)),
      deadline('visa', 'Visa photos', 'rose', ago(6), { note: '2 photos, white background, 35 × 45 mm' }),
      deadline('rent', 'Pay rent', 'ocean', today, monthly(today)),
      deadline('vet', 'Vet appointment', 'teal', today),
      deadline('return', 'Return parcel', 'sand', today),
      deadline('call', 'Call the bank', 'slate', today),
      deadline('mom', 'Mom’s birthday card', 'plum', today),
      deadline('car', 'Car insurance', 'ochre', addDays(today, 1)),
      deadline('cv', 'Update CV', 'sage', addDays(today, 2)),
      deadline('flat', 'Flat inspection', 'stone', addDays(today, 12)),
      deadline('dentist', 'Book dentist', 'moss', addDays(today, 2), { doneOn: ago(2) }),
      deadline('form', 'School form', 'lavender', ago(4), { doneOn: ago(2) }),
      deadline('plants', 'Repot plants', 'teal', ago(3), { doneOn: ago(3) }),
      deadline('gym', 'Cancel old gym', 'clay', ago(5), { doneOn: ago(1), dropped: true }),
      deadline('phone', 'Phone bill', 'ocean', addDays(today, 18), { ...monthly(addDays(today, 18)), createdAt: ago(60) }),
      deadline('oldphone', 'Phone bill', 'ocean', ago(42), { doneOn: ago(43) }),
      deadline('keys', 'Copy house keys', 'sand', ago(50), { doneOn: ago(48) }),
      deadline('boiler', 'Boiler check', 'stone', ago(70), { doneOn: ago(72) }),
    ],
    dismissed: {},
  };
}

const outDir = join(resolve(import.meta.dirname, '..'), 'demo');
mkdirSync(outDir, { recursive: true });
for (const [name, data] of [['momentum-demo-steady.json', migrate(steady())], ['momentum-demo-catch-up.json', migrate(catchUp())]]) {
  writeFileSync(join(outDir, name), `${JSON.stringify({ ...data, exportedAt: new Date().toISOString() }, null, 2)}\n`);
  console.log(`demo/${name}  ${data.tasks.length} tasks, ${data.deadlines.length} deadlines`);
}
