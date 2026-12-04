# Deadlines and calmer weekly tasks — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Weekly tasks stop saying "Behind"; a new Deadlines tab holds one-shot tasks, with a square day ruler on Today.

**Architecture:** Pure date logic for deadlines lives in `js/deadlines.js` (Node-testable, no DOM, no i18n). All deadline UI (tab, sheet, form, Today ruler, actions) lives in `js/ui/deadlines.js`, wired into the existing router, delegated actions and forms in `js/app.js`. Data is a separate `state.deadlines` list so stats never see it.

**Tech Stack:** Vanilla ES modules, CSS custom properties, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-04-deadlines-design.md`

## Global Constraints

- No libraries, no build step; every visible string in `lang/en.json` and `lang/fr.json` (identical key sets).
- Local `YYYY-MM-DD` keys, Monday week start, dates via `formatDate` (Intl).
- Reuse existing tokens/components (`.card`, `.row`, `.row-bar`, `.btn`, `.chip`, sheet, swatches). No new colours.
- No strikethrough anywhere. Deadlines never touch any percentage or the weekly review.
- Every data change through `commit()` (undoable); bump `sw.js` VERSION to `momentum-v4` and list new files.

## Review Focus

1. Old backups and old localStorage without `deadlines` → load/import fine with an empty list.
2. A deadline created with a past date → shows as late immediately, never crashes the ruler.
3. More than 4 deadlines on one day → 3 tiles + "+N", ruler height unchanged.
4. Day changes while the app is open → countdowns and ruler slots shift (existing day watcher re-renders).
5. Undo after Mark done / Drop / Delete / Erase all → deadline comes back exactly as before.

---

### Task 1: Weekly tasks never "behind"

**Files:** Modify `js/stats.js` (`todayStatus`, `dayLevel`); Test `tests/stats.test.mjs`

- [ ] Test `weekly task: no deficit, suggestion kept`: weekly target 180, logs Mon 0, `todayStatus(t, logs, '2026-11-26').deficit === 0`, `suggestToday ≈ 45`.
- [ ] Test `weekly task: empty past day is a neutral off dot`: `dayLevel(weekly, {}, '2026-11-24', '2026-11-26').kind === 'off'`; with 30 logged → `'day'`.
- [ ] Run `node --test tests/stats.test.mjs` → both FAIL.
- [ ] In `todayStatus`: `deficit = task.schedule === 'daily' ? weekDeficit(...) : 0`. In `dayLevel`: weekly + no value → `{ kind: 'off', ratio: 0 }` (after the future check).
- [ ] Run tests → all PASS.

### Task 2: Deadline logic

**Files:** Create `js/deadlines.js`; Test `tests/deadlines.test.mjs`

**Produces:**
- `daysUntil(due: key, today: key) -> int` (negative = late)
- `deadlineStatus(d, today) -> 'done' | 'dropped' | 'late' | 'upcoming'` (`dropped` flag wins, then `doneOn`, then `due < today`)
- `finishDelta(d) -> int` = days from `doneOn` to `due` (positive = early)
- `groupDeadlines(list, today) -> { late, upcoming, finished }` — late and upcoming by `due` asc, finished by `doneOn` desc
- `rulerSlots(list, today) -> null | [{ key: 'late' | dateKey, items }]` × 4 (late, today, +1, +2), open deadlines only; `null` when all empty
- `slotTiles(items, max = 4) -> { shown, more }` — ≤ max: all shown, more 0; else `max − 1` shown, more = rest
- `monogram(name) -> string` — first two letters (`\p{L}\p{N}`), uppercased

- [ ] Tests: `daysUntil` across a month end; status precedence (dropped+doneOn → dropped); `finishDelta` early/on-day/late; grouping order; ruler excludes done and +3 days, includes late of any age, null when empty; `slotTiles` with 4 → 4/0 and 6 → 3/3; `monogram('tax papers') === 'TA'`, `monogram('é-mail') === 'ÉM'`.
- [ ] Run `node --test tests/deadlines.test.mjs` → FAIL; implement; → PASS.

### Task 3: Store, backup, erase

**Files:** Modify `js/store.js`, `js/ui/settings.js`

- [ ] `freshState().deadlines = []`; `undoableSnapshot` includes `deadlines`.
- [ ] `parseBackup`: accept missing `deadlines` (→ `[]`); reject when present but any item lacks string `id`/`name` or date-key `due`.
- [ ] Erase all clears `deadlines`; button enabled when tasks or deadlines exist; body uses `erase.bodyDeadlines` when there are deadlines.

### Task 4: Deadlines tab, sheet and form

**Files:** Create `js/ui/deadlines.js`; Modify `js/app.js`, `index.html`, `css/views.css`, `css/components.css`

**Produces:** `renderDeadlines()`, `dueSoonRuler(today) -> html`, `deadlineActions`, `deadlineForms`.

- [ ] Route `#/deadlines` (`views.deadlines`), 4th nav link with a flag icon in sidebar and tabbar (tabbar → 4 columns); `app.js` merges `deadlineActions` and `deadlineForms` (forms map = `{...taskForms, ...deadlineForms}`).
- [ ] Tab: header + New; Next up card (nearest upcoming, big countdown in task colour); sections Overdue / Later / Done; empty state. Row = colour bar, name, date, short countdown (`+1d` warn, `Today`, `−3d`), square tick button. Done rows: grey name, dimmed bar, accent check tile, "2 days early" / "On the day" / "1 day late"; dropped rows: dash tile, "Dropped", "Was due …".
- [ ] Sheet per status (upcoming: Mark done, Edit, Delete · late: Mark done, New date, Drop it, Edit, Delete · finished: Mark not done, Edit, Delete). New date sheet: chips Tomorrow / +3d / +1w and a date form. Delete via `confirmSheet`, then Undo toast.
- [ ] Form: name, 12 swatches, date input (default tomorrow) with chips Today / Tomorrow / +3d / +1w that set the input; errors for name and date.

### Task 5: Today ruler

**Files:** Modify `js/ui/dashboard.js`, `css/views.css`

- [ ] `dueSoonRuler(today)` rendered right under the page header, shown even with no progress tasks; hidden when `rulerSlots` is null.
- [ ] Four labelled square slots (labels above: Late in warn, Today, weekday short ×2); today's square raised; 2×2 tiles (`monogram`, task colour 20 %), "+N" tile links to `#/deadlines`; tile opens the deadline sheet. Max width 440px.

### Task 6: Strings, demo data, service worker, verify

**Files:** `lang/en.json`, `lang/fr.json`, `tools/make-demo-data.mjs`, `demo/*.json`, `sw.js`, `README.md`

- [ ] All new keys in both languages (parity check script).
- [ ] Demo: steady gets 4 deadlines (today, +2, +9, done early); catch-up gets late ×2, today ×5 (for "+N"), +1, done late, done on the day, dropped. Regenerate.
- [ ] `sw.js` → `momentum-v4`, add `js/deadlines.js`, `js/ui/deadlines.js`. README: one Deadlines paragraph.
- [ ] Browser: 375 / 768 / 1440, dark + light, en + fr; every action incl. undo; no console errors; both test files pass.
