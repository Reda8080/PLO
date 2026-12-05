/** Okabe–Ito colour-blind-safe palette. */
export const OKABE_ITO = [
  '#0072B2', // blue
  '#E69F00', // orange
  '#009E73', // bluish green
  '#CC79A7', // reddish purple
  '#56B4E9', // sky blue
  '#D55E00', // vermillion
  '#999999', // grey
  '#F0E442', // yellow
];
export const DELAY_COLOR = '#D55E00';
export const KNEE_COLOR = '#D55E00';

export const ALGO_COLORS: Record<string, string> = {
  fcfs: '#999999',
  hho: '#56B4E9',
  ga: '#E69F00',
  dhho: '#0072B2',
  mohho: '#009E73',
};

export function colorFor(key: string, keys: string[]): string {
  const i = keys.indexOf(key);
  return OKABE_ITO[(i < 0 ? 0 : i) % OKABE_ITO.length];
}

/** Sequential risk colour 0..1 (light yellow → orange → vermillion → dark). */
export function riskColor(v: number): string {
  const stops: [number, [number, number, number]][] = [
    [0, [0, 158, 115]],
    [0.35, [86, 180, 233]],
    [0.6, [230, 159, 0]],
    [1, [213, 94, 0]],
  ];
  const x = Math.max(0, Math.min(1, v || 0));
  for (let i = 1; i < stops.length; i++) {
    if (x <= stops[i][0]) {
      const [x0, c0] = stops[i - 1];
      const [x1, c1] = stops[i];
      const t = (x - x0) / (x1 - x0 || 1);
      const c = c0.map((a, j) => Math.round(a + (c1[j] - a) * t));
      return `rgb(${c[0]},${c[1]},${c[2]})`;
    }
  }
  return 'rgb(213,94,0)';
}

/** Palette for vehicle types — excludes vermillion/orange, which are reserved for delay highlighting. */
export const TYPE_PALETTE = ['#0072B2', '#009E73', '#CC79A7', '#56B4E9', '#999999', '#F0E442', '#000000'];

const NICE_STEPS = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 10800, 21600, 43200, 86400];

/** Human-friendly time ticks (seconds) for a [t0, t1] domain. */
export function timeTicks(t0: number, t1: number, target: number): number[] {
  const span = Math.max(1, t1 - t0);
  const raw = span / Math.max(1, target);
  const step = NICE_STEPS.find((s) => s >= raw) ?? 86400;
  const out: number[] = [];
  for (let t = Math.ceil(t0 / step) * step; t <= t1; t += step) out.push(t);
  return out;
}
