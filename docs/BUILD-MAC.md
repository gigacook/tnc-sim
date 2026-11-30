# Building the desktop apps on a Mac

For building on your own Mac (for example a MacBook Air). GitHub Actions builds the same files on a tag, see
[INSTALLER.md](INSTALLER.md#release-prepared-nothing-is-sent). The Windows setup with the three choices exists on
Windows only; on macOS each edition is its own app: **TNC 426-430 Business** and **TNC 5511 Play**. "Full" on a Mac
means installing both apps; the offline simulator file is `index.html` in the repository.

Lines marked **confirm on the Mac** were written without a Mac to try them on.

## Prerequisites

| What | Install | Check |
|---|---|---|
| Xcode command-line tools | `xcode-select --install` | `xcode-select -p` |
| Rust | `curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs \| sh` | `cargo --version` (1.90 or newer) |
| Node.js 22 or newer | from nodejs.org or `brew install node` | `node --version` |
| Python 3 | part of the command-line tools | `python3 --version` |

Full Xcode is not needed for an unsigned build. **Confirm on the Mac**: that `xcode-select --install` alone is enough for
`tauri build` to make the `.dmg` (it uses `hdiutil`, which is part of macOS).

## Build

From the repository folder:

```sh
npm ci
npm --prefix web ci
npm run desktop:business      # TNC 426-430 Business
npm run desktop:play          # TNC 5511 Play
```

Both editions? Run both lines. For one app that runs on Apple silicon and Intel Macs:

```sh
rustup target add aarch64-apple-darwin x86_64-apple-darwin
npx tauri build --target universal-apple-darwin --config desktop/src-tauri/tauri.business.conf.json
npx tauri build --target universal-apple-darwin --config desktop/src-tauri/tauri.play.conf.json
```

## Where the files land

| Build | Folder |
|---|---|
| `npm run desktop:business` / `desktop:play` | `desktop/src-tauri/target/release/bundle/dmg/` (the `.dmg`) and `bundle/macos/` (the `.app`) |
| `--target universal-apple-darwin` | `desktop/src-tauri/target/universal-apple-darwin/release/bundle/dmg/` and `.../macos/` |

The dmg is named `<app name>_<version>_<arch>.dmg`, for example `TNC 426-430 Business_0.1.0_aarch64.dmg`.
**Confirm on the Mac**: the exact arch part of the name (`aarch64` or `universal`).

## Without notarisation (today)

The apps are not signed with an Apple Developer ID and not notarised. On first open macOS says the app "cannot be
opened because Apple cannot check it for malicious software" (wording differs between macOS versions). To open it:

1. Drag the app from the dmg to Applications.
2. Right-click (or Control-click) the app, choose **Open**, then **Open** again.
3. If there is no Open button (newer macOS): System Settings, Privacy & Security, scroll to the message about the app,
   **Open Anyway**.

**Confirm on the Mac**: which of steps 2 and 3 your macOS version shows.

## With notarisation (needs the Apple Developer Program, 99 USD a year)

Tauri signs and notarises during `tauri build` when these environment variables are set (Tauri v2 docs,
"macOS Code Signing"): `APPLE_SIGNING_IDENTITY` (the "Developer ID Application: ..." certificate in your keychain), and
either `APPLE_ID`, `APPLE_PASSWORD` (an app-specific password) and `APPLE_TEAM_ID`, or an App Store Connect API key
(`APPLE_API_ISSUER`, `APPLE_API_KEY`, `APPLE_API_KEY_PATH`). Then the same build commands make a signed, notarised dmg
that opens without the warning. In CI the same values go into repository secrets. Not set up today.
