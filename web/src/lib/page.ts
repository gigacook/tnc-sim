// Which page of the app is open, told to a person who does not see it change. A browser does this by itself only for a
// page it loads: here the pages change inside one document, so each page gives its name (the browser tab, and the live
// region in Layout), moves the focus into itself and says which language it is written in.
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { htmlLang } from './bridge';
import { browserStore, readSettings } from './settings';
import { WORK_STRINGS } from './work-strings';

/** the product's name as the edition's html has it (vite.config.ts) */
const PRODUCT = document.title;

/** The signed-in pages, the sign-in and the shared program are written in English. */
export const PAGE_LANG = 'en';

/** The shell's words in the stored language, and the `lang` for the elements that carry them on a page in English. */
export function words() {
  const { lang } = readSettings(browserStore());
  return { t: WORK_STRINGS[lang], lang: htmlLang(lang) };
}

/** Where Layout listens for the name of the page inside it. */
export const PageName = createContext<(name: string) => void>(() => {});

/** The page's name in the browser tab, and spoken when it changes. Empty while the page does not know it yet. */
export function usePageName(name: string) {
  const say = useContext(PageName);
  useEffect(() => {
    document.title = name ? `${name} · ${PRODUCT}` : PRODUCT;
    if (name) say(name);
    return () => {
      document.title = PRODUCT;
    };
  }, [name, say]);
}

/** The language the page is written in, on <html>: every page sets its own. */
export function useHtmlLang(lang: string) {
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
}

let shown = ''; // the page that was open before, since the app was loaded

/**
 * A page that opens inside the app gets the focus on its <main> and starts at its top, as a loaded page does.
 * @param page what tells this page from the one before (its path)
 * @returns the ref for the <main tabIndex={-1}>, and whether the person came here from another page of the app
 */
export function useArrival(page: string) {
  const main = useRef<HTMLElement>(null);
  const [inside, setInside] = useState(false);
  useEffect(() => {
    if (shown && shown !== page) {
      setInside(true);
      main.current?.scrollTo(0, 0);
      main.current?.focus({ preventScroll: true });
    }
    shown = page;
  }, [page]);
  return { main, inside };
}
