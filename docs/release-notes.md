A simulator for HEIDENHAIN Klartext programs on the TNC 426 and TNC 430 controls. Not affiliated with HEIDENHAIN.

## Download

| You have | Take |
|---|---|
| Windows 10 or 11 | `TNC-426-430-Simulator_<version>_x64-setup.exe`: choose Full, Business or Play when it opens |
| Windows, no install | `TNC-426-430-Simulator_<version>_windows-portable.zip`: unzip, start the app in its folder |
| Windows, one edition only | `TNC 426-430 Business_<version>_x64-setup.exe` or `TNC 5511 Play_<version>_x64-setup.exe` |
| Mac (Apple silicon or Intel) | `TNC 426-430 Business_<version>_universal.dmg` / `TNC 5511 Play_<version>_universal.dmg`, or the `.app.zip` files |
| iPhone, iPad, any browser | no app: open https://gigacook.github.io/tnc-sim/ in Safari, Share, Add to Home Screen. `..._single-file.zip` holds the same simulator as one HTML file for a computer |

winget (once the package is accepted): `winget install gigacook.TNCSimulator`

Silent install: `TNC-426-430-Simulator_<version>_x64-setup.exe /S` (Full) or `/S /VARIANT=business` / `/S /VARIANT=play`.

## Not signed

The files are not code-signed. Windows SmartScreen asks once: More info, Run anyway. On a Mac: right-click the app, Open.
Check a download against `SHA256SUMS.txt`.

MIT licence. Source: https://github.com/gigacook/tnc-sim
