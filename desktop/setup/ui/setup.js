// The setup window. Talks to the Rust side through Tauri's invoke; in a plain browser (preview.mjs, the screenshot
// script) it uses a stand-in backend so every screen can be seen without installing anything:
//   index.html?demo                     landing, then a fake install
//   index.html?demo&screen=choose       open on one screen: landing | choose | run | done | error | uninstall | removed
//   &lang=sv|en|sr  &mute  &installed=play  &fail
import { applyMotion, createMachineFeel, prefersReducedMotion } from './machine-feel.js';

const q = new URLSearchParams(location.search);
const T = window.__TAURI__;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const demo = {
  async info() {
    return { mode: q.get('screen') === 'uninstall' ? 'uninstall' : 'install', version: '0.1.0', default_variant: 'full', installed: q.get('installed'), mute: q.has('mute'), payload_ok: true };
  },
  async install(v, emit) {
    const steps = [...(v === 'full' ? ['install:business', 'install:play'] : [`install:${v}`]), 'files', 'register'];
    for (let i = 0; i < steps.length; i++) {
      emit({ step: steps[i], done: i, total: steps.length });
      await sleep(q.has('screen') ? 0 : 900);
      if (q.has('fail') && i === 1) throw 'TNC 5511 Play ended with code 2';
    }
    emit({ step: 'done', done: steps.length, total: steps.length });
  },
  async uninstall(emit) {
    emit({ step: 'remove:business', done: 0, total: 2 });
    await sleep(600);
    emit({ step: 'done', done: 2, total: 2 });
  },
};

const api = T
  ? {
      info: () => T.core.invoke('info'),
      async install(variant, emit) {
        const un = await T.event.listen('progress', (e) => emit(e.payload));
        try {
          await T.core.invoke('install', { variant });
        } finally {
          un();
        }
      },
      async uninstall(emit) {
        const un = await T.event.listen('progress', (e) => emit(e.payload));
        try {
          await T.core.invoke('uninstall');
        } finally {
          un();
        }
      },
      launch: (what) => T.core.invoke('launch', { what }),
      quit: () => T.core.invoke('quit'),
    }
  : { ...demo, launch: async () => {}, quit: async () => window.close() };

const theme = await fetch('theme.json').then((r) => r.json());
const info = await api.info();

// font and art from the theme
try {
  const face = new FontFace(theme.font.family, `url("${theme.font.file}")`);
  document.fonts.add(await face.load());
  document.documentElement.style.setProperty('--st-font-mono', `"${theme.font.family}", ui-monospace, Consolas, monospace`);
} catch {
  /* the system monospace font stands in */
}
$('.art').style.backgroundImage = `url("${theme.art.landing}")`;
document.documentElement.style.setProperty('--st-art-pos', theme.art.position ?? 'center');
document.documentElement.style.setProperty('--st-blink', `${theme.lamps.blinkMs}ms`);
for (const li of $$('.lamp')) li.dataset.colour = theme.lamps[li.dataset.lamp];

// language: ?lang, else the system's, else English
const langs = Object.keys(theme.texts);
const sys = (navigator.language || 'en').slice(0, 2).toLowerCase();
let lang = q.get('lang') ?? (theme.defaultLang !== 'auto' ? theme.defaultLang : null) ?? (sys === 'hr' || sys === 'bs' ? 'sr' : sys);
if (!langs.includes(lang)) lang = 'en';
const t = (k, vars = {}) => (theme.texts[lang][k] ?? theme.texts.en[k] ?? k).replace(/\{(\w+)\}/g, (_, n) => vars[n] ?? '');

// sound: off with /MUTE, ?mute, or the theme's startMuted; motion: lamps steady under prefers-reduced-motion
const feel = createMachineFeel({ sound: theme.sound, muted: info.mute || theme.sound.startMuted });
applyMotion(document.documentElement);
feel.bindButtons(document);

const langBox = $('.langs');
for (const l of langs) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = l.toUpperCase();
  b.lang = l;
  b.title = theme.texts[l].langName;
  b.dataset.feel = 'relay';
  b.addEventListener('click', () => {
    lang = l;
    render();
  });
  langBox.append(b);
}

const variantBox = $('.variants');
let chosen = info.default_variant;
function renderVariants() {
  variantBox.replaceChildren();
  for (const v of theme.variants) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'variant';
    b.setAttribute('role', 'radio');
    b.dataset.v = v;
    b.dataset.feel = 'relay';
    b.setAttribute('aria-checked', String(v === chosen));
    b.tabIndex = v === chosen ? 0 : -1;
    b.innerHTML = '<b><span class="bulb" aria-hidden="true"></span></b><span class="desc"></span>';
    b.querySelector('b').append(t(v));
    b.querySelector('.desc').textContent = t(`${v}Text`);
    b.addEventListener('click', () => {
      chosen = v;
      renderVariants();
      variantBox.querySelector(`[data-v="${v}"]`).focus();
    });
    variantBox.append(b);
  }
}
variantBox.addEventListener('keydown', (e) => {
  const i = theme.variants.indexOf(chosen);
  const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
  if (!d) return;
  e.preventDefault();
  chosen = theme.variants[(i + d + theme.variants.length) % theme.variants.length];
  feel.relay();
  renderVariants();
  variantBox.querySelector(`[data-v="${chosen}"]`).focus();
});

