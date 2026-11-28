# Momentum

A calm personal progress tracker. Plain HTML, CSS and JavaScript (ES modules): no framework, no build step, no server. Data stays in your browser's `localStorage`. It installs as a PWA and works offline.

## Run it locally

Modules, `fetch` (for the language files) and service workers don't work from `file://`, so serve the folder over HTTP:

```sh
python -m http.server 8000
```

Then open <http://localhost:8000>. Any static server works (`npx serve`, for example).

To install it, use your browser's "Install app" / "Add to Home Screen". After the first load it works fully offline.

## Tests

The progress maths lives in two small pure modules (`js/schedule.js`, `js/stats.js`). Check them with Node 20+:

```sh
node --test tests/stats.test.mjs
```

## Project layout

```
index.html              app shell (sidebar, tab bar, sheet, toast)
manifest.webmanifest    PWA manifest
sw.js                   service worker: precaches every file
css/  tokens.css        colours, type, spacing, both themes
      base.css          reset and typography
      components.css    cards, buttons, dots, sheet, toast, timer pill
      views.css         layout and screens
js/   app.js            boot, routing, rendering, event delegation
      store.js          state, localStorage, undoable commits, backup
      schedule.js       local dates and which days a task asks for
      stats.js          percentages, behind, weekly review (pure)
      format.js         minutes → "1h 10m", twelfths → "1 ¾"
      i18n.js           language files, Intl dates and numbers
      undo.js           the last 20 changes
      timer.js          focus timer
      ui/               dashboard, task detail, tasks list, calendar, settings, sheet, shared parts
lang/ en.json fr.json   all UI text
icons/                  logo (SVG) and generated PNG icons
tools/make-icons.mjs    renders the PNG icons from icons/icon.svg
tools/make-demo-data.mjs  writes the demo backups in demo/
demo/                   two demo backups to import
tests/stats.test.mjs    edge cases for the maths
```

## How progress is counted

- **Expected** for a period is the sum, day by day, of what the task asks for: its target on scheduled days for a per-day task, and target ÷ 7 on every day for a per-week task. Days before the task was created and paused days ask for nothing.
- **Done** is everything logged in the period, including unscheduled days.
- **Task %** = done ÷ expected, never capped. **Overall %** averages the tasks with each one capped at 100%.
- **So far** counts expected amounts up to today; **whole** counts the full week, month or year.
- **Behind** this week = what earlier days asked for minus what was logged on them. Today's log first covers today's own share; any surplus pays back earlier days.
- Fraction amounts are stored as whole twelfths (¼ = 3, ⅓ = 4, ½ = 6, 1 = 12), so sums are exact.

## Demo data

Two ready-made backups live in `demo/`. Import one from **Settings → Import backup** (it replaces your data, and Undo brings it back):

- `momentum-demo-steady.json`: a routine that mostly works. Months of history, a per-day time task with days over 100%, a Mon–Fri chapter task, per-week time and page tasks, a task created mid-month, day notes, and an archived task. This week is on track.
- `momentum-demo-catch-up.json`: every edge case at once. Two missed sessions this week, partial days, a per-week task behind pace, a 166% week, a two-week gap, a task paused until resumed, one paused until a date, a finished mid-week pause, a task with reminders off, a task created this week with a 300% day, one created today, and an archived task.

The files are dated around the day they were made. Regenerate them so this week's scenarios line up with today:

```sh
node tools/make-demo-data.mjs
```

They carry no settings, so importing keeps your theme and language.

## Adding a language

1. Copy `lang/en.json` to `lang/<code>.json` and translate the values.
2. Add the code to `LANGUAGES` in `js/i18n.js` (and to `FILES` in `sw.js` to precache it).

## Regenerating the icons

Edit `icons/icon.svg`, then run (needs Chrome or Edge installed):

```sh
node tools/make-icons.mjs
```

## Releasing a change

The service worker serves files from its cache. After changing any file, bump `VERSION` in `sw.js` so installed copies update.

---

Made by Abdelhakim Zetati ∞
