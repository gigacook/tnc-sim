/* Does the suite see what it says it sees? A page with one planted fault per rule: a rule that stays silent here is NOT WORKING,
   and an "ok" of its column means nothing. A clean page next to it must stay clean. */
import * as C from './checks.mjs';
import { open } from './env.mjs';

const CSS = 'body{background:#fff;color:#111;font:16px/1.5 sans-serif}button{min-width:44px;min-height:44px;margin:6px;background:#fff;border:1px solid #444;color:#111}:focus-visible{outline:3px solid #05a;outline-offset:2px}input{border:1px solid #444;min-height:44px}';
const doc = (body, css = '') => `<!doctype html><html lang="en"><head><title>Self test</title><style>${CSS}${css}</style></head><body>${body}</body></html>`;
const CLEAN = doc('<main><h1>Clean</h1><h2>Part</h2><button>One</button><button>Two</button><label>Name <input autocomplete="name"></label><p style="width:15em">It also runs without an account: <a href="#">open it</a>.</p></main>');

/** [check, the look, the body with the fault, its style, the rules that must be reported] */
const PLANTED = [
  ['axe', {}, '<main><h1>T</h1><img src="data:,"><button></button></main>', '', ['image-alt', 'button-name']],
  ['names', {}, '<main><h1>T</h1><div id="m">click</div><button class="on">B</button><button>+</button><div role="tablist" aria-label="t"><button role="tab" aria-selected="true">a</button><button role="tab" aria-selected="false">b</button></div><div role="radiogroup" aria-label="r"><button role="radio" aria-checked="true">a</button><button role="radio" aria-checked="false">b</button></div></main>', '#m{cursor:pointer}', ['mouse-only', 'state-not-exposed', 'symbol-name', 'tab-controls', 'tab-roving', 'tab-panel', 'radio-roving']],
  ['tree', {}, '<main><h1>T</h1><button></button><p>undefined</p></main>', '', ['no-name', 'broken-name']],
  ['structure', {}, '<h2>a</h2><h4>b</h4>', '', ['one-h1', 'no-main', 'heading-skip']],
  ['contrast', {}, '<main><h1>T</h1><p aria-disabled="true" style="color:#ddd">faint</p><div id="gl"></div><div class="alarm"><b style="color:#999">pale</b></div><input id="e" placeholder="pale"><button><svg width="20" height="20" style="stroke:#ddd"><path d="M0 0h9"/></svg></button></main>', '#e{border-color:#ddd}#e::placeholder{color:#bbb}', ['faint-disabled', 'text-contrast', 'field-edge', 'placeholder-contrast', 'icon-contrast']],
  ['states', {}, '<main><h1>T</h1><div role="group"><button aria-pressed="true" style="color:#223">a</button><button aria-pressed="false">b</button></div></main>', '', ['state-by-colour']],
  ['targets', {}, '<main><h1>T</h1><button class="s">a</button><button class="s">b</button></main>', '.s{min-width:0;min-height:0;width:14px;height:14px;margin:0;padding:0}', ['target-24']],
  ['targets', { view: 'phone' }, '<main><h1>T</h1><button style="min-height:0;height:30px">a</button></main>', '', ['target-44']],
  ['spacing', {}, '<main><h1>T</h1><button id="s" style="overflow:hidden;white-space:nowrap">Save program</button></main><script>{const s=document.getElementById("s");s.style.width=s.offsetWidth+4+"px"}</script>', '', ['text-spacing']],
  ['reflow', { view: 'zoom400' }, '<header>x</header><main><h1>T</h1><div style="width:900px"><button>far</button></div></main>', 'header{position:fixed;top:0;left:0;right:0;height:200px;background:#eee}', ['page-too-wide', 'bars-fill-screen']],
  ['reflow', { view: 'zoom400' }, '<main><h1>T</h1></main><div id="dock" style="position:fixed;left:0;right:0;bottom:0;height:70px;background:#eee"><button>key</button></div><div class="vlab" style="position:fixed;left:20px;bottom:20px;z-index:9;pointer-events:none;background:#fff">X +1</div>', '', ['labels-over-keys']],
  ['keyboard', {}, '<main><h1>T</h1><button>a</button><button id="n">b</button><button id="w">c</button><button id="o" style="position:absolute;left:-900px">d</button><button id="u">e</button><button id="t">f</button><button>g</button></main><div id="c"></div><script>document.getElementById("t").addEventListener("keydown",e=>{if(e.key==="Tab")e.preventDefault()});const c=document.getElementById("c"),r=document.getElementById("u").getBoundingClientRect();c.style.cssText=`position:fixed;background:#eee;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px`</script>', '#n:focus{outline:none}#w:focus{outline:1px dotted #ddd}', ['focus-invisible', 'focus-weak', 'focus-off-screen', 'focus-covered', 'keyboard-trap']],
  ['dialog', {}, '<main><h1>T</h1><button>out</button><div role="dialog"><button>in</button></div></main>', '', ['dialog-name', 'dialog-modal', 'focus-not-moved', 'focus-escapes', 'esc-does-not-close']],
  ['forced', { forced: true }, '<main><h1>T</h1><input style="border:0"></main>', '', ['forced-field']],
];

/** the rules that did not answer, and what was wrongly reported on the clean page: [] = the suite works in this browser */
export async function selfTest(browser, name, lab) {
  const out = [], S = { id: 'self', app: 'sim', page: true, fresh: true };
  const gather = async (check, look, html) => {
    const got = new Set(), R = { rows: async (_p, _s, _v, _c, rows) => { for (const r of rows) got.add(r.rule); }, save() {}, count() {} }, V = { browser: name, view: 'desktop', lang: 'en', ...look }, page = await open(browser, V);
    try {
      await page.setContent(html); await page.addScriptTag({ path: new URL('./inpage.js', import.meta.url).pathname.replace(/^\/(\w:)/, '$1') });
      if (check === 'keyboard') await C.keyboard(page, S, V, R, lab, new Set()); else if (check === 'contrast') await C.contrast(page, S, V, R, lab); else if (check === 'dialog') await C.modal(page, S, V, R); else await C[check](page, S, V, R);
    } finally { await page.context().close(); }
    return got;
  };
  for (const [check, look, body, css, rules] of PLANTED) {
    if (look.forced && name !== 'chromium') continue;
    const got = await gather(check, look, doc(body, css)); for (const r of rules) if (!got.has(r) && !(name === 'webkit' && r === 'placeholder-contrast'))   // WebKit does not tell a script the colour of a placeholder
      out.push(`${check}: the planted fault "${r}" was not found (${[...got].join(', ') || 'nothing'})`);
  }
  for (const check of ['axe', 'names', 'tree', 'structure', 'contrast', 'states', 'targets', 'spacing', 'keyboard']) { const got = await gather(check, {}, CLEAN); if (got.size) out.push(`${check}: false alarm on the clean page (${[...got].join(', ')})`); }
  return out;
}
