// Theme, language, reminder cards and backup.
import { commit, exportState, getData, notify, parseBackup, replaceState, update } from '../store.js';
import { todayKey, toKey } from '../schedule.js';
import { LANGUAGES, formatDate, languageName, t } from '../i18n.js';
import { confirmSheet } from './sheet.js';

const segmented = (action, options, current, label) => `
  <div class="segmented" role="group" aria-label="${label}">
    ${options.map(([value, text]) => `
      <button data-action="${action}" data-value="${value}" aria-pressed="${value === current}" data-key="${action}-${value}">${text}</button>`).join('')}
  </div>`;

export function renderSettings() {
  const { settings } = getData();
  const lastBackup = settings.lastBackup
    ? formatDate(toKey(new Date(settings.lastBackup)), { day: 'numeric', month: 'long', year: 'numeric' })
    : t('settings.never');

  return `
    <header class="page-head"><h1 class="page-title">${t('nav.settings')}</h1></header>
    <div class="settings">
      <section class="card group">
        <h2 class="eyebrow">${t('settings.appearance')}</h2>
        <div class="setting-row">
          <span>${t('settings.theme')}</span>
          ${segmented('theme', [['dark', t('settings.dark')], ['light', t('settings.light')]], settings.theme, t('settings.theme'))}
        </div>
        <div class="setting-row">
          <span>${t('settings.language')}</span>
          ${segmented('lang', LANGUAGES.map((code) => [code, languageName(code)]), settings.lang, t('settings.language'))}
        </div>
      </section>

      <section class="card group">
        <h2 class="eyebrow">${t('settings.reminders')}</h2>
        <label class="setting-row">
          <span class="setting-text"><span>${t('settings.reminderCards')}</span>
            <span class="muted small">${t('settings.reminderHint')}</span></span>
          <input type="checkbox" class="switch" role="switch" data-change="reminders" ${settings.remindersEnabled ? 'checked' : ''}>
        </label>
      </section>

      <section class="card group">
        <h2 class="eyebrow">${t('settings.backup')}</h2>
        <p class="muted small">${t('settings.backupHint')}${canShareFiles() ? ` ${t('settings.backupHintPhone')}` : ''}</p>
        <div class="btn-row">
          <button class="btn" data-action="backup-download">${t('settings.download')}</button>
          <label class="btn">${t('settings.import')}
            <input type="file" class="sr-only" accept="application/json,.json" data-change="backup-import"></label>
        </div>
        <p class="muted small">${t('settings.lastBackup', { date: lastBackup })}</p>
        <button class="btn btn-danger btn-erase" data-action="erase-all" ${getData().tasks.length || getData().deadlines.length ? '' : 'disabled'}>
          ${t('settings.erase')}</button>
      </section>
    </div>`;
}

const BACKUP_NAME = 'momentum-backup.json'; // always the same name, so a new backup can replace the old file

/** Phones and tablets share the file (iPhone: Save to Files → Replace); computers download it. */
const canShareFiles = () => matchMedia('(pointer: coarse)').matches && typeof navigator.canShare === 'function'
  && navigator.canShare({ files: [new File(['{}'], BACKUP_NAME, { type: 'application/json' })] });

async function downloadBackup() {
  const text = JSON.stringify(exportState(), null, 2);
  if (canShareFiles()) {
    try {
      await navigator.share({ files: [new File([text], BACKUP_NAME, { type: 'application/json' })] });
    } catch (error) {
      if (error.name === 'AbortError') return; // closed the share sheet: nothing was saved
      saveFile(text);
    }
  } else {
    saveFile(text);
  }
  update((state) => {
    state.settings.lastBackup = new Date().toISOString();
    state.settings.backupSnoozed = null;
  }, t('toast.backupSaved'));
}

function saveFile(text) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  link.download = BACKUP_NAME;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

async function importBackup(input) {
  const file = input.files[0];
  input.value = '';
  if (!file) return;
  const parsed = parseBackup(await file.text());
  if (!parsed) return notify(t('toast.backupInvalid'));

  const { tasks, deadlines, from, to } = parsed.summary;
  const range = from
    ? t('backup.range', { from: formatDate(from, { day: 'numeric', month: 'short', year: 'numeric' }), to: formatDate(to, { day: 'numeric', month: 'short', year: 'numeric' }) })
    : '';
  confirmSheet({
    title: t('backup.title'),
    body: `${t('backup.tasks', { n: tasks })}${deadlines ? `, ${t('erase.deadlines', { n: deadlines })}` : ''}${range ? ` · ${range}` : ''}<br>${t('backup.warning')}`,
    confirmLabel: t('backup.replace'),
    danger: true,
    onConfirm: () => replaceState(t('toast.imported'), parsed.state),
  });
}

/** Deletes every task, its history and every deadline; theme and language stay. Undo works until the app is closed. */
function eraseAll() {
  const { tasks, logs, deadlines } = getData();
  const days = new Set(Object.values(logs).flatMap((taskLogs) => Object.keys(taskLogs))).size;
  const counts = {
    tasks: t('backup.tasks', { n: tasks.length }),
    days: t('erase.days', { n: days }),
    deadlines: t('erase.deadlines', { n: deadlines.length }),
  };
  confirmSheet({
    title: t('erase.title'),
    body: `${t(deadlines.length ? 'erase.bodyDeadlines' : 'erase.body', counts)}<br>${t('erase.undo')}`,
    extra: `<button class="btn" data-action="backup-download">${t('erase.backupFirst')}</button>`,
    confirmLabel: t('erase.confirm'),
    danger: true,
    onConfirm: () => commit(t('toast.erased'), (state) => {
      state.tasks = [];
      state.logs = {};
      state.deadlines = [];
      state.timer = null;
    }),
  });
}

export const settingsActions = {
  theme: (el) => update((state) => { state.settings.theme = el.dataset.value; }),
  lang: (el) => update((state) => { state.settings.lang = el.dataset.value; }),
  'backup-download': downloadBackup,
  'backup-later': () => update((state) => { state.settings.backupSnoozed = todayKey(); }),
  'erase-all': eraseAll,
};

export const settingsChanges = {
  reminders: (el) => update((state) => { state.settings.remindersEnabled = el.checked; }),
  'backup-import': importBackup,
};
