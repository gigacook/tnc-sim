# Installer and distribution

How the Windows setup works, how to build it, how to change its look and sound, and how a release is made.
Mac builds: [BUILD-MAC.md](BUILD-MAC.md). The user-facing download list is at the top of the [README](../README.md).

## What gets installed

| Choice | What it installs | Apps & features |
|---|---|---|
| **full** (default) | the Business app, the Play app, and the offline simulator file with a Start menu link | one entry, "TNC 426-430 Simulator" |
| **business** | the Business app (machine workspace at `/work`, program library, the built-in local server) | same entry |
| **play** | the Play app (landing, workshop, and the same workspace at `/work`) | same entry |

Each app is the edition's own Tauri NSIS installer (`tauri.business.conf.json`, `tauri.play.conf.json`), run silently by
the setup. Their own Apps & features entries are hidden (`SystemComponent`), so the package shows and uninstalls as one.
Per user only: `%LOCALAPPDATA%`, `HKCU`, no administrator rights. Choosing again replaces the earlier choice (choosing
play after full removes Business and the simulator file). Uninstalling keeps each app's program library
(`%APPDATA%\io.github.gigacook.tnc426simulator.business` / `.play`).

The older single app "TNC 426 Simulator" (`tauri.conf.json`, the CI desktop job) is a separate product and is not
touched by the setup.

## Command lines

| What | Command |
|---|---|
| window: landing, choice, install | `TNC-426-430-Simulator_<v>_x64-setup.exe` |
| window, sound off from the start | `... /MUTE` |
| silent, full (what winget runs) | `... /S` |
| silent, one variant | `... /S /VARIANT=business` or `... /S /VARIANT=play` (or `full`) |
| silent into another folder | `... /S /D=C:\Some\Folder` (apps go to `Business\` and `Play\` below it) |
| uninstall, silent | `"%LOCALAPPDATA%\TNC 426-430 Simulator\uninstall.exe" /UNINSTALL /S` |

`--silent`, `--variant=`, `--dir=`, `--uninstall` also work. Exit codes: 0 done, 1 failed, 2 bad command line. A silent run
opens no window and makes no sound; it writes a log to `%TEMP%\tnc-setup.log`.

## Build

```powershell
npm ci; npm --prefix web ci
node desktop/setup/build-setup.mjs            # everything into local\dist\
node desktop/setup/roundtrip.mjs              # silent install, switch, uninstall in a scratch folder, with checks
```

`build-setup.mjs` builds both editions (`tauri build --bundles nsis`), the setup window (`desktop/setup`, a small Tauri
app), appends the payload (both installers and the simulator file) to the setup exe, and writes the portable zip, the
single-file zip and `SHA256SUMS.txt`. The version is the one in `desktop/src-tauri/tauri.conf.json`.
`--skip-editions` rebuilds only the setup. `roundtrip.mjs` refuses to run when the package or an edition is already
installed for the user, and checks that the apps' data folders and other TNC entries are unchanged afterwards.

The `.taurignore` in the repository root hides `desktop/setup` from the Tauri CLI's search, so `npm run desktop:*` and CI
still find `desktop/src-tauri`; `build-setup.mjs` points the CLI at the setup with `TAURI_APP_PATH`.

## Change the look, the sound and the texts

Two files, nothing else to touch:

| File | Holds |
|---|---|
| [desktop/setup/ui/tokens.css](../desktop/setup/ui/tokens.css) | every colour: housing, panels, text, push-buttons, the NC screen, each lamp on and off |
| [desktop/setup/ui/theme.json](../desktop/setup/ui/theme.json) | font (family, file, licence), landing art (file, where it is copied from, focus point), lamps (which colour each lamp has, blink speed), sound (start muted, volume, every ambient and crank parameter), default language, the order of the three choices, every text in Swedish, English and Serbian |

See a change without building: `node desktop/setup/preview.mjs` serves the window in a browser with a stand-in
backend (`?demo&screen=choose&lang=en&mute`); `node desktop/setup/preview.mjs --shots` retakes
`docs/shots/installer-*.png`. Layout is in `setup.css`, behaviour in `setup.js`.

The Serbian texts in `theme.json` were written for the setup and have not been checked by a native speaker.

## Sound, font, lamps

- **Sound** is synthesised by [machine-feel.js](../desktop/setup/ui/machine-feel.js) with WebAudio: no sample files, so
  no third-party audio licence. Background: floor rumble (filtered brown noise), 50 Hz mains hum, a spindle whine that
  comes and goes, an occasional press thump. Buttons: a ratchet crank with a clunk (main buttons), a relay clack (small
  toggles). The **LJUD PÅ / SOUND ON** button in the status strip mutes it at once; `/MUTE` starts muted; silent installs
  have no window and no sound.
- **Font**: Share Tech Mono (Carrois Type Design), SIL Open Font License 1.1, file and licence in
  `desktop/setup/ui/fonts/`. Used for headings, buttons, lamps and the NC screen; body text is the system font.
- **Lamps** (POWER, READY, RUN, ALARM) blink with CSS. Under `prefers-reduced-motion: reduce` they stay lit instead.

## Machine feel in the app (prepared, not wired)

`machine-feel.js` is a plain ES module the web app can import later unchanged:

```js
import { createMachineFeel, readFeelSetting, applyMotion } from '.../machine-feel.js';
const s = readFeelSetting();                       // reads localStorage "tnc.settings.v1"
const feel = createMachineFeel({ muted: !s.sound });
applyMotion(document.documentElement, s.blink);    // html[data-blink="on|off"]
feel.bindButtons(document);                        // <button data-feel="crank|relay">
if (s.ambient) feel.startAmbient();
```

The setting is the key `feel` inside the existing `tnc.settings.v1` object, next to `sound` and `motion`:

```json
{ "sound": true, "motion": "full", "feel": { "sound": true, "ambient": false, "blink": true } }
```

Missing means on. The existing `"sound": false` silences everything; `"motion": "reduced"` or the system's reduced
motion stops blinking. A settings switch for it is not built yet.

## Release (prepared; nothing is sent)

1. Set the version in `desktop/src-tauri/tauri.conf.json` (and `Cargo.toml` of both crates), commit to `main`.
2. Tag: `git tag v0.1.0 && git push origin v0.1.0`. CI (`.github/workflows/ci.yml`, jobs `release-*`) builds the Windows
   files and the macOS dmg/app zips, runs the round trip on the Windows runner, and makes a **draft** release with the
   notes in [release-notes.md](release-notes.md) and `SHA256SUMS.txt`.
3. Or from this PC, with the files from `local\dist\` (Windows only, no macOS files):
   `gh release create v0.1.0 --repo gigacook/tnc-sim --draft --title "TNC 426 / 430 Simulator v0.1.0" --notes-file docs/release-notes.md local/dist/*.exe local/dist/*.zip local/dist/SHA256SUMS.txt`
4. Publishing the draft is a click on GitHub. Then winget (below).

## winget (prepared; nothing is sent)

Manifests and the submit command are in the gitignored `local\winget\` folder of the working copy (made with Komac);
they point at the release URL of the setup exe. The package installs as `InstallerType: exe` with `/S`, the default
variant full; other variants: `winget install gigacook.TNCSimulator --custom "/VARIANT=play"` (`--custom` adds to `/S`).

## Signing

Nothing is code-signed today. Windows SmartScreen shows "Windows protected your PC" on the first run of the setup
(More info, Run anyway); macOS refuses an unnotarised app until it is opened with right-click, Open. The free signing
routes and a filled-in application draft are in the gitignored `local\signing\` folder.
