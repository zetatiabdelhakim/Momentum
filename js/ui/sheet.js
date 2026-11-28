// One <dialog>: a bottom sheet on phones (drag the top bar down to close), a centred modal on desktop.
import { t } from '../i18n.js';
import { esc, icon } from './parts.js';

const dialog = () => document.getElementById('sheet');
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const isPhoneLayout = () => matchMedia('(max-width: 767px)').matches;
const hasKeyboardAndMouse = () => matchMedia('(pointer: fine)').matches;

const DISMISS_DISTANCE = 110; // px dragged down before letting go closes the sheet
const DISMISS_SPEED = 0.6; // px per ms: a quick flick also closes it

let current = null; // { render, onClose }
let confirmHandler = null;

/** render() returns the sheet's inner HTML; it is called again on every data change. */
export function openSheet(render, onClose = null) {
  const el = dialog();
  current = { render, onClose };
  el.innerHTML = render();
  el.scrollTop = 0;
  el.classList.remove('is-scrolled');
  if (!el.open) el.showModal();
  // On phones, focusing a field would open the keyboard before the sheet has even arrived.
  if (hasKeyboardAndMouse()) el.querySelector('[data-autofocus]')?.focus();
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
  const finish = () => {
    el.classList.remove('is-closing');
    el.style.transform = '';
    el.close();
  };
  if (reducedMotion()) return finish();
  el.classList.add('is-closing'); // slides down from wherever a drag left it
  setTimeout(finish, 200);
}

/** Drag the sheet's top bar down to dismiss it, like a native sheet. */
function enableDragToClose(el) {
  let drag = null; // { startY, startTime, distance }

  el.addEventListener('pointerdown', (event) => {
    if (!isPhoneLayout() || !event.target.closest('.sheet-head') || event.target.closest('button')) return;
    drag = { startY: event.clientY, startTime: event.timeStamp, distance: 0 };
    el.setPointerCapture(event.pointerId);
    el.classList.add('is-dragging');
  });

  el.addEventListener('pointermove', (event) => {
    if (!drag) return;
    drag.distance = Math.max(0, event.clientY - drag.startY);
    el.style.transform = `translateY(${drag.distance}px)`;
  });

  const release = (event) => {
    if (!drag) return;
    const { distance, startTime } = drag;
    const speed = distance / Math.max(1, event.timeStamp - startTime);
    drag = null;
    el.classList.remove('is-dragging');
    if (distance > DISMISS_DISTANCE || (speed > DISMISS_SPEED && distance > 24)) closeSheet();
    else el.style.transform = ''; // springs back (CSS transition)
  };
  el.addEventListener('pointerup', release);
  el.addEventListener('pointercancel', release);
}

/**
 * Keeps the sheet above the on-screen keyboard. iOS does not resize the page for the keyboard,
 * so we read the visible area from visualViewport and expose it to CSS.
 */
function followKeyboard() {
  const viewport = window.visualViewport;
  if (!viewport) return;
  const root = document.documentElement;
  const update = () => {
    if (viewport.scale > 1.01) return; // the user is pinch-zooming: leave the layout alone
    const keyboard = Math.max(0, Math.round(window.innerHeight - viewport.height - viewport.offsetTop));
    root.style.setProperty('--keyboard', `${keyboard}px`);
    root.style.setProperty('--visible-height', `${Math.round(viewport.height)}px`);
    root.classList.toggle('keyboard-open', keyboard > 80);
  };
  viewport.addEventListener('resize', update);
  viewport.addEventListener('scroll', update);
  update();
}

export function initSheet() {
  const el = dialog();
  el.addEventListener('cancel', (event) => { event.preventDefault(); closeSheet(); });
  el.addEventListener('click', (event) => { if (event.target === el) closeSheet(); });
  el.addEventListener('scroll', () => el.classList.toggle('is-scrolled', el.scrollTop > 2), { passive: true });
  enableDragToClose(el);
  followKeyboard();
}

export const sheetHeader = (title, subtitle = '') => `
  <header class="sheet-head">
    <div>
      <h2 class="sheet-title">${title}</h2>
      ${subtitle ? `<p class="muted small">${subtitle}</p>` : ''}
    </div>
    <button type="button" class="icon-btn sheet-close" data-action="close-sheet" aria-label="${t('common.close')}">${icon('close')}</button>
  </header>`;

/** A small confirmation sheet. onConfirm runs when the confirm button is pressed; `extra` is optional HTML under the text. */
export function confirmSheet({ title, body, extra = '', confirmLabel, danger = false, onConfirm }) {
  confirmHandler = onConfirm;
  openSheet(() => `
    ${sheetHeader(esc(title))}
    <div class="sheet-body"><p class="muted">${body}</p>${extra}</div>
    <footer class="sheet-actions">
      <button class="btn" data-action="close-sheet">${t('common.cancel')}</button>
      <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-action="confirm-sheet" data-autofocus>${esc(confirmLabel)}</button>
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
