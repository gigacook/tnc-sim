// The frame of the HTML pages scripts/perf writes: one self-contained file, light and dark, the house tokens inlined
// from web/src/tokens.css (no colour is defined here).
import { readFileSync } from 'node:fs';

export const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const TOKENS = readFileSync(new URL('../../web/src/tokens.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s*\n\s*/g, '\n');
const CSS = `*{box-sizing:border-box}body{margin:0;background:var(--gc-canvas);color:var(--gc-ink);font:15px/22px var(--gc-font-sans)}
main{max-width:1200px;margin:0 auto;padding:32px 24px 96px}h1{font:600 28px/34px var(--gc-font-serif);margin:0 0 8px}h2{font:600 21px/28px var(--gc-font-serif);margin:48px 0 8px;padding-top:12px;border-top:1px solid var(--gc-line)}
a{color:var(--gc-accent)}:focus-visible{outline:2px solid var(--gc-focus);outline-offset:2px}.facts{font:13px/20px var(--gc-font-mono);color:var(--gc-muted);margin:0 0 8px;overflow-wrap:anywhere}
table{border-collapse:collapse;width:100%;margin:0 0 32px}caption{text-align:left;font-weight:600;padding:8px 0}th,td{text-align:left;padding:5px 12px 5px 0;border-bottom:1px solid var(--gc-line-subtle);vertical-align:top}
th{font-size:13px;color:var(--gc-muted);font-weight:500;border-bottom-color:var(--gc-line-strong)}.r{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}.m{font:13px/20px var(--gc-font-mono);overflow-wrap:anywhere}
.legend{list-style:none;display:flex;flex-wrap:wrap;gap:4px 20px;padding:0;margin:0 0 8px;font-size:13px}[hidden]{display:none!important}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}`;

export const page = (title, body, css = '', js = '') => `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>
<style>${TOKENS}${CSS}${css}</style></head>
<body><main><h1>${esc(title)}</h1>${body}</main>${js ? `<script>${js}</script>` : ''}</body></html>
`;
