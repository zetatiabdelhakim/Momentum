// One <dialog>: a bottom sheet on mobile, a centred modal on desktop.
import { t } from '../i18n.js';
import { esc, icon } from './parts.js';

const dialog = () => document.getElementById('sheet');
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

let current = null; // { render, onClose }
let confirmHandler = null;

/** render() returns the sheet's inner HTML; it is called again on every data change. */
export function openSheet(render, onClose = null) {
  const el = dialog();
  current = { render, onClose };
  el.innerHTML = render();
  if (!el.open) el.showModal();
  el.querySelector('[autofocus]')?.focus();
}

/** Re-renders only the parts marked data-live, so typed text and focus are kept. */
export function refreshSheet() {
  const el = dialog();
  if (!el.open || !current) return;
  const html = current.render();
  if (!html) return closeSheet();
  const fresh = document.createElement('div');
  fresh.innerHTML = html;
  el.querySelectorAll('[data-live]').forEach((part) => {
    const next = fresh.querySelector(`[data-live="${part.dataset.live}"]`);
    if (next) part.replaceWith(next);
  });
}

export function closeSheet() {
  const el = dialog();
  if (!el.open) return;
  const { onClose } = current ?? {};
  current = null;
  onClose?.();
  if (reducedMotion()) return el.close();
  el.classList.add('is-closing');
  setTimeout(() => { el.classList.remove('is-closing'); el.close(); }, 180);
}

export function initSheet() {
  const el = dialog();
  el.addEventListener('cancel', (event) => { event.preventDefault(); closeSheet(); });
  el.addEventListener('click', (event) => { if (event.target === el) closeSheet(); });
}

export const sheetHeader = (title, subtitle = '') => `
  <header class="sheet-head">
    <div>
      <h2 class="sheet-title">${title}</h2>
      ${subtitle ? `<p class="muted small">${subtitle}</p>` : ''}
    </div>
    <button class="icon-btn" data-action="close-sheet" aria-label="${t('common.close')}">${icon('close')}</button>
  </header>`;

/** A small confirmation sheet. onConfirm runs when the confirm button is pressed. */
export function confirmSheet({ title, body, confirmLabel, danger = false, onConfirm }) {
  confirmHandler = onConfirm;
  openSheet(() => `
    ${sheetHeader(esc(title))}
    <div class="sheet-body"><p class="muted">${body}</p></div>
    <footer class="sheet-actions">
      <button class="btn" data-action="close-sheet">${t('common.cancel')}</button>
      <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-action="confirm-sheet" autofocus>${esc(confirmLabel)}</button>
    </footer>`);
}

export const sheetActions = {
  'close-sheet': () => closeSheet(),
  'confirm-sheet': () => {
    const handler = confirmHandler;
    confirmHandler = null;
    closeSheet();
    handler?.();
  },
};
