import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api/endpoints';
import { qk } from '../api/queryKeys';
import type { Run } from '../api/types';
import { PageHeader } from '../components/layout/AppShell';
import { Button, Card, EmptyState, ErrorState, Field, InlineError, Input, LoadingState, ModelBasedBadge, StatusBadge } from '../components/ui';
import { Icon } from '../components/ui/Icon';
import { DelayDeltaByVehicle, MetricBars } from '../features/comparison/CompareCharts';
import { MetricsComparisonTable } from '../features/comparison/MetricsComparisonTable';
import { DatasetPicker } from '../features/datasets/DatasetPicker';
import { defaultObjectives } from '../features/optimization/objectives';
import { AlgoBadge } from '../features/runs/RunsTable';
import { fmtNum, shortId } from '../lib/format';
import { useMode } from '../store/uiStore';

function defaultSelection(runs: Run[]): string[] {
  const done = runs.filter((r) => r.status === 'completed');
  const fcfs = done.find((r) => r.algorithm === 'fcfs');
  const seen = new Set<string>(['fcfs']);
  const others: string[] = [];
  for (const r of done) {
    if (seen.has(r.algorithm)) continue;
    seen.add(r.algorithm);
    others.push(r.id);
    if (others.length >= 4) break;
  }
  return fcfs ? [fcfs.id, ...others] : others;
}

