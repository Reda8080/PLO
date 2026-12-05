import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../api/endpoints';
import { qk } from '../api/queryKeys';
import type { ObjectiveName, Run } from '../api/types';
import { TERMINAL_STATUSES } from '../api/types';
import { PageHeader } from '../components/layout/AppShell';
import { Badge, Button, Card, EmptyState, ErrorState, InlineError, LoadingState, ModeBadge, Select, StatusBadge, TabPanel, Tabs } from '../components/ui';
import { Icon } from '../components/ui/Icon';
import { ConvergenceChart } from '../features/convergence/ConvergenceChart';
import { ExportMenu } from '../features/export/ExportMenu';
import { MapPlayback } from '../features/map/MapPlayback';
import { RunProgressCard } from '../features/optimization/RunProgressCard';
import { ParetoScatter } from '../features/pareto/ParetoScatter';
import { rerunPayload } from '../features/runs/rerun';
import { AlgoBadge } from '../features/runs/RunsTable';
import { SafetyPanel } from '../features/safety/SafetyPanel';
import { ScheduleView } from '../features/schedule/ScheduleView';
import { SimulationPanel } from '../features/simulation/SimulationPanel';
import { useRunProgress } from '../hooks/useRunProgress';
import { fmtDate, fmtDuration, fmtNum, OBJECTIVE_SHORT, shortId } from '../lib/format';

const TABS = [
  { id: 'schedule', label: 'Schedule' },
  { id: 'map', label: 'Map playback' },
  { id: 'pareto', label: 'Pareto front' },
  { id: 'convergence', label: 'Convergence' },
  { id: 'safety', label: 'Safety & security' },
  { id: 'simulation', label: 'Simulation' },
  { id: 'export', label: 'Export' },
];

export function RunDetailPage() {
  const { id = '' } = useParams();
  const [search, setSearch] = useSearchParams();
  const tab = search.get('tab') ?? 'schedule';
  const solParam = search.get('solution');
  const run = useQuery({
    queryKey: qk.run(id),
    queryFn: () => api.getRun(id),
    refetchInterval: (q) => {
      const s = q.state.data?.status;
      return s === 'queued' || s === 'running' ? 4000 : false;
    },
  });
  const progress = useRunProgress(run.data ? id : null, { initialStatus: run.data?.status ?? null });
  const terminal = !!run.data && TERMINAL_STATUSES.includes(run.data.status);
  const solutions = useQuery({ queryKey: qk.solutions(id), queryFn: () => api.solutions(id), enabled: terminal });

  const setParam = (k: string, v: string | null) => {
    const next = new URLSearchParams(search);
    if (v == null) next.delete(k);
    else next.set(k, v);
    setSearch(next, { replace: true });
  };

  if (run.isLoading) return <LoadingState label="Loading run…" />;
  if (run.isError || !run.data) return <ErrorState error={run.error} onRetry={() => run.refetch()} />;
  const r = run.data;
  const sols = solutions.data ?? [];
  const best = sols.find((s) => s.rank === 0) ?? sols[0];
  const selectedId = solParam ? Number(solParam) : best?.id ?? null;
  const selected = sols.find((s) => s.id === selectedId) ?? best;
  const multi = r.algorithm === 'mohho';
  const objNames: ObjectiveName[] = r.objective_names ?? (['time', 'safety', 'security'] as ObjectiveName[]).filter((o) => r.objectives?.[o]?.enabled);
  const hasResults = terminal && sols.length > 0;

  return (
    <div className="space-y-5">
      <RunHeader run={r} />
      {!terminal && <RunProgressCard run={r} progress={progress} />}
      {r.status === 'failed' && <ErrorState title="Run failed" error={new Error(r.error ?? 'unknown error')} />}
      {terminal && solutions.isLoading && <LoadingState label="Loading results…" />}
      {terminal && solutions.isError && <ErrorState error={solutions.error} onRetry={() => solutions.refetch()} />}
      {r.status === 'cancelled' && !hasResults && !solutions.isLoading && <EmptyState title="Run cancelled" description="No solutions were stored for this run." />}
      {hasResults && selected && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Tabs tabs={TABS} value={tab} onChange={(t) => setParam('tab', t)} idPrefix="run" className="flex-1" />
            {sols.length > 1 && (
              <label className="flex items-center gap-2 text-sm text-slate-600">
                Solution
                <Select
                  aria-label="Selected solution"
                  className="w-64"
                  value={selected.id}
                  onChange={(e) => setParam('solution', e.target.value)}
                  data-testid="solution-select"
                >
                  {sols.map((s) => (
                    <option key={s.id} value={s.id}>
                      #{s.id} · rank {s.rank} · {objNames.map((o) => `${OBJECTIVE_SHORT[o]} ${fmtNum(s.objectives[o], 1)}`).join(' · ')}
                    </option>
                  ))}
                </Select>
              </label>
            )}
          </div>
          <TabPanel id={tab} idPrefix="run">
            {tab === 'schedule' && <ScheduleTab runId={id} solutionId={selected.id} isBest={selected.id === best?.id} />}
            {tab === 'map' && <MapPlayback run={r} solutionId={selected.id} isBest={selected.id === best?.id} />}
            {tab === 'pareto' && <ParetoTab run={r} selectedId={selected.id} onSelect={(sid) => setParam('solution', String(sid))} multi={multi} />}
            {tab === 'convergence' && <ConvergenceTab runId={id} objectives={objNames} multi={multi} />}
            {tab === 'safety' && <SafetyPanel datasetId={r.dataset_id} solutionId={selected.id} />}
            {tab === 'simulation' && <SimulationPanel solutionId={selected.id} />}
            {tab === 'export' && <ExportMenu runId={id} solutionId={selected.id === best?.id ? null : selected.id} />}
          </TabPanel>
        </>
      )}
    </div>
  );
}

