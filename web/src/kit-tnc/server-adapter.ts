// server-adapter.ts - the kit's `tnc-server` account adapter (P1 1c): the three ports over the accounts tnc-server
// already has (server/crates/tnc-server/src/auth.rs) plus its save rows (routes/saves.rs) and plan (GET /plan).
// The server logs in by e-mail, so register needs one and login's handle is the e-mail.
// In the browser the session rides in the server's HttpOnly cookie and nothing secret is kept here; a client with no
// cookie jar (Node tests, a script) passes bearer: true and the adapter keeps the session token in memory.
// Not generated: web/src/kit/ is the synced kit copy, this folder is tnc's own wiring.

import { checkName, checkPassword, checkSaveInput, err, ok, planAllows, PLANS } from '../kit/accounts/ports.ts';
import type { Account, AccountPatch, ErrorCode, Feature, ImportReport, Kit, LoginInput, Plan, RegisterInput, Result,
  SaveFile, SaveFilter, SaveInput, SaveRow, SaveSummary, Settings } from '../kit/accounts/ports.ts';
import { lockFile, PBKDF2_ITERATIONS, unlockFile } from '../kit/accounts/lock.ts';

export interface TncServerOptions {
  base?: string; // the API root, default /api/v1 (same origin)
  fetch?: typeof fetch;
  bearer?: boolean; // keep the session token and send it as Authorization: Bearer (no cookie jar)
  iterations?: number; // PBKDF2 rounds of export files
}

interface ServerUser { id: string; email: string; name: string; role: string; created_at: string }

type Answer = { status: number; data: unknown };

