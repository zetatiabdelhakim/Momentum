// Select mode for the Deadlines and Tasks tabs: pick several rows from one section, then act on all of them.
import { t } from '../i18n.js';
import { icon } from './parts.js';

let mode = null; // { scope: route name, group: section name | null, ids: Set, fresh: boolean, groups: [[group, ids]] }

export const isSelecting = (scope) => mode?.scope === scope;
export const isPicked = (id) => Boolean(mode?.ids.has(id));
/** True for sections the user can't pick from right now (another section already has a pick). */
export const isLocked = (scope, group) => isSelecting(scope) && mode.group !== null && mode.group !== group;
export const selectedGroup = () => mode?.group ?? null;

/** The picked ids that still exist. Select mode stays on (a sheet may still be cancelled). */
export const pickedIds = (existing) => [...(mode?.ids ?? [])].filter((id) => existing.some((item) => item.id === id));

/** Leaves select mode; every bulk action ends it once it is carried out. */
export function endSelect() { mode = null; }

/** The picked ids that still exist, and leaves select mode. */
export function takeSelection(existing) {
  const ids = pickedIds(existing);
  endSelect();
  return ids;
}

/**
 * Called on every render: leaving the tab ends select mode; the tab bar steps aside while it is on.
 * The bar and boxes slide in only on the render that starts select mode, not on every tap.
 */
export function syncSelect(route) {
  if (mode && mode.scope !== route) mode = null;
  const root = document.documentElement;
  root.classList.toggle('is-selecting', Boolean(mode));
  root.classList.toggle('select-enter', Boolean(mode?.fresh));
  if (mode) mode.fresh = false;
}

/**
 * The header buttons: a quiet "Select" next to "New"; while selecting, "Select all" and "Done".
 * `groups` lists each section's row ids in page order, e.g. [['active', [...]], ['paused', [...]]].
 * Select all covers one section: the one already picked from, or else the first one with rows.
 */
export function selectButton(scope, groups) {
  if (!isSelecting(scope)) {
    return `<button class="btn btn-quiet select-start" data-action="select-start" data-scope="${scope}" data-key="select-start">${t('select.start')}</button>`;
  }
  mode.groups = groups;
  const [, ids = []] = groups.find(([group, list]) => (mode.group ? group === mode.group : list.length)) ?? [];
  const all = ids.length > 0 && ids.every((id) => mode.ids.has(id));
  return `
    <button class="btn btn-quiet select-all" data-action="select-all" data-key="select-all" ${ids.length ? '' : 'disabled'}>
      ${t(all ? 'select.none' : 'select.all')}</button>
    <button class="btn btn-primary select-done" data-action="select-end" data-key="select-end">${t('common.done')}</button>`;
}

/** The small square on the left of a row in select mode. */
export const selectBox = (id) => `<span class="select-box" aria-hidden="true">${isPicked(id) ? icon('check') : ''}</span>`;

/** Attributes that turn a row into a select toggle. */
export const selectAttrs = (id, group, label) =>
  `data-action="select-toggle" data-id="${id}" data-group="${group}" data-key="pick-${id}" aria-pressed="${isPicked(id)}" aria-label="${label}"`;

/** The bar that replaces the tab bar: "3 selected" and the actions of the picked section. */
export function selectBar(actions) {
  const count = mode?.ids.size ?? 0;
  const buttons = count ? actions.map(({ action, label, danger }) =>
    `<button class="btn btn-small${danger ? ' btn-danger' : ''}" data-action="${action}">${label}</button>`).join('') : '';
  return `
    <div class="select-bar" role="toolbar" aria-label="${t('select.start')}">
      <span class="select-count num" aria-live="polite">${count ? t('select.count', { n: count }) : t('select.hint')}</span>
      <div class="select-actions">${buttons}</div>
    </div>`;
}

export const selectActions = {
  'select-start': (el) => { mode = { scope: el.dataset.scope, group: null, ids: new Set(), fresh: true }; return true; },
  'select-end': () => { endSelect(); return true; },
  'select-all': () => {
    if (!mode) return false;
    const [group, ids = []] = mode.groups?.find(([name, list]) => (mode.group ? name === mode.group : list.length)) ?? [];
    if (!group) return false;
    if (ids.every((id) => mode.ids.has(id))) {
      mode.ids.clear();
      mode.group = null;
    } else {
      ids.forEach((id) => mode.ids.add(id));
      mode.group = group;
    }
    return true;
  },
  'select-toggle': (el) => {
    if (!mode) return false;
    const { id, group } = el.dataset;
    if (mode.group && mode.group !== group) return false;
    if (mode.ids.has(id)) mode.ids.delete(id);
    else mode.ids.add(id);
    mode.group = mode.ids.size ? group : null;
    return true;
  },
};
