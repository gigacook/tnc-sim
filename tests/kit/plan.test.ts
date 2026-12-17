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
