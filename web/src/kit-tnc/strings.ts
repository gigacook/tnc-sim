// strings.ts - the kit wiring's own words in the web app (new keys in a new file: play/strings.ts is frozen, P3 0a).
import type { Lang } from '../lib/bridge.ts';

export const KIT_STRINGS: Record<Lang, { account: string; loading: string; noJs: string; back: string }> = {
  sv: { account: 'Konto', loading: 'Öppnar kontot…', noJs: 'Kontot kunde inte öppnas.', back: 'Till maskinen' },
  en: { account: 'Account', loading: 'Opening the account…', noJs: 'The account could not be opened.', back: 'To the machine' },
  sr: { account: 'Nalog', loading: 'Otvaram nalog…', noJs: 'Nalog nije mogao da se otvori.', back: 'Na mašinu' },
};

/** The page's language as the shell set it on <html lang> (sv, en, sr-Latn...). */
export function pageLang(): Lang {
  const l = (globalThis.document?.documentElement.lang ?? 'sv').toLowerCase();
  return l.startsWith('en') ? 'en' : l.startsWith('sr') ? 'sr' : 'sv';
}
