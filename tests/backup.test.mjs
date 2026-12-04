// Run with: node --test tests/backup.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { needsBackup } from '../js/backup.js';

const TODAY = '2026-12-04';
const settings = (more = {}) => ({ lastBackup: null, backupSnoozed: null, ...more });

test('never backed up: asks once the app has been used for a week', () => {
  assert.equal(needsBackup(settings(), '2026-12-01', TODAY), false);
  assert.equal(needsBackup(settings(), '2026-11-27', TODAY), true);
  assert.equal(needsBackup(settings(), null, TODAY), false); // nothing to back up
});

test('last backup: fine for 30 days, then asks', () => {
  assert.equal(needsBackup(settings({ lastBackup: '2026-11-05T10:00:00.000Z' }), '2026-01-01', TODAY), false);
  assert.equal(needsBackup(settings({ lastBackup: '2026-11-03T10:00:00.000Z' }), '2026-01-01', TODAY), true);
});

test('"Later" hides it for 7 days', () => {
  assert.equal(needsBackup(settings({ backupSnoozed: '2026-11-30' }), '2026-01-01', TODAY), false);
  assert.equal(needsBackup(settings({ backupSnoozed: '2026-11-27' }), '2026-01-01', TODAY), true);
});
