# Deadlines and calmer weekly tasks — design

Date: 2026-12-04 · Status: approved in conversation, awaiting doc approval

## Why

1. Weekly tasks (e.g. 1h30 per week) currently say "Behind" the moment a day passes without logging.
   That contradicts what a weekly goal means. The user only wants the suggestion.
2. The user wants one-shot tasks: things that just need doing once, before a deadline, with a calm
   reminder on Today when the deadline is close.

## Goals

- Weekly tasks never show "Behind" or reminder cards; they keep "X left this week" and "Suggested today".
- A new **Deadlines** tab for one-shot tasks, with a Today reminder that fits Momentum's look.
- Every action you'd expect: create, edit, mark done, mark not done, new date, drop, delete, all undoable.

## Non-goals / anti-goals

- No redesign of anything else in the app. Same tokens, type, cards, sheets and motion.
- Deadlines never affect any percentage (overall, week, month, year) or the weekly review.
- No strikethrough on done items, anywhere.
- No badges or counters on the tab.

## Approaches considered

- **Today reminder:** A tags · B ticklist card · C day ruler · D one quiet line.
  **Picked: C day ruler.** It echoes the week dot grid, shows *when* at a glance and keeps a fixed height.
- **Late task you won't do:** delete only, or Mark done / New date / Drop / Delete.
  **Picked: the full set.** Delete alone erases the record; Drop keeps an honest one.
- **Storage:** mix into `tasks` with a type flag, or a separate list.
  **Picked (builder's call): a separate `deadlines` list**, so stats code never sees them.

## 1. Weekly tasks

- `behindText` and reminder cards apply to daily tasks only.
- `isAllGood` for weekly tasks: nothing left this week or today's suggestion met.
- Week dots and calendar: an empty past day on a weekly task renders as a neutral "off" dot, not "missed".
- "So far" percentages stay unchanged (they are percentages, not warnings).

## 2. Deadlines

### Data

`state.deadlines = [{ id, name, color, due: 'YYYY-MM-DD', createdAt, doneOn: null | key, dropped: false }]`

- Included in undo snapshots, export, import and Erase all.
- Old backups without `deadlines` import fine (empty list).
- Status for a given today: `done` (doneOn, not dropped), `dropped`, `late` (due < today), `upcoming`.

### Tab (route `#/deadlines`, between Tasks and Settings, fr "Échéances")

- Header "Deadlines" + "New" button.
- **Next up** card: the nearest not-done deadline (late excluded), big countdown in its color
  ("Today", "Tomorrow", "3 days").
- **Overdue**: rows with color bar, name, due date, "+Nd" in warm color, square tick box.
- **Later**: the rest, sorted by date, "−Nd", tick box.
- **Done**: grey name, color bar dimmed, filled accent check, "2 days early" / "On the day" / "1 day late".
  Dropped rows: grey, dash tile, "Dropped", "Was due Wed 3 Dec".
- Empty state inviting the first deadline.
- Tick box = Mark done (toast with Undo). Tapping a row opens its sheet.

### Sheet

- Color bar, name, "Due Wednesday 3 December", big countdown (warm when late).
- Upcoming: **Mark done** (primary), Edit, Delete.
- Late: **Mark done**, **New date**, **Drop it**, then Edit and Delete (small, Delete in danger color).
- Done/dropped: **Mark not done** (back to late/upcoming), Edit, Delete.
- New date: chips Tomorrow, +3d, +1w, or a date input.
- Delete: confirm sheet, then Undo toast.

### Create / edit form

Name, 12 round color swatches (same as tasks), deadline date with chips Today, Tomorrow, +3d, +1w.
Default deadline: tomorrow. Validation: name required, date required.

### Today: "Due soon" day ruler

- Shown only when at least one not-done deadline is late or due within 2 days.
- Four square slots in one row: **Late · Today · day+1 · day+2** (weekday short names).
  Today's slot slightly raised (surface-2), Late label in warm color.
- Each slot holds a 2×2 grid of tiles: rounded square, task color at ~20% with its first 2 letters.
  More than 4 in a slot: 3 tiles + a neutral "+N" tile, which opens the Deadlines tab.
- Tap a tile: opens that deadline's sheet. Late tiles stay until done, dropped, re-dated or deleted.
- Placed at the top of Today, above reminders.

## Constraints

- Vanilla ES modules, no libraries; all strings in `lang/en.json` and `lang/fr.json`.
- Monday week start, local date keys, Intl date formatting.
- Bump `sw.js` VERSION and add any new files to its list.
- Works at 375 / 768 / 1440, both themes, both languages; tests stay green, new stats tests for
  deadline status and countdown.

## Left to the builder

- Exact two-letter rule (first two letters of the name; first letters of two words if there are two).
- Icons for the tab (from the existing icon set style).
- Demo data: add a few deadlines (late, today, soon, later, done, dropped) to both demo files.
