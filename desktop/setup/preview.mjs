// Look at the setup window in a browser, without building or installing anything.
//   node desktop/setup/preview.mjs           serve desktop/setup/ui on 127.0.0.1 and print the demo address
//   node desktop/setup/preview.mjs --shots   screenshot every screen to docs/shots/installer-*.png and stop
// The page runs with its stand-in backend (?demo): see the top of desktop/setup/ui/setup.js for the URL switches.
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, serve } from '../../tests/e2e/lib.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const UI = join(ROOT, 'desktop', 'setup', 'ui');
const theme = JSON.parse(readFileSync(join(UI, 'theme.json'), 'utf8'));
const art = join(UI, theme.art.landing);
if (!existsSync(art)) {
  mkdirSync(dirname(art), { recursive: true });
  copyFileSync(join(ROOT, theme.art.from), art);
}

const server = await serve(UI);
if (!process.argv.includes('--shots')) {
  console.log(`setup preview: ${server.url}/index.html?demo   (Ctrl+C stops it)`);
} else {
  const SHOTS = [
    ['installer-landing', 'screen=landing&lang=sv'],
    ['installer-choose', 'screen=choose&lang=sv'],
    ['installer-run', 'screen=run&lang=sv'],
    ['installer-done', 'screen=done&lang=sv'],
    ['installer-error', 'screen=error&lang=sv'],
    ['installer-uninstall', 'screen=uninstall&lang=sv'],
    ['installer-removed', 'screen=removed&lang=sv'],
    ['installer-landing-en', 'screen=landing&lang=en&mute'],
    ['installer-choose-sr', 'screen=choose&lang=sr&installed=play'],
  ];
  const { browser } = await launch(['--autoplay-policy=no-user-gesture-required']);
  try {
    // the setup window's inner size (main.rs: 960 x 640) minus nothing: the page is the whole client area
    const page = await browser.newPage({ viewport: { width: 960, height: 640 }, deviceScaleFactor: 1 });
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    for (const [name, query] of SHOTS) {
      await page.goto(`${server.url}/index.html?demo&${query}`);
      await page.waitForFunction(() => window.tncSetup && document.fonts.status === 'loaded');
      // freeze the lamps in their lit phase so a blinking lamp is visible in the picture
      await page.addStyleTag({ content: '*{animation-play-state:paused!important;animation-delay:0s!important}' });
      await page.waitForTimeout(250);
      await page.screenshot({ path: join(ROOT, 'docs', 'shots', `${name}.png`) });
      console.log(`docs/shots/${name}.png`);
    }
    if (errors.length) {
      console.error('page errors:\n' + errors.join('\n'));
      process.exitCode = 1;
    }
  } finally {
    await browser.close();
    await server.close();
  }
}