export function ComparePage() {
  const mode = useMode();
  const qc = useQueryClient();
  const [search, setSearch] = useSearchParams();
  const [datasetId, setDatasetId] = useState<number | null>(search.get('dataset') ? Number(search.get('dataset')) : null);
  const [selected, setSelected] = useState<string[] | null>(search.get('runs') ? search.get('runs')!.split(',').filter(Boolean) : null);
  const [seed, setSeed] = useState(42);
  const [maxEvals, setMaxEvals] = useState(2000);

  const runs = useQuery({
    queryKey: qk.runs({ dataset_id: datasetId, scope: 'compare' }),
    queryFn: () => api.listRuns({ dataset_id: datasetId as number, limit: 200 }),
    enabled: datasetId != null,
    refetchInterval: (q) => (q.state.data?.items.some((r) => r.status === 'queued' || r.status === 'running') ? 2000 : false),
  });
  const all = useMemo(() => runs.data?.items ?? [], [runs.data]);
  const completed = all.filter((r) => r.status === 'completed');
  const pending = all.filter((r) => r.status === 'queued' || r.status === 'running');

  // initialise / complete selection: ensure a FCFS baseline leads when the URL only names one run
  useEffect(() => {
    if (!runs.data) return;
    const ids = new Set(completed.map((r) => r.id));
    setSelected((cur) => {
      if (cur == null || cur.filter((x) => ids.has(x)).length === 0) return defaultSelection(all);
      const valid = cur.filter((x) => ids.has(x));
      if (valid.length === 1) {
        const fcfs = completed.find((r) => r.algorithm === 'fcfs');
        if (fcfs && fcfs.id !== valid[0]) return [fcfs.id, valid[0]];
      }
      return valid.length === cur.length ? cur : valid;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runs.data]);

  useEffect(() => {
    const next = new URLSearchParams();
    if (datasetId != null) next.set('dataset', String(datasetId));
    if (selected?.length) next.set('runs', selected.join(','));
    setSearch(next, { replace: true });
  }, [datasetId, selected, setSearch]);

  const ids = selected ?? [];
  const cmp = useQuery({ queryKey: qk.compare(ids), queryFn: () => api.compare(ids), enabled: ids.length >= 2 });

  const baselines = useMutation({
    mutationFn: async () => {
      const algos = ['fcfs', 'ga', 'hho'];
      const created: Run[] = [];
      for (const a of algos) {
        created.push(
          await api.createRun({
            dataset_id: datasetId as number,
            algorithm: a,
            params: a === 'fcfs' ? {} : { max_evals: maxEvals },
            objectives: defaultObjectives(false),
            seed,
            infeasible_policy: 'repair',
            label: 'baseline',
          }),
        );
      }
      return created;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['runs'] });
      setSelected(null);
    },
  });

  const toggle = (id: string) =>
    setSelected((cur) => {
      const c = cur ?? [];
      return c.includes(id) ? c.filter((x) => x !== id) : [...c, id];
    });
  const makeBaseline = (id: string) => setSelected((cur) => [id, ...(cur ?? []).filter((x) => x !== id)]);

  return (
    <div className="space-y-5">
      <PageHeader title="Comparison" description="Compare completed runs on the same dataset. The first selected run is the baseline (FCFS by default)." />
      <div className="grid gap-5 xl:grid-cols-[400px_1fr]">
        <div className="space-y-5">
          <Card title="Dataset & runs">
            <div className="space-y-4">
              <DatasetPicker
                mode={mode}
                value={datasetId}
                onChange={(v) => {
                  if (v !== datasetId) {
                    setDatasetId(v);
                    if (datasetId != null) setSelected(null);
                  }
                }}
              />
              {runs.isLoading ? (
                <LoadingState />
              ) : runs.isError ? (
                <ErrorState error={runs.error} onRetry={() => runs.refetch()} />
              ) : completed.length === 0 ? (
                <EmptyState title="No completed runs" description="Run baselines below or start an optimization." />
              ) : (
                <fieldset>
                  <legend className="mb-1 text-xs font-medium text-slate-700">Completed runs ({completed.length})</legend>
                  <ul className="max-h-80 space-y-1 overflow-y-auto pr-1" data-testid="compare-run-list">
                    {completed.map((r) => {
                      const idx = ids.indexOf(r.id);
                      return (
                        <li key={r.id} className={`flex items-center gap-2 rounded-md border px-2 py-1.5 text-sm ${idx >= 0 ? 'border-brand-200 bg-brand-50/60' : 'border-slate-200'}`}>
                          <input
                            type="checkbox"
                            aria-label={`Select run ${shortId(r.id)} (${r.algorithm})`}
                            checked={idx >= 0}
                            onChange={() => toggle(r.id)}
                            className="h-4 w-4 rounded border-slate-300 text-brand-500 focus:ring-brand-500"
                          />
                          <AlgoBadge algo={r.algorithm} />
                          <Link to={`/runs/${r.id}`} className="font-mono text-xs text-brand-600 hover:underline">
                            {shortId(r.id)}
                          </Link>
                          <span className="flex-1 truncate text-xs text-slate-500">
                            f₁ {fmtNum(r.summary?.f_time, 0)} · seed {r.seed}
                          </span>
                          {idx === 0 ? (
                            <span className="rounded bg-slate-200 px-1.5 text-[10px] font-semibold uppercase text-slate-600">baseline</span>
                          ) : idx > 0 ? (
                            <button type="button" className="text-[11px] font-medium text-brand-600 hover:underline" onClick={() => makeBaseline(r.id)}>
                              set baseline
                            </button>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                </fieldset>
              )}
              {pending.length > 0 && (
                <div className="space-y-1 text-xs text-slate-600">
                  {pending.map((r) => (
                    <div key={r.id} className="flex items-center gap-2">
                      <AlgoBadge algo={r.algorithm} /> <StatusBadge status={r.status} /> {Math.round(r.progress * 100)} %
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Card>
          <Card title="Run baselines" subtitle="Launch FCFS, GA and standard HHO on this dataset with the same seed">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Seed" htmlFor="bl-seed">
                <Input id="bl-seed" type="number" min={0} value={seed} onChange={(e) => setSeed(Number(e.target.value))} />
              </Field>
              <Field label="Max evaluations" htmlFor="bl-evals" hint="GA / HHO budget">
                <Input id="bl-evals" type="number" min={10} value={maxEvals} onChange={(e) => setMaxEvals(Number(e.target.value))} />
              </Field>
            </div>
            <Button className="mt-3 w-full" variant="secondary" icon={<Icon name="play" />} disabled={datasetId == null} loading={baselines.isPending} onClick={() => baselines.mutate()} data-testid="run-baselines">
              Run baselines (FCFS, GA, HHO)
            </Button>
            <div className="mt-2">
              <InlineError error={baselines.error} />
            </div>
          </Card>
        </div>
        <div className="space-y-5">
          {ids.length < 2 ? (
            <EmptyState title="Select at least two runs" description="Pick a baseline and one or more optimized runs from the list." />
          ) : cmp.isLoading ? (
            <LoadingState label="Comparing…" />
          ) : cmp.isError || !cmp.data ? (
            <ErrorState error={cmp.error} onRetry={() => cmp.refetch()} />
          ) : (
            <>
              <Card title="Metrics comparison" subtitle={`Baseline: ${cmp.data.runs[0].algorithm.toUpperCase()} ${shortId(cmp.data.runs[0].run_id)} · best value per row highlighted · % = change vs baseline`} actions={<ModelBasedBadge label="f₂ / f₃ are model-based indicators" />}>
                <MetricsComparisonTable runs={cmp.data.runs} />
              </Card>
              <MetricBars data={cmp.data} />
              <Card title="Per-vehicle final delay change vs baseline" subtitle="Negative = less delay than the baseline (s)">
                <DelayDeltaByVehicle data={cmp.data} />
              </Card>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
