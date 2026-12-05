/** Formatting helpers. All times from the API are seconds from scenario start. */
export function fmtHMS(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds)) return '—';
  const neg = seconds < 0;
  let s = Math.round(Math.abs(seconds));
  const h = Math.floor(s / 3600);
  s -= h * 3600;
  const m = Math.floor(s / 60);
  s -= m * 60;
  const p = (n: number) => String(n).padStart(2, '0');
  return `${neg ? '-' : ''}${p(h)}:${p(m)}:${p(s)}`;
}

/** Delay in seconds → "3 min 20 s" / "45 s". */
export function fmtDelay(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds)) return '—';
  const neg = seconds < 0;
  const s = Math.round(Math.abs(seconds));
  const sign = neg ? '−' : '';
  if (s < 60) return `${sign}${s} s`;
  const m = Math.floor(s / 60);
  const r = s % 60;
  if (m >= 60) {
    const h = Math.floor(m / 60);
    return `${sign}${h} h ${m % 60} min`;
  }
  return r ? `${sign}${m} min ${r} s` : `${sign}${m} min`;
}

export function fmtNum(v: unknown, digits = 2): string {
  if (typeof v !== 'number' || !Number.isFinite(v)) return '—';
  const abs = Math.abs(v);
  if (abs !== 0 && (abs >= 1e6 || abs < 1e-3)) return v.toExponential(2);
  return v.toLocaleString('en-US', { maximumFractionDigits: digits, minimumFractionDigits: 0 });
}

export function fmtPct(v: unknown, digits = 1): string {
  if (typeof v !== 'number' || !Number.isFinite(v)) return '—';
  return `${v.toFixed(digits)} %`;
}

export function fmtDuration(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds)) return '—';
  if (seconds < 1) return `${(seconds * 1000).toFixed(0)} ms`;
  if (seconds < 60) return `${seconds.toFixed(1)} s`;
  return fmtDelay(seconds);
}

export function fmtDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso.endsWith('Z') || iso.includes('+') ? iso : `${iso}Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' });
}

export function shortId(id: string): string {
  return id.slice(0, 8);
}

export const OBJECTIVE_LABEL: Record<string, string> = {
  time: 'f₁ Time (weighted delay, s)',
  safety: 'f₂ Safety risk (index)',
  security: 'f₃ Security exposure (index)',
};
export const OBJECTIVE_SHORT: Record<string, string> = {
  time: 'Time',
  safety: 'Safety',
  security: 'Security',
};
export const OBJECTIVE_UNIT: Record<string, string> = { time: 's', safety: 'index', security: 'index' };
