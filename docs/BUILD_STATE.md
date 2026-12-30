# BUILD_STATE — editions and the bridge (Business / Play)

The two contracts the simulator (`sim/`) and the web app (`web/`) share. Spec: [BUILD_SPEC.md](BUILD_SPEC.md).
Build log of the redesign (November 2026): [TEST_REPORT.md](TEST_REPORT.md) and this file's git history.

## Edition model
- One simulator. The redesigned machine workspace is the default everywhere (offline `index.html` too).
- `?edition=business|play` on the simulator URL (validated; anything else = `core`) sets `<html data-edition>`.
  `play` only adds: an "exit to workshop" control and the parent-driven interlock. No game logic inside `sim/`.
- Web shell: `/work` (Business) and `/play` (Play). Two Vite builds: `dist/business/`, `dist/play/` (repo root).
  Each contains the shell plus `sim/index.html` (a copy of the single-file build), so both run from a static host.
  Business must not import or request anything under `web/src/play/` or `media/`.
- Scripts (root `package.json`): `dev:business`, `dev:play`, `build:business`, `build:play`.
- Storage keys (localStorage, same origin): shared `tnc.settings.v1` (language, decimal character, skin, environment, quality, motion, sound, setup, tips);
  per edition `tnc.edition.business.v1`, `tnc.edition.play.v1`; game save `tnc.play.save.v1`. Existing keys are kept
  and migrated without deleting them. Credentials are never stored in the browser.

## Bridge contract v2 (`sim/bridge.js` <-> `web/src/lib/bridge.ts`)
Active when the simulator is in a same-origin iframe (with or without a server). Both sides check `origin`,
`source` and the payload shape; unknown types and malformed payloads are dropped. v1 messages are unchanged.

app -> sim
| type | payload | meaning |
|---|---|---|
| `tnc:open` | `{name, text, machine, tools?}` | v1: open / replace a program |
| `tnc:get` | `{id}` | v1: ask for the program on screen |
| `tnc:hello` | `{v:2}` | handshake; answered with `tnc:ready` |
| `tnc:present` | `{lang?:'sv'|'en'|'sr', skin?:'426'|'430', env?:'cold-steel'|'workshop-night'|'black', quality?:'low'|'medium'|'high', motion?:'full'|'reduced', sound?:boolean}` | presentation only |
| `tnc:machine` | `{machine:'426'|'430'}` | select the machine profile |
| `tnc:exec` | `{cmd:'start'|'stop'|'step'|'reset'}` | uses the simulator's own run controls |
| `tnc:camera` | `{view:'orbit'|'pov'|'tool'|'part'|'plan'}` | camera preset |
| `tnc:lock` | `{locked:boolean, reason?:string}` | Play interlock: NC start refused with `reason` while locked |
| `tnc:inspect` | `{panel:'compare'|'diag'|'ref'|'progs'}` | open the inspector on that tab |
| `tnc:key` | `{key, code, shift?, ctrl?, meta?, repeat?}` | a key pressed while the focus is in the app around the simulator (not in one of its fields): it does what the same key does in the simulator. Sent by `web/src/lib/sim-keys.ts` |
| `tnc:plan` | `{paid:boolean}` | the account kit's plan (kit.plans.can('no-wait')): paid = fast forward, jump to a block, the tool changer; free = the old machine (sim/tier.js). No message = free |
| `tnc:tools:get` | `{id}` | ask for the tool table |
| `tnc:tools:set` | `{tools:[{t,name?,l,r,...}]}` | replace the tool table (same schema as `tnc:open` tools) |

sim -> app
| type | payload | meaning |
|---|---|---|
| `tnc:ready` | `{v:2, edition, machine, lang}` | v1 fields absent before; extra fields are additive |
| `tnc:program` | `{id, name, machine, text}` | v1 |
| `tnc:changed` | `{name, machine, text}` | v1 |
| `tnc:selected` | `{name, machine}` | v1 |
| `tnc:state` | `{running, cutting, mode, machine, tool:{t,r,l}|null, pos:{x,y,z,a,b}|null, spindle:{on,rpm}, coolant, progress, errors, done}` | at most 10 per second, and at once on a transition |
| `tnc:tools` | `{id, tools}` | answer to `tnc:tools:get` |
| `tnc:exit` | `{}` | Play: the user asked to leave the machine view |
| `tnc:settings` | `{lang, skin, env, quality, motion, sound}` | a setting changed inside the simulator |

