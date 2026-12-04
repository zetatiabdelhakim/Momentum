# Deadlines, round 2: repeat, notes, month view, select, backup — design

Date: 2026-12-04 · Status: approved in conversation ("do the work")

## Why

Deadlines shipped; the user wants them complete for everyday use (rent every month, a note of what
to bring, seeing busy weeks), plus ways to act on many items at once and a calmer backup.

## Decisions (from the conversation)

1. **Repeating deadlines.** Never / Weekly / Monthly / Yearly. Marking one done (or dropping it)
   creates the next one by itself. Mark not done removes that untouched next one again.
2. **Note** on a deadline (optional, 140 chars), shown in its sheet.
3. **Month view.** The app has no shared calendar (each task has its own), so the month view lives
   in the Deadlines tab: a month card with a small colour square on each due day. Tapping a day
   lists its deadlines. *(Builder's call; the user said "in the Calendar".)*
4. **Tidy Done.** Done shows the last 30 days; "Show older (N)" reveals the rest.
5. **A. Select** in Deadlines and on the Tasks tab. A quiet square-check icon next to "New" enters
   select mode; it becomes "Cancel". Rows get a small square box on the left; the tab bar slides
   away and a bar with "N selected" and the actions slides in. One section at a time; the others dim.
   - Tasks: Active → Pause, Archive · Paused → Resume, Archive · Archived → Restore, Delete.
   - Deadlines: open (Overdue + Coming up) → Mark done, New date, Delete · Done → Mark not done, Delete.
     *(Builder's call: "Mark done" on finished items means nothing, so Done gets "Mark not done".)*
6. **B. Clear Done.** "Clear" on the Done heading deletes every finished deadline; confirm + Undo.
7. **C. Move all late.** "Move all" on the Overdue heading opens the New date sheet for all of them.
8. **D. Backup.** One fixed file name `momentum-backup.json`. On phones the share sheet opens, so
   "Save to Files" offers Replace. A quiet card on Today when there's no backup for 30 days
   (or never, once the app has been used a week); "Later" hides it for 7 days.
9. **Countdown wording** ("2 days to go" / "1 day late") and the iPhone date-field fix ship with this.

## Anti-goals

- No redesign elsewhere; same tokens, cards, sheet, motion. No circles for new marks (squares).
- Deleting tasks still requires archiving first.

## Data

- Deadline gains `note: ''`, `repeat: null | 'week' | 'month' | 'year'`, `repeatDay: 1–31 | null`
  (keeps "the 31st" from drifting), `spawned: id | null` (the next one it created).
- `settings.backupSnoozed: dateKey | null`.
- Old backups import with defaults.
