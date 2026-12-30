// The "?" of every page: the explanation of a control stands behind it (docs/UI-STANDARD.md, rule 3). One behaviour for the
// web app, Play and the static pages, without a framework: a page only has the markup (helpHtml here, <Help> in React) and
// calls installHelp once. A mouse over it or the focus on it shows the text; a click or a tap keeps it open; ESC, a tap
// elsewhere or a second tap closes it. Without script the browser's own popover opens it on a click.
import type { Lang } from './bridge.ts';

const WORD: Record<Lang, string> = { sv: 'Förklaring', en: 'Explanation', sr: 'Objašnjenje' };
/** what the button is called: which thing it explains */
export const helpName = (lang: Lang, about: string) => `${WORD[lang]}: ${about}`;

const attr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
/** The markup for a page that is plain HTML. `html`: the explanation, already escaped; no links in it. */
export const helpHtml = (lang: Lang, id: string, about: string, html: string): string =>
  `<span class="help"><button type="button" popovertarget="${id}" aria-expanded="false" aria-controls="${id}" aria-describedby="${id}" aria-label="${attr(helpName(lang, about))}"><span aria-hidden="true">?</span></button><span class="help-tip" id="${id}" popover>${html}</span></span>`;

type Open = { button: HTMLElement; tip: HTMLElement; kept: boolean };
const GAP = 8;

function place({ button, tip }: Open): void {
  const b = button.getBoundingClientRect(), t = tip.getBoundingClientRect(), w = document.documentElement.clientWidth, h = window.innerHeight;
  const below = b.bottom + GAP, over = b.top - GAP - t.height;
  tip.style.left = `${Math.max(GAP, Math.min(b.left + b.width / 2 - t.width / 2, w - t.width - GAP))}px`;
  tip.style.top = `${Math.max(GAP, below + t.height + GAP <= h || over < GAP ? Math.min(below, h - t.height - GAP) : over)}px`;
}

let installed = false;
export function installHelp(): void {
  if (installed) return;
  installed = true;
  let now: Open | null = null, timer = 0;
  const buttonOf = (e: Event) => (e.target instanceof Element ? e.target.closest<HTMLElement>('.help > button') : null);
  const close = () => {
    clearTimeout(timer);
    if (!now) return;
    now.button.setAttribute('aria-expanded', 'false');
    if (now.tip.matches(':popover-open')) now.tip.hidePopover();
    now = null;
  };
  const open = (button: HTMLElement, kept: boolean) => {
    clearTimeout(timer);
    if (now?.button === button) {
      now.kept ||= kept;
      return;
    }
    const tip = button.parentElement?.querySelector<HTMLElement>('.help-tip');
    if (!tip) return;
    close();
    button.removeAttribute('popovertarget'); // from here on this script opens it, not the browser
    tip.popover = 'manual';
    tip.showPopover();
    button.setAttribute('aria-expanded', 'true');
    now = { button, tip, kept };
    place(now);
  };
  const inside = (t: EventTarget | null) => !!now && t instanceof Node && (now.button.contains(t) || now.tip.contains(t));

  document.addEventListener('pointerover', (e) => {
    if (e.pointerType === 'touch') return;
    const b = buttonOf(e);
    clearTimeout(timer);
    if (b) timer = window.setTimeout(() => open(b, false), 100);
    else if (now && !now.kept && !inside(e.target) && document.activeElement !== now.button) timer = window.setTimeout(close, 150); // time to move onto the text
  });
  document.addEventListener('focusin', (e) => {
    const b = buttonOf(e);
    if (b?.matches(':focus-visible')) open(b, false);
  });
  document.addEventListener('focusout', (e) => {
    if (now?.button === e.target) close();
  });
  document.addEventListener('pointerdown', (e) => {
    if (!now || inside(e.target)) return;
    close();
    if (e.target instanceof Element && e.target.matches('[data-scrim]')) e.preventDefault(); // beside a dialog: this press closes the text, the next one the dialog
  }, true);
  document.addEventListener('click', (e) => {
    const b = buttonOf(e);
    if (!b) return;
    e.preventDefault();
    if (now?.button === b && now.kept) close();
    else open(b, true);
  });
  // before every other listener: the ESC that closes the text closes nothing else, and is no NC STOP
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !now) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    close();
  }, true);
  const follow = () => {
    if (!now) return;
    if (now.button.isConnected) place(now);
    else close();
  };
  window.addEventListener('scroll', follow, true);
  window.addEventListener('resize', follow);
}

/**
 * The owner's kit writes the explanation of a field under it (`.gc-help` with an id the field points at). The kit is a synced
 * copy, so its pages are folded after they are drawn, and again when the kit draws anew: the text moves behind a "?" beside
 * the label and keeps its id, so the field still points at it. `data-notice` keeps a text in sight.
 */
export function foldHelp(root: ParentNode & Node, lang: Lang): () => void {
  const fold = () => {
    for (const text of root.querySelectorAll<HTMLElement>('.gc-field > .gc-help[id]:not([data-notice])')) {
      const label = text.parentElement!.querySelector<HTMLElement>(':scope > .gc-label');
      if (!label) continue;
      const row = document.createElement('span'), box = document.createElement('span');
      row.className = 'with-help';
      box.innerHTML = helpHtml(lang, text.id, label.textContent!.trim(), '');
      const help = box.firstElementChild!;
      help.querySelector('.help-tip')!.replaceWith(text);
      text.classList.add('help-tip');
      text.popover = 'manual';
      label.replaceWith(row);
      row.append(label, help);
    }
  };
  fold();
  const watch = new MutationObserver(fold);
  watch.observe(root, { childList: true, subtree: true });
  return () => watch.disconnect();
}
