import type { CompareRun } from '../../api/types';
import { fmtDelay, fmtDuration, fmtNum, shortId } from '../../lib/format';
import { AlgoBadge } from '../runs/RunsTable';

export interface MetricDef {
  key: string;
  label: string;
  better: 'min' | 'max';
  fmt: (v: number) => string;
}

export const COMPARE_METRICS: MetricDef[] = [
  { key: 'f_time', label: 'f₁ weighted delay (s)', better: 'min', fmt: (v) => fmtNum(v, 0) },
  { key: 'f_safety', label: 'f₂ safety risk (index)', better: 'min', fmt: (v) => fmtNum(v, 3) },
  { key: 'f_security', label: 'f₃ security exposure (index)', better: 'min', fmt: (v) => fmtNum(v, 1) },
  { key: 'avg_delay_s', label: 'Average delay', better: 'min', fmt: fmtDelay },
  { key: 'max_delay_s', label: 'Max delay', better: 'min', fmt: fmtDelay },
  { key: 'n_delayed', label: 'Delayed vehicles', better: 'min', fmt: (v) => fmtNum(v, 0) },
  { key: 'punctuality_pct', label: 'Punctuality (%)', better: 'max', fmt: (v) => `${fmtNum(v, 1)} %` },
  { key: 'total_waiting_s', label: 'Total waiting (s)', better: 'min', fmt: (v) => fmtNum(v, 0) },
  { key: 'safety_compliance_pct', label: 'Safety compliance (%)', better: 'max', fmt: (v) => `${fmtNum(v, 1)} %` },
  { key: 'n_violations', label: 'Constraint violations', better: 'min', fmt: (v) => fmtNum(v, 0) },
  { key: 'near_minimum_separations', label: 'Near-min separations', better: 'min', fmt: (v) => fmtNum(v, 0) },
  { key: 'runtime_s', label: 'Runtime', better: 'min', fmt: fmtDuration },
  { key: 'evals', label: 'Evaluations', better: 'min', fmt: (v) => fmtNum(v, 0) },
];

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

export function MetricsComparisonTable({ runs }: { runs: CompareRun[] }) {
  const base = runs[0];
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full text-sm" data-testid="metrics-comparison">
        <caption className="sr-only">Metrics comparison (best value per row highlighted; first run is the baseline)</caption>
        <thead className="bg-slate-50 text-xs text-slate-500">
          <tr>
            <th className="px-3 py-2 text-left font-semibold uppercase tracking-wide">Metric</th>
            {runs.map((r, i) => (
              <th key={r.run_id} className="px-3 py-2 text-right font-semibold">
                <div className="flex flex-col items-end gap-0.5">
                  <AlgoBadge algo={r.algorithm} />
                  <span className="font-mono text-[10px] font-normal">{shortId(r.run_id)}</span>
                  {i === 0 && <span className="rounded bg-slate-200 px-1 text-[10px] font-semibold uppercase text-slate-600">baseline</span>}
                </div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {COMPARE_METRICS.map((m) => {
            const vals = runs.map((r) => num(r[m.key]));
            const present = vals.filter((v): v is number => v != null);
            if (!present.length) return null;
            const best = m.better === 'min' ? Math.min(...present) : Math.max(...present);
            const allEqual = present.every((v) => v === present[0]);
            const bv = num(base?.[m.key]);
            return (
              <tr key={m.key}>
                <th scope="row" className="whitespace-nowrap px-3 py-1.5 text-left font-medium text-slate-700">
                  {m.label}
                  <span className="ml-1 text-[10px] font-normal text-slate-400">{m.better === 'min' ? '↓ better' : '↑ better'}</span>
                </th>
                {vals.map((v, i) => {
                  const isBest = v != null && v === best && !allEqual;
                  const delta = i > 0 && v != null && bv != null && bv !== 0 ? ((v - bv) / Math.abs(bv)) * 100 : null;
                  const improved = delta != null && (m.better === 'min' ? delta < 0 : delta > 0);
                  return (
                    <td
                      key={i}
                      className={`px-3 py-1.5 text-right tabular-nums ${isBest ? 'bg-emerald-50 font-semibold text-emerald-800' : 'text-slate-700'}`}
                      data-best={isBest || undefined}
                    >
                      {v == null ? '—' : m.fmt(v)}
                      {delta != null && Math.abs(delta) >= 0.05 && (
                        <div className={`text-[10px] font-normal ${improved ? 'text-emerald-700' : 'text-[#D55E00]'}`}>
                          {delta > 0 ? '+' : ''}
                          {delta.toFixed(1)} %
                        </div>
                      )}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