function RunHeader({ run: r }: { run: Run }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const rerun = useMutation({
    mutationFn: () => api.createRun(rerunPayload(r)),
    onSuccess: (n) => {
      qc.invalidateQueries({ queryKey: ['runs'] });
      navigate(`/runs/${n.id}`);
    },
  });
  const ref = r.reference_objectives;
  const enabled = (['time', 'safety', 'security'] as ObjectiveName[]).filter((o) => r.objectives?.[o]?.enabled);
  const sum = r.summary;
  return (
    <>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-2">
            Run <span className="font-mono">{shortId(r.id)}</span>
            {r.label && <span className="text-slate-500">· {r.label}</span>}
            <StatusBadge status={r.status} />
          </span>
        }
        description={
          <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <AlgoBadge algo={r.algorithm} />
            <Link to={`/datasets/${r.dataset_id}`} className="text-brand-600 hover:underline">
              #{r.dataset_id} {r.dataset_name}
            </Link>
            <ModeBadge mode={r.mode} />
            <span>seed {r.seed}</span>
            <span>strategy {r.objectives?.strategy}</span>
            <span>created {fmtDate(r.created_at)}</span>
          </span>
        }
        actions={
          <>
            <Link to={`/compare?dataset=${r.dataset_id}&runs=${r.id}`} className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50">
              <Icon name="compare" /> Compare
            </Link>
            <Button variant="secondary" size="md" icon={<Icon name="refresh" />} loading={rerun.isPending} onClick={() => rerun.mutate()}>
              Re-run
            </Button>
          </>
        }
      />
      <InlineError error={rerun.error} />
      {r.status === 'completed' && (
        <Card padded>
          <dl className="grid grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-4 text-sm" data-testid="run-summary">
            <Metric label="Runtime" value={fmtDuration(r.runtime_s)} />
            <Metric label="Evaluations" value={fmtNum(r.evals, 0)} sub={`${r.iterations ?? '—'} iterations`} />
            {enabled.map((o) => {
              const v = sum?.[`f_${o}`] as number | undefined;
              const rv = ref?.[o];
              const imp = v != null && rv ? ((rv - v) / rv) * 100 : null;
              return (
                <Metric
                  key={o}
                  label={`f ${OBJECTIVE_SHORT[o]} ${o === 'time' ? '(s)' : '(index)'}`}
                  value={fmtNum(v, o === 'time' ? 0 : 2)}
                  sub={rv != null ? `FCFS ${fmtNum(rv, o === 'time' ? 0 : 2)}${imp != null ? ` · ${imp >= 0 ? '−' : '+'}${Math.abs(imp).toFixed(1)} %` : ''}` : undefined}
                  good={imp != null && imp > 0}
                />
              );
            })}
            <Metric label="Punctuality" value={`${fmtNum(sum?.punctuality_pct, 1)} %`} />
            <Metric label="Safety compliance" value={`${fmtNum(sum?.safety_compliance_pct, 1)} %`} sub={`${sum?.n_violations ?? 0} violations`} />
            {r.hypervolume != null && <Metric label="Hypervolume" value={fmtNum(r.hypervolume, 4)} />}
          </dl>
        </Card>
      )}
    </>
  );
}

