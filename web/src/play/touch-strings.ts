// What Play says on a touch screen instead of words about keys and a mouse (docs/UI-STANDARD.md, rule 6). Kept apart from
// strings.ts, which is one of the owner's frozen files; the same three languages. tests/play/strings.test.ts checks the tables.
import type { Lang } from '../lib/bridge.ts';

/* lane WEBUI (interface standard, 2026-12-30) */
const sv = {
  'o.1': 'Håll tummen på den runda plattan för att gå. Dra med fingret i verkstaden för att titta dig omkring.',
  'o.2': 'Gå till en av de två markerade maskinerna och tryck på knappen som kommer upp. Styrningen öppnas med samma simulator som alltid. Ditt program finns kvar när du går därifrån.',
  's.333h': 'Öppna den här.',
};
const en: typeof sv = {
  'o.1': 'Keep your thumb on the round pad to walk. Drag a finger across the workshop to look around.',
  'o.2': 'Walk to one of the two marked machines and tap the button that comes up. The control opens with the same simulator as always. Your program is still there when you walk away.',
  's.333h': 'Open it here.',
};
const sr: typeof sv = {
  'o.1': 'Drži palac na okrugloj ploči da hodaš. Prevuci prstom preko radionice da pogledaš oko sebe.',
  'o.2': 'Priđi jednoj od dve označene mašine i dodirni dugme koje se pojavi. Upravljanje se otvara sa istim simulatorom kao uvek. Program te čeka i kad odeš.',
  's.333h': 'Otvori ovde.',
};
export const TOUCH_STRINGS: Record<Lang, typeof sv> = { sv, en, sr };
