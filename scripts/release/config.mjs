// What a release is made of. Change things here, not in release.mjs.
// The version lives in ONE place: the root package.json. The files in VERSION_FOLLOWERS must say the same version;
// `node scripts/release.mjs --bump X.Y.Z` writes it into all of them at once.

export const REPO = 'gigacook/tnc-sim';
export const SOURCE = 'package.json'; // the single version source

// Every other file that carries the release version. kind: how to read and write it.
export const VERSION_FOLLOWERS = [
  { file: 'desktop/src-tauri/tauri.conf.json', kind: 'json' },
  { file: 'desktop/src-tauri/Cargo.toml', kind: 'cargo-toml' },
  { file: 'desktop/src-tauri/Cargo.lock', kind: 'cargo-lock', crate: 'tnc-desktop' },
];

// winget. The schema version is the newest one published in microsoft/winget-pkgs (doc/manifest/schema/1.28.0),
// looked up 2026-12-21. To move to a newer one: change it here and run `npm run release -- --check`.
export const WINGET = {
  schema: '1.28.0',
  packageId: 'gigacook.TNC426Simulator',
  publisher: 'gigacook',
  publisherUrl: 'https://github.com/gigacook',
  packageUrl: 'https://gigacook.github.io/tnc-sim/',
  moniker: 'tnc-sim',
  locale: 'en-US',
  tags: ['cnc', 'heidenhain', 'klartext', 'simulator', 'tnc430', 'machining'],
};

// Tauri's NSIS bundle (tauri.conf.json bundle.targets = "all" makes it on Windows). Its default install mode is
// the current user, hence Scope: user in the installer manifest.
export const INSTALLER = {
  bundleDir: 'release/bundle/nsis', // under the cargo target folder
  match: (version) => new RegExp(`_${version.replace(/\./g, '\\.')}_x64-setup\\.exe$`),
  assetName: (version) => `tnc-sim_${version}_x64-setup.exe`,
};

export const OUT_DIR = 'dist/release'; // gitignored (dist/)
export const MANIFEST_DIR = 'packaging/winget/manifests'; // tracked
export const TEMPLATE_DIR = 'packaging/winget/templates';
export const PLACEHOLDER_SHA = '0'.repeat(64);

// what the zip holds besides the installer
export const ZIP_FILES = [
  { from: 'index.html', to: 'tnc-sim.html' }, // the offline single-file simulator
  { from: 'LICENSE', to: 'LICENSE' },
  { from: 'LICENSE-CONTENT.md', to: 'LICENSE-CONTENT.md' },         // the page inlines lessons and jobs: their terms travel with it
  { from: 'THIRD_PARTY_NOTICES.md', to: 'THIRD_PARTY_NOTICES.md' }, // the bundled libraries' notices (the bundle drops their banners)
];
