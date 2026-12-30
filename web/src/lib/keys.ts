// Words about keys are shown only where there are keys (docs/UI-STANDARD.md, rule 6): with a fine pointer, or once a key has
// been pressed. <html data-keys> says so; what carries data-keyhint is hidden without it (controls.css).
import { useSyncExternalStore } from 'react';

const listeners = new Set<() => void>();
const has = () => document.documentElement.dataset.keys !== undefined;

export function watchKeys(): void {
  const found = () => {
    if (has()) return;
    document.documentElement.dataset.keys = '';
    for (const f of listeners) f();
  };
  const fine = window.matchMedia('(any-hover: hover) and (any-pointer: fine)');
  if (fine.matches) found();
  fine.addEventListener('change', () => fine.matches && found());
  // what is typed in a field can come from the keyboard on the screen
  window.addEventListener('keydown', (e) => {
    const t = e.target;
    if (!(t instanceof HTMLElement && (t.isContentEditable || t.matches('input,textarea,select')))) found();
  }, true);
}

/** true while the page speaks of keys and the mouse, false on a touch screen */
export const useKeys = () => useSyncExternalStore((f) => (listeners.add(f), () => listeners.delete(f)), has);
