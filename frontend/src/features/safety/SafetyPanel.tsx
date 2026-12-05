import { useQuery } from '@tanstack/react-query';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../../api/endpoints';
import { qk } from '../../api/queryKeys';
import type { SafetyAssessment, Violation } from '../../api/types';
import { Badge, Card, EmptyState, ErrorState, LoadingState, ModelBasedBadge, StatCard, Table } from '../../components/ui';
import { fmtDelay, fmtHMS, fmtNum, fmtPct } from '../../lib/format';
import { riskColor } from '../../lib/palette';

export function SafetyIndicators({ a }: { a: SafetyAssessment }) {
  const ind = a.indicators;
  const top = Object.entries(ind.security_top_nodes ?? {}).map(([node, v]) => ({ node, v }));
  const maxTop = Math.max(1, ...top.map((t) => t.v));
  return (
    <div className="space-y-4" data-testid="safety-indicators">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Feasible" value={a.feasible ? 'Yes' : 'No'} tone={a.feasible ? 'good' : 'warn'} hint={`${a.constraints_checked} constraint checks`} />
        <StatCard label="Compliance" value={fmtNum(ind.compliance_pct, 1)} unit="%" tone={(ind.compliance_pct ?? 0) >= 100 ? 'good' : 'warn'} hint="hard constraints satisfied" />
        <StatCard label="Safety risk f₂" value={fmtNum(ind.safety_risk, 2)} unit="index" hint="headway-margin deficit + crowding" />
        <StatCard label="Min headway margin" value={fmtNum(ind.min_headway_margin_s, 0)} unit="s" hint="above regulatory minimum" />
        <StatCard label="Near-min separations" value={fmtNum(ind.near_minimum_separations, 0)} unit="events" hint={`crowding peak ${fmtNum(ind.crowding_peak_vehicles, 0)} vehicles`} />
        <StatCard label="Security exposure f₃" value={fmtNum(ind.security_risk, 1)} unit="index" hint="occupancy × dwell × node risk" />
      </div>
      {top.length > 0 && (
        <Card title="Security exposure — top nodes" subtitle="Model-based exposure contribution per node (index)">
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={top} layout="vertical" margin={{ top: 4, right: 24, bottom: 4, left: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="node" tick={{ fontSize: 11 }} width={60} />
                <Tooltip formatter={(v: number) => [fmtNum(v, 2), 'exposure']} />
                <Bar
                  dataKey="v"
                  isAnimationActive={false}
                  shape={(props: unknown) => {
                    const p = props as { x: number; y: number; width: number; height: number; payload: { v: number } };
                    return <rect x={p.x} y={p.y} width={p.width} height={p.height} rx={2} fill={riskColor(p.payload.v / maxTop)} />;
                  }}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      )}
    </div>
  );
}

export function ViolationsTable({ violations }: { violations: Violation[] }) {
  if (!violations.length)
    return <EmptyState title="No hard-constraint violations" description="All HC-1…HC-10 checks passed for this solution." />;
  return (
    <Table
      testId="violations-table"
      caption="Constraint violations"
      dense
      maxHeight={360}
      rows={violations}
      rowKey={(_, i) => i}
      columns={[
        { key: 'c', header: 'Code', render: (v) => <Badge tone="red">{v.code}</Badge> },
        { key: 'v', header: 'Vehicles', render: (v) => <span className="font-mono text-xs">{v.vehicles.join(', ')}</span> },
        { key: 'r', header: 'Resource', render: (v) => <span className="font-mono text-xs">{v.resource ?? '—'}</span> },
        { key: 't', header: 'Time', align: 'right', render: (v) => fmtHMS(v.time_s) },
        { key: 'm', header: 'Magnitude', align: 'right', render: (v) => fmtDelay(v.magnitude_s) },
        { key: 'msg', header: 'Message', render: (v) => <span className="text-xs">{v.message}</span> },
      ]}
    />
  );
}

export function ConstraintCatalogue({ violationsByCode }: { violationsByCode?: Record<string, number> }) {
  const q = useQuery({ queryKey: qk.safetyConstraints, queryFn: api.safetyConstraints, staleTime: Infinity });
  if (q.isLoading) return <LoadingState />;
  if (q.isError) return <ErrorState error={q.error} />;
  return (
    <ul className="divide-y divide-slate-100 text-sm" data-testid="constraint-catalogue">
      {Object.entries(q.data ?? {}).map(([code, desc]) => {
        const n = violationsByCode?.[code] ?? 0;
        return (
          <li key={code} className="flex items-start gap-3 py-1.5">
            <span className="w-12 shrink-0 font-mono text-xs font-semibold text-slate-700">{code}</span>
            <span className="flex-1 text-slate-600">{desc}</span>
            {n > 0 ? <Badge tone="red">{n} violated</Badge> : <Badge tone="green">ok</Badge>}
          </li>
        );
      })}
    </ul>
  );
}

/** Safety tab: /safety/assess for a (dataset, solution) pair + violations + HC catalogue. */
export function SafetyPanel({ datasetId, solutionId }: { datasetId: number; solutionId: number }) {
  const q = useQuery({ queryKey: qk.safetyAssess(datasetId, solutionId), queryFn: () => api.assessSafety(datasetId, solutionId) });
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <ModelBasedBadge />
        <span className="text-xs text-slate-500">Solution #{solutionId} · basis: {q.data?.metric_basis ?? 'model-based'}</span>
      </div>
      {q.isLoading ? (
        <LoadingState label="Assessing safety…" />
      ) : q.isError || !q.data ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : (
        <>
          <SafetyIndicators a={q.data} />
          <div className="grid gap-4 xl:grid-cols-[1fr_420px]">
            <Card title={`Violations (${q.data.violations.length})`} subtitle={`Compliance ${fmtPct(q.data.indicators.compliance_pct)}`}>
              <ViolationsTable violations={q.data.violations} />
            </Card>
            <Card title="Hard constraint catalogue" subtitle="Always enforced; never traded against travel time">
              <ConstraintCatalogue violationsByCode={q.data.indicators.violations_by_code} />
            </Card>
          </div>
          <p className="text-xs text-slate-500">{q.data.disclaimer}</p>
        </>
      )}
    </div>
  );
}
