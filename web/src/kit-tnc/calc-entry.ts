// calc-entry.ts - the live part of the calculator pages (docs/kit/calc.js). The page is real HTML with the worked example already in
// it; this only recomputes when a number changes, with the same functions (calc.ts) the builder used. No network, no storage.
import { CALCS, fmt, parseNum } from './calc.ts';
import type { CalcId } from './calc.ts';

const lang = document.documentElement.lang === 'sv' ? 'sv' : 'en';

function wire(form: HTMLFormElement): void {
  const calc = CALCS[form.dataset.calc as CalcId];
  if (!calc) return;
  const sel = form.querySelector<HTMLSelectElement>('select[name="material"]');
  const q = new URLSearchParams(location.search).get('m');
  if (sel && q && [...sel.options].some((o) => o.value === q)) sel.value = q;
  const out = (name: string) => form.querySelector<HTMLOutputElement>(`output[name="${name}"]`);
  const update = () => {
    const v: Record<string, number> = {};
    for (const f of calc.fields) v[f.name] = parseNum((form.elements.namedItem(f.name) as HTMLInputElement | HTMLSelectElement).value);
    if (sel) {
      const o = sel.selectedOptions[0]!;
      const n = (s: string | undefined) => (s === undefined || s === '' ? NaN : Number(s));
      Object.assign(v, { kc11: n(o.dataset.kc11), mc: n(o.dataset.mc), lo: n(o.dataset.lo), hi: n(o.dataset.hi) });
    }
    const r = calc.run(v);
    for (const o of calc.outs) for (const suffix of ['', 'Lo', 'Hi']) {
      const el = out(o.name + suffix);
      if (el) el.textContent = r && Number.isFinite(r[o.name + suffix]!) ? fmt(r[o.name + suffix]!, o.digits, lang) : '–';
    }
    form.querySelector<HTMLElement>('[data-band]')?.toggleAttribute('hidden', !(r && Number.isFinite(r.powerLo!)));
    form.querySelector<HTMLElement>('[data-unknown]')?.toggleAttribute('hidden', !!r);
  };
  form.addEventListener('input', update);
  form.addEventListener('change', update);
  form.addEventListener('submit', (e) => e.preventDefault());
  update();
}

document.querySelectorAll<HTMLFormElement>('form[data-calc]').forEach(wire);