function Metric({ label, value, sub, good }: { label: string; value: string; sub?: string; good?: boolean }) {
  return (
    <div>
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="text-lg font-semibold tabular-nums text-slate-900">{value}</dd>
      {sub && <dd className={`text-xs tabular-nums ${good ? 'text-emerald-700' : 'text-slate-500'}`}>{sub}</dd>}
    </div>
  );
}

function ScheduleTab({ runId, solutionId, isBest }: { runId: string; solutionId: number; isBest: boolean }) {
  const q = useQuery({ queryKey: qk.schedule(runId, isBest ? null : solutionId), queryFn: () => api.schedule(runId, isBest ? null : solutionId) });
  if (q.isLoading) return <LoadingState label="Loading schedule…" />;
  if (q.isError || !q.data) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  return <ScheduleView schedule={q.data} />;
}

function ParetoTab({ run, selectedId, onSelect, multi }: { run: Run; selectedId: number; onSelect: (id: number) => void; multi: boolean }) {
  const q = useQuery({ queryKey: qk.pareto(run.id), queryFn: () => api.pareto(run.id), enabled: multi });
  if (!multi)
    return (
      <EmptyState
        title="Single-objective run"
        description="A Pareto front is produced by the multi-objective algorithm (MOHHO) with at least two enabled objectives."
        action={
          <Link to={`/optimize?dataset=${run.dataset_id}&algorithm=mohho`} className="text-sm font-medium text-brand-600 hover:underline">
            Run MOHHO on this dataset →
          </Link>
        }
      />
    );
  if (q.isLoading) return <LoadingState />;
  if (q.isError || !q.data) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const p = q.data;
  return (
    <Card
      title={`Pareto front — ${p.points.length} non-dominated solutions`}
      subtitle="Click a point (or a table row) to select that solution for the Schedule, Safety and Simulation tabs. ◆ = knee point, + = FCFS reference."
      actions={
        <span className="flex items-center gap-2">
          <Badge tone="green">HV {fmtNum(p.hypervolume, 4)}</Badge>
        </span>
      }
    >
      <ParetoScatter points={p.points} objectives={p.objectives} selectedId={selectedId} onSelect={onSelect} reference={p.reference_objectives} height={420} />
    </Card>
  );
}

function ConvergenceTab({ runId, objectives, multi }: { runId: string; objectives: ObjectiveName[]; multi: boolean }) {
  const q = useQuery({ queryKey: qk.convergence(runId), queryFn: () => api.convergence(runId) });
  if (q.isLoading) return <LoadingState />;
  if (q.isError || !q.data) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data.length) return <EmptyState title="No convergence trace" description="Constructive baselines (FCFS) have a single evaluation." />;
  return <ConvergenceChart points={q.data} objectives={objectives} multi={multi} />;
}
