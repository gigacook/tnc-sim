import { useEffect, type RefObject } from 'react';
import type { AppMessage } from './bridge';

// Keys for the simulator while the focus is in the page around its frame.
//
// A key pressed out here never reaches the frame by itself, and the operator does not see that border: SPACE is NC START
// wherever the last click was. So a key the simulator knows is handed over (tnc:key, docs/BUILD_STATE.md) unless this page
// needs it: typing in a field, an open dialog, or a control that was reached with the keyboard and works with that key.
// The focus itself is not moved, so Tab and a screen reader go on from where they were.

const FIELD =
  'textarea, select, input:not([type=range], [type=checkbox], [type=radio], [type=button], [type=submit], [type=reset], [type=image], [type=color], [type=file])';
const DIALOG = 'dialog[open], [role=dialog], [role=alertdialog], [role=menu], [role=listbox]';
const CONTROL = 'button, a[href], input, select, textarea, summary, [tabindex]';
const MOVES = /^(Arrow(Up|Down|Left|Right)|Page(Up|Down)|Home|End)$/;

/** A key the simulator can have a use for: a character, a named key of its list, or Ctrl/Cmd with S O Z Y (Serbian Cyrillic: с о з ѕ). */
function known(e: KeyboardEvent): boolean {
  if (e.altKey) return false; // AltGr reports Ctrl+Alt on Windows
  if (e.ctrlKey || e.metaKey) return /^[sozyсозѕ]$/i.test(e.key);
  return e.key.length === 1 || MOVES.test(e.key) || /^(Enter|Escape|Delete|F[1-4])$/.test(e.key);
}

/** The control works with this key itself. */
function owns(el: Element, key: string): boolean {
  if (el.matches('input[type=range], input[type=radio], [role=slider], [role=tab], [role=radio]') && MOVES.test(key)) return true;
  if (el.matches('input[type=checkbox], input[type=radio]')) return key === ' ';
  return (key === ' ' || key === 'Enter') && el.matches('button, a[href], summary, input, [role=button], [role=tab], [role=radio]');
}

// A control that was only clicked keeps the focus but no key: SPACE after a click on a button is NC START, not that button again.
// Kept for the whole page from the start: the click that opens the simulator comes before its frame.
const clicked = new WeakSet<Element>();
let down = false;
for (const t of ['pointerdown', 'pointerup', 'pointercancel', 'keydown'] as const)
  window.addEventListener(
    t,
    (e) => {
      down = t === 'pointerdown';
      const c = down && e.target instanceof Element ? e.target.closest(CONTROL) : null;
      if (c) clicked.add(c);
    },
    true,
  );
window.addEventListener('focusin', (e) => {
  if (!down && e.target instanceof Element) clicked.delete(e.target);
});

/** Hands the page's unused keys to the simulator in `frame` until the returned function is called. */
export function forwardKeys(frame: () => HTMLIFrameElement | null): () => void {
  const key = (e: KeyboardEvent) => {
    const el = e.target instanceof HTMLElement ? e.target : document.body;
    const sim = frame()?.contentWindow;
    if (!sim || e.defaultPrevented || e.isComposing || !known(e)) return;
    if (el.isContentEditable || el.matches(FIELD) || el.closest(DIALOG) || document.querySelector('[aria-modal=true]')) return;
    if (!clicked.has(el) && owns(el, e.key)) return;
    e.preventDefault();
    const m: AppMessage = { type: 'tnc:key', key: e.key, code: e.code, shift: e.shiftKey, ctrl: e.ctrlKey, meta: e.metaKey, repeat: e.repeat };
    sim.postMessage(m, location.origin);
  };
  window.addEventListener('keydown', key);
  return () => window.removeEventListener('keydown', key);
}

/** forwardKeys for a component; `on` false = this page has the keys (the workshop floor in Play). */
export function useSimKeys(frame: RefObject<HTMLIFrameElement | null>, on = true) {
  useEffect(() => (on ? forwardKeys(() => frame.current) : undefined), [frame, on]);
}

/** The simulator is the whole page: give it the focus when it has loaded, unless something here has it already. */
export function focusSim(frame: HTMLIFrameElement) {
  if (!document.activeElement || document.activeElement === document.body) frame.focus({ preventScroll: true });
}
