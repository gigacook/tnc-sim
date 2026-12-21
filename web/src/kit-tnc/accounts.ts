// accounts.ts - which account adapter this build uses (P3 1a): `tnc-server` when a tnc-server answers at /api/v1 (the
// server edition, the desktop app), else `local` (GitHub Pages, any static host): the account is a profile in this
// browser's own database. The simulator itself never needs either: no account, no login, it runs.

import { localAdapter } from '../kit/accounts/adapters/local.ts';
import { idbStore } from '../kit/accounts/store.ts';
import type { Kit } from '../kit/accounts/ports.ts';
import { tncServerAdapter } from './server-adapter.ts';

export type KitMode = 'local' | 'tnc-server';

/** The browser database the local accounts live in (one per site origin). */
export const LOCAL_DB = 'tnc-kit';

/** Does a tnc-server answer here? Its /api/v1/info is public. */
export async function serverAnswers(api = '/api/v1', f: typeof fetch = fetch): Promise<boolean> {
  try {
    const r = await f(`${api}/info`, { credentials: 'same-origin' });
    return r.ok && (r.headers.get('content-type') ?? '').includes('json');
  } catch {
    return false;
  }
}

/** The kit for this page. `noServer` (a static build) skips the server question. */
export async function pickKit(o: { noServer?: boolean; api?: string } = {}): Promise<{ kit: Kit; mode: KitMode }> {
  if (!o.noServer && (await serverAnswers(o.api))) return { kit: tncServerAdapter({ base: o.api }), mode: 'tnc-server' };
  return { kit: localAdapter({ store: idbStore(LOCAL_DB) }), mode: 'local' };
}
