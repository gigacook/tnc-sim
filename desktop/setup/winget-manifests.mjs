// Writes the winget manifest set for one release of the setup exe (nothing is sent anywhere).
//   node desktop/setup/winget-manifests.mjs [--sums <SHA256SUMS.txt>] [--out <dir>] [--id gigacook.TNCSimulator]
// The hash comes from the release's SHA256SUMS.txt (default local/dist/SHA256SUMS.txt; for the published release:
// gh release download v<version> --repo gigacook/tnc-sim -p SHA256SUMS.txt -D local/winget). The URL is the one the
// GitHub release has once published. Then: winget validate --manifest <dir>; komac submit <dir>.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const argv = process.argv.slice(2);
const opt = (n, d) => (argv.includes(n) ? argv[argv.indexOf(n) + 1] : d);
const VERSION = JSON.parse(readFileSync(join(ROOT, 'desktop', 'src-tauri', 'tauri.conf.json'), 'utf8')).version;
const ID = opt('--id', 'gigacook.TNCSimulator');
const SUMS = resolve(opt('--sums', join(ROOT, 'local', 'dist', 'SHA256SUMS.txt')));
const FILE = `TNC-426-430-Simulator_${VERSION}_x64-setup.exe`;
const line = readFileSync(SUMS, 'utf8').split(/\r?\n/).find((l) => l.endsWith(`  ${FILE}`));
if (!line) throw new Error(`${FILE} is not in ${SUMS}`);
const SHA = line.split(/\s+/)[0].toUpperCase();
const [pub, ...rest] = ID.split('.');
const OUT = join(resolve(opt('--out', join(ROOT, 'local', 'winget'))), 'manifests', pub[0].toLowerCase(), pub, rest.join('.'), VERSION);
mkdirSync(OUT, { recursive: true });
const MV = '1.10.0';
const head = (type) => `# yaml-language-server: $schema=https://aka.ms/winget-manifest.${type}.${MV}.schema.json\n\n`;
const DISPLAY = 'TNC 426-430 Simulator'; // the setup's Apps & features entry (desktop/setup/src-tauri/src/win.rs PRODUCT)

writeFileSync(
  join(OUT, `${ID}.yaml`),
  `${head('version')}PackageIdentifier: ${ID}\nPackageVersion: ${VERSION}\nDefaultLocale: en-US\nManifestType: version\nManifestVersion: ${MV}\n`,
);
writeFileSync(
  join(OUT, `${ID}.installer.yaml`),
  `${head('installer')}PackageIdentifier: ${ID}
PackageVersion: ${VERSION}
InstallerLocale: en-US
Platform:
- Windows.Desktop
MinimumOSVersion: 10.0.17763.0
InstallerType: exe
Scope: user
InstallModes:
- interactive
- silent
- silentWithProgress
InstallerSwitches:
  Silent: /S
  SilentWithProgress: /S
  InstallLocation: /D=<INSTALLPATH>
UpgradeBehavior: install
ProductCode: ${DISPLAY}
ReleaseDate: ${new Date().toISOString().slice(0, 10)}
AppsAndFeaturesEntries:
- DisplayName: ${DISPLAY}
  Publisher: gigacook
  DisplayVersion: ${VERSION}
  ProductCode: ${DISPLAY}
  InstallerType: exe
Installers:
- Architecture: x64
  InstallerUrl: https://github.com/gigacook/tnc-sim/releases/download/v${VERSION}/${FILE}
  InstallerSha256: ${SHA}
ManifestType: installer
ManifestVersion: ${MV}
`,
);
writeFileSync(
  join(OUT, `${ID}.locale.en-US.yaml`),
  `${head('defaultLocale')}PackageIdentifier: ${ID}
PackageVersion: ${VERSION}
PackageLocale: en-US
Publisher: gigacook
PublisherUrl: https://github.com/gigacook
PublisherSupportUrl: https://github.com/gigacook/tnc-sim/issues
Author: gigacook
PackageName: ${DISPLAY}
PackageUrl: https://github.com/gigacook/tnc-sim
License: MIT
LicenseUrl: https://github.com/gigacook/tnc-sim/blob/v${VERSION}/LICENSE
ShortDescription: Simulator for HEIDENHAIN TNC 426/430 Klartext CNC programs
Description: |-
  Write, check and run HEIDENHAIN Klartext programs for the TNC 426 and TNC 430 controls and watch the tool remove
  material in 3D. The setup installs the Business edition (the machine workspace), the Play edition (a workshop around
  the same simulator) and the offline simulator file; choose one with --custom "/VARIANT=business" or "/VARIANT=play".
  Not affiliated with HEIDENHAIN.
Moniker: tnc-sim
Tags:
- cnc
- heidenhain
- klartext
- simulator
- machining
- education
ReleaseNotesUrl: https://github.com/gigacook/tnc-sim/releases/tag/v${VERSION}
ManifestType: defaultLocale
ManifestVersion: ${MV}
`,
);
console.log(OUT);
