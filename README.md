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

The progress maths lives in small pure modules (`js/schedule.js`, `js/stats.js`, `js/deadlines.js`, `js/backup.js`). Check them with Node 20+:

```sh
node --test tests/stats.test.mjs
node --test tests/deadlines.test.mjs
node --test tests/backup.test.mjs
node --test tests/plans.test.mjs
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
      schedule.js       local dates, what a task asks for each day, its past targets
      amounts.js        the amounts to choose from: quick buttons, steps (pure)
      migrate.js        brings older data up to date, checks imported tasks (pure)
      stats.js          percentages, behind, weekly review (pure)
      deadlines.js      deadline status, countdowns, repeats, the Today ruler (pure)
      backup.js         when to show the backup reminder (pure)
      format.js         minutes → "1h 10m", 24ths → "1 ¾"
      i18n.js           language files, Intl dates and numbers
      undo.js           the last 20 changes
      timer.js          focus timer
      ui/               dashboard, task detail, its form (planfields), tasks list, calendar, deadlines, settings, sheet,
                        select mode, shared parts
lang/ en.json fr.json   all UI text
icons/                  logo (SVG) and generated PNG icons
tools/make-icons.mjs    renders the PNG icons from icons/icon.svg
tools/make-demo-data.mjs  writes the demo backups in demo/
demo/                   two demo backups to import
tests/                  edge cases for the maths, targets, deadlines and the backup reminder
```

## How progress is counted

- **Expected** for a period is the sum, day by day, of what the task asks for: its target on scheduled days for a per-day task, and target ÷ 7 on every day for a per-week task. Days before the task was created and paused days ask for nothing.
- **Done** is everything logged in the period, including unscheduled days.
- **Task %** = done ÷ expected, never capped. **Overall %** averages the tasks with each one capped at 100%.
- **So far** counts expected amounts up to today; **whole** counts the full week, month or year.
- **Behind** (per-day tasks only) = what earlier days asked for minus what was logged on them. Today's log first covers today's own share; any surplus pays back earlier days. A per-week task is never "behind": it shows what is left this week and a suggested share for today.
- **Day by day**: a per-day task can ask for a different amount each weekday; 0 is a day off. Seven equal days are saved as one target.
- **Changing a target** never rewrites the past. A per-day target counts from today, a weekly goal from this Monday; earlier days keep the target they had (`task.past`).
- **Quick buttons**: each task has 1 to 6, picked from a fixed list. `task.quick` is null while it uses the usual six.
- **Battery row** (Today, under Overall progress): one battery per daily task scheduled today, filled by what is logged; a full one shows a check. Weekly tasks sit below as suggestions ("If you like"). On Sunday, weekly goals still open that morning become batteries showing the week so far. Tapping one jumps to its card.
- **Deadlines** are separate one-shot tasks and never count toward any percentage. On Today, the "Due soon" ruler shows late ones and those due today or in the next 2 days, at most 4 per day (3 and a "+N" when there are more).
- **Deadlines with a time** count down in hours and minutes on their last day and are late once the time has passed. All-day ones are late the next day. The app can't send a notification while it is closed.
- **Repeating deadlines** (weekly, monthly, yearly) create their next one when marked done or dropped. A monthly one keeps its day: the 31st falls on the 28th in February and goes back to the 31st in March. Marking it not done removes that next one again if it is still open.
- **Done** shows the last 30 days; older finished deadlines are behind "Show older".
- **Select** (next to New on Deadlines and Tasks) picks rows from one section at a time; **Select all** picks every row of that section. Tasks can only be deleted from Archived, as everywhere else in the app.
- **Backup** always uses the file name `momentum-backup.json`. On a phone it opens the share sheet, so "Save to Files" can replace the previous file. Today shows a reminder after 30 days without a backup (or after a week of use with none); "Later" hides it for 7 days.
- Fraction amounts are stored as whole 24ths (⅛ = 3, ¼ = 6, ⅓ = 8, ½ = 12, 1 = 24), so sums are exact. Data and backups from version 1 used 12ths; they are converted when read.

## Demo data

Two ready-made backups live in `demo/`. Import one from **Settings → Import backup** (it replaces your data, and Undo brings it back):

- `momentum-demo-steady.json`: a routine that mostly works. Months of history, a per-day time task with days over 100%, a Mon–Fri chapter task, per-week time and page tasks, a task created mid-month, day notes, and an archived task. This week is on track. Deadlines: rent due today (monthly), one in 2 days, one later with a note, one done early.
- `momentum-demo-catch-up.json`: every edge case at once. Two missed sessions this week, partial days, a per-week task behind pace, a 166% week, a two-week gap, a task paused until resumed, one paused until a date, a finished mid-week pause, a task with reminders off, a task created this week with a 300% day, one created today, and an archived task. Deadlines: two late (one with a note), five due today (the ruler shows "+2", rent repeats monthly), a monthly phone bill, done early, done late, done on the day, one dropped, and three finished more than 30 days ago (behind "Show older").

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