export function tncServerAdapter(o: TncServerOptions = {}): Kit {
  const base = o.base ?? '/api/v1';
  const f = o.fetch ?? globalThis.fetch.bind(globalThis);
  const iterations = o.iterations ?? PBKDF2_ITERATIONS;
  let token: string | undefined;

  async function call(method: string, path: string, body?: unknown): Promise<Answer | KitFail> {
    const headers: Record<string, string> = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (o.bearer && token) headers.Authorization = `Bearer ${token}`;
    let res: Response;
    try {
      res = await f(base + path, { method, headers, credentials: 'same-origin', body: body === undefined ? undefined : JSON.stringify(body) });
    } catch (e) {
      return fail('backend', `the server does not answer (${(e as Error).message})`);
    }
    const data = res.status === 204 ? null : await res.json().catch(() => null);
    return { status: res.status, data };
  }

  interface KitFail { fail: Result<never> }
  const fail = (code: ErrorCode, message: string): KitFail => ({ fail: err(code, message) });
  const isFail = (a: Answer | KitFail): a is KitFail => 'fail' in a;
  const message = (a: Answer) => ((a.data as { error?: { message?: string } } | null)?.error?.message) ?? `the server answered ${a.status}`;

  // the HTTP status in the kit's error words; `auth` says what a 401/403 means on this call
  function toError<T>(a: Answer | KitFail, auth: ErrorCode = 'no-session'): Result<T> {
    if (isFail(a)) return a.fail;
    const s = a.status;
    if (s === 401) return err(auth, auth === 'wrong-password' ? 'wrong e-mail or password' : 'no one is logged in');
    if (s === 403 && auth === 'wrong-password') return err('wrong-password', message(a));
    if (s === 404) return err('not-found', 'no save with that id in this account');
    if (s === 409) return err('taken', 'that e-mail has an account');
    if (s === 400 || s === 422) return err('invalid', message(a));
    return err('backend', message(a));
  }
  const good = (a: Answer | KitFail): a is Answer => !isFail(a) && a.status >= 200 && a.status < 300;

  async function account(u: ServerUser): Promise<Result<Account>> {
    const [s, p] = await Promise.all([call('GET', '/settings'), call('GET', '/plan')]);
    if (!good(s)) return toError(s);
    if (!good(p)) return toError(p);
    const plan = (p.data as { plan?: string }).plan;
    return ok({
      id: u.id, name: u.name, email: u.email, plan: PLANS.includes(plan as Plan) ? (plan as Plan) : 'free',
      settings: (s.data ?? {}) as Settings, created: u.created_at,
    });
  }

  async function signedIn(a: Answer | KitFail, auth: ErrorCode): Promise<Result<Account>> {
    if (!good(a)) return toError(a, auth);
    const d = a.data as { user: ServerUser; token?: string };
    if (o.bearer) token = d.token;
    return account(d.user);
  }

  const accountPort = {
    async register(input: RegisterInput): Promise<Result<Account>> {
      const name = checkName(input?.name);
      if (!name.ok) return name;
      const pw = checkPassword(input.password);
      if (!pw.ok) return pw;
      if (!input.email?.trim()) return err('invalid', 'this server logs in by e-mail: an e-mail is needed');
      return signedIn(await call('POST', '/auth/signup', { email: input.email.trim(), name: name.value, password: pw.value }), 'backend');
    },
    async login(input: LoginInput): Promise<Result<Account>> {
      if (typeof input?.handle !== 'string' || typeof input.password !== 'string') return err('wrong-password', 'wrong e-mail or password');
      return signedIn(await call('POST', '/auth/login', { email: input.handle.trim(), password: input.password }), 'wrong-password');
    },
    async logout(): Promise<Result<null>> {
      const a = await call('POST', '/auth/logout');
      token = undefined;
      return good(a) ? ok(null) : toError(a);
    },
    async me(): Promise<Result<Account>> {
      const a = await call('GET', '/me');
      return good(a) ? account(a.data as ServerUser) : toError(a);
    },
    async update(patch: AccountPatch): Promise<Result<Account>> {
      const me = await call('GET', '/me');
      if (!good(me)) return toError(me);
      if (patch.name !== undefined) {
        const n = checkName(patch.name);
        if (!n.ok) return n;
      }
      if (patch.name !== undefined || (patch.email !== undefined && patch.email !== null)) {
        const a = await call('PATCH', '/me', { name: patch.name, email: patch.email ?? undefined });
        if (!good(a)) return toError(a);
      }
      if (patch.settings !== undefined) {
        const a = await call('PUT', '/settings', patch.settings);
        if (!good(a)) return toError(a);
      }
      if (patch.password !== undefined) {
        const pw = checkPassword(patch.password.new);
        if (!pw.ok) return pw;
        const a = await call('POST', '/auth/password', { current: patch.password.old, new: pw.value });
        if (!good(a)) return toError(a, 'wrong-password');
      }
      return accountPort.me();
    },
    async remove(password: string): Promise<Result<null>> {
      const a = await call('DELETE', '/me', { password: String(password) });
      if (!good(a)) return toError(a, !isFail(a) && (a as Answer).status === 401 ? 'no-session' : 'wrong-password');
      token = undefined;
      return ok(null);
    },
  };

  const qs = (f?: SaveFilter, full = false) => {
    const p = new URLSearchParams();
    if (f?.product) p.set('product', f.product);
    if (f?.scenario) p.set('scenario', f.scenario);
    if (full) p.set('full', '1');
    const s = p.toString();
    return s ? `?${s}` : '';
  };

  const saves = {
    async list(filter?: SaveFilter): Promise<Result<SaveSummary[]>> {
      const a = await call('GET', `/saves${qs(filter)}`);
      return good(a) ? ok(a.data as SaveSummary[]) : toError(a);
    },
    async load(id: string): Promise<Result<SaveRow>> {
      const a = await call('GET', `/saves/${encodeURIComponent(id)}`);
      return good(a) ? ok(a.data as SaveRow) : toError(a);
    },
    async append(input: SaveInput): Promise<Result<SaveRow>> {
      const me = await call('GET', '/me');
      if (!good(me)) return toError(me);
      const clean = checkSaveInput(input);
      if (!clean.ok) return clean;
      const a = await call('POST', '/saves', clean.value);
      return good(a) ? ok(a.data as SaveRow) : toError(a);
    },
    async export(password: string): Promise<Result<SaveFile>> {
      const a = await call('GET', '/saves?full=1');
      if (!good(a)) return toError(a);
      const pw = checkPassword(password);
      if (!pw.ok) return pw;
      return ok(await lockFile(a.data as SaveRow[], pw.value, iterations));
    },
    async import(file: SaveFile, password: string): Promise<Result<ImportReport>> {
      const me = await call('GET', '/me');
      if (!good(me)) return toError(me);
      const got = await unlockFile(file, password);
      if (!got.ok) return got;
      let added = 0;
      let skipped = 0;
      for (const r of got.value) {
        const { id, time, product, scenario, unit, seed, decisions, score, version } = r;
        const a = await call('POST', '/saves', { id, time, product, scenario, unit, seed, decisions, score, version });
        if (!good(a)) return toError(a);
        if ((a.data as { skipped?: boolean }).skipped) skipped++;
        else added++;
      }
      return ok({ added, skipped });
    },
  };

  const plans = {
    async plan(): Promise<Result<Plan>> {
      const a = await call('GET', '/plan');
      return good(a) ? ok((a.data as { plan: Plan }).plan) : toError(a);
    },
    async can(feature: Feature): Promise<Result<boolean>> {
      const p = await plans.plan();
      return p.ok ? ok(planAllows(p.value, feature)) : p;
    },
  };

  return { account: accountPort, saves, plans };
}
