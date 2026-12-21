// unlock-link.ts - a personal code in the web app's own address (?code=XXXX, ?code=off). The simulator frame is the same
// origin, so the code goes into the same localStorage key the simulator reads (sim/unlock.js, "tnc.unlock.v1"); the
// simulator checks it and combines it with the kit's plan in tier.js (paid when either is). Here it is only copied and
// taken out of the address bar, never checked: one check, in the simulator. Runs once, when follow-plan.ts is imported.
export const UNLOCK_KEY = 'tnc.unlock.v1';

/** Copies ?code= into storage (or forgets it for ?code=off) and removes it from the address. True when there was one. */
export function takeCodeFromAddress(loc: Location = location, hist: History = history, store: Storage = localStorage): boolean {
  let u: URL;
  try {
    u = new URL(loc.href);
  } catch {
    return false;
  }
  if (!u.searchParams.has('code')) return false;
  const v = (u.searchParams.get('code') || '').trim();
  try {
    if (v.toLowerCase() === 'off') store.removeItem(UNLOCK_KEY);
    else if (v) store.setItem(UNLOCK_KEY, v);
  } catch {
    /* storage off: nothing to keep */
  }
  u.searchParams.delete('code');
  try {
    hist.replaceState(hist.state, '', u.pathname + u.search + u.hash);
  } catch {
    /* the address stays; the code is stored */
  }
  return true;
}

if (typeof window !== 'undefined' && typeof location !== 'undefined') takeCodeFromAddress();
