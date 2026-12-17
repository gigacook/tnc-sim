// hand-entry.ts - Play's tool walk for the simulator's free tier, "the old machine" (P3 part 2: the tool change by hand,
// walk to the rack, carry the holder, clamp it). Not a second walk: the same state machine (machine.ts step), the same
// action list (actions.ts actionsFor) and the same sentences (strings.ts) as Play. build.py bundles this file with
// esbuild into one classic script, window.TNC_PLAYWALK, that sim/hand.js drives.
import { actionsFor } from './actions.ts';
import { newGame, STATION_MACHINE, step } from './machine.ts';
import { STRINGS } from '../strings.ts';

(globalThis as unknown as { TNC_PLAYWALK: unknown }).TNC_PLAYWALK = { newGame, step, actionsFor, STATION_MACHINE, STRINGS };
