// follow-plan.ts - one kit for the whole web app (the account route and every simulator host share its session), and
// a watcher that tells a simulator the plan now and again whenever it may have changed: a log in or out, a plan change
// (gc-account-change), the window coming back into focus. Free until the kit has answered.
import { NO_SERVER } from '../lib/base';
import { pickKit, type KitMode } from './accounts';
import type { Kit } from '../kit/accounts/ports.ts';
import { simPaid } from './plan';
import './unlock-link'; // a personal code in the address (?code=) goes to the simulator's storage key

let shared: Promise<{ kit: Kit; mode: KitMode }> | null = null;
/** The page's one kit: the same session for /konto and the simulator. */
export const sharedKit = () => (shared ??= pickKit({ noServer: NO_SERVER }));

/** Calls send(paid) now and on every change; the return stops it. */
export function followPlan(send: (paid: boolean) => void): () => void {
  let gone = false;
  const check = () => {
    sharedKit()
      .then(({ kit }) => simPaid(kit))
      .catch(() => false)
      .then((paid) => {
        if (!gone) send(paid);
      });
  };
  check();
  window.addEventListener('focus', check);
  document.addEventListener('gc-account-change', check);
  return () => {
    gone = true;
    window.removeEventListener('focus', check);
    document.removeEventListener('gc-account-change', check);
  };
}
