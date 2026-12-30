// account-entry.ts - the static account page (docs/account/, docs/en/account/): bundled to docs/kit/account.js by
// scripts/build-kit-pages.mjs. GitHub Pages has no server, so this is always the local adapter.
import { pickKit } from './accounts.ts';
import { mountAccount } from './mount-account.ts';
import { installHelp } from '../lib/help.ts';

installHelp();
const host = document.getElementById('kit-account');
if (host) {
  const lang = host.dataset.lang === 'sv' ? 'sv' : 'en';
  void pickKit({ noServer: true }).then(({ kit, mode }) => mountAccount(host, kit, mode, lang));
}