function render() {
  document.documentElement.lang = lang;
  for (const el of $$('[data-t]')) el.textContent = t(el.dataset.t);
  for (const b of $$('.langs button')) b.setAttribute('aria-pressed', String(b.lang === lang));
  $('#mute').setAttribute('aria-pressed', String(feel.muted));
  $('#mute-label').textContent = feel.muted ? t('soundOff') : t('soundOn');
  $('#version').textContent = info.version;
  const note = $('#installed-note');
  note.hidden = !info.installed;
  if (info.installed) note.textContent = t('installedNote', { v: t(info.installed) });
  renderVariants();
  drawNc();
}

// lamps per screen: power always; ready steady on the landing and the choice; run blinks while working; alarm on error
const LAMPS = {
  landing: { power: 'on', ready: 'blink' },
  choose: { power: 'on', ready: 'on' },
  run: { power: 'on', run: 'blink' },
  done: { power: 'on', ready: 'on', run: 'on' },
  error: { power: 'on', alarm: 'blink' },
  uninstall: { power: 'on', alarm: 'on' },
  removed: { power: 'on' },
};
function show(screen) {
  document.body.dataset.screen = screen;
  for (const li of $$('.lamp')) li.dataset.on = LAMPS[screen]?.[li.dataset.lamp] ?? 'off';
  // focus the screen's main action: the chosen card, else the green key, else the first key (uninstall: Close, the safe one)
  const s = $(`.screen[data-screen="${screen}"]`);
  const focus = screen === 'uninstall' ? $('.key', s) : ($('[aria-checked="true"]', s) ?? $('.key--go', s) ?? $('.key:not([hidden])', s));
  focus?.focus({ preventScroll: true });
}

// progress as an NC program on the control's screen
let lines = [];
function drawNc() {
  const nc = $('#nc');
  const pgm = `SETUP${chosen === 'full' ? '' : '-' + chosen.toUpperCase()}`;
  const body = [`0  BEGIN PGM ${pgm} MM`, ...lines.map((s, i) => `${i + 1}  ${t('step.' + s.step)}${s.ok ? '' : ''}`)];
  const last = lines.at(-1);
  if (last?.step === 'done') body.push(`${lines.length + 1}  END PGM ${pgm} MM`);
  nc.replaceChildren(
    ...body.map((l, i) => {
      const d = document.createElement('div');
      d.textContent = l;
      if (i === body.length - 1 && last?.step !== 'done') d.className = 'cur';
      return d;
    }),
  );
}
function progress(p) {
  lines.push(p);
  $('#feed-bar').style.width = `${Math.round((100 * p.done) / Math.max(1, p.total))}%`;
  drawNc();
}

async function runInstall() {
  lines = [];
  show('run');
  drawNc();
  try {
    await api.install(chosen, progress);
    for (const b of $$('[data-launch]')) b.hidden = !(chosen === 'full' || b.dataset.launch === chosen) || (b.dataset.launch === 'file' && chosen !== 'full');
    feel.stopAmbient();
    show('done');
  } catch (e) {
    $('#err').textContent = String(e);
    show('error');
  }
}

$('#go').addEventListener('click', () => show('choose'));
$('#back').addEventListener('click', () => show('landing'));
$('#install').addEventListener('click', runInstall);
$('#retry').addEventListener('click', runInstall);
$('#uninstall').addEventListener('click', async () => {
  lines = [];
  try {
    await api.uninstall(() => {});
    show('removed');
  } catch (e) {
    $('#err').textContent = String(e);
    show('error');
  }
});
for (const b of $$('[data-launch]')) b.addEventListener('click', () => api.launch(b.dataset.launch).catch((e) => alert(String(e))));
for (const b of $$('[data-quit]')) b.addEventListener('click', () => setTimeout(() => api.quit(), 450));
$('#mute').addEventListener('click', () => {
  feel.setMuted(!feel.muted);
  render();
});

render();
const start = q.get('screen') ?? (info.mode === 'uninstall' ? 'uninstall' : 'landing');
if (start === 'run' || start === 'done' || start === 'error') {
  // a screenshot of a later screen: fill it as if the install had run that far
  chosen = q.get('variant') ?? chosen;
  if (start === 'run') {
    lines = [{ step: 'install:business', done: 0, total: 4 }, { step: 'install:play', done: 1, total: 4 }];
    $('#feed-bar').style.width = '25%';
    drawNc();
  }
  if (start === 'error') $('#err').textContent = 'TNC 5511 Play ended with code 2';
  if (start === 'done') for (const b of $$('[data-launch]')) b.hidden = !(chosen === 'full' || b.dataset.launch === chosen) || (b.dataset.launch === 'file' && chosen !== 'full');
}
show(start);
// the workshop noise runs while setup is open (landing, choice, install) unless muted
if (info.mode !== 'uninstall') feel.startAmbient();
window.tncSetup = { feel, show, reducedMotion: prefersReducedMotion() };
