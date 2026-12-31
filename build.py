#!/usr/bin/env python3
"""Bundle shell + libraries + modules into one standalone HTML. All files are UTF-8 (explicit: Windows defaults to cp1252).

  python3 build.py          -> index.html        (public, pushed; never contains a key)
                            -> docs/sim/index.html (the same file, for GitHub Pages)
  No build holds a key: the OpenRouter key lives on the server only (docs/AI_API.md).
  python3 build.py --wasm   first rebuilds the engine (server/crates/tnc-core -> sim/engine/tnc_core.wasm; needs
                            cargo and `rustup target add wasm32-unknown-unknown`). Without it the committed module is used.

A new module is one line in MODULES. Missing optional files are skipped, never fatal.
The showcase programs (examples/showcase/manifest.json + its .H files) are embedded as window.TNC_SHOWCASE when the
folder is there; without it the build is the same page without them.
"""
import base64
import gzip
import hashlib
import json
import os
import pathlib
import re
import shutil
import subprocess
import sys
import urllib.request

d = pathlib.Path(__file__).parent
cache = d / '.libcache'
cache.mkdir(exist_ok=True)
src = d / 'sim'          # simulator sources (the single-file build's modules + shell)
NODE_MODULES = d / 'node_modules'
T_VER = '0.186.1'   # three.js; bundled with its addons and three.quarks by esbuild (vendor/three-entry.mjs)

def esbuild(entry, *options, text=None):
    """entry and what it imports, bundled by the repo's esbuild (npm ci) as one classic script.
    With text, that text is the entry (read from stdin, imports resolved from the repo root) and entry is not read."""
    exe = NODE_MODULES / '.bin' / ('esbuild.cmd' if os.name == 'nt' else 'esbuild')
    if not exe.exists():
        sys.exit('build: esbuild missing — run: npm ci   (in the repo root)')
    r = subprocess.run([str(exe), *([] if text is not None else [str(entry)]), '--bundle', '--format=iife', '--minify', '--legal-comments=none', '--log-level=warning', *options],
                       check=True, cwd=d, stdout=subprocess.PIPE, input=None if text is None else text.encode('utf-8'),
                       env=dict(os.environ, NODE_PATH=str(NODE_MODULES)))
    return r.stdout

def three_names():
    """(every THREE.<Name>, every QUARKS.<Name>) the page's own code writes (sim/vendor/three-entry.mjs says why), sorted.
    Stops the build on the two ways to reach three.js that this list cannot see."""
    names = {'ColorManagement'}   # the entry itself
    quarks = set()
    files = [src / n for n, _ in MODULES] + [src / 'sim-shell.html']
    for f in files:
        if not f.exists():
            continue
        text = f.read_text(encoding='utf-8')
        names.update(re.findall(r'\bTHREE\.([A-Za-z_$][\w$]*)', text))
        quarks.update(re.findall(r'\bQUARKS\.([A-Za-z_$][\w$]*)' if f.name != 'fx.js' else r'\bQ(?:UARKS)?\.([A-Za-z_$][\w$]*)', text))
        # comments out (line numbers kept): a sentence about three.js is not code
        code = re.sub(r'/\*.*?\*/', lambda m: re.sub(r'[^\n]', ' ', m.group(0)), text, flags=re.S)
        code = re.sub(r'(^|[\s;,(){}])//[^\n]*', r'\1', code)
        for no, line in enumerate(code.splitlines(), 1):
            # THREE[...]; and x = THREE, x: THREE, x = ui.THREE (not THREE = ..., not { THREE, ... })
            if re.search(r'\bTHREE\s*\[', line) or re.search(r'\b(?!THREE\b)[A-Za-z_$][\w$]*\s*[:=]\s*(?:[\w$]+\.)*THREE\b(?!\s*[.\w$(])', line):
                sys.exit(f'build: {f.relative_to(d)}:{no}: three.js is reached as THREE[...] or under another name.\n'
                         f'  Only the parts written as THREE.<Name> go into the page (sim/vendor/three-entry.mjs): write it that way.\n  {line.strip()[:160]}')
    # the browser tests and the measuring tools reach into the page's three.js too (a render target to read pixels back)
    for folder in ('tests', 'scripts'):
        for f in sorted((d / folder).rglob('*')):
            if f.suffix in ('.js', '.mjs', '.cjs', '.ts') and f.is_file():
                names.update(re.findall(r'\bTHREE\.([A-Za-z_$][\w$]*)', f.read_text(encoding='utf-8', errors='replace')))
    return sorted(names), sorted(quarks)

