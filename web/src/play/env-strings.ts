// The workshop environments' names in the settings panel. Kept apart from strings.ts, which is one of the owner's
// frozen files: new text goes here, in the same three languages, and follows the language the shell shows.
import type { Env, Lang } from '../lib/bridge';

const ENV_LABELS: Record<Lang, Record<Env, string>> = {
  sv: { 'cold-steel': 'Cold Steel', 'workshop-night': 'Workshop Night', black: 'Svart' },
  en: { 'cold-steel': 'Cold Steel', 'workshop-night': 'Workshop Night', black: 'Black' },
  sr: { 'cold-steel': 'Cold Steel', 'workshop-night': 'Workshop Night', black: 'Crna' },
};

/** What an environment is called in a language; an unknown key comes back as itself. */
export const envLabel = (lang: Lang, env: Env): string => ENV_LABELS[lang]?.[env] ?? env;
