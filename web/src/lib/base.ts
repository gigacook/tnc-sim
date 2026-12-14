// Where the build is served from: '/' for tnc-server and the edition dev servers, '/tnc-sim/shop/' for the Play
// edition on GitHub Pages (scripts/build-site.mjs builds with TNC_BASE). Vite puts it in import.meta.env.BASE_URL;
// under `node --test` there is no Vite, so it is '/'.
export const BASE: string = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';

/** A path of this build (`'sim/'`, `'/play/pack/pack.json'`) under the base it is served from. */
export const at = (path: string): string => BASE + path.replace(/^\//, '');

/** The router's basename: the base without its last slash ('' at the root). */
export const ROUTER_BASE = BASE.replace(/\/$/, '');

/** A static build without tnc-server behind it (GitHub Pages: scripts/build-site.mjs sets VITE_TNC_NO_SERVER=1):
 *  the account and library calls are not made at all. */
export const NO_SERVER: boolean = (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_TNC_NO_SERVER === '1';
