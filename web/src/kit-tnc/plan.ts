// plan.ts - how the simulator learns the plan (P3 part 2, "the old machine"). Not a second flag: the account kit's own
// PlanPort, asked the way the kit's friction asks it (kit/friction/friction.ts paid(): plans.can("no-wait")). No session
// or a failing backend counts as free. The web app sends the answer to the simulator as {type:'tnc:plan', paid}.
import type { Kit } from '../kit/accounts/ports.ts';

/** Paid = the plan lifts the free plan's friction ("no-wait"): fast forward, jump to a block, the tool changer. */
export async function simPaid(kit: Pick<Kit, 'plans'>): Promise<boolean> {
  try {
    const r = await kit.plans.can('no-wait');
    return r.ok && r.value;
  } catch {
    return false;
  }
}
