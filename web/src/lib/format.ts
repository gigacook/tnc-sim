import { pageWords } from './page-strings';

/** How long ago, in the person's language. */
export function ago(iso: string | null | undefined): string {
  if (!iso) return '—';
  const { p, lang } = pageWords();
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return p.justNow;
  const say = new Intl.RelativeTimeFormat(lang, { style: 'short' });
  if (s < 3600) return say.format(-Math.floor(s / 60), 'minute');
  if (s < 86400) return say.format(-Math.floor(s / 3600), 'hour');
  if (s < 86400 * 7) return say.format(-Math.floor(s / 86400), 'day');
  return new Date(iso).toLocaleDateString(lang);
}

export function when(iso: string | null | undefined): string {
  return iso ? new Date(iso).toLocaleString(pageWords().lang, { dateStyle: 'medium', timeStyle: 'short' }) : '—';
}

/** Cycle time as the control shows it: h:mm:ss or m:ss. */
export function duration(sec: number | null | undefined): string {
  if (sec == null || !isFinite(sec)) return '—';
  const t = Math.round(sec);
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

export function bytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1 << 20) return `${(n / 1024).toFixed(1)} kB`;
  return `${(n / (1 << 20)).toFixed(1)} MB`;
}

export const mm = (n: number) => `${Math.round(n * 10) / 10} mm`;
