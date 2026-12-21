// The simulator's plan (P3 part 2) comes from the account kit and nowhere else: web/src/kit-tnc/plan.ts simPaid() asks
// kit.plans.can("no-wait"), the call the kit's friction makes. No session = free; every paid plan = paid; a plan change
// flips the answer on the next ask (the web app asks again on focus and on gc-account-change).
//   node --test tests/kit/plan.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { PLANS, PLAN_FEATURES } from "../../web/src/kit/accounts/ports.ts";
import { memoryStore } from "../../web/src/kit/accounts/store.ts";
import { localAdapter, setLocalPlan } from "../../web/src/kit/accounts/adapters/local.ts";
import { simPaid } from "../../web/src/kit-tnc/plan.ts";

test("no session: free (the offline file, /sim/ on its own)", async () => {
  const kit = localAdapter({ store: memoryStore() });
  assert.equal(await simPaid(kit), false);
});

test("a logged-in profile: free until its plan is a paid one, and back, live", async () => {
  const store = memoryStore();
  const kit = localAdapter({ store });
  const r = await kit.account.register({ name: "Tier", password: "correct horse battery" });
  assert.ok(r.ok, JSON.stringify(r));
  const id = r.ok ? r.value.id : "";
  assert.equal(await simPaid(kit), false, "a new account is on the free plan");
  for (const plan of PLANS) {
    await setLocalPlan(store, id, plan);
    assert.equal(await simPaid(kit), PLAN_FEATURES[plan].includes("no-wait"), plan);
    assert.equal(await simPaid(kit), plan !== "free", `${plan}: every paid plan lifts the old machine`);
  }
  await setLocalPlan(store, id, "free");
  assert.equal(await simPaid(kit), false, "back to free");
});

test("a failing backend counts as free", async () => {
  const broken = { plans: { plan: async () => { throw new Error("down"); }, can: async () => { throw new Error("down"); } } };
  assert.equal(await simPaid(broken as never), false);
});

// ---- the personal code (sim/unlock.js): the paid simulator on one browser, as tier.js's "code" source ----
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
const TEST_CODE = "test-only-unlock-7";                       // never a real code: those are only in private/
const testHash = createHash("sha256").update("tnc-sim-unlock:TESTONLYUNLOCK7").digest("hex");
(globalThis as Record<string, unknown>).TNC_UNLOCK_HASHES = [testHash];  // the page's test seam, before the file loads
const unlock = createRequire(import.meta.url)("../../sim/unlock.js");
delete (globalThis as Record<string, unknown>).TNC_UNLOCK_HASHES;

test("unlock: the plain-script SHA-256 equals Web Crypto's", async () => {
  for (const s of ["", "abc", "tnc-sim-unlock:", "tnc-sim-unlock:" + "X".repeat(55), "x".repeat(64), "y".repeat(200), "ÅÄÖ šđčćž"]) {
    const web = Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))).toString("hex");
    assert.equal(unlock.sha256Fallback(s), web, JSON.stringify(s.slice(0, 20)) + " length " + s.length);
  }
  assert.equal(await unlock.hash(TEST_CODE), testHash);
});

test("unlock: case, dashes and spaces are ignored", async () => {
  assert.equal(unlock.normalize(" test-only unlock_7 "), "TESTONLYUNLOCK7");
  assert.ok(await unlock.check("TESTONLYUNLOCK7"));
  assert.ok(await unlock.check("Test-Only-Unlock-7"));
  assert.ok(await unlock.check(" test only unlock 7 "));
});

test("unlock: the test code is accepted, a wrong one and an empty one refused", async () => {
  assert.equal(await unlock.check(TEST_CODE), true);
  assert.equal(await unlock.check("test-only-unlock-8"), false);
  assert.equal(await unlock.check(""), false);
  assert.equal(await unlock.check("---"), false);
});

test("unlock: exactly 2 tracked hashes, 64 hex characters each; the seam replaced them for this test", () => {
  assert.equal(unlock.TRACKED.length, 2);
  for (const h of unlock.TRACKED) assert.match(h, /^[0-9a-f]{64}$/);
  assert.notEqual(unlock.TRACKED[0], unlock.TRACKED[1]);
  assert.deepEqual(unlock.HASHES, [testHash]);
});
