// strings.ts - the kit wiring's own words in the web app (new keys in a new file: play/strings.ts is frozen, P3 0a).
import type { Lang } from '../lib/bridge.ts';

/** `note`: said on the page in a language the kit's own account form does not speak (it has sv and en). */
export const KIT_STRINGS: Record<Lang, { account: string; loading: string; noJs: string; back: string; note?: string }> = {
  sv: { account: 'Konto', loading: 'Öppnar kontot…', noJs: 'Kontot kunde inte öppnas.', back: 'Till maskinen' },
  en: { account: 'Account', loading: 'Opening the account…', noJs: 'The account could not be opened.', back: 'To the machine' },
  sr: { account: 'Nalog', loading: 'Otvaram nalog…', noJs: 'Nalog nije mogao da se otvori.', back: 'Na mašinu',
    note: 'Obrazac za nalog i podnožje stranice postoje samo na švedskom i engleskom. Ovde su na engleskom.' },
};
