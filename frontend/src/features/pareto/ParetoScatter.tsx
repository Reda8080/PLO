import { useEffect, useId, useState } from 'react';
import {
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import type { ObjectiveName, ParetoPoint } from '../../api/types';
import { Field, Select } from '../../components/ui';
import { fmtNum, OBJECTIVE_LABEL, OBJECTIVE_SHORT } from '../../lib/format';
import { KNEE_COLOR } from '../../lib/palette';

interface Datum {
  x: number;
  y: number;
  id: number;
  rank: number;
  knee: boolean;
  f: Record<string, number>;
}

/**
 * Pareto front scatter (Recharts) with objective-axis selectors, knee highlighted and
 * click-to-select. Also renders an accessible summary table of the points.
 */
export function ParetoScatter({
  points,
  objectives,
  selectedId,
  onSelect,
  reference,
  width,
  height = 380,
  showTable = true,
}: {
  points: ParetoPoint[];
  objectives: ObjectiveName[];
  selectedId?: number | null;
  onSelect?: (solutionId: number) => void;
  reference?: Partial<Record<ObjectiveName, number>> | null;
  width?: number;
  height?: number;
  showTable?: boolean;
}) {
  const uid = useId();
  const axes: ObjectiveName[] = objectives.length >= 2 ? objectives : (['time', 'safety', 'security'] as ObjectiveName[]);
  const [xKey, setXKey] = useState<ObjectiveName>(axes[0]);
  const [yKey, setYKey] = useState<ObjectiveName>(axes[1] ?? axes[0]);
  useEffect(() => {
    if (!axes.includes(xKey)) setXKey(axes[0]);
    if (!axes.includes(yKey)) setYKey(axes[1] ?? axes[0]);
  }, [axes, xKey, yKey]);

  const data: Datum[] = points.map((p) => ({ x: p.f[xKey], y: p.f[yKey], id: p.solution_id, rank: p.rank, knee: p.knee, f: p.f }));
  const front = data.filter((d) => !d.knee && d.id !== selectedId);
  const knee = data.filter((d) => d.knee && d.id !== selectedId);
  const selected = data.filter((d) => d.id === selectedId);
  const ref =
    reference && reference[xKey] != null && reference[yKey] != null
      ? [{ x: reference[xKey] as number, y: reference[yKey] as number, id: -1, rank: -1, knee: false, f: reference as Record<string, number> }]
      : [];

  const handleClick = (d: unknown) => {
    const datum = (d as { payload?: Datum })?.payload ?? (d as Datum);
    if (datum && typeof datum.id === 'number' && datum.id >= 0) onSelect?.(datum.id);
  };

  const chart = (
    <ScatterChart width={width} height={width ? height : undefined} margin={{ top: 10, right: 20, bottom: 30, left: 20 }}>
      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
      <XAxis
        type="number"
        dataKey="x"
        name={OBJECTIVE_SHORT[xKey]}
        domain={['auto', 'auto']}
        tick={{ fontSize: 11 }}
        tickFormatter={(v: number) => fmtNum(v, 1)}
        label={{ value: OBJECTIVE_LABEL[xKey], position: 'insideBottom', offset: -18, fontSize: 12 }}
      />
      <YAxis
        type="number"
        dataKey="y"
        name={OBJECTIVE_SHORT[yKey]}
        domain={['auto', 'auto']}
        tick={{ fontSize: 11 }}
        tickFormatter={(v: number) => fmtNum(v, 2)}
        label={{ value: OBJECTIVE_LABEL[yKey], angle: -90, position: 'insideLeft', offset: -6, fontSize: 12, style: { textAnchor: 'middle' } }}
        width={72}
      />
      <ZAxis range={[70, 70]} />
      <Tooltip
        cursor={{ strokeDasharray: '3 3' }}
        content={({ payload }) => {
          const d = payload?.[0]?.payload as Datum | undefined;
          if (!d) return null;
          return (
            <div className="rounded-md border border-slate-200 bg-white px-3 py-2 text-xs shadow">
              <div className="font-semibold">{d.id < 0 ? 'FCFS reference' : `Solution #${d.id}${d.knee ? ' (knee)' : ''}`}</div>
              {(['time', 'safety', 'security'] as ObjectiveName[]).map((o) =>
                d.f[o] != null ? (
                  <div key={o} className="tabular-nums">
                    {OBJECTIVE_SHORT[o]}: {fmtNum(d.f[o], 2)}
                  </div>
                ) : null,
              )}
              {d.id >= 0 && <div className="mt-1 text-slate-400">click to select</div>}
            </div>
          );
        }}
      />
      <Legend verticalAlign="top" height={28} wrapperStyle={{ fontSize: 12 }} />
      <Scatter name="Pareto front" data={front} fill="#0072B2" onClick={handleClick} cursor="pointer" isAnimationActive={false} />
      <Scatter name="Knee point" data={knee} fill={KNEE_COLOR} shape="diamond" onClick={handleClick} cursor="pointer" isAnimationActive={false} />
      {selected.length > 0 && (
        <Scatter name="Selected" data={selected} fill="#F0E442" stroke="#0b2a3f" strokeWidth={2} shape="star" onClick={handleClick} isAnimationActive={false} />
      )}
      {ref.length > 0 && <Scatter name="FCFS reference" data={ref} fill="#999999" shape="cross" isAnimationActive={false} />}
    </ScatterChart>
  );

  return (
    <div data-testid="pareto-scatter">
      <div className="mb-2 flex flex-wrap gap-3">
        <Field label="X axis" htmlFor={`${uid}-x`} className="w-44">
          <Select id={`${uid}-x`} value={xKey} onChange={(e) => setXKey(e.target.value as ObjectiveName)}>
            {axes.map((o) => (
              <option key={o} value={o}>
                {OBJECTIVE_SHORT[o]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Y axis" htmlFor={`${uid}-y`} className="w-44">
          <Select id={`${uid}-y`} value={yKey} onChange={(e) => setYKey(e.target.value as ObjectiveName)}>
            {axes.map((o) => (
              <option key={o} value={o}>
                {OBJECTIVE_SHORT[o]}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      {width ? (
        chart
      ) : (
        <div style={{ height }}>
          <ResponsiveContainer width="100%" height="100%">
            {chart}
          </ResponsiveContainer>
        </div>
      )}
      {showTable && (
        <div className="mt-3 max-h-64 overflow-auto rounded-md border border-slate-200">
          <table className="min-w-full text-xs" aria-label="Pareto points summary">
            <thead className="sticky top-0 bg-slate-50 text-slate-500">
              <tr>
                <th className="px-2 py-1.5 text-left font-semibold">Solution</th>
                {axes.map((o) => (
                  <th key={o} className="px-2 py-1.5 text-right font-semibold">
                    {OBJECTIVE_SHORT[o]}
                  </th>
                ))}
                <th className="px-2 py-1.5 text-right font-semibold">Action</th>
              </tr>
            </thead>
            <tbody>
              {data.map((d) => (
                <tr key={d.id} className={d.id === selectedId ? 'bg-amber-50' : 'border-t border-slate-100'} data-testid="pareto-row">
                  <td className="px-2 py-1">
                    #{d.id} {d.knee && <span className="ml-1 rounded bg-orange-100 px-1 text-[10px] font-semibold text-orange-800">knee</span>}
                  </td>
                  {axes.map((o) => (
                    <td key={o} className="px-2 py-1 text-right tabular-nums">
                      {fmtNum(d.f[o], 2)}
                    </td>
                  ))}
                  <td className="px-2 py-1 text-right">
                    <button
                      type="button"
                      className="font-medium text-brand-600 hover:underline disabled:text-slate-400 disabled:no-underline"
                      disabled={d.id === selectedId}
                      onClick={() => onSelect?.(d.id)}
                    >
                      {d.id === selectedId ? 'selected' : 'select'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