def vendor():
    """three + addons + three.quarks as one classic script (window.THREE, window.QUARKS).

    The cached bundle is keyed by everything it is made from (the entry file and the installed esbuild, three and
    three.quarks versions), so a change to any of them rebuilds it. Keyed by the three version alone, a cache made
    from an older three-entry.mjs was reused for weeks and the page differed from a clean build (CI red)."""
    entry = (src / 'vendor' / 'three-entry.mjs').read_text(encoding='utf-8').replace('\r\n', '\n')
    used, used_q = three_names()
    h = hashlib.sha256((entry + '\n' + ','.join(used) + '\n' + ','.join(used_q)).encode('utf-8'))
    for pkg in ('esbuild', 'three', 'three.quarks'):
        pj = NODE_MODULES / pkg / 'package.json'
        h.update(f'\n{pkg}@{json.loads(pj.read_text(encoding="utf-8"))["version"] if pj.exists() else "?"}'.encode())
    out = cache / f'three-vendor-{T_VER}-{h.hexdigest()[:12]}.js'
    if not out.exists():
        # a name the code writes that three.js does not export (an addon, a word in a comment) is undefined either way
        r = subprocess.run(['node', '--input-type=module', '-e',
                            "import * as T from 'three'; import * as Q from 'three.quarks'; process.stdout.write(Object.keys(T).join(',') + '|' + Object.keys(Q).join(','))"],
                           check=True, cwd=d, stdout=subprocess.PIPE, env=dict(os.environ, NODE_PATH=str(NODE_MODULES)))
        of_three, of_quarks = (set(x.split(',')) for x in r.stdout.decode('utf-8').split('|'))
        names, names_q = [n for n in used if n in of_three], [n for n in used_q if n in of_quarks]
        out.write_bytes(esbuild(None, text=entry.replace('__NAMES__', ', '.join(names)).replace('__QUARKS__', ', '.join(names_q))))
    return out.read_text(encoding='utf-8')

def playwalk():
    """Play's tool walk (web/src/play/game: machine.ts, actions.ts, strings.ts) as one classic script (window.TNC_PLAYWALK)
    for the tool change by hand (sim/hand.js). Built on every run: the source is this repo's own."""
    return esbuild(d / 'web' / 'src' / 'play' / 'game' / 'hand-entry.ts', '--target=es2020').decode('utf-8').replace('\r\n', '\n').strip()

# (cache file, url, label) — fetched once into .libcache/
LIBS = [
    ('jszip.js',          'https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js', 'JSZip 3.10.1 — MIT, Stuart Knightley'),
    ('idb-keyval.js',     'https://cdn.jsdelivr.net/npm/idb-keyval@6.2.2/dist/umd.js',   'idb-keyval 6.2.2 — Apache-2.0, Jake Archibald'),
]

WASM = src / 'engine' / 'tnc_core.wasm'

def build_wasm():
    """server/crates/tnc-core -> sim/engine/tnc_core.wasm (profile wasm: size-optimised, abort on panic)."""
    subprocess.run(['cargo', 'build', '-p', 'tnc-core', '--target', 'wasm32-unknown-unknown', '--profile', 'wasm'], check=True, cwd=d / 'server')
    target = pathlib.Path(os.environ.get('CARGO_TARGET_DIR') or d / 'server' / 'target')
    WASM.parent.mkdir(exist_ok=True)
    shutil.copyfile(target / 'wasm32-unknown-unknown' / 'wasm' / 'tnc_core.wasm', WASM)

