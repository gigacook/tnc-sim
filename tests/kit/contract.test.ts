// contract.test.ts - the kit's account contract (P1 1e), run against tnc's adapters: local, mock and tnc-server.
// The cases below are copied unchanged from gigacook core kit/accounts/contract.test.ts (the kit copy in web/src/kit
// carries no tests); the tnc-server subject is new: it starts the real server (<CARGO_TARGET_DIR or server/target>/debug/
// tnc-server[.exe], `cd server && cargo build`) on a throwaway data folder with sign-up open, and logs in by e-mail.
// Run: node --test tests/kit/       (TNC_TEST_PORT picks the port; default: a free one from the OS)

import { after, before, describe, test } from "node:test";
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { FEATURES, PLANS, PLAN_FEATURES } from "../../web/src/kit/accounts/ports.ts";
import type { Kit, Plan, Result, SaveFile, SaveInput } from "../../web/src/kit/accounts/ports.ts";
import { memoryStore } from "../../web/src/kit/accounts/store.ts";
import type { Store } from "../../web/src/kit/accounts/store.ts";
import { PBKDF2_ITERATIONS, lockFile, unlockFile } from "../../web/src/kit/accounts/lock.ts";
import { localAdapter, setLocalPlan } from "../../web/src/kit/accounts/adapters/local.ts";
import { mockAdapter } from "../../web/src/kit/accounts/adapters/mock.ts";
import { supabaseAdapter } from "../../web/src/kit/accounts/adapters/supabase.ts";
import { fakeSupabase } from "../../web/src/kit/accounts/supabase-fake.ts";
import { tncServerAdapter } from "../../web/src/kit-tnc/server-adapter.ts";

// ---- the real tnc-server, one per test file ----
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
// TNC_SERVER_BIN overrides the path; else cargo's own CARGO_TARGET_DIR (a shared target folder builds there), else server/target
const EXE = process.platform === "win32" ? "tnc-server.exe" : "tnc-server";
const BIN = process.env.TNC_SERVER_BIN || join(process.env.CARGO_TARGET_DIR || join(ROOT, "server", "target"), "debug", EXE);
let server: ChildProcess | undefined;
let data = "";
let api = "";
let users = 0;
let adminToken = "";

async function freePort(): Promise<number> {
  if (process.env.TNC_TEST_PORT) return Number(process.env.TNC_TEST_PORT);
  return new Promise((resolve, reject) => {
    const s = createServer().listen(0, "127.0.0.1", () => {
      const a = s.address();
      s.close(() => (a && typeof a === "object" ? resolve(a.port) : reject(new Error("no port"))));
    });
  });
}

before(async () => {
  assert.ok(existsSync(BIN), `${BIN} missing: cd server && cargo build`);
  data = mkdtempSync(join(tmpdir(), "tnc-kit-"));
  const port = await freePort();
  api = `http://127.0.0.1:${port}/api/v1`;
  server = spawn(BIN, [], { env: { ...process.env, TNC_BIND: `127.0.0.1:${port}`, TNC_DATA_DIR: data, TNC_ALLOW_SIGNUP: "true",
    TNC_WEB_DIR: join(data, "no-web"), TNC_SIM_FILE: join(data, "no-sim.html"), OPENROUTER_API_KEY: "" }, stdio: "ignore" });
  for (let i = 0; ; i++) {
    try { if ((await fetch(`http://127.0.0.1:${port}/api/health`)).ok) break; } catch { /* not up yet */ }
    if (i > 100) throw new Error("tnc-server did not start");
    await new Promise((r) => setTimeout(r, 100));
  }
  // the first account is the server's admin: it sets plans, and keeps every test user an ordinary one
  const r = await fetch(`${api}/auth/signup`, { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "owner@example.invalid", name: "Owner", password: "owner password 1" }) });
  adminToken = ((await r.json()) as { token: string }).token;
});

