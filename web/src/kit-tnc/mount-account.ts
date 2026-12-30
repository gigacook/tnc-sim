// mount-account.ts - the account screens (kit elements) in one host element: log in or create an account when no one
// is logged in, the account panel when someone is. Used by the static account page (account-entry.ts) and the web
// app's /konto route (KitAccount.tsx).

import { defineAccountElements } from '../kit/accounts/ui/elements.ts';
import type { Kit } from '../kit/accounts/ports.ts';
import type { KitMode } from './accounts.ts';
import { foldHelp } from '../lib/help.ts';

type El = HTMLElement & { kit?: Kit; refresh?: () => Promise<void> };

export async function mountAccount(host: HTMLElement, kit: Kit, mode: KitMode, lang: 'sv' | 'en'): Promise<() => void> {
  defineAccountElements();
  host.innerHTML = '';
  const make = (tag: string, attrs: Record<string, string> = {}) => {
    const el = document.createElement(tag) as El;
    el.setAttribute('lang', lang);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    el.kit = kit;
    return el;
  };
  // the server logs in by e-mail; the local profile by name
  const login = make('gc-account-login', mode === 'tnc-server' ? { handle: 'email' } : {});
  const register = make('gc-account-register', mode === 'tnc-server' ? {} : { 'no-email': '' });
  const panel = make('gc-account-panel', { mode: mode === 'local' ? 'local' : 'cloud' });
  const help = make('gc-account-help');
  host.append(login, register, panel, help);

  const show = async () => {
    const me = await kit.account.me();
    const inside = me.ok;
    panel.hidden = !inside;
    login.hidden = inside || host.dataset.view === 'register';
    register.hidden = inside || host.dataset.view !== 'register';
  };
  const onOpen = (e: Event) => {
    host.dataset.view = (e as CustomEvent<{ view: string }>).detail?.view === 'register' ? 'register' : 'login';
    void show();
  };
  const onChange = () => void show();
  host.addEventListener('gc-account-open', onOpen);
  host.addEventListener('gc-account-change', onChange);
  await show();
  const unfold = foldHelp(host, lang); // the kit writes its explanations under the fields
  return () => {
    unfold();
    host.removeEventListener('gc-account-open', onOpen);
    host.removeEventListener('gc-account-change', onChange);
  };
}
