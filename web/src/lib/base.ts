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
/** The landing film's formats this build has ('webm,mp4', or '' without public/play/hero.*): vite.config.ts sets it
 *  from the files, so the landing never asks for a film that is not there (no 404 in the console). */
export const FILM: string[] = ((import.meta as { env?: Record<string, string | undefined> }).env?.VITE_TNC_FILM ?? '').split(',').filter(Boolean);

declare global {
  /** Build-time literal from vite.config.ts: false in the public shop (TNC_ADMIN=0), so no admin page, route or link ships there. */
  const __TNC_ADMIN__: boolean;
}

export const NO_SERVER: boolean = (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_TNC_NO_SERVER === '1';