# The engine (Rust -> WebAssembly) loads first; every module after it waits until the module is instantiated.
ENGINE = ('engine.js', 'TNC engine: interpreter, checks, material model (Rust, server/crates/tnc-core, as WebAssembly)')
# (file, label) — project modules, in load order. ui.js must stay last.
MODULES = [
    ('settings.js',  'Presentation settings (tnc.settings.v1) and the edition flag'),
    ('parts.js',     'The shared controls: tiles, switch, the "?" help, the key-hint rule, flowing log text (docs/UI-STANDARD.md)'),
    ('tier.js',      'The plan tier: free (the old machine: real time) or paid; set by the host from the account kit (P3 part 2)'),
    ('unlock.js',    'A personal code on this browser: the paid simulator everywhere (tier.js source "code"; a courtesy lock, not security)'),
    ('machines.js',  'Machine parameters (shared with the server engine)'),
    ('send.js',      'Send in a program or a machine: fills in the GitHub forms (nothing leaves the page before the button)'),
    ('programs.js',  'Programs on the control'),
    ('lessons.js',   'Lessons, BREAK IT, manual'),
    ('tools3d.js',   'Tool geometry'),
    ('holderview.js', 'Hide the tool holder, running or stopped: shown, hidden or a thin outline (P3 part 3); the crash check is not affected'),
    ('head3d.js',    'The A/B swivel head of the TNC 430: B carries A, posed from the tool, cut away over the part'),
    ('callouts.js',  'Callouts'),
    ('flow.js',      'Flow view'),
    ('fx.js',        'Effects'),
    ('materials.js', 'Materials'),
    ('zones.js',     'Cutting-force zones: speed x feed map, load bars, stall and snapped tool (tnc-core force.rs)'),
    ('chips.js',     'Chips and sparks from the force model: 7 shapes, trails, heat colours (P3 part 5)'),
    ('coolant-rules.js', 'Coolant right and wrong: Sandvik\'s rule, a source on every row (P3 part 6c)'),
    ('coolant.js',   'Coolant: 5 kinds, wet film, pools, sheet, steam, foam; feeds the zones (P3 part 6)'),
    ('env-room.js',  'The room the metal reflects, ready made (scripts/env-room.mjs)'),
    ('look.js',      'Look: environment, antialiasing'),
    ('profile.js',   'User profile storage'),
    ('part.js',      'Part spec: target geometry, lettering, measured comparison (AI loop)'),
    ('ai.js',        'AI program generation (OpenRouter)'),
    ('aigen.js',     'AI view of the New program dialog (server generation API)'),
    ('restored.js',  'Old functions brought back after the redesign (docs/FEATURE_MAP.md): the AI result\'s copy in TNC-SIMULATOR/AI-GEN'),
    ('bridge.js',    'Bridge to the TNC server (when there is one) and to the web app around the page (same-origin iframe)'),
    ('viz.js',       'View aids: axis vectors, click to pick'),
    ('dialogs.js',   'Programming dialogs: path functions, CYCL DEF, TOOL CALL'),
    ('jobs/jobs.js',    'Jobs: the judge (run, measure against the drawing, name the fault, the bill)'),
    ('jobs/job1.js',    'Job 1: nameplate, aluminium (free)'),
    ('jobs/job2.js',    'Job 2: stepped nest, mild steel (free)'),
    ('jobs/job3.js',    'Job 3: spiral pocket'),
    ('jobs/job4.js',    'Job 4: bolt circle'),
    ('jobs/job5.js',    'Job 5: polar star'),
    ('jobs/job6.js',    'Job 6: rounded plate'),
    ('jobs/job7.js',    'Job 7: helix bore'),
    ('jobs/job8.js',    'Job 8: contour island'),
    ('jobs/job9.js',    'Job 9: gear outline'),
    ('jobs/job10.js',   'Job 10: coolant sweep'),
    ('jobs/job11.js',   'Job 11: Q pattern'),
    ('jobs/job12.js',   'Job 12: subprogram grid'),
    ('jobs/job13.js',   'Job 13: radius compensation'),
    ('jobs/job14.js',   'Job 14: multi tool'),
    ('jobs/job15.js',   'Job 15: 430 swivel'),
    ('jobs/job16.js',   'Job 16: 5511 showcase'),
    ('jobs/job17.js',   'Job 17'),
    ('jobs/job18.js',   'Job 18'),
    ('jobs/job19.js',   'Job 19'),
    ('jobs/job20.js',   'Job 20: the exam job, turbine blade root'),
    ('jobs/jobs-ui.js', 'Jobs: the Jobs tab, the job sheet and the job bar'),
    ('hand.js',      'The tool change by hand (a setting), on Play\'s own walk (TNC_PLAYWALK)'),
    ('i18n.js',      'i18n: language strings (en/sv)'),
    ('autosave.js',  'Autosave drafts for text boxes (data-autosave)'),
    ('ui.js',        'Simulator UI'),
]

# text files exposed as window globals for the DEV modal
TEXTS = [('docs/FEATURES.txt', 'TNC_DEVLOG'), ('docs/HISTORY.txt', 'TNC_HISTORY')]

def lib(name, url):
    f = cache / name
    if not f.exists():
        f.write_bytes(urllib.request.urlopen(url).read())
    return f.read_text(encoding='utf-8')

def tag(label, src):
    if '</script' in src.lower():
        sys.exit(f'build: "{label}" contains </script — would break the page')
    return f'<script>/* ===== {label} ===== */\n{src}\n</script>\n'

def env_key():
    # private/.env (gitignored folder) first, then a root .env
    for f in (d / 'private' / '.env', d / '.env'):
        if not f.exists():
            continue
        for line in f.read_text(encoding='utf-8').splitlines():
            m = re.match(r'\s*OPENROUTER_API_KEY\s*=\s*["\']?([^"\'\s#]+)', line)
            if m:
                return m.group(1)
    return None

shell = (src / 'sim-shell.html').read_text(encoding='utf-8')
split = '<div class="app">'
head, body = shell.split(split, 1)
body = split + body