after(async () => {
  if (server && server.exitCode === null) {
    const gone = new Promise((r) => server!.once("exit", r));
    server.kill(); // the server this file started
    await gone;
  }
  if (data) rmSync(data, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

// One server holds every test's accounts, so each subject tags the e-mails it sends (ada@x -> ada.3@x): the cases
// stay as written in core and never meet another test's account.
const serverSubject = (): Subject => {
  const n = ++users;
  const tag = (m: string | undefined) => m?.replace("@", `.${n}@`);
  const kit = tncServerAdapter({ base: api, bearer: true, iterations: 1_000 });
  const account = { ...kit.account,
    register: (i: Parameters<typeof kit.account.register>[0]) => kit.account.register({ ...i, email: tag(i.email) }),
    login: (i: Parameters<typeof kit.account.login>[0]) => kit.account.login({ ...i, handle: tag(i.handle) ?? i.handle }),
  };
  return {
    kit: { ...kit, account },
    setPlan: async (id, plan) => {
      const r = await fetch(`${api}/admin/users/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` }, body: JSON.stringify({ plan }) });
      assert.equal(r.status, 200, await r.text());
    },
    handle: (name, mail) => mail ?? email(name),
  };
};

interface Subject {
  kit: Kit;
  setPlan(accountId: string, plan: Plan): Promise<void>;
  handle(name: string, mail?: string): string; // what this backend logs in with: the name or the email
}

const email = (name: string) => `${name.toLowerCase()}@example.invalid`;

const subjects: Array<[string, () => Subject]> = [
  ["local (memoryStore)", () => {
    const store = memoryStore();
    return {
      kit: localAdapter({ store }),
      setPlan: async (id, plan) => void assert.ok((await setLocalPlan(store, id, plan)).ok),
      handle: (name) => name,
    };
  }],
  ["mock", () => {
    const m = mockAdapter();
    return { kit: m, setPlan: async (id, plan) => void assert.ok(m.control.setPlan(id, plan).ok), handle: (name, mail) => mail ?? email(name) };
  }],
  ["supabase (fake fetch)", () => {
    const f = fakeSupabase();
    return {
      kit: supabaseAdapter({ url: f.url, anonKey: f.anonKey, fetch: f.fetch }),
      setPlan: async (id, plan) => f.setPlan(id, plan),
      handle: (name, mail) => mail ?? email(name),
    };
  }],
  ["tnc-server (real server)", serverSubject],
];

const PW = "correct horse 1";

const save = (n: number, product = "taktlab"): SaveInput => ({
  product, scenario: "line-1", unit: `unit-${n}`, seed: 1000 + n,
  decisions: [{ at: 0, kind: "add-buffer", data: { station: 2, size: n } }, { at: 12.5, kind: "run" }],
  score: 50 + n, version: "1.4.0",
});

function value<T>(r: Result<T>): T {
  if (!r.ok) assert.fail(`expected ok, got ${r.error.code}: ${r.error.message}`);
  return r.value;
}
function code<T>(r: Result<T>): string {
  assert.equal(r.ok, false, "expected an error result");
  return r.ok ? "" : r.error.code;
}

for (const [name, make] of subjects) {
  describe(`account contract: ${name}`, () => {
    test("register, me, logout, login, update, remove", async () => {
      const s = make();
      const { account } = s.kit;
      const a = value(await account.register({ name: "Ada", password: PW, email: email("Ada") }));
      assert.equal(a.name, "Ada");
      assert.equal(a.plan, "free");
      assert.deepEqual(value(await account.me()), a);
      assert.equal(code(await account.register({ name: "Ada", password: PW, email: email("Ada") })), "taken");
      value(await account.logout());
      assert.equal(code(await account.me()), "no-session");
      const back = value(await account.login({ handle: s.handle("Ada"), password: PW }));
      assert.equal(back.id, a.id);

      const u = value(await account.update({ name: "Ada L", settings: { lang: "sv", sound: false } }));
      assert.equal(u.name, "Ada L");
      assert.deepEqual(u.settings, { lang: "sv", sound: false });
      assert.deepEqual(value(await account.me()).settings, { lang: "sv", sound: false });

      value(await s.kit.saves.append(save(1)));
      assert.equal(code(await account.update({ password: { old: "not it at all", new: "new password 2" } })), "wrong-password");
      value(await account.update({ password: { old: PW, new: "new password 2" } }));
      value(await account.logout());
      assert.equal(code(await account.login({ handle: s.handle("Ada L", email("Ada")), password: PW })), "wrong-password");
      value(await account.login({ handle: s.handle("Ada L", email("Ada")), password: "new password 2" }));
      assert.equal(value(await s.kit.saves.list()).length, 1, "saves still open after a password change");

      assert.equal(code(await account.remove("not it at all")), "wrong-password");
      value(await account.remove("new password 2"));
      assert.equal(code(await account.me()), "no-session");
      assert.equal(code(await account.login({ handle: s.handle("Ada L", email("Ada")), password: "new password 2" })), "wrong-password");
      const again = value(await account.register({ name: "Ada L", password: PW, email: email("Ada L") }));
      assert.notEqual(again.id, a.id);
      assert.deepEqual(value(await s.kit.saves.list()), [], "a removed account's saves are gone");
    });

    test("wrong password and bad input are typed errors", async () => {
      const s = make();
      value(await s.kit.account.register({ name: "Bo", password: PW, email: email("Bo") }));
      value(await s.kit.account.logout());
      assert.equal(code(await s.kit.account.login({ handle: s.handle("Bo"), password: "wrong password" })), "wrong-password");
      assert.equal(code(await s.kit.account.login({ handle: s.handle("Nobody"), password: PW })), "wrong-password");
      assert.equal(code(await s.kit.account.me()), "no-session");
      assert.equal(code(await s.kit.account.register({ name: "Cy", password: "short", email: email("Cy") })), "invalid");
      assert.equal(code(await s.kit.account.register({ name: "", password: PW, email: email("x") })), "invalid");
    });

    test("no login, no save", async () => {
      const { saves, plans } = make().kit;
      assert.equal(code(await saves.append(save(1))), "no-session");
      assert.equal(code(await saves.list()), "no-session");
      assert.equal(code(await saves.export(PW)), "no-session");
      assert.equal(code(await plans.plan()), "no-session");
      assert.equal(code(await plans.can("save")), "no-session");
    });

    test("saves are append-only: no call changes or removes a row", async () => {
      const s = make();
      const { saves } = s.kit;
      const me = value(await s.kit.account.register({ name: "Di", password: PW, email: email("Di") }));
      assert.deepEqual(Object.keys(saves).sort(), ["append", "export", "import", "list", "load"]);
      const r1 = value(await saves.append(save(1)));
      assert.equal(r1.user, me.id);
      assert.match(r1.id, /^[0-9a-f-]{36}$/);
      assert.ok(!Number.isNaN(Date.parse(r1.time)));
      const r2 = value(await saves.append(save(1)));
      assert.notEqual(r2.id, r1.id, "the same content twice is two rows");
      assert.equal(code(await saves.append({ ...save(2), seed: 1.5 })), "invalid");
      assert.equal(code(await saves.append({ ...save(2), decisions: [{ at: 0 }] } as unknown as SaveInput)), "invalid");

      const loaded = value(await saves.load(r1.id));
      assert.deepEqual(loaded, r1);
      loaded.score = 999;
      loaded.decisions.push({ at: 1, kind: "cheat" });
      assert.deepEqual(value(await saves.load(r1.id)), r1, "changing a loaded copy changes nothing stored");

      // a file that carries the same id with other content is skipped, never merged
      const forged = await lockFile([{ ...r1, score: 0, unit: "forged" }], PW, 1_000);
      assert.deepEqual(value(await saves.import(forged, PW)), { added: 0, skipped: 1 });
      assert.deepEqual(value(await saves.load(r1.id)), r1);
      assert.equal(code(await saves.load("00000000-0000-4000-8000-0000000fffff")), "not-found");
      assert.deepEqual(value(await saves.list()).map((r) => r.id), [r1.id, r2.id], "oldest first");
    });

    test("export -> import into a fresh profile, twice adds nothing", async () => {
      const s = make();
      const { account, saves } = s.kit;
      value(await account.register({ name: "Eve", password: PW, email: email("Eve") }));
      const rows = [value(await saves.append(save(1))), value(await saves.append(save(2, "tnc")))];
      const file = value(await saves.export("file password 1"));
      assert.equal(file.kind, "gigacook-save");
      assert.equal(file.version, 1);
      assert.equal(file.count, 2);
      assert.ok(!JSON.stringify(file).includes("taktlab"), "the file is still locked");
      const copy: SaveFile = JSON.parse(JSON.stringify(file)); // as written to disk and read back

      const fresh = value(await account.register({ name: "Fay", password: PW, email: email("Fay") }));
      assert.deepEqual(value(await saves.list()), []);
      assert.equal(code(await saves.import(copy, "wrong password")), "wrong-password");
      assert.deepEqual(value(await saves.list()), [], "a wrong password reads nothing");
      assert.equal(code(await saves.import({ ...copy, version: 2 } as unknown as SaveFile, "file password 1")), "bad-file");
      assert.equal(code(await saves.import({ kind: "other" } as unknown as SaveFile, "file password 1")), "bad-file");
      const flipped = { ...copy, data: (copy.data[0] === "A" ? "B" : "A") + copy.data.slice(1) };
      assert.ok(!(await saves.import(flipped, "file password 1")).ok, "a changed byte opens nothing");

      assert.deepEqual(value(await saves.import(copy, "file password 1")), { added: 2, skipped: 0 });
      for (const r of rows) assert.deepEqual(value(await saves.load(r.id)), { ...r, user: fresh.id });
      assert.deepEqual(value(await saves.list({ product: "tnc" })).map((r) => r.id), [rows[1].id]);
      assert.deepEqual(value(await saves.import(copy, "file password 1")), { added: 0, skipped: 2 });
      assert.equal(value(await saves.list()).length, 2);
      const back = value(await unlockFile(value(await saves.export(PW)), PW));
      assert.deepEqual(back.map((r) => r.id), rows.map((r) => r.id));
    });

    test("saves added at the same moment all stay (Promise.all of appends and of an import with an append)", async () => {
      const s = make();
      const { account, saves } = s.kit;
      value(await account.register({ name: "Gus", password: PW, email: email("Gus") }));
      const three = await Promise.all([saves.append(save(1)), saves.append(save(2)), saves.append(save(3))]);
      const ids = three.map((r) => value(r).id);
      assert.equal(new Set(ids).size, 3);
      assert.deepEqual(value(await saves.list()).map((r) => r.id).sort(), ids.slice().sort(), "3 saves in parallel keep 3 rows");

      const file = value(await saves.export("file password 1"));
      value(await account.register({ name: "Hal", password: PW, email: email("Hal") }));
      const [imp, added] = await Promise.all([saves.import(file, "file password 1"), saves.append(save(4))]);
      assert.deepEqual(value(imp), { added: 3, skipped: 0 });
      value(added);
      assert.equal(value(await saves.list()).length, 4, "an import beside an append keeps every row");
    });

    test("plan and can for each plan", async () => {
      const s = make();
      const me = value(await s.kit.account.register({ name: "Gus", password: PW, email: email("Gus") }));
      assert.equal(value(await s.kit.plans.plan()), "free");
      for (const plan of PLANS) {
        await s.setPlan(me.id, plan);
        assert.equal(value(await s.kit.plans.plan()), plan);
        assert.equal(value(await s.kit.account.me()).plan, plan);
        for (const f of FEATURES) assert.equal(value(await s.kit.plans.can(f)), PLAN_FEATURES[plan].includes(f), `${plan} ${f}`);
      }
      const free = PLAN_FEATURES.free;
      assert.ok(free.includes("save") && !free.includes("no-wait"));
      await s.kit.account.update({ plan: "free" } as never); // a user never sets their own plan
      assert.equal(value(await s.kit.plans.plan()), "company");
    });

    test("two users never see each other's rows", async () => {
      const s = make();
      const { account, saves } = s.kit;
      const a = value(await account.register({ name: "Hal", password: PW, email: email("Hal") }));
      const ra = value(await saves.append(save(1)));
      value(await account.logout());
      const b = value(await account.register({ name: "Ivy", password: PW, email: email("Ivy") }));
      assert.deepEqual(value(await saves.list()), []);
      assert.equal(code(await saves.load(ra.id)), "not-found");
      const rb = value(await saves.append(save(2)));
      assert.equal(rb.user, b.id);
      value(await account.logout());
      value(await account.login({ handle: s.handle("Hal"), password: PW }));
      assert.deepEqual(value(await saves.list()).map((r) => r.id), [ra.id]);
      assert.equal(code(await saves.load(rb.id)), "not-found");
      assert.equal(value(await account.me()).id, a.id);
    });
  });
}

describe("local adapter only", () => {
  const inside = async (store: Store) => JSON.stringify(await store.list(""));

  test(`profiles keep salt and ${PBKDF2_ITERATIONS} PBKDF2 rounds; saves are sealed in the store`, async () => {
    const store = memoryStore();
    const kit = localAdapter({ store });
    const me = value(await kit.account.register({ name: "Jo", password: PW }));
    value(await kit.saves.append(save(1)));
    const profile = (await store.get(`acct/${me.id}`)) as { iterations: number; salt: string };
    assert.equal(profile.iterations, PBKDF2_ITERATIONS);
    assert.equal(typeof profile.salt, "string");
    const raw = await inside(store);
    assert.ok(!raw.includes("taktlab") && !raw.includes("add-buffer") && !raw.includes(PW), "no plain save data or password in the store");
  });

  test("a row that does not open gives 'locked', never part of the list", async () => {
    const store = memoryStore();
    const kit = localAdapter({ store, iterations: 1_000 });
    const me = value(await kit.account.register({ name: "Kim", password: PW }));
    value(await kit.saves.append(save(1)));
    value(await kit.saves.append(save(2)));
    const [key, sealed] = (await store.list(`save/${me.id}/`))[1] as [string, { iv: string; data: string }];
    await store.put(key, { ...sealed, data: (sealed.data[0] === "A" ? "B" : "A") + sealed.data.slice(1) });
    assert.equal(code(await kit.saves.list()), "locked");
    assert.equal(code(await kit.saves.export(PW)), "locked");
  });

  test("row keys are unique and keep the order rows were added in, also with two adapters on one store", async () => {
    const store = memoryStore();
    const a = localAdapter({ store, iterations: 1_000 });
    const me = value(await a.account.register({ name: "Mo", password: PW }));
    const b = localAdapter({ store, iterations: 1_000 });
    value(await b.account.login({ handle: "mo", password: PW }));
    await Promise.all([a.saves.append(save(1)), b.saves.append(save(2)), a.saves.append(save(3)), b.saves.append(save(4))]);
    assert.equal((await store.list(`save/${me.id}/`)).length, 4, "two adapters appending together never write the same key");
    value(await a.saves.append(save(5)));
    const units = value(await a.saves.list()).map((r) => r.unit);
    assert.equal(units[4], "unit-5", "the newest row is last");
  });

  test("an export file asking for an absurd round count is refused before any key is derived", async () => {
    const kit = localAdapter({ store: memoryStore(), iterations: 1_000 });
    value(await kit.account.register({ name: "Ned", password: PW }));
    value(await kit.saves.append(save(1)));
    const file = value(await kit.saves.export(PW));
    const t0 = Date.now();
    const greedy = { ...file, kdf: { ...file.kdf, iterations: 2_000_000_000 } };
    assert.equal(code(await kit.saves.import(greedy, PW)), "bad-file");
    assert.ok(Date.now() - t0 < 2_000, "refused at once");
  });

  test("a second adapter on the same store must log in again (the key is never stored open)", async () => {
    const store = memoryStore();
    value(await localAdapter({ store, iterations: 1_000 }).account.register({ name: "Lu", password: PW }));
    const later = localAdapter({ store, iterations: 1_000 });
    assert.equal(code(await later.account.me()), "no-session");
    value(await later.account.login({ handle: "lu", password: PW }));
  });
});

describe("mock adapter only", () => {
  test("deterministic ids and clock; a named call fails until told otherwise", async () => {
    const m = mockAdapter();
    const a = value(await m.account.register({ name: "Mo", password: PW }));
    assert.equal(a.id, "00000000-0000-4000-8000-000000000001");
    assert.equal(a.created, "2026-01-01T00:00:01.000Z");
    m.control.fail("saves.append");
    assert.equal(code(await m.saves.append(save(1))), "backend");
    m.control.fail("saves.append", false);
    const r = value(await m.saves.append(save(1)));
    assert.equal(r.id, "00000000-0000-4000-8000-000000000002");
    assert.equal(r.time, "2026-01-01T00:00:02.000Z");
    assert.deepEqual(m.control.calls, ["account.register", "saves.append", "saves.append"]);
  });
});
