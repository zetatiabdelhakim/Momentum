# Deadlines round 2 — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Repeat, notes, month view, tidy Done, select mode (deadlines + tasks), Clear Done, Move all late, calmer backup.

**Architecture:** Pure logic in `js/deadlines.js` (nextDue, splitFinished, monthMarks) and new `js/backup.js`
(needsBackup). Shared select mode in new `js/ui/select.js` (state, header button, row box, bottom bar).
UI in `js/ui/deadlines.js`, `js/ui/tasks.js`, `js/ui/task.js` (bulk pause), `js/ui/settings.js`, `js/ui/dashboard.js`.

**Tech Stack:** Vanilla ES modules, CSS custom properties, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-04-deadlines-more-design.md`

## Global Constraints

- Every string in `lang/en.json` and `lang/fr.json` (same keys). Every data change through `commit()`.
- Reuse `.card`, `.row`, `.btn`, `.icon-btn`, `.segmented-radio`, `.cal-*`, sheet, toast. Squares, not circles.
- `sw.js`: bump VERSION, add `js/backup.js`, `js/ui/select.js`.

## Review Focus

1. Monthly on the 31st → Feb 28, then Mar 31 (repeatDay), never drifts.
2. Done → Not done → Done on a repeating item never leaves two "next" copies.
3. Select mode survives re-render (toast, undo) and ends on route change and after an action.
4. Share sheet cancelled → "Last backup" not updated, no toast.
5. Old backup (no note/repeat) imports; bad `repeat` value rejected.

---

### Task 1: Pure logic + tests
- `nextDue(due, repeat, repeatDay) -> key` · `splitFinished(finished, today, days = 30) -> { recent, older }`
  · `monthMarks(list, month) -> Map<dayKey, deadline[]>` in `js/deadlines.js`.
- `needsBackup({ lastBackup, backupSnoozed }, firstUse, today) -> boolean` in `js/backup.js`.
- Tests: 31 Jan monthly → 28 Feb → (repeatDay 31) 31 Mar; 29 Feb yearly → 28 Feb; weekly +7;
  split at exactly 30 days; marks grouped by day within month only; backup never/30 days/snoozed/new user.

### Task 2: Repeat + note in data, form, sheet
- Store defaults, `parseBackup` normalise + validate. Form: note textarea, Repeats segmented radio.
- Mark done / drop spawn next (`spawned`), Mark not done removes it if still open and untouched.
- Row subtitle "· Monthly"; sheet shows note and repeat.

### Task 3: Tidy Done, Clear Done, Move all late, month card
- Done: recent + "Show older (N)"; "Clear" on Done heading (confirm, undo).
- "Move all" on Overdue heading → `moveSheet(ids)`.
- Month card (prev/next), day sheet listing that day's rows. Desktop: lists left, month right.

### Task 4: Select mode
- `js/ui/select.js`: `selection` state, `selectToggle(scope)`, `selectBox(id, group)`, `selectBar(actions)`.
- Deadlines + Tasks wiring, bulk actions with plural toasts, bulk pause sheet.
- Ends on Cancel, route change, after an action.

### Task 5: Backup
- Fixed name; `navigator.share` with a File on touch devices; fallback download.
- Backup card on Today with "Back up" and "Later".

### Task 6: Strings, demo, sw, README, verify
- Both languages; demo: rent monthly, notes, done items older than 30 days.
- Browser: 375 / 768 / 1440, dark + light, en + fr; select flows; no console errors; tests pass.