scripts = tag('three.js r186 + addons (MIT, three.js authors) + three.quarks (MIT, Alchemist0823)', vendor())
scripts += ''.join(tag(label, lib(n, u)) for n, u, label in LIBS)
scripts += tag("Play's tool walk (web/src/play/game) for the tool change by hand", playwalk())
for name, var in TEXTS:
    f = d / name
    if f.exists():
        scripts += tag('text: ' + name, f'window.{var} = {json.dumps(f.read_text(encoding="utf-8"))};')
def showcase():
    """examples/showcase -> {manifest: [...], sources: {FILE.H: text}} or None. Never fatal: a missing or broken folder is skipped."""
    sc = d / 'examples' / 'showcase'
    try:
        man = json.loads((sc / 'manifest.json').read_text(encoding='utf-8'))
        entries = man.get('programs', []) if isinstance(man, dict) else man
        keep, sources = [], {}
        for e in entries:
            f = sc / str(e.get('file', ''))
            if not (e.get('file') and f.is_file()):
                continue
            sources[e['file']] = f.read_text(encoding='utf-8')
            keep.append({k: e[k] for k in ('id', 'file', 'title', 'description', 'machines') if k in e})
        return {'manifest': keep, 'sources': sources} if sources else None
    except Exception:
        return None

sc = showcase()
if sc:
    scripts += tag('showcase programs (examples/showcase)', 'window.TNC_SHOWCASE = ' + json.dumps(sc, sort_keys=True) + ';')
included = [ENGINE[0]]
if '--wasm' in sys.argv or not WASM.exists():
    build_wasm()
scripts += tag(ENGINE[1], (src / ENGINE[0]).read_text(encoding='utf-8'))
# gzip + base64; DecompressionStream (all current browsers) restores it, then the deferred modules run in order
wasm = WASM.read_bytes()
b64 = base64.b64encode(gzip.compress(wasm, 9, mtime=0)).decode('ascii')
# zlib and zlib-ng (Windows Python 3.14) compress differently: keep the committed bytes while they hold the same module
old = re.search(r'window\.TNC_WASM_GZ = "([^"]*)"', (d / 'index.html').read_text(encoding='utf-8')) if (d / 'index.html').exists() else None
if old and gzip.decompress(base64.b64decode(old.group(1))) == wasm:
    b64 = old.group(1)
scripts += tag('TNC engine module (WebAssembly, gzip, base64)', f'window.TNC_WASM_GZ = "{b64}";')
deferred = ''
for name, label in MODULES:
    f = src / name
    if f.exists():
        mod = tag(label, f.read_text(encoding='utf-8'))
        deferred += mod.replace('<script>', '<script type="text/x-tnc-deferred">', 1)
        included.append(name)
scripts += deferred
scripts += tag('start: instantiate the engine, then run the modules above in order', """(function () {
  var b = atob(window.TNC_WASM_GZ), u = new Uint8Array(b.length);
  for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
  delete window.TNC_WASM_GZ;
  new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
.then(function (buf) { return TNC_ENGINE.load(buf); })
.then(function () {
  [].forEach.call(document.querySelectorAll('script[type="text/x-tnc-deferred"]'), function (s) {
    var n = document.createElement('script'); n.textContent = s.textContent; s.replaceWith(n);
  });
}, function (e) {
  var p = document.createElement('pre'); p.style.cssText = 'color:#ff5347;padding:16px;white-space:pre-wrap';
  p.textContent = 'The simulator engine (WebAssembly) did not load: ' + (e && e.message || e) + '. A current Chrome, Edge, Firefox or Safari is needed.';
  document.body.prepend(p);
});
})();""")

def page():
    return f"""<!DOCTYPE html>
<html lang="sv">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="description" content="TNC 426 Simulator — HEIDENHAIN Klartext CNC simulator with live material removal.">
{head}<style>html{{color-scheme:dark}} img{{max-width:100%}} [hidden]{{display:none!important}}</style>
</head>
<body>
{body}
{scripts}</body>
</html>
"""

doc = page()
key = env_key()
if key and key in doc:   # a guard only: the key is read to prove it is NOT in the page, never to put it there
    sys.exit('build: the OpenRouter key leaked into the public build — aborting')
(d / 'index.html').write_text(doc, encoding='utf-8', newline='\n')
(d / 'docs' / 'sim').mkdir(parents=True, exist_ok=True)
# GitHub Pages serves main -> /docs: /sim/ is the simulator; docs/index.html is the entry choice (scripts/build-site.mjs)
(d / 'docs' / 'sim' / 'index.html').write_text(doc, encoding='utf-8', newline='\n')
print(f'built index.html  {len(doc):,} bytes  modules: {" ".join(included)}' + (f'  showcase: {len(sc["sources"])} programs' if sc else ''))

