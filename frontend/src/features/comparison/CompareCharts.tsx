import { Bar, BarChart, CartesianGrid, Cell, Legend, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { CompareResult } from '../../api/types';
import { Card } from '../../components/ui';
import { fmtDelay, fmtNum, shortId } from '../../lib/format';
import { ALGO_COLORS, OKABE_ITO } from '../../lib/palette';

const KEYS = [
  { key: 'avg_delay_s', label: 'Average delay', unit: 's' },
  { key: 'punctuality_pct', label: 'Punctuality', unit: '%' },
  { key: 'f_safety', label: 'f₂ safety risk', unit: 'index' },
  { key: 'f_security', label: 'f₃ security exposure', unit: 'index' },
];

const runLabel = (r: { algorithm: string; run_id: string }) => `${r.algorithm.toUpperCase()} ${shortId(r.run_id).slice(0, 4)}`;

export function MetricBars({ data }: { data: CompareResult }) {
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4" data-testid="compare-bars">
      {KEYS.map((k) => {
        const rows = data.runs.map((r) => ({ name: runLabel(r), algo: r.algorithm, v: typeof r[k.key] === 'number' ? (r[k.key] as number) : null }));
        return (
          <Card key={k.key} title={k.label} subtitle={`unit: ${k.unit}`}>
            <div className="h-48">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={rows} margin={{ top: 4, right: 4, bottom: 4, left: -8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} interval={0} />
                  <YAxis tick={{ fontSize: 10 }} tickFormatter={(v: number) => fmtNum(v, 1)} />
                  <Tooltip formatter={(v: number) => [`${fmtNum(v, 2)} ${k.unit}`, k.label]} />
                  <Bar dataKey="v" isAnimationActive={false} radius={[3, 3, 0, 0]}>
                    {rows.map((r) => (
                      <Cell key={r.name} fill={ALGO_COLORS[r.algo] ?? '#999'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
        );
      })}
    </div>
  );
}

export function DelayDeltaByVehicle({ data }: { data: CompareResult }) {
  const [base, ...others] = data.runs;
  const rows = data.vehicles.map((v) => ({
    vehicle: v.vehicle,
    ...Object.fromEntries(others.map((r) => [r.run_id, v.delta_vs_baseline[r.run_id] ?? 0])),
  }));
  if (!others.length) return <p className="text-sm text-slate-500">Select at least two runs to see per-vehicle deltas.</p>;
  return (
    <div className="h-80" data-testid="delay-delta-chart">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 8, right: 12, bottom: 30, left: 10 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
          <XAxis dataKey="vehicle" tick={{ fontSize: 10 }} angle={-40} textAnchor="end" interval={0} height={50} />
          <YAxis tick={{ fontSize: 11 }} label={{ value: `Δ final delay vs ${base.algorithm.toUpperCase()} (s)`, angle: -90, position: 'insideLeft', fontSize: 11, style: { textAnchor: 'middle' } }} />
          <Tooltip formatter={(v: number, name) => [fmtDelay(v), name]} />
          <Legend verticalAlign="top" height={26} wrapperStyle={{ fontSize: 12 }} />
          <ReferenceLine y={0} stroke="#475569" />
          {others.map((r, i) => (
            <Bar key={r.run_id} dataKey={r.run_id} name={runLabel(r)} fill={ALGO_COLORS[r.algorithm] ?? OKABE_ITO[i]} isAnimationActive={false} />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
