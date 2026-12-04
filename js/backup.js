// When to remind about a backup. Pure, so it can be tested in Node.
import { addDays, toKey } from './schedule.js';

const EVERY = 30; // days between reminders
const FIRST_AFTER = 7; // a new user is reminded once the app has been used this long
const SNOOZE = 7; // "Later" hides the card this long

/**
 * `firstUse` is the earliest createdAt of any task or deadline (null when there is nothing to back up).
 * `settings.lastBackup` is an ISO time; `settings.backupSnoozed` a date key.
 */
export function needsBackup({ lastBackup, backupSnoozed }, firstUse, today) {
  if (!firstUse) return false;
  if (backupSnoozed && backupSnoozed > addDays(today, -SNOOZE)) return false;
  if (lastBackup) return toKey(new Date(lastBackup)) <= addDays(today, -EVERY);
  return firstUse <= addDays(today, -FIRST_AFTER);
}
