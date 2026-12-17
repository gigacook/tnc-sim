// verify-sv.ts - the verify page in Swedish: the same checks as the kit's <gc-cert-verify> (readInput, verify), with the form
// and the verdict in Swedish. The kit's element writes English only and is a synced copy, so this is tnc's own element for
// the Swedish page. The reasons the kit's checks give are English; the common ones are translated (reasonSv), the rest are shown
// as they are, marked "på engelska".

import { readInput, verify } from '../kit/cert/cert.ts';
import type { Verdict, VerifyInput } from '../kit/cert/cert.ts';
import { addCertCss, esc } from '../kit/cert/scheme-page.ts';
import { VERIFY_CSS } from '../kit/cert/verify-page.ts';
import { reasonSv, VERIFY_SV as V } from './sv.ts';

const STATE = { valid: ['ok', V.valid], local: ['warn', V.unsigned], refused: ['bad', V.refused] } as const;
const levelSv = (t: string) => (t === 'Completed, unsupervised' ? V.completed : t.replace(/^Supervised by /, 'Övervakat av '));

export function verdictHtmlSv(v: Verdict, date: (iso: string) => string): string {
  const [pill, word] = STATE[v.state];
  const head = v.state === 'refused' ? V.refused : v.view ? levelSv(v.view.levelText) : V.completed;
  const w = v.view;
  const rows = w ? `<dl class="gc-kv gc-cert__kv">
      <div><dt>${V.name}</dt><dd>${esc(w.name)}</dd></div>
      <div><dt>${V.level}</dt><dd>${esc(levelSv(w.levelText))}</dd></div>
      <div><dt>${V.date}</dt><dd><time datetime="${esc(w.issued)}">${esc(date(w.issued))}</time></dd></div>
      <div><dt>${V.scheme}</dt><dd>${esc(w.scheme)} <span class="gc-meta">${V.version} ${esc(w.schemeVersion)}</span></dd></div>
      <div><dt>${V.score}</dt><dd><span class="gc-cert__num">${esc(String(w.score))}</span> <span class="gc-meta">${esc(w.result)}</span></dd></div>
      <div><dt>${V.until}</dt><dd><time datetime="${esc(w.validUntil)}">${esc(date(w.validUntil))}</time></dd></div>
      <div><dt>${V.issuer}</dt><dd>${esc(w.issuer)}</dd></div>
      <div><dt>${V.id}</dt><dd class="gc-meta gc-cert__id">${esc(w.id)}</dd></div>
    </dl>
    <table class="gc-table gc-cert__attempts"><caption class="gc-help">${V.attempts}</caption>
      <thead><tr><th scope="col">#</th><th scope="col">${V.part}</th><th scope="col" class="num">${V.seed}</th><th scope="col" class="num">${V.score}</th><th scope="col">${V.goal}</th></tr></thead>
      <tbody>${w.attempts.map((a, n) => `<tr><td>${n + 1}</td><td>${a.part}</td><td class="num">${a.seed}</td><td class="num">${a.score}</td><td>${a.goal ? V.reached : V.missed}</td></tr>`).join('')}</tbody>
    </table>` : '';
  return `<section class="gc-cert gc-cert-verdict" data-state="${v.state}" aria-labelledby="gc-cert-verdict-h">
    <p class="gc-cert__verdict"><span class="gc-state" data-state="${pill}">${word}</span> <span class="gc-cert__headline" id="gc-cert-verdict-h">${esc(head)}</span></p>
    <p class="${v.state === 'refused' ? 'gc-cert__reason gc-error' : 'gc-cert__reason'}">${esc(v.state === 'refused' ? reasonSv(v.reason) : v.reason)}</p>
    ${rows}
  </section>`;
}

export function formHtmlSv(): string {
  return `<form class="gc-cert gc-cert-form" novalidate>
  <div class="gc-field"><label class="gc-label" for="gc-cert-code">${V.code}</label>
    <textarea class="gc-textarea" id="gc-cert-code" name="code" rows="3" spellcheck="false" autocomplete="off" aria-describedby="gc-cert-help"></textarea>
    <span class="gc-help" id="gc-cert-help">${V.codeHelp}</span></div>
  <div class="gc-field"><label class="gc-label" for="gc-cert-file">${V.file}</label>
    <input id="gc-cert-file" name="file" type="file" accept=".json,application/json"></div>
  <p class="gc-cert__out"><button type="submit" class="gc-btn gc-btn--primary">${V.submit}</button></p>
</form>
<div class="gc-cert__result" role="status" aria-live="polite"></div>`;
}

export function defineVerifySv(o: VerifyInput & { date?: (iso: string) => string }): void {
  if (!globalThis.customElements || customElements.get('gc-cert-verify')) return;
  addCertCss();
  const css = document.createElement('style');
  css.textContent = VERIFY_CSS;
  document.head.append(css);
  class GcCertVerifySv extends HTMLElement {
    connectedCallback(): void {
      if (this.querySelector('form')) return;
      this.innerHTML = formHtmlSv();
      const form = this.querySelector('form');
      const code = form?.querySelector('textarea');
      const file = form?.querySelector<HTMLInputElement>('input[type=file]');
      const btn = form?.querySelector('button');
      const out = this.querySelector<HTMLElement>('.gc-cert__result');
      if (!form || !code || !file || !btn || !out) return;
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        btn.disabled = true;
        try {
          const f = file.files?.[0];
          const input = readInput(f ? await f.text() : code.value);
          const v: Verdict = input.ok ? await verify(input.value, o) : { state: 'refused', reason: input.error.message, view: null };
          out.innerHTML = verdictHtmlSv(v, o.date ?? ((iso) => iso.slice(0, 10)));
        } finally { btn.disabled = false; }
      });
      file.addEventListener('change', () => { if (file.files?.length) form.requestSubmit(); });
    }
  }
  customElements.define('gc-cert-verify', GcCertVerifySv);
}
